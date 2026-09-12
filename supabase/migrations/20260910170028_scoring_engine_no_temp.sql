-- Migration: scoring engine without temporary tables (Phase 2 hardening).
--
-- Why: the original recalculate_scores() accumulated per-date habit slices
-- in a TEMP TABLE. Temporary tables are session-level objects and misbehave
-- through Supabase's pooled connections (transaction-mode poolers do not
-- support session features reliably), which can abort scoring writes that
-- pass cleanly on direct connections. This replacement computes IDENTICAL
-- results using only in-memory arrays (linear find-or-append; data volumes
-- are tens of rows, so no index structure is needed).
--
-- Semantics unchanged (see migration 27 header): same segment replay, same
-- union of scored dates (daily rows ∪ ALL habit-ledger dates, so
-- failure-only days read as explicit zeros), same breakdown shape, same
-- caller gate, same orphan prune. CREATE OR REPLACE keeps the same function
-- identity, so existing triggers keep working with no other change.

create or replace function public.recalculate_scores(p_participant_id uuid, p_round_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  c_diet numeric; c_sleep numeric; c_quran numeric; c_study numeric; c_reels numeric;
  c_ponc numeric; c_ponh numeric; c_plc numeric; c_plh numeric; c_pnot numeric;
  v_day1 date;
  v_d date;
  v_diet_v numeric; v_sleep_v numeric; v_quran_v numeric; v_study_v numeric; v_reels_v numeric;
  v_prayer numeric;
  v_hc numeric; v_hp numeric;
  v_base numeric;
  v_confirmed numeric;
  v_displayed numeric;
  v_habit record;
  v_ppd numeric;
  v_ld date[];
  v_la boolean[];
  v_conf boolean[];
  v_open int[];
  v_run int;
  v_n int;
  v_i int;
  v_j int;
  v_k int;
  v_c numeric;
  v_p numeric;
  v_sd date[];
  v_shc numeric[];
  v_shp numeric[];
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
    coalesce(max(points) filter (where activity_key = 'quran'), 0),
    coalesce(max(points) filter (where activity_key = 'study'), 0),
    coalesce(max(points) filter (where activity_key = 'reels'), 0),
    coalesce(max(points) filter (where activity_key = 'prayer_on_time_congregation'), 0),
    coalesce(max(points) filter (where activity_key = 'prayer_on_time_home'), 0),
    coalesce(max(points) filter (where activity_key = 'prayer_late_congregation'), 0),
    coalesce(max(points) filter (where activity_key = 'prayer_late_home'), 0),
    coalesce(max(points) filter (where activity_key = 'prayer_not_prayed'), 0)
  into
    c_diet, c_sleep, c_quran, c_study, c_reels,
    c_ponc, c_ponh, c_plc, c_plh, c_pnot
  from public.scoring_config
  where round_id = p_round_id;

  select (started_at at time zone 'Africa/Cairo')::date into v_day1
  from public.rounds where id = p_round_id;
  if not found then
    return;
  end if;

  -- Per-date habit slices, accumulated in memory (no temp tables).
  v_sd := '{}';
  v_shc := '{}';
  v_shp := '{}';

  -- Per-habit segment replay; slices accumulate per date across habits.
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
      coalesce(array_agg(bhc.avoided order by bhc.date), '{}')
    into v_ld, v_la
    from public.bad_habit_checkins bhc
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
        if v_la[v_i] then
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
        if v_la[v_i] then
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

  -- One row per date with ANY raw data (daily row or habit ledger entry,
  -- success or failure): every check-in day is explicitly represented, and a
  -- failure-only day reads as zeros rather than absence.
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
    select
      case when dc.diet = 'committed' then c_diet else 0 end,
      case when dc.sleep = 'yes' and dc.date <> v_day1 then c_sleep else 0 end,
      case when dc.quran = 'completed' then c_quran else 0 end,
      case when dc.study = 'done' then c_study else 0 end,
      case when dc.reels = 'no' then c_reels else 0 end
    into v_diet_v, v_sleep_v, v_quran_v, v_study_v, v_reels_v
    from public.daily_checkins dc
    where dc.participant_id = p_participant_id
      and dc.round_id = p_round_id
      and dc.date = v_d;
    if not found then
      v_diet_v := 0; v_sleep_v := 0; v_quran_v := 0; v_study_v := 0; v_reels_v := 0;
    end if;

    select coalesce(sum(case
      when pc.status = 'not_prayed' then c_pnot
      when pc.status = 'late' and pc.location = 'home' then c_plh
      when pc.status = 'late' and pc.location = 'congregation' then c_plc
      when pc.status = 'on_time' and pc.location = 'home' then c_ponh
      when pc.status = 'on_time' and pc.location = 'congregation' then c_ponc
      else 0 end), 0)
    into v_prayer
    from public.prayer_checkins pc
    join public.daily_checkins dc on dc.id = pc.checkin_id
    where dc.participant_id = p_participant_id
      and dc.round_id = p_round_id
      and dc.date = v_d;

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
    v_confirmed := v_base + v_hc;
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
        'bad_habits_provisional', v_hp
      ),
      v_confirmed, v_displayed
    )
    on conflict (participant_id, round_id, date) do update set
      breakdown = excluded.breakdown,
      confirmed_total = excluded.confirmed_total,
      displayed_total = excluded.displayed_total;
  end loop;

  -- Prune rows for dates with no raw data left (defensive; deletes never
  -- happen through the app, but dashboard SQL might).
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
