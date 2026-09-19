-- Migration: participant DELETE on violation hits within the edit window.
-- Rationale: hits are sub-selections of today's editable check-in row, not
-- history — changing today's picks (deselecting a violation) is part of
-- editing today's check-in, which participants can already UPDATE. Scoped to
-- the exact gates as the parent ledger row (own check-in, editable date,
-- writable round, active status). History stays append-only: past locked days
-- fail the checkin_date_is_editable gate, so their hits can never be touched.

create policy bad_habit_violation_hits_delete_own_current
  on public.bad_habit_violation_hits
  for delete
  to authenticated
  using (
    exists (
      select 1 from public.bad_habit_checkins bhc
      where bhc.id = checkin_id
        and bhc.participant_id = public.current_participant_id()
        and public.is_active_participant()
        and public.checkin_date_is_editable(bhc.date)
        and public.round_is_writable(bhc.round_id)
    )
  );
