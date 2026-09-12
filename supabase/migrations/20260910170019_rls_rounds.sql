-- Migration: RLS for rounds + participant_rounds.
-- Spec: docs/02-database-schema.md (rounds/scoring_config: SELECT read-only
-- for participants; only admin creates/updates/resets/manages rounds;
-- participant_rounds membership is what places a participant on the
-- leaderboard and in history).
--
-- participant_rounds is not named in the spec's RLS table; the restrictive
-- reading is applied here: participants read their OWN membership rows
-- (needed for "their historical participation"), all writes are admin-only
-- (join flow / late joiners are a Phase 3/5 concern).

alter table public.rounds enable row level security;
alter table public.participant_rounds enable row level security;

grant select, insert, update, delete on public.rounds to authenticated;
grant select, insert, update, delete on public.participant_rounds to authenticated;

-- Round status / started_at must be readable to run the countdown gate UI.
create policy rounds_select_all
  on public.rounds
  for select
  to authenticated
  using (true);

-- Reset = insert new round + close the old one: admin only.
create policy rounds_admin_all
  on public.rounds
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy participant_rounds_select_own
  on public.participant_rounds
  for select
  to authenticated
  using (participant_id = public.current_participant_id());

create policy participant_rounds_admin_all
  on public.participant_rounds
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
