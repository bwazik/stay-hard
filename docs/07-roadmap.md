# 07 — Roadmap

Priorities, per the original spec: correct data handling → secure access → correct scoring → reliable streaks → simple check-in → leaderboard → history → simple admin panel. Avoid unnecessary abstraction — this is a small, focused app, not a platform. The UI is Arabic-only and RTL from day one — build every screen that way starting in Phase 4 rather than retrofitting direction/layout later.

## Phase 1 — Foundations
- [ ] Write and apply schema migrations (`specs/02-database-schema.md`), including the `score_adjustments` table and `round_totals` view
- [ ] Seed `scoring_config` and `bad_habits` with the resolved values from `specs/03-scoring-rules.md`
- [ ] Draft and test RLS policies against seed data, using the finalized permission model in `specs/02-database-schema.md` — before any frontend exists

## Phase 2 — Scoring engine
- [ ] Implement scoring as Postgres functions/views per `specs/03-scoring-rules.md`
- [ ] Write tests specifically for the bad-habit streak edge cases:
  - failure before first 4-day milestone
  - failure after a confirmed milestone
  - provisional points display correctly and count toward the live total until confirmed or removed
  - a full round reset mid-streak
  - a participant disabled mid-streak

## Phase 3 — Auth
- [ ] Implement Option A per `specs/04-auth.md` (synthetic email + Supabase Auth, username/PIN-only UI)
- [ ] Verify multi-device sessions work as expected

## Phase 4 — Core participant flow
- [ ] Pre-launch countdown page
- [ ] Daily check-in form (prayers, sleep, diet, quran, study, reels, bad habits)
- [ ] Weekly exercise submission
- [ ] Dashboard showing today's status + score breakdown
- [ ] Leaderboard (active round only)

## Phase 5 — Admin panel
- [ ] Manage participants (add / edit / disable)
- [ ] Manage bad habits (seeded per `specs/03-scoring-rules.md`, editable thereafter)
- [ ] Manage scoring config
- [ ] Manual point adjustments with a required reason, recorded in `score_adjustments`
- [ ] Reset current round

## Phase 6 — History
- [ ] Per-participant history view (past days, past rounds)
- [ ] Round selector

## Phase 7 — Hardening pass
- [ ] Re-verify no client-supplied value can influence a score
- [ ] Re-verify no write is possible against a locked (past) day
- [ ] Confirm `daily_scores` can be fully truncated and rebuilt from raw tables with identical results
