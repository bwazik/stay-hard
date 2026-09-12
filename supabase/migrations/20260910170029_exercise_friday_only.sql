-- Migration: Friday-only exercise submission (USER-DIRECTED spec override).
--
-- The specs (02-database-schema, 03-scoring-rules, 05-timezone-and-deadlines)
-- allow exercise submission on ANY day of the current Saturday→Friday week.
-- Per explicit user direction, participants may now submit ONLY on Friday
-- (Africa/Cairo). This recreates the two participant INSERT/UPDATE policies
-- with one added condition: extract(dow from current_cairo_date()) = 5
-- (Postgres Sunday=0 … Friday=5 … Saturday=6).
-- Unchanged: admin full access (no date conditions there), SELECT policy,
-- grants, table, constraints, scoring (+20 stays server-side).

drop policy weekly_exercise_insert_own_current on public.weekly_exercise;
drop policy weekly_exercise_update_own_current on public.weekly_exercise;

create policy weekly_exercise_insert_own_current
  on public.weekly_exercise
  for insert
  to authenticated
  with check (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
    and week_start_date = public.current_cairo_week_start()
    and extract(dow from public.current_cairo_date()) = 5
    and public.round_is_writable(round_id)
  );

create policy weekly_exercise_update_own_current
  on public.weekly_exercise
  for update
  to authenticated
  using (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
    and week_start_date = public.current_cairo_week_start()
    and extract(dow from public.current_cairo_date()) = 5
    and public.round_is_writable(round_id)
  )
  with check (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
    and week_start_date = public.current_cairo_week_start()
    and extract(dow from public.current_cairo_date()) = 5
    and public.round_is_writable(round_id)
  );
