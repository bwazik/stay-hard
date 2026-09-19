-- Migration: Add DELETE policy for prayer_checkins on editable dates.
-- Allows participants to deselect/omit untouched prayers so they don't get
-- forced into "missed" rows.

create policy prayer_checkins_delete_own_current
  on public.prayer_checkins
  for delete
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
  );
