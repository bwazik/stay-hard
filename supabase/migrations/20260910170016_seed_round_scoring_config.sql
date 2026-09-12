-- Seed helper: default scoring_config rows for a round.
-- Spec: docs/02-database-schema.md ("Seed this table from the resolved
-- values in specs/03-scoring-rules.md when a round is created") and
-- docs/03-scoring-rules.md (daily base 100: prayer 40 / diet 15 / sleep 10 /
-- quran 10 / study 15 / reels 10; prayer matrix per prayer: on_time +
-- congregation 8, on_time + home 6, late + congregation 6, late + home 4,
-- not prayed 0; weekly exercise +20).
--
-- scoring_config's primary key is (round_id, activity_key), so defaults can
-- only be inserted once a round exists. Call this once per round at round
-- creation:  select public.seed_round_scoring_config(<new_round_id>);
-- Idempotent (ON CONFLICT DO NOTHING), so re-running never duplicates rows.
--
-- NOTE: 'prayer_not_prayed' = 0 follows the documented
-- 'prayer_<status>_<location>' key pattern with no location suffix (location
-- is null when not prayed) and the "unsuccessful -> 0" general principle.

create function public.seed_round_scoring_config(p_round_id uuid)
returns void as $$
begin
  insert into public.scoring_config (round_id, activity_key, points) values
    (p_round_id, 'diet', 15),
    (p_round_id, 'sleep', 10),
    (p_round_id, 'quran', 10),
    (p_round_id, 'study', 15),
    (p_round_id, 'reels', 10),
    (p_round_id, 'exercise_week', 20),
    (p_round_id, 'prayer_on_time_congregation', 8),
    (p_round_id, 'prayer_on_time_home', 6),
    (p_round_id, 'prayer_late_congregation', 6),
    (p_round_id, 'prayer_late_home', 4),
    (p_round_id, 'prayer_not_prayed', 0)
  on conflict (round_id, activity_key) do nothing;
end;
$$ language plpgsql;
