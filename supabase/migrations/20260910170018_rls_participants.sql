-- Migration: RLS for participants + public leaderboard names.
-- Spec: docs/02-database-schema.md (participants: SELECT own full row;
-- no INSERT/UPDATE by participants, including their own role/status).
--
-- The leaderboard (round_totals) exposes participant_ids + totals, so the UI
-- must map ids to display names. Granting SELECT on the whole participants
-- table would leak pin_hash/username/role/status to every participant, so
-- instead this migration adds a minimal public view with ONLY (id, name).
-- It intentionally includes disabled participants: hiding them from the
-- *active leaderboard* is a query filter (join participants.status), while
-- history must keep showing names of ever-disabled participants.

alter table public.participants enable row level security;

grant select, insert, update, delete on public.participants to authenticated;

-- Own full row (any status: a disabled participant can still read history;
-- writes are gated separately by is_active_participant()).
create policy participants_select_own
  on public.participants
  for select
  to authenticated
  using (id = public.current_participant_id());

-- No participant INSERT/UPDATE/DELETE policy: any such write is denied
-- (including self-promotion to admin or re-activating oneself).

-- Admin: full access (manage participants, disable/enable, assign roles).
create policy participants_admin_all
  on public.participants
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Public display names for the leaderboard. Plain (definer) view owned by
-- the table owner, so it exposes exactly (id, name) and nothing else.
create view public.public_participants as
  select id, name
  from public.participants;

grant select on public.public_participants to authenticated;
