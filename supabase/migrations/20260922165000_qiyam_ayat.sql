-- Migration: Switch Qiyam al-Layl from rak'ahs to ayat (verses).
--
-- Scoring table (agreed):
--   0 ayat     → 0 pts
--   1–10       → 3 pts
--   11–20      → 6 pts   (each extra 10 ayat = +3, cap 30)
--   ...
--   91+        → 30 pts
-- Formula: least(ceil(ayat / 10.0), 10) * 3
--
-- Changes:
--   1. daily_checkins.qiyam_rakat → qiyam_ayat (0-200, no even restriction)
--   2. Remove qiyam_per_2 from scoring_config (all rounds)
--   3. Patch recalculate_scores: remove c_qiyam2, replace formula with ayat tiers,
--      preserving mild habit streak logic and prayer window snapshot logic.
--   4. Stats badge: update qiyam_champ to sum qiyam_ayat and unit 'آية قيام'

-- ── 1. Rename column & update constraint ──────────────────────────────────
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'daily_checkins' and column_name = 'qiyam_rakat'
  ) then
    alter table public.daily_checkins rename column qiyam_rakat to qiyam_ayat;
  end if;
end $$;

alter table public.daily_checkins
  drop constraint if exists daily_checkins_qiyam;

alter table public.daily_checkins
  add constraint daily_checkins_qiyam
    check (qiyam_ayat is null or qiyam_ayat between 0 and 200);

-- ── 2. Remove qiyam_per_2 from scoring_config ──────────────────────────────
delete from public.scoring_config
  where activity_key = 'qiyam_per_2';

-- ── 3. Patch recalculate_scores ────────────────────────────────────────────
create or replace function public.recalculate_scores(
  p_participant_id uuid,
  p_round_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c_diet numeric; c_sleep numeric;
  c_early numeric; c_mid numeric; c_late numeric; c_cong numeric; c_after numeric;
  c_fmax numeric; c_khutbah numeric;
  c_q12 numeric; c_q34 numeric; c_q5 numeric;
  c_s114 numeric; c_s1539 numeric; c_s4089 numeric; c_s90 numeric;
  c_r0 numeric; c_r114 numeric; c_r1544 numeric;
  c_adm numeric; c_ade numeric; c_sunnah numeric; c_duha numeric;
  v_day1 date;
  v_d date;
  v_has_daily boolean;
  v_dc record;
  v_prayer numeric; v_pr record;
  v_prayed_ts timestamptz; v_frac numeric;
  v_is_friday boolean;
  v_hc numeric; v_hp numeric;
  v_bq numeric; v_ba numeric; v_bs numeric; v_bd numeric; v_bonus numeric;
  v_base numeric; v_confirmed numeric; v_displayed numeric;
  v_habit record; v_ppd numeric;
  v_ld date[]; v_ls int[];
  v_conf boolean[]; v_open int[];
  v_run int; v_n int; v_i int; v_j int; v_k int;
  v_c numeric; v_p numeric; v_day_pts numeric;
  v_sd date[]; v_shc numeric[]; v_shp numeric[];
begin
  if not (
    auth.uid() is null
    or public.is_admin()
    or p_participant_id = auth.uid()
  ) then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select
    coalesce(max(points) filter (where activity_key = 'diet'), 0),
    coalesce(max(points) filter (where activity_key = 'sleep'), 0),
    coalesce(max(points) filter (where activity_key = 'prayer_early'), 0),
    coalesce(max(points) filter (where activity_key = 'prayer_middle'), 0),
    coalesce(max(points) filter (where activity_key = 'prayer_late'), 0),
    coalesce(max(points) filter (where activity_key = 'prayer_congregation_bonus'), 0),
    coalesce(max(points) filter (where activity_key = 'prayer_after_window'), 0),
    coalesce(max(points) filter (where activity_key = 'friday_max'), 0),
    coalesce(max(points) filter (where activity_key = 'khutbah_portion'), 0),
    coalesce(max(points) filter (where activity_key = 'quran_1_2'), 0),
    coalesce(max(points) filter (where activity_key = 'quran_3_4'), 0),
    coalesce(max(points) filter (where activity_key = 'quran_5_plus'), 0),
    coalesce(max(points) filter (where activity_key = 'study_1_14'), 0),
    coalesce(max(points) filter (where activity_key = 'study_15_39'), 0),
    coalesce(max(points) filter (where activity_key = 'study_40_89'), 0),
    coalesce(max(points) filter (where activity_key = 'study_90_plus'), 0),
    coalesce(max(points) filter (where activity_key = 'reels_0'), 0),
    coalesce(max(points) filter (where activity_key = 'reels_1_14'), 0),
    coalesce(max(points) filter (where activity_key = 'reels_15_44'), 0),
    coalesce(max(points) filter (where activity_key = 'adhkar_morning'), 0),
    coalesce(max(points) filter (where activity_key = 'adhkar_evening'), 0),
    coalesce(max(points) filter (where activity_key = 'sunnah_each'), 0),
    coalesce(max(points) filter (where activity_key = 'duha'), 0)
  into
    c_diet, c_sleep,
    c_early, c_mid, c_late, c_cong, c_after,
    c_fmax, c_khutbah,
    c_q12, c_q34, c_q5,
    c_s114, c_s1539, c_s4089, c_s90,
    c_r0, c_r114, c_r1544,
    c_adm, c_ade, c_sunnah, c_duha
  from public.scoring_config
  where round_id = p_round_id;

  select (started_at at time zone 'Africa/Cairo')::date into v_day1
  from public.rounds where id = p_round_id;
  if not found then
    return;
  end if;

  v_sd := '{}';
  v_shc := '{}';
  v_shp := '{}';

  -- Per-habit 3-state segment replay:
  -- 1 = success (full points: v_ppd)
  -- 0 = failure (breaks streak: 0 points, resets run)
  -- 2 = mild slip (half points rounded up: ceil(v_ppd / 2.0), advances run)
  for v_habit in
    select distinct bhc.bad_habit_id as hid, bh.points_per_day as ppd
    from public.bad_habit_checkins bhc
    join public.bad_habits bh on bh.id = bhc.bad_habit_id
    where bhc.participant_id = p_participant_id
      and bhc.round_id = p_round_id
  loop
    v_ppd := v_habit.ppd;
    select
      coalesce(array_agg(bhc.date order by bhc.date), '{}'),
      coalesce(array_agg(
        case
          when bhc.avoided then 1
          when coalesce(h.has_break, false) then 0
          when coalesce(h.has_hit, false) then 2
          else 0
        end
        order by bhc.date
      ), '{}')
    into v_ld, v_ls
    from public.bad_habit_checkins bhc
    left join (
      select h.checkin_id,
             bool_or(v.breaks_streak) as has_break,
             true as has_hit
      from public.bad_habit_violation_hits h
      join public.bad_habit_violations v on v.id = h.violation_id
      group by h.checkin_id
    ) h on h.checkin_id = bhc.id
    where bhc.participant_id = p_participant_id
      and bhc.round_id = p_round_id
      and bhc.bad_habit_id = v_habit.hid;

    v_n := coalesce(array_length(v_ld, 1), 0);
    if v_n > 0 then
      v_conf := array_fill(false, array[v_n]);
      v_open := '{}';
      v_run := 0;

      for v_i in 1 .. v_n loop
        if v_i > 1 and v_ld[v_i] - v_ld[v_i - 1] <> 1 then
          v_run := 0;
          v_open := '{}';
        end if;

        if v_ls[v_i] = 1 or v_ls[v_i] = 2 then
          v_run := v_run + 1;
          v_open := v_open || v_i;
          if v_run = 4 then
            for v_j in 1 .. array_length(v_open, 1) loop
              v_conf[v_open[v_j]] := true;
            end loop;
            v_run := 0;
            v_open := '{}';
          end if;
        else
          v_run := 0;
          v_open := '{}';
        end if;
      end loop;

      for v_i in 1 .. v_n loop
        if v_ls[v_i] = 1 or v_ls[v_i] = 2 then
          if v_ls[v_i] = 1 then
            v_day_pts := v_ppd;
          else
            v_day_pts := ceil(v_ppd::numeric / 2.0);
          end if;

          if v_conf[v_i] then v_c := v_day_pts; else v_c := 0; end if;
          if v_i = any (v_open) then v_p := v_day_pts; else v_p := 0; end if;

          v_k := null;
          for v_j in 1 .. coalesce(array_length(v_sd, 1), 0) loop
            if v_sd[v_j] = v_ld[v_i] then
              v_k := v_j;
              exit;
            end if;
          end loop;
          if v_k is null then
            v_sd := v_sd || v_ld[v_i];
            v_shc := v_shc || 0;
            v_shp := v_shp || 0;
            v_k := coalesce(array_length(v_sd, 1), 0);
          end if;
          v_shc[v_k] := v_shc[v_k] + v_c;
          v_shp[v_k] := v_shp[v_k] + v_p;
        end if;
      end loop;
    end if;
  end loop;

  for v_d in
    select d from (
      select dc.date as d
      from public.daily_checkins dc
      where dc.participant_id = p_participant_id and dc.round_id = p_round_id
      union
      select bhc.date
      from public.bad_habit_checkins bhc
      where bhc.participant_id = p_participant_id and bhc.round_id = p_round_id
    ) u order by 1
  loop
    select dc.* into v_dc
    from public.daily_checkins dc
    where dc.participant_id = p_participant_id
      and dc.round_id = p_round_id
      and dc.date = v_d;
    v_has_daily := found;
    if not v_has_daily then
      v_dc := null;
    end if;

    -- Prayer: thirds from snapshots; Friday Jumuah branch.
    v_prayer := 0;
    v_is_friday := extract(dow from v_d) = 5;
    for v_pr in
      select pc.prayer_name, pc.prayed_at, pc.location,
             pc.official_start, pc.official_end, pc.khutbah
      from public.prayer_checkins pc
      join public.daily_checkins dc on dc.id = pc.checkin_id
      where dc.participant_id = p_participant_id
        and dc.round_id = p_round_id
        and dc.date = v_d
    loop
      -- Friday Jumuah mosque needs no snapshot (no prayed_at by design).
      if v_is_friday and v_pr.prayer_name = 'dhuhr'
        and v_pr.location = 'congregation' then
        if coalesce(v_pr.khutbah, false) then
          v_prayer := v_prayer + c_fmax;
        else
          v_prayer := v_prayer + c_fmax - c_khutbah;
        end if;
        continue;
      end if;
      if v_pr.prayed_at is null
        or v_pr.official_start is null
        or v_pr.official_end is null then
        continue;
      end if;
      v_prayed_ts := timezone('Africa/Cairo', (v_d::text || ' ' || v_pr.prayed_at::text)::timestamp);
      if v_prayed_ts < v_pr.official_start - interval '5 minutes'
        and ((v_pr.official_end at time zone 'Africa/Cairo')::date
             > (v_pr.official_start at time zone 'Africa/Cairo')::date)
        and v_pr.prayed_at < time '12:00' then
        -- Post-midnight prayer (e.g. Isha at 00:30): the wall time belongs
        -- to the next calendar date's early hours. Reinterpret there.
        v_prayed_ts := v_prayed_ts + interval '1 day';
      end if;
      if v_prayed_ts < v_pr.official_start - interval '5 minutes' then
        continue; -- prayed before the window: scores 0
      elsif v_prayed_ts < v_pr.official_start then
        v_prayer := v_prayer + c_early; -- 5-min grace reads as early
      elsif v_prayed_ts >= v_pr.official_end then
        v_prayer := v_prayer + c_after;
      else
        v_frac := extract(epoch from (v_prayed_ts - v_pr.official_start))
                / extract(epoch from (v_pr.official_end - v_pr.official_start));
        if v_frac < 1.0/3.0 then
          v_prayer := v_prayer + c_early;
        elsif v_frac < 2.0/3.0 then
          v_prayer := v_prayer + c_mid;
        else
          v_prayer := v_prayer + c_late;
        end if;
      end if;
      -- Congregation bonus on mosque rows
      if v_pr.location = 'congregation' then
        v_prayer := v_prayer + c_cong;
      end if;
    end loop;

    -- Graded bands:
    -- Quran: 0 pages = 0 pts; 1-2 pages = c_q12; 3-4 pages = c_q34; 5+ pages = c_q5.
    -- Study: 0 min = 0 pts; 1-14 min = c_s114; 15-39 = c_s1539; 40-89 = c_s4089; 90+ = c_s90.
    -- Reels: 0 min = c_r0; 1-14 = c_r114; 15-44 = c_r1544; 45+ = 0.
    declare
      v_diet_v numeric := 0; v_sleep_v numeric := 0;
      v_quran_v numeric := 0; v_study_v numeric := 0; v_reels_v numeric := 0;
    begin
      if v_has_daily then
        if v_dc.diet = 'committed' then v_diet_v := c_diet; end if;
        if v_dc.sleep = 'yes' and v_dc.date <> v_day1 then v_sleep_v := c_sleep; end if;
        if v_dc.quran = 'completed' then
          if v_dc.quran_pages is null or v_dc.quran_pages <= 0 then
            v_quran_v := 0;
          elsif v_dc.quran_pages <= 2 then
            v_quran_v := c_q12;
          elsif v_dc.quran_pages <= 4 then
            v_quran_v := c_q34;
          else
            v_quran_v := c_q5;
          end if;
        end if;
        if v_dc.study = 'done' then
          if v_dc.study_minutes is null or v_dc.study_minutes <= 0 then
            v_study_v := 0;
          elsif v_dc.study_minutes < 15 then
            v_study_v := c_s114;
          elsif v_dc.study_minutes < 40 then
            v_study_v := c_s1539;
          elsif v_dc.study_minutes < 90 then
            v_study_v := c_s4089;
          else
            v_study_v := c_s90;
          end if;
        end if;
        if v_dc.reels_minutes is not null then
          if v_dc.reels_minutes <= 0 then v_reels_v := c_r0;
          elsif v_dc.reels_minutes < 15 then v_reels_v := c_r114;
          elsif v_dc.reels_minutes < 45 then v_reels_v := c_r1544;
          else v_reels_v := 0;
          end if;
        elsif v_dc.reels = 'no' then
          v_reels_v := c_r0;
        end if;
      end if;

      -- Bonus: straight to confirmed
      v_bq := 0; v_ba := 0; v_bs := 0; v_bd := 0;
      if v_has_daily then
        -- ── Qiyam by AYAT (new formula) ──────────────────────────────────
        -- Each 10 ayat = 3 pts, hard cap at 30 pts (91+ ayat).
        -- Table: 0→0, 1-10→3, 11-20→6, ..., 91+→30
        v_bq := case
          when coalesce(v_dc.qiyam_ayat, 0) = 0 then 0
          else least(ceil(coalesce(v_dc.qiyam_ayat, 0) / 10.0), 10) * 3
        end;

        if v_dc.adhkar = 'morning' then v_ba := c_adm;
        elsif v_dc.adhkar = 'evening' then v_ba := c_ade;
        elsif v_dc.adhkar = 'both' then v_ba := c_adm + c_ade;
        end if;
        v_bs := c_sunnah * (
          2 * coalesce(v_dc.sunnah_fajr_before_2::int, 0)
          + 4 * coalesce(v_dc.sunnah_dhuhr_before_4::int, 0)
          + 2 * coalesce(v_dc.sunnah_dhuhr_after_2::int, 0)
          + 2 * coalesce(v_dc.sunnah_maghrib_after_2::int, 0)
          + 2 * coalesce(v_dc.sunnah_isha_after_2::int, 0)
        );
        if coalesce(v_dc.duha, false) then v_bd := c_duha; end if;
      end if;
      v_bonus := v_bq + v_ba + v_bs + v_bd;

      v_hc := 0;
      v_hp := 0;
      for v_j in 1 .. coalesce(array_length(v_sd, 1), 0) loop
        if v_sd[v_j] = v_d then
          v_hc := v_shc[v_j];
          v_hp := v_shp[v_j];
          exit;
        end if;
      end loop;

      v_base := v_prayer + v_diet_v + v_sleep_v + v_quran_v + v_study_v + v_reels_v;
      v_confirmed := v_base + v_hc + v_bonus;
      v_displayed := v_confirmed + v_hp;

      insert into public.daily_scores
        (participant_id, round_id, date, breakdown, confirmed_total, displayed_total)
      values (
        p_participant_id, p_round_id, v_d,
        jsonb_build_object(
          'prayer', v_prayer,
          'diet', v_diet_v,
          'sleep', v_sleep_v,
          'quran', v_quran_v,
          'study', v_study_v,
          'reels', v_reels_v,
          'bad_habits_confirmed', v_hc,
          'bad_habits_provisional', v_hp,
          'bonus_qiyam', v_bq,
          'bonus_adhkar', v_ba,
          'bonus_sunnah', v_bs,
          'bonus_duha', v_bd
        ),
        v_confirmed, v_displayed
      )
      on conflict (participant_id, round_id, date) do update set
        breakdown = excluded.breakdown,
        confirmed_total = excluded.confirmed_total,
        displayed_total = excluded.displayed_total;
    end;
  end loop;

  delete from public.daily_scores ds
  where ds.participant_id = p_participant_id
    and ds.round_id = p_round_id
    and not exists (
      select 1 from public.daily_checkins dc
      where dc.participant_id = ds.participant_id
        and dc.round_id = ds.round_id
        and dc.date = ds.date
    )
    and not exists (
      select 1 from public.bad_habit_checkins bhc
      where bhc.participant_id = ds.participant_id
        and bhc.round_id = ds.round_id
        and bhc.date = ds.date
    );
end;
$$;

-- ── 4. Update stats badge (qiyam_champ) ───────────────────────────────────
create or replace function public.get_round_stats(p_round_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_badges jsonb := '[]'::jsonb;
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

  -- Metric 1: إمام الجماعة
  insert into _temp_metric_scores select
    'congregation_champ', 'prayers', 'إمام الجماعة', 'أكثر شخص صلى في المسجد جماعة', 'صلاة جماعة',
    m.participant_id, m.name, m.avatar_path,
    count(pc.id)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  left join prayer_checkins pc on pc.checkin_id = dc.id and pc.location = 'congregation'
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 2: السابق بالخيرات
  insert into _temp_metric_scores select
    'early_prayer_champ', 'prayers', 'السابق بالخيرات', 'أكثر شخص صلى في الثلث الأول من الوقت', 'صلاة بأول الوقت',
    m.participant_id, m.name, m.avatar_path,
    count(pc.id)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  left join prayer_checkins pc on pc.checkin_id = dc.id
    and pc.official_start is not null and pc.official_end is not null and pc.prayed_at is not null
    and (
      (case when pc.prayed_at < time '12:00'
                 and ((pc.official_end at time zone 'Africa/Cairo')::date > (pc.official_start at time zone 'Africa/Cairo')::date)
                 and timezone('Africa/Cairo', (dc.date::text || ' ' || pc.prayed_at::text)::timestamp) < pc.official_start - interval '5 minutes'
            then timezone('Africa/Cairo', ((dc.date + 1)::text || ' ' || pc.prayed_at::text)::timestamp)
            else timezone('Africa/Cairo', (dc.date::text || ' ' || pc.prayed_at::text)::timestamp)
       end) >= pc.official_start - interval '5 minutes'
      and
      (case when pc.prayed_at < time '12:00'
                 and ((pc.official_end at time zone 'Africa/Cairo')::date > (pc.official_start at time zone 'Africa/Cairo')::date)
                 and timezone('Africa/Cairo', (dc.date::text || ' ' || pc.prayed_at::text)::timestamp) < pc.official_start - interval '5 minutes'
            then timezone('Africa/Cairo', ((dc.date + 1)::text || ' ' || pc.prayed_at::text)::timestamp)
            else timezone('Africa/Cairo', (dc.date::text || ' ' || pc.prayed_at::text)::timestamp)
       end) < (pc.official_start + (pc.official_end - pc.official_start) / 3)
    )
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 3: باتمان
  insert into _temp_metric_scores select
    'fajr_champ', 'prayers', 'باتمان', 'أكثر شخص واظب على صلاة الفجر في المسجد', 'فجر في جماعة',
    m.participant_id, m.name, m.avatar_path,
    count(pc.id)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  left join prayer_checkins pc on pc.checkin_id = dc.id and pc.prayer_name = 'fajr' and pc.location = 'congregation'
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 4: صاحب الصلوات الخمس
  insert into _temp_metric_scores select
    'all5_congregation_champ', 'prayers', 'صاحب الصلوات الخمس', 'أكثر شخص صلى الصلوات الخمس كلها جماعة في المسجد في نفس اليوم', 'يوم كامل جماعة',
    m.participant_id, m.name, m.avatar_path,
    count(full_days.checkin_id)::numeric
  from _temp_active_members m
  left join (
    select dc.id as checkin_id, dc.participant_id
    from daily_checkins dc
    join prayer_checkins pc on pc.checkin_id = dc.id and pc.location = 'congregation'
    where dc.round_id = p_round_id
    group by dc.id, dc.participant_id
    having count(distinct pc.prayer_name) = 5
  ) full_days on full_days.participant_id = m.participant_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 5: قائم الليل (NOW by ayat)
  insert into _temp_metric_scores select
    'qiyam_champ', 'sunnah', 'قائم الليل', 'أكثر شخص تلا آيات في قيام الليل', 'آية قيام',
    m.participant_id, m.name, m.avatar_path,
    coalesce(sum(dc.qiyam_ayat), 0)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 6: حافظ السنن
  insert into _temp_metric_scores select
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

  -- Metric 7: متمم السنن
  insert into _temp_metric_scores select
    'full_sunnah_champ', 'sunnah', 'متمم السنن', 'أكثر شخص أتم الـ 12 ركعة سنة راتبة كاملة في يوم واحد', 'يوم اكتملت سننه',
    m.participant_id, m.name, m.avatar_path,
    count(case
      when dc.sunnah_fajr_before_2 = true
       and dc.sunnah_dhuhr_before_4 = true
       and dc.sunnah_dhuhr_after_2 = true
       and dc.sunnah_maghrib_after_2 = true
       and dc.sunnah_isha_after_2 = true
      then 1 end)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 8: الذاكر الأكبر
  insert into _temp_metric_scores select
    'adhkar_champ', 'sunnah', 'الذاكر الأكبر', 'أكثر شخص حافظ على أذكار الصباح والمساء معاً', 'يوم أذكار كاملة',
    m.participant_id, m.name, m.avatar_path,
    count(case when dc.adhkar = 'both' then 1 end)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 9: رفيق المصحف
  insert into _temp_metric_scores select
    'quran_champ', 'productivity', 'رفيق المصحف', 'أكثر شخص تلا صفحات من القرآن الكريم', 'صفحة قرآن',
    m.participant_id, m.name, m.avatar_path,
    coalesce(sum(dc.quran_pages), 0)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 10: دحيح الجولة
  insert into _temp_metric_scores select
    'study_champ', 'productivity', 'دحيح الجولة', 'أكثر شخص أنجز وقتاً في الدراسة والعمل المفيد', 'دقيقة مذاكرة',
    m.participant_id, m.name, m.avatar_path,
    coalesce(sum(dc.study_minutes), 0)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 11: قاهر الريلز
  insert into _temp_metric_scores select
    'reels_buster', 'productivity', 'قاهر الريلز', 'أكثر شخص التزم بأيام خالية تماماً من الريلز', 'يوم بلا ريلز',
    m.participant_id, m.name, m.avatar_path,
    count(case when dc.reels_minutes = 0 then 1 end)::numeric
  from _temp_active_members m
  left join daily_checkins dc on dc.participant_id = m.participant_id and dc.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 12: دبابة الجيم
  insert into _temp_metric_scores select
    'exercise_champ', 'productivity', 'دبابة الجيم', 'أكثر شخص التزم بأسابيع التمرين الرياضي كاملاً', 'أسبوع مكتمل',
    m.participant_id, m.name, m.avatar_path,
    count(case when we.committed then 1 end)::numeric
  from _temp_active_members m
  left join weekly_exercise we on we.participant_id = m.participant_id and we.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 13: إرادة حديدية
  insert into _temp_metric_scores select
    'habits_champ', 'records', 'إرادة حديدية', 'أعلى مجموع نقاط مثبتة من تجنب العادات السيئة', 'نقطة مثبتة',
    m.participant_id, m.name, m.avatar_path,
    coalesce(sum((ds.breakdown->>'bad_habits_confirmed')::numeric), 0)::numeric
  from _temp_active_members m
  left join daily_scores ds on ds.participant_id = m.participant_id and ds.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Metric 14: اليوم المثالي
  insert into _temp_metric_scores select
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

  -- Metric 15: صاحب الرقم القياسي
  insert into _temp_metric_scores select
    'top_day_champ', 'records', 'صاحب الرقم القياسي', 'أعلى مجموع نقاط مسجل في يوم واحد بالتحدي', 'نقطة بيوم واحد',
    m.participant_id, m.name, m.avatar_path,
    coalesce(max(ds.displayed_total), 0)::numeric
  from _temp_active_members m
  left join daily_scores ds on ds.participant_id = m.participant_id and ds.round_id = p_round_id
  group by m.participant_id, m.name, m.avatar_path;

  -- Build badges JSON
  with ranked as (
    select badge_key, category, title, description, unit,
      participant_id, name, avatar_path, score,
      max(score) over (partition by badge_key) as max_score,
      dense_rank() over (partition by badge_key order by score desc) as rnk
    from _temp_metric_scores
  ),
  winners_agg as (
    select badge_key,
      jsonb_agg(jsonb_build_object(
        'participantId', participant_id, 'name', name, 'avatarPath', avatar_path, 'score', score
      )) as winners
    from ranked where rnk = 1 and score > 0
    group by badge_key
  ),
  runner_up_agg as (
    select distinct on (badge_key) badge_key,
      jsonb_build_object(
        'participantId', participant_id, 'name', name, 'avatarPath', avatar_path, 'score', score
      ) as runner_up
    from ranked where rnk = 2 and score > 0
    order by badge_key, name
  ),
  badges_distinct as (
    select distinct on (badge_key) badge_key, category, title, description, unit, max_score
    from ranked order by badge_key
  )
  select jsonb_agg(
    jsonb_build_object(
      'key', b.badge_key, 'category', b.category, 'title', b.title,
      'description', b.description, 'unit', b.unit,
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
