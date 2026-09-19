-- Migration: round_totals reads exercise points from scoring_config.
-- Fixes the pre-existing debt noted in migration 13 (hardcoded 20). Bonus
-- needs no view change: bonus slices live inside daily_scores.displayed_total
-- (see engine v3), so they flow through score_totals untouched. Shape
-- (participant_id, round_id, total) is unchanged — leaderboard code untouched.

create or replace view public.round_totals as
with score_totals as (
  select participant_id, round_id, sum(displayed_total) as amount
  from public.daily_scores
  group by participant_id, round_id
),
exercise_totals as (
  select we.participant_id, we.round_id,
         sum(case when we.committed
           then coalesce(
             (select sc.points from public.scoring_config sc
              where sc.round_id = we.round_id and sc.activity_key = 'exercise_week'),
             0)
           else 0 end) as amount
  from public.weekly_exercise we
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
