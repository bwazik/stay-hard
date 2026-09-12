-- Migration: atomic round reset + single-active-round invariant.
--
-- Why this exists: PostgREST/supabase-js cannot run multi-statement
-- transactions, so the 4-step reset (close old round, open new round, seed
-- scoring, attach members) cannot be made atomic from application code.
-- This single SECURITY DEFINER function runs all steps in one transaction.
--
-- Semantics (docs/05-timezone-and-deadlines.md, docs/02 reset note):
-- - Immediate: the new round's started_at is now(), so the current Cairo
--   calendar day automatically becomes its Day 1.
-- - Nothing is ever updated, moved or deleted except closing the old
--   round(s): all check-ins, scores, adjustments, history and old scoring
--   config keep their round_id untouched.
-- - Fresh state by construction: the new round has no check-ins, no scores,
--   no adjustments; streak replay is round-scoped; scoring is seeded fresh
--   via seed_round_scoring_config().
-- - Membership: all status='active' participants are attached (disabled stay
--   out of the new round; their history is untouched). Later joiners use the
--   existing join-on-create path.
--
-- Safety:
-- - Caller must be an active admin (checked inside via is_admin(), same
--   pattern as RLS helpers). EXECUTE is revoked from PUBLIC and granted only
--   to authenticated + service_role; anon cannot call it.
-- - pg_advisory_xact_lock serializes concurrent resets within the txn.
-- - The partial unique index underneath hard-guards "at most one active
--   round" at the database level, independent of application code.

create unique index rounds_single_active_idx
  on public.rounds (is_active)
  where is_active;

create function public.reset_round()
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_new_round_id uuid;
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext('stayhard-round-reset'));

  update public.rounds
  set ended_at = now(), is_active = false
  where is_active;

  insert into public.rounds (started_at, is_active)
  values (now(), true)
  returning id into v_new_round_id;

  perform public.seed_round_scoring_config(v_new_round_id);

  insert into public.participant_rounds (participant_id, round_id)
  select id, v_new_round_id from public.participants where status = 'active'
  on conflict do nothing;

  return v_new_round_id;
end;
$$;

revoke all on function public.reset_round() from public;
grant execute on function public.reset_round() to authenticated;
grant execute on function public.reset_round() to service_role;
