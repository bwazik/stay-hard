-- Migration: expose participants.status in the public projection.
-- Why: the active leaderboard must exclude disabled participants, but any
-- participant's status (other than one's own row) is unreadable under RLS.
-- This adds ONLY status to the existing (id, name) projection — username,
-- pin_hash, role and every other private field stay out of the view.
-- CREATE OR REPLACE preserves the existing SELECT grant to authenticated,
-- and RLS on the base participants table is untouched (the view remains a
-- plain definer view owned by the table owner, same as before).

create or replace view public.public_participants as
  select id, name, status
  from public.participants;
