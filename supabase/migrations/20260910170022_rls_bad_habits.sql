-- Migration: RLS for bad_habits catalog + participant_bad_habits + bad_habit_checkins.
-- Spec: docs/02-database-schema.md (catalog SELECT-all, no participant
-- writes; selections SELECT/INSERT/UPDATE own only; ledger same
-- today/deadline/active-round/active-status model as other check-ins;
-- DELETE never for participants) and docs/03-scoring-rules.md (all six
-- habits globally visible regardless of opt-in).
--
-- Opt-in enforcement is two-layered: RLS restricts ledger writes to the
-- caller's own participant_id, and the composite foreign key
-- (participant_id, bad_habit_id) rejects check-ins for habits the caller
-- never opted into. Opting in/out while disabled is allowed (harmless: no
-- check-in or score can result from it); all ledger writes require active
-- status. No participant DELETE policy on selections either, per the spec's
-- SELECT/INSERT/UPDATE-only row.

alter table public.bad_habits enable row level security;
alter table public.participant_bad_habits enable row level security;
alter table public.bad_habit_checkins enable row level security;

grant select, insert, update, delete on public.bad_habits to authenticated;
grant select, insert, update, delete on public.participant_bad_habits to authenticated;
grant select, insert, update, delete on public.bad_habit_checkins to authenticated;

-- Full catalog visible to everyone (needed for opt-in UI).
create policy bad_habits_select_all
  on public.bad_habits
  for select
  to authenticated
  using (true);

create policy bad_habits_admin_all
  on public.bad_habits
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Own selections only; WITH CHECK pins participant_id so selections cannot
-- be created for, or transferred to, another participant.
create policy participant_bad_habits_select_own
  on public.participant_bad_habits
  for select
  to authenticated
  using (participant_id = public.current_participant_id());

create policy participant_bad_habits_insert_own
  on public.participant_bad_habits
  for insert
  to authenticated
  with check (participant_id = public.current_participant_id());

create policy participant_bad_habits_update_own
  on public.participant_bad_habits
  for update
  to authenticated
  using (participant_id = public.current_participant_id())
  with check (participant_id = public.current_participant_id());

create policy participant_bad_habits_admin_all
  on public.participant_bad_habits
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Ledger: own rows, editable dates only, active round + active status.
create policy bad_habit_checkins_select_own
  on public.bad_habit_checkins
  for select
  to authenticated
  using (participant_id = public.current_participant_id());

create policy bad_habit_checkins_insert_own_current
  on public.bad_habit_checkins
  for insert
  to authenticated
  with check (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
    and public.checkin_date_is_editable(date)
    and public.round_is_writable(round_id)
  );

create policy bad_habit_checkins_update_own_current
  on public.bad_habit_checkins
  for update
  to authenticated
  using (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
    and public.checkin_date_is_editable(date)
    and public.round_is_writable(round_id)
  )
  with check (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
    and public.checkin_date_is_editable(date)
    and public.round_is_writable(round_id)
  );

create policy bad_habit_checkins_admin_all
  on public.bad_habit_checkins
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
