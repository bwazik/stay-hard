-- Migration: round_totals view (public leaderboard).
-- Spec: docs/02-database-schema.md ("Computed / cache layer").
-- This is what the leaderboard reads from. It exposes ONLY
-- (participant_id, round_id, total) — the per-activity breakdown stays
-- private to the owner and the Admin. Total per participant per round =
-- sum of daily_scores.displayed_total + weekly exercise points +
-- admin score_adjustments. The exercise +20 is kept as specified; per the
-- spec's inline note it should be pulled from scoring_config in the real
-- (Phase 2 scoring-engine) implementation rather than hardcoded.

create view public.round_totals as
with score_totals as (
  select participant_id, round_id, sum(displayed_total) as amount
  from public.daily_scores
  group by participant_id, round_id
),
exercise_totals as (
  select participant_id, round_id,
         sum(case when committed then 20 else 0 end) as amount
         -- pull the 20 from scoring_config in the real implementation, not hardcoded
  from public.weekly_exercise
  group by participant_id, round_id
),
adjustment_totals as (
  select participant_id, round_id, sum(amount) as amount
  from public.score_adjustments
  group by participant_id, round_id
)
select
  pr.participant_id,
  pr.round_id,
  coalesce(s.amount, 0) + coalesce(e.amount, 0) + coalesce(a.amount, 0) as total
from public.participant_rounds pr
left join score_totals s on s.participant_id = pr.participant_id and s.round_id = pr.round_id
left join exercise_totals e on e.participant_id = pr.participant_id and e.round_id = pr.round_id
left join adjustment_totals a on a.participant_id = pr.participant_id and a.round_id = pr.round_id;
