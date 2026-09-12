-- Migration: RLS for daily_checkins + prayer_checkins.
-- Spec: docs/02-database-schema.md (SELECT own rows any date/round;
-- INSERT/UPDATE own row only for an editable date, before the 3:00 AM Cairo
-- deadline, within the active round, while status = 'active'; DELETE never;
-- no access to others' rows) and docs/05-timezone-and-deadlines.md.
--
-- "Editable date" = today's Cairo date, plus yesterday's while Cairo time is
-- still before 03:00 (otherwise the 3:00 AM deadline in docs/05 would be
-- meaningless — rows would lock at midnight). Same rule for INSERT and
-- UPDATE: submitting yesterday's row at 02:30 is within the deadline.
-- UPDATE's USING clause checks the OLD row and WITH CHECK the NEW row, so a
-- participant can neither touch a locked row nor move a row to another
-- participant/date/round. Prayer rows inherit all of this through the
-- parent daily_checkins row.

alter table public.daily_checkins enable row level security;
alter table public.prayer_checkins enable row level security;

grant select, insert, update, delete on public.daily_checkins to authenticated;
grant select, insert, update, delete on public.prayer_checkins to authenticated;

-- Own complete history, any date, any round.
create policy daily_checkins_select_own
  on public.daily_checkins
  for select
  to authenticated
  using (participant_id = public.current_participant_id());

-- No DELETE policy for participants: deletes are denied for everyone but admin.

create policy daily_checkins_insert_own_current
  on public.daily_checkins
  for insert
  to authenticated
  with check (
    participant_id = public.current_participant_id()
    and public.is_active_participant()
    and public.checkin_date_is_editable(date)
    and public.round_is_writable(round_id)
  );

create policy daily_checkins_update_own_current
  on public.daily_checkins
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

create policy daily_checkins_admin_all
  on public.daily_checkins
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Prayers: ownership + editability evaluated on the PARENT daily row, so a
-- participant can never read or manipulate another participant's prayers,
-- even by guessing checkin ids.
create policy prayer_checkins_select_own
  on public.prayer_checkins
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.daily_checkins dc
      where dc.id = prayer_checkins.checkin_id
        and dc.participant_id = public.current_participant_id()
    )
  );

create policy prayer_checkins_insert_own_current
  on public.prayer_checkins
  for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.daily_checkins dc
      where dc.id = prayer_checkins.checkin_id
        and dc.participant_id = public.current_participant_id()
        and public.is_active_participant()
        and public.checkin_date_is_editable(dc.date)
        and public.round_is_writable(dc.round_id)
    )
  );

create policy prayer_checkins_update_own_current
  on public.prayer_checkins
  for update
  to authenticated
  using (
    exists (
      select 1
      from public.daily_checkins dc
      where dc.id = prayer_checkins.checkin_id
        and dc.participant_id = public.current_participant_id()
        and public.is_active_participant()
        and public.checkin_date_is_editable(dc.date)
        and public.round_is_writable(dc.round_id)
    )
  )
  with check (
    exists (
      select 1
      from public.daily_checkins dc
      where dc.id = prayer_checkins.checkin_id
        and dc.participant_id = public.current_participant_id()
        and public.is_active_participant()
        and public.checkin_date_is_editable(dc.date)
        and public.round_is_writable(dc.round_id)
    )
  );

create policy prayer_checkins_admin_all
  on public.prayer_checkins
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
