-- Migration: Add two new stat badges to get_round_stats.
--
-- 1. صاحب الصلوات الخمس (all_5_congregation_champ)
--    Counts days where the participant prayed ALL 5 prayers in congregation.
--
-- 2. متمم السنن (full_sunnah_champ)
--    Counts days where the participant completed ALL 12 sunnah rawatib
--    (sunnah_fajr_before_2 AND sunnah_dhuhr_before_4 AND sunnah_dhuhr_after_2
--     AND sunnah_maghrib_after_2 AND sunnah_isha_after_2 all = true).

create or replace function public.get_round_stats(p_round_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_badges jsonb := '[]'::jsonb;
  function_record record;
begin
  drop table if exists _temp_active_members;
  create temporary table _temp_active_members on commit drop as
  select p.id as participant_id, p.name, p.avatar_path
  from participants p
  where p.status = 'active';

  if not exists (select 1 from _temp_active_members) then
    return '[]'::jsonb;
  end if;

  drop table if exists _temp_metric_scores;
  create temporary table _temp_metric_scores (
    badge_key text not null,
    category text not null,
    title text not null,
    description text not null,
    unit text not null,
    participant_id uuid not null,
    name text not null,
    avatar_path text,
    score numeric not null
  ) on commit drop;

  -- Metric 1: إمام الجماعة (Congregation)
  insert into _temp_metric_scores
  select
    'congregation_champ', 'prayers', 'إمام الجماعة', 'أكثر شخص صلى في المسجد جماعة', 'صلاة جماعة',
    m.participant_id, m.name, m.avatar_path,
    count(pc.id)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  left join prayer_checkins pc on pc.checkin_id = dc.id and pc.location = 'congregation'
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 2: السابق بالخيرات (Early Third)
  insert into _temp_metric_scores
  select
    'early_prayer_champ', 'prayers', 'السابق بالخيرات', 'أكثر شخص صلى في الثلث الأول من الوقت', 'صلاة بأول الوقت',
    m.participant_id, m.name, m.avatar_path,
    count(pc.id)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  left join prayer_checkins pc on pc.checkin_id = dc.id
    and pc.official_start is not null
    and pc.official_end is not null
    and pc.prayed_at is not null
    and (
      (
        case
          when pc.prayed_at < time '12:00'
               and ((pc.official_end at time zone 'Africa/Cairo')::date > (pc.official_start at time zone 'Africa/Cairo')::date)
               and timezone('Africa/Cairo', (dc.date::text || ' ' || pc.prayed_at::text)::timestamp) < pc.official_start - interval '5 minutes'
          then timezone('Africa/Cairo', ((dc.date + 1)::text || ' ' || pc.prayed_at::text)::timestamp)
          else timezone('Africa/Cairo', (dc.date::text || ' ' || pc.prayed_at::text)::timestamp)
        end
      ) >= pc.official_start - interval '5 minutes'
      and (
        case
          when pc.prayed_at < time '12:00'
               and ((pc.official_end at time zone 'Africa/Cairo')::date > (pc.official_start at time zone 'Africa/Cairo')::date)
               and timezone('Africa/Cairo', (dc.date::text || ' ' || pc.prayed_at::text)::timestamp) < pc.official_start - interval '5 minutes'
          then timezone('Africa/Cairo', ((dc.date + 1)::text || ' ' || pc.prayed_at::text)::timestamp)
          else timezone('Africa/Cairo', (dc.date::text || ' ' || pc.prayed_at::text)::timestamp)
        end
      ) < (pc.official_start + (pc.official_end - pc.official_start) / 3)
    )
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 3: باتمان (Fajr Congregation)
  insert into _temp_metric_scores
  select
    'fajr_champ', 'prayers', 'باتمان', 'أكثر شخص واظب على صلاة الفجر في المسجد', 'فجر في جماعة',
    m.participant_id, m.name, m.avatar_path,
    count(pc.id)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  left join prayer_checkins pc on pc.checkin_id = dc.id and pc.prayer_name = 'fajr' and pc.location = 'congregation'
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric NEW-A: صاحب الصلوات الخمس (All 5 in congregation same day)
  -- Counts days where ALL 5 prayers were prayed in congregation.
  insert into _temp_metric_scores
  select
    'all5_congregation_champ', 'prayers', 'صاحب الصلوات الخمس', 'أكثر شخص صلى الصلوات الخمس كلها جماعة في المسجد في نفس اليوم', 'يوم كامل جماعة',
    m.participant_id, m.name, m.avatar_path,
    count(full_days.checkin_id)::numeric
  from _temp_active_members m
  left join (
    -- Sub-query: checkin_ids where exactly 5 distinct prayers were in congregation
    select dc.id as checkin_id, dc.participant_id
    from daily_checkins dc
    join prayer_checkins pc on pc.checkin_id = dc.id and pc.location = 'congregation'
    where dc.round_id = p_round_id
    group by dc.id, dc.participant_id
    having count(distinct pc.prayer_name) = 5
  ) full_days on full_days.participant_id = m.participant_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 4: قائم الليل (Qiyam al-Layl)
  insert into _temp_metric_scores
  select
    'qiyam_champ', 'sunnah', 'قائم الليل', 'أكثر شخص صلى ركعات قيام ليل', 'ركعة قيام',
    m.participant_id, m.name, m.avatar_path,
    coalesce(sum(dc.qiyam_rakat), 0)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 5: حافظ السنن (Sunnah Rawatib total rak'ahs)
  insert into _temp_metric_scores
  select
    'sunnah_champ', 'sunnah', 'حافظ السنن', 'أكثر شخص أدى ركعات السنن الرواتب', 'ركعة سنة',
    m.participant_id, m.name, m.avatar_path,
    coalesce(sum(
      (case when dc.sunnah_fajr_before_2 then 2 else 0 end) +
      (case when dc.sunnah_dhuhr_before_4 then 4 else 0 end) +
      (case when dc.sunnah_dhuhr_after_2 then 2 else 0 end) +
      (case when dc.sunnah_maghrib_after_2 then 2 else 0 end) +
      (case when dc.sunnah_isha_after_2 then 2 else 0 end)
    ), 0)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric NEW-B: متمم السنن (All 12 rawatib in one day)
  -- Counts days where ALL 5 sunnah boolean columns are true (= 12 rak'ahs done).
  insert into _temp_metric_scores
  select
    'full_sunnah_champ', 'sunnah', 'متمم السنن', 'أكثر شخص أتم الـ 12 ركعة سنة راتبة كاملة في يوم واحد', 'يوم اكتملت سننه',
    m.participant_id, m.name, m.avatar_path,
    count(case
      when dc.sunnah_fajr_before_2 = true
       and dc.sunnah_dhuhr_before_4 = true
       and dc.sunnah_dhuhr_after_2 = true
       and dc.sunnah_maghrib_after_2 = true
       and dc.sunnah_isha_after_2 = true
      then 1
    end)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 6: الذاكر الأكبر (Morning & Evening Adhkar)
  insert into _temp_metric_scores
  select
    'adhkar_champ', 'sunnah', 'الذاكر الأكبر', 'أكثر شخص حافظ على أذكار الصباح والمساء معاً', 'يوم أذكار كاملة',
    m.participant_id, m.name, m.avatar_path,
    count(case when dc.adhkar = 'both' then 1 end)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 7: رفيق المصحف (Quran Pages)
  insert into _temp_metric_scores
  select
    'quran_champ', 'productivity', 'رفيق المصحف', 'أكثر شخص تلا صفحات من القرآن الكريم', 'صفحة قرآن',
    m.participant_id, m.name, m.avatar_path,
    coalesce(sum(dc.quran_pages), 0)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 8: دحيح الجولة (Study / Useful Work)
  insert into _temp_metric_scores
  select
    'study_champ', 'productivity', 'دحيح الجولة', 'أكثر شخص أنجز وقتاً في الدراسة والعمل المفيد', 'دقيقة مذاكرة',
    m.participant_id, m.name, m.avatar_path,
    coalesce(sum(dc.study_minutes), 0)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 9: قاهر الريلز (Reels Detox)
  insert into _temp_metric_scores
  select
    'reels_buster', 'productivity', 'قاهر الريلز', 'أكثر شخص التزم بأيام خالية تماماً من الريلز', 'يوم بلا ريلز',
    m.participant_id, m.name, m.avatar_path,
    count(case when dc.reels_minutes = 0 then 1 end)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 10: دبابة الجيم (Exercise Commitment)
  insert into _temp_metric_scores
  select
    'exercise_champ', 'productivity', 'دبابة الجيم', 'أكثر شخص التزم بأسابيع التمرين الرياضي كاملاً', 'أسبوع مكتمل',
    m.participant_id, m.name, m.avatar_path,
    count(case when we.committed then 1 end)::numeric
  from _temp_active_members m
  left join weekly_exercise we on we.participant_id = m.participant_id and we.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 11: إرادة حديدية (Confirmed Habit Points)
  insert into _temp_metric_scores
  select
    'habits_champ', 'records', 'إرادة حديدية', 'أعلى مجموع نقاط مثبتة من تجنب العادات السيئة', 'نقطة مثبتة',
    m.participant_id, m.name, m.avatar_path,
    coalesce(sum((ds.breakdown->>'bad_habits_confirmed')::numeric), 0)::numeric
  from _temp_active_members m
  left join daily_scores ds on ds.participant_id = m.participant_id and ds.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 12: اليوم المثالي (100/100 Days)
  insert into _temp_metric_scores
  select
    'perfect_days_champ', 'records', 'اليوم المثالي', 'أكثر شخص حقق العلامة الكاملة 100/100 في اليوم', 'يوم مثالي',
    m.participant_id, m.name, m.avatar_path,
    count(case when (
      coalesce((ds.breakdown->>'prayer')::numeric, 0) +
      coalesce((ds.breakdown->>'diet')::numeric, 0) +
      coalesce((ds.breakdown->>'sleep')::numeric, 0) +
      coalesce((ds.breakdown->>'quran')::numeric, 0) +
      coalesce((ds.breakdown->>'study')::numeric, 0) +
      coalesce((ds.breakdown->>'reels')::numeric, 0)
    ) >= 100 then 1 end)::numeric
  from _temp_active_members m
  left join daily_scores ds on ds.participant_id = m.participant_id and ds.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 13: صاحب الرقم القياسي (Highest Single Day Score)
  insert into _temp_metric_scores
  select
    'top_day_champ', 'records', 'صاحب الرقم القياسي', 'أعلى مجموع نقاط مسجل في يوم واحد بالتحدي', 'نقطة بيوم واحد',
    m.participant_id, m.name, m.avatar_path,
    coalesce(max(ds.displayed_total), 0)::numeric
  from _temp_active_members m
  left join daily_scores ds on ds.participant_id = m.participant_id and ds.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Build badges JSON
  with ranked as (
    select
      badge_key, category, title, description, unit,
      participant_id, name, avatar_path, score,
      max(score) over (partition by badge_key) as max_score,
      dense_rank() over (partition by badge_key order by score desc) as rnk
    from _temp_metric_scores
  ),
  winners_agg as (
    select
      badge_key,
      jsonb_agg(
        jsonb_build_object(
          'participantId', participant_id,
          'name', name,
          'avatarPath', avatar_path,
          'score', score
        )
      ) as winners
    from ranked
    where rnk = 1 and score > 0
    group by badge_key
  ),
  runner_up_agg as (
    select distinct on (badge_key)
      badge_key,
      jsonb_build_object(
        'participantId', participant_id,
        'name', name,
        'avatarPath', avatar_path,
        'score', score
      ) as runner_up
    from ranked
    where rnk = 2 and score > 0
    order by badge_key, name
  ),
  badges_distinct as (
    select distinct on (badge_key)
      badge_key, category, title, description, unit, max_score
    from ranked
    order by badge_key
  )
  select jsonb_agg(
    jsonb_build_object(
      'key', b.badge_key,
      'category', b.category,
      'title', b.title,
      'description', b.description,
      'unit', b.unit,
      'maxScore', coalesce(b.max_score, 0),
      'winners', coalesce(w.winners, '[]'::jsonb),
      'runnerUp', r.runner_up
    )
    order by case b.badge_key
      when 'congregation_champ'      then 1
      when 'early_prayer_champ'      then 2
      when 'fajr_champ'              then 3
      when 'all5_congregation_champ' then 4
      when 'qiyam_champ'             then 5
      when 'sunnah_champ'            then 6
      when 'full_sunnah_champ'       then 7
      when 'adhkar_champ'            then 8
      when 'quran_champ'             then 9
      when 'study_champ'             then 10
      when 'reels_buster'            then 11
      when 'exercise_champ'          then 12
      when 'habits_champ'            then 13
      when 'perfect_days_champ'      then 14
      when 'top_day_champ'           then 15
      else 99
    end
  ) into v_badges
  from badges_distinct b
  left join winners_agg w on w.badge_key = b.badge_key
  left join runner_up_agg r on r.badge_key = b.badge_key;

  return coalesce(v_badges, '[]'::jsonb);
end;
$$;

grant execute on function public.get_round_stats(uuid) to authenticated;
