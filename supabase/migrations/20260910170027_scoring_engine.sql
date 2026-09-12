-- Migration: centralized scoring engine (Phase 2).
--
-- Single authoritative implementation: public.recalculate_scores() replays a
-- participant's raw tables for one round and (up)serts exactly one
-- daily_scores row per scored date. NOTHING else in the system computes
-- points — React never sees a formula, and no other writer touches
-- daily_scores.
--
-- What's computed per date:
--   base = prayer matrix + diet/sleep/quran/study/reels lookups against the
--     round's scoring_config (missing keys price at 0; the seed guarantees
--     all 11). Sleep scores 0 on the round's Day 1 (Cairo start day).
--   habits = per-habit 4-day segment replay over bad_habit_checkins:
--     every 4th consecutive success folds the segment into confirmed and
--     starts a fresh one; failure/gap discards only the open segment;
--     confirmed is never touched. Each date's slice is labeled by its
--     CURRENT status, so the round sum always equals confirmed + live
--     provisional (spec 03 worked example: Day 7 failure zeroes Days 5-6).
--   Scored dates = union of daily_checkins dates and habit-ledger dates, so
--   habit-only days keep their points (the total formula sums per-day rows).
--   This creates daily_scores rows only — never raw check-in rows.
--   confirmed_total = base + confirmed habits;
--   displayed_total = confirmed_total + provisional habits;
--   breakdown carries every per-activity slice (spec 02 shape).
-- Out of scope by design (handled elsewhere, verified unchanged):
--   weekly exercise (+20 lives in the round_totals view, untouched here);
--   score_adjustments (view sums them, untouched here).
--
-- Recalculation triggers (insert/update/delete where a delete path can
-- exist): any raw write replays the affected (participant, round).
-- scoring_config writes replay every member of that round; bad_habits
-- points changes replay every ledger that references the habit.
--
-- Security: SECURITY DEFINER with fixed search_path (must write
-- daily_scores, which participants cannot touch directly — verified
-- unchanged). Callers are gated: owner of the data, an admin, or a
-- JWT-less bypass context (superuser/service_role direct SQL, where RLS
-- never applied anyway). Triggers fire only after RLS-permitted writes.

create function public.recalculate_scores(p_participant_id uuid, p_round_id uuid)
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
  v_c numeric;
  v_p numeric;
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

  create temp table if not exists score_slices (
    d date primary key,
    hc numeric not null default 0,
    hp numeric not null default 0
  );
  delete from score_slices;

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
          insert into score_slices (d, hc, hp) values (v_ld[v_i], v_c, v_p)
          on conflict (d) do update
            set hc = score_slices.hc + excluded.hc,
                hp = score_slices.hp + excluded.hp;
        end if;
      end loop;
    end if;
  end loop;

  -- One row per date with ANY raw data (daily row or habit ledger entry,
  -- success or failure): every check-in day is explicitly represented, and a
  -- failure-only day reads as zeros rather than absence. Totals are identical
  -- either way; explicit rows keep per-day history uniform.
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

    select coalesce(sum(hc), 0), coalesce(sum(hp), 0)
    into v_hc, v_hp
    from score_slices where d = v_d;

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

-- Round-level rebuild (admin maintenance / hardening): replays every member.
create function public.recalculate_round(p_round_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  if not (auth.uid() is null or public.is_admin()) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  for r in
    select participant_id from public.participant_rounds where round_id = p_round_id
  loop
    perform public.recalculate_scores(r.participant_id, p_round_id);
  end loop;
end;
$$;

-- Trigger wrappers: resolve (participant, round) from the changed row.
create function public.trg_scores_daily()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalculate_scores(old.participant_id, old.round_id);
    return old;
  end if;
  perform public.recalculate_scores(new.participant_id, new.round_id);
  if tg_op = 'UPDATE'
    and (old.participant_id, old.round_id) is distinct from (new.participant_id, new.round_id) then
    perform public.recalculate_scores(old.participant_id, old.round_id);
  end if;
  return new;
end;
$$;

create function public.trg_scores_prayer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_checkin_id uuid;
  v_pid uuid;
  v_rid uuid;
begin
  if tg_op = 'DELETE' then
    v_checkin_id := old.checkin_id;
  else
    v_checkin_id := new.checkin_id;
  end if;
  select participant_id, round_id into v_pid, v_rid
  from public.daily_checkins where id = v_checkin_id;
  if found then
    perform public.recalculate_scores(v_pid, v_rid);
  end if;
  if tg_op = 'UPDATE' and old.checkin_id is distinct from new.checkin_id then
    select participant_id, round_id into v_pid, v_rid
    from public.daily_checkins where id = old.checkin_id;
    if found then
      perform public.recalculate_scores(v_pid, v_rid);
    end if;
  end if;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

create function public.trg_scores_habit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalculate_scores(old.participant_id, old.round_id);
    return old;
  end if;
  perform public.recalculate_scores(new.participant_id, new.round_id);
  if tg_op = 'UPDATE'
    and (old.participant_id, old.round_id) is distinct from (new.participant_id, new.round_id) then
    perform public.recalculate_scores(old.participant_id, old.round_id);
  end if;
  return new;
end;
$$;

create function public.trg_scores_config()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
begin
  if tg_op = 'DELETE' then
    for r in
      select participant_id from public.participant_rounds where round_id = old.round_id
    loop
      perform public.recalculate_scores(r.participant_id, old.round_id);
    end loop;
    return old;
  end if;
  for r in
    select participant_id from public.participant_rounds where round_id = new.round_id
  loop
    perform public.recalculate_scores(r.participant_id, new.round_id);
  end loop;
  if tg_op = 'UPDATE' and old.round_id is distinct from new.round_id then
    for r in
      select participant_id from public.participant_rounds where round_id = old.round_id
    loop
      perform public.recalculate_scores(r.participant_id, old.round_id);
    end loop;
  end if;
  return new;
end;
$$;

create function public.trg_scores_badhabit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_hid uuid;
begin
  if tg_op = 'DELETE' then
    v_hid := old.id;
  else
    v_hid := new.id;
  end if;
  for r in
    select distinct bhc.participant_id, bhc.round_id
    from public.bad_habit_checkins bhc
    where bhc.bad_habit_id = v_hid
  loop
    perform public.recalculate_scores(r.participant_id, r.round_id);
  end loop;
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;

create trigger daily_checkins_scores_trg
  after insert or update or delete on public.daily_checkins
  for each row execute function public.trg_scores_daily();

create trigger prayer_checkins_scores_trg
  after insert or update or delete on public.prayer_checkins
  for each row execute function public.trg_scores_prayer();
-- NOTE: prayer trigger resolves ownership through the parent daily row, so a
-- prayer row can never pull another participant's data into a recalculation.

create trigger bad_habit_checkins_scores_trg
  after insert or update or delete on public.bad_habit_checkins
  for each row execute function public.trg_scores_habit();

create trigger scoring_config_scores_trg
  after insert or update or delete on public.scoring_config
  for each row execute function public.trg_scores_config();

create trigger bad_habits_scores_trg
  after update of points_per_day on public.bad_habits
  for each row execute function public.trg_scores_badhabit();
