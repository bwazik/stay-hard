-- ============================================================================
-- STAY HARD — development database reset (Laravel migrate:fresh --seed analog)
-- ============================================================================
-- WHAT THIS DOES:
--   1. TRUNCATEs all application tables (FK-safe via CASCADE).
--   2. Prints row counts so you can verify zeros.
--   3. Re-seeds the bad-habit catalog (v2 values, see migration 37).
--
-- WHAT IT DOES *NOT* TOUCH:
--   schemas, RLS policies, functions, triggers, views, indexes, extensions,
--   grants, migration history, or anything outside the 14 tables below.
--   (TRUNCATE never fires row triggers, so no recalculation storms.)
--
-- HOW TO RUN:
--   Supabase Dashboard → SQL Editor → New query → paste this WHOLE file →
--   Run. Must run as the project owner (dashboard editor is fine).
--   Service-role/anon API keys MUST NOT be used (no TRUNCATE privilege).
--
-- AFTER THIS:
--   1. Dashboard → Authentication → Users → delete dev users (separate step;
--      auth.users is intentionally not touched here).
--   2. Locally: npm run bootstrap:admin (creates the first admin).
--   3. Log in → Admin → "بدء جولة جديدة" (Round 1 opens, scoring seeded,
--      active participants attached).
-- ============================================================================

-- Step 1 — wipe all application data. Structure untouched.
TRUNCATE TABLE
  public.daily_scores,
  public.prayer_checkins,
  public.daily_checkins,
  public.weekly_exercise,
  public.bad_habit_violation_hits,
  public.bad_habit_violations,
  public.bad_habit_checkins,
  public.participant_bad_habits,
  public.score_adjustments,
  public.scoring_config,
  public.participant_rounds,
  public.participants,
  public.rounds,
  public.prayer_times_cache,
  public.bad_habits,
  public.notifications,
  public.fcm_tokens
RESTART IDENTITY CASCADE;

-- Step 2 — verify: every row below must read 0.
SELECT 'participants' AS table_name, count(*) AS rows FROM public.participants
UNION ALL SELECT 'rounds', count(*) FROM public.rounds
UNION ALL SELECT 'participant_rounds', count(*) FROM public.participant_rounds
UNION ALL SELECT 'daily_checkins', count(*) FROM public.daily_checkins
UNION ALL SELECT 'prayer_checkins', count(*) FROM public.prayer_checkins
UNION ALL SELECT 'weekly_exercise', count(*) FROM public.weekly_exercise
UNION ALL SELECT 'bad_habits', count(*) FROM public.bad_habits
UNION ALL SELECT 'participant_bad_habits', count(*) FROM public.participant_bad_habits
UNION ALL SELECT 'bad_habit_checkins', count(*) FROM public.bad_habit_checkins
UNION ALL SELECT 'scoring_config', count(*) FROM public.scoring_config
UNION ALL SELECT 'score_adjustments', count(*) FROM public.score_adjustments
UNION ALL SELECT 'daily_scores', count(*) FROM public.daily_scores
UNION ALL SELECT 'prayer_times_cache', count(*) FROM public.prayer_times_cache
UNION ALL SELECT 'bad_habit_violations', count(*) FROM public.bad_habit_violations
UNION ALL SELECT 'bad_habit_violation_hits', count(*) FROM public.bad_habit_violation_hits
UNION ALL SELECT 'notifications', count(*) FROM public.notifications
UNION ALL SELECT 'fcm_tokens', count(*) FROM public.fcm_tokens;

-- Step 3 — re-seed the static catalog (skip this block to leave it empty;
-- the admin can re-add habits through the UI instead).
INSERT INTO public.bad_habits (name, points_per_day) VALUES
  ('الأفلام أو المسلسلات', 3),
  ('الغيبة', 4),
  ('الشتايم', 4),
  ('الكذب', 4),
  ('الأغاني', 4),
  ('التدخين أو الشيشة', 5),
  ('الڤيب', 5),
  ('الإباحية / ضرب العشرة', 5),
  ('غض البصر', 5);
