-- Migration: scoring_config seed v2 (locked values).
-- Spec: docs/02-database-schema.md ("Configurable scoring") and
-- docs/03-scoring-rules.md (locked model). Replaces the v1 seed: the engine v3
-- (migration 39) reads only these keys. Band cutoffs live in the engine;
-- points live here, per round. Idempotent (ON CONFLICT DO NOTHING) so
-- re-running never overwrites admin-tuned values.
-- Base: 40 + 10 + 10 + 10 + 12 + 8 = 100.

create or replace function public.seed_round_scoring_config(p_round_id uuid)
returns void as $$
begin
  insert into public.scoring_config (round_id, activity_key, points) values
    (p_round_id, 'diet', 10),
    (p_round_id, 'sleep', 10),
    (p_round_id, 'prayer_early', 6),
    (p_round_id, 'prayer_middle', 5),
    (p_round_id, 'prayer_late', 4),
    (p_round_id, 'prayer_congregation_bonus', 2),
    (p_round_id, 'prayer_after_window', 2),
    (p_round_id, 'friday_max', 8),
    (p_round_id, 'khutbah_portion', 2),
    (p_round_id, 'quran_1_2', 4),
    (p_round_id, 'quran_3_4', 7),
    (p_round_id, 'quran_5_plus', 10),
    (p_round_id, 'study_1_14', 2),
    (p_round_id, 'study_15_39', 5),
    (p_round_id, 'study_40_89', 8),
    (p_round_id, 'study_90_plus', 12),
    (p_round_id, 'reels_0', 8),
    (p_round_id, 'reels_1_14', 6),
    (p_round_id, 'reels_15_44', 3),
    (p_round_id, 'exercise_week', 20),
    (p_round_id, 'qiyam_per_2', 5),
    (p_round_id, 'adhkar_morning', 4),
    (p_round_id, 'adhkar_evening', 4),
    (p_round_id, 'sunnah_each', 2),
    (p_round_id, 'duha', 4)
  on conflict (round_id, activity_key) do nothing;
end;
$$ language plpgsql;
