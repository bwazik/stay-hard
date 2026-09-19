-- Migration: engine v3.2 - post-midnight rule compares Cairo calendar dates.
--
-- 1. Record null-check trap: `v_dc is not null` on a plpgsql record is only
--    true when ALL fields are non-null â€” and locked_at is always null â€” so
--    the bands and bonus blocks NEVER executed (every daily slice read 0).
--    Fixed with an explicit v_has_daily boolean set from FOUND.
-- 2. Friday-mosque rows (prayed_at null by design) were skipped by the
--    null-snapshot guard before reaching the khutbah branch. The khutbah
--    branch now runs first and needs no snapshot.
-- 3. Post-midnight prayers: Isha prayed at 00:30 glues to the wrong calendar
--    date (00:30 = next-day early hours), reading as before-window 0 instead
--    of after-window. When the window ends on the next calendar day and the
--    wall time is pre-noon, the time is reinterpreted on date+1.
-- Verified by the fixture in Phase E (all five asserted days).
--
-- Replaces the v1 matrix with the locked model (docs/03-scoring-rules.md):
--   prayer = window thirds from per-row official_start/end snapshots
--     (early/mid/late base + flat congregation bonus; after-window separate;
--     missed/null-snapshot = 0). 5-min grace before start counts as early;
--     earlier than that scores 0.
--   Friday (Cairo dow=5) dhuhr + congregation: khutbah â†’ friday_max,
--     else friday_max - khutbah_portion. Friday home = normal thirds.
--   quran/study/reels = graded bands (commit gates; null quantity behind a
--     positive gate reads as the lowest tier; reels falls back to the legacy
--     enum when minutes is null).
--   bonus (qiyam/adhkar/sunnah/duha) adds straight to confirmed â€” no
--     provisional concept. Per-item natural caps only.
--   habit replay carries a third day-state: neutral (slip with only mild
--     violations) earns 0 without breaking the run; legacy hit-less slips
--     and break-flag slips discard the open segment; gaps still break runs.
--   Scored dates = daily rows âˆª habit-ledger dates (unchanged).
--   confirmed = base + habits_confirmed + bonus;
--   displayed = confirmed + provisional.
--   Band cutoffs live here; point values live in scoring_config (migration 38).
-- In-memory arrays only (no temp tables â€” see migration 28). Same function
-- identity (CREATE OR REPLACE), so existing triggers keep working.

create or replace function public.recalculate_scores(p_participant_id uuid, p_round_id uuid)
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
  c_qiyam2 numeric; c_adm numeric; c_ade numeric; c_sunnah numeric; c_duha numeric;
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
  v_c numeric; v_p numeric;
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
    coalesce(max(points) filter (where activity_key = 'qiyam_per_2'), 0),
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
    c_qiyam2, c_adm, c_ade, c_sunnah, c_duha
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

  -- Per-habit 3-state segment replay: 1 = success, 0 = failure, 2 = neutral
  -- (slip with hits, none breaking). Neutral days are skipped entirely:
  -- no points, no run reset, consecutiveness across them preserved.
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
        if v_ls[v_i] = 2 then
          continue;
        end if;
        if v_i > 1 and v_ld[v_i] - v_ld[v_i - 1] <> 1 then
          -- Note: a neutral day between two rows still advances the date
          -- chain, so "consecutive" survives mild slips by construction.
          v_run := 0;
          v_open := '{}';
        end if;
        if v_ls[v_i] = 1 then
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
        if v_ls[v_i] = 1 then
          if v_conf[v_i] then v_c := v_ppd; else v_c := 0; end if;
          if v_i = any (v_open) then v_p := v_ppd; else v_p := 0; end if;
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
    -- NOTE: never `v_dc is not null` â€” for records that is only true when
    -- every field is non-null, and locked_at is always null.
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
      -- Every other prayed state earns the flat congregation bonus on
      -- mosque rows (Friday mosque dhuhr returned via the khutbah branch).
      if v_pr.location = 'congregation' then
        v_prayer := v_prayer + c_cong;
      end if;
    end loop;

    -- Graded bands (null quantity behind a positive gate reads lowest tier;
    -- reels falls back to the legacy enum when minutes is null).
    declare
      v_diet_v numeric := 0; v_sleep_v numeric := 0;
      v_quran_v numeric := 0; v_study_v numeric := 0; v_reels_v numeric := 0;
    begin
      if v_has_daily then
        if v_dc.diet = 'committed' then v_diet_v := c_diet; end if;
        if v_dc.sleep = 'yes' and v_dc.date <> v_day1 then v_sleep_v := c_sleep; end if;
        if v_dc.quran = 'completed' then
          if v_dc.quran_pages is null or v_dc.quran_pages <= 2 then v_quran_v := c_q12;
          elsif v_dc.quran_pages <= 4 then v_quran_v := c_q34;
          else v_quran_v := c_q5;
          end if;
        end if;
        if v_dc.study = 'done' then
          if v_dc.study_minutes is null or v_dc.study_minutes < 15 then v_study_v := c_s114;
          elsif v_dc.study_minutes < 40 then v_study_v := c_s1539;
          elsif v_dc.study_minutes < 90 then v_study_v := c_s4089;
          else v_study_v := c_s90;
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

      -- Bonus: straight to confirmed, no provisional concept.
      v_bq := 0; v_ba := 0; v_bs := 0; v_bd := 0;
      if v_has_daily then
        v_bq := (coalesce(v_dc.qiyam_rakat, 0) / 2) * c_qiyam2;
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

