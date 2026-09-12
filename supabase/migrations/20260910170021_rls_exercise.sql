-- Migration: RLS for weekly_exercise.
-- Spec: docs/02-database-schema.md (same SELECT-own / INSERT-UPDATE-current /
-- active-round / active-status / no-DELETE model as the other check-in
-- tables) and docs/05-timezone-and-deadlines.md (weeks run Saturday ->
-- Friday, Cairo time; week_start_date is the Saturday starting the week).
--
-- "Current eligible week" = the week containing today's Cairo date, i.e.
-- week_start_date must equal current_cairo_week_start(). Historical weeks
-- are read-only for participants (no grace window is specified for weeks).

alter table public.weekly_exercise enable row level security;

grant select, insert, update, delete on public.weekly_exercise to authenticated;

create policy weekly_exercise_select_own
  on public.weekly_exercise
  for select
  to authenticated
  using (participant_id = public.current_participant_id());

create policy weekly_exercise_insert_own_current
  on public.weekly_exercise
  for insert
  to authenticated
  with check (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
    and week_start_date = public.current_cairo_week_start()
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
    and public.round_is_writable(round_id)
  )
  with check (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
    and week_start_date = public.current_cairo_week_start()
    and public.round_is_writable(round_id)
  );

create policy weekly_exercise_admin_all
  on public.weekly_exercise
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
