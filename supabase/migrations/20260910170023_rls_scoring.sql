-- Migration: RLS for scoring_config + score_adjustments + daily_scores.
-- Spec: docs/02-database-schema.md (scoring_config/rounds: participant
-- SELECT read-only; score_adjustments: SELECT own only, all writes admin;
-- daily_scores: SELECT own only — the breakdown is private; admin full
-- access to everything; corrections go through score_adjustments, never
-- silent overwrites).
--
-- round_totals needs no policy (RLS does not apply to views): it is a plain
-- definer view owned by the table owner, so any authenticated caller reads
-- exactly (participant_id, round_id, total) — the public leaderboard — while
-- the underlying private tables stay locked by the policies below.

alter table public.scoring_config enable row level security;
alter table public.score_adjustments enable row level security;
alter table public.daily_scores enable row level security;

grant select, insert, update, delete on public.scoring_config to authenticated;
grant select, insert, update, delete on public.score_adjustments to authenticated;
grant select, insert, update, delete on public.daily_scores to authenticated;
grant select on public.round_totals to authenticated;

-- Point values must be visible in the UI; never writable by participants.
create policy scoring_config_select_all
  on public.scoring_config
  for select
  to authenticated
  using (true);

create policy scoring_config_admin_all
  on public.scoring_config
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- A participant sees why their own total changed; nothing else.
create policy score_adjustments_select_own
  on public.score_adjustments
  for select
  to authenticated
  using (participant_id = public.current_participant_id());

create policy score_adjustments_admin_all
  on public.score_adjustments
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy daily_scores_select_own
  on public.daily_scores
  for select
  to authenticated
  using (participant_id = public.current_participant_id());

create policy daily_scores_admin_all
  on public.daily_scores
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
