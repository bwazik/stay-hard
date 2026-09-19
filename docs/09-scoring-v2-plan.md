# 09 — Scoring v2 Implementation Plan

Locked scoring model: `docs/03-scoring-rules.md`. Locked schema: `docs/02-database-schema.md`.
This file is the build order. No code exists for v2 yet — this plan is the checklist.

## 0. Constraints (non-negotiable, carried from AGENTS.md)

1. Raw check-in data is the source of truth; `daily_scores` is rebuildable cache.
2. The client never supplies a point value — only raw choices.
3. "Today" and all day boundaries are server-side `Africa/Cairo` facts.
4. Bad-habit streaks are a ledger replay, never a stored counter.
5. History immutable; resets open a new round only.
6. Disabling hides, never deletes.
7. Admin corrections are `score_adjustments` rows, never overwrites.
8. Old rounds are disposable for this redesign — destructive migrations are allowed,
   but keep the numbered one-concern-per-file convention.

## 1. Database migrations (`supabase/migrations/`, next numbers after 32)

| #   | Concern                           | Content                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 33  | `prayer_times_cache`              | `date PK, fajr, sunrise, dhuhr, asr, maghrib, isha (timestamptz), source text, fetched_at`. RLS: select-all authenticated; write admin/service-role only.                                                                                                                                                                                                                                                                                                     |
| 34  | `prayer_checkins` rework          | Drop status/location CHECKs. Add `prayed_at time NULL`, `official_start/end timestamptz NULL` (server-side snapshot from cache), `khutbah bool NULL`. Keep `location home/congregation` (Friday mosque/home reuses it). Trigger fills snapshot on write. "Not prayed" = no row (unchanged convention).                                                                                                                                                        |
| 35  | `daily_checkins` additions        | `quran_pages int, study_minutes int, reels_minutes int, qiyam_rakat int, adhkar text, duha bool`, 12 `sunnah_* bool` columns. Keep diet/sleep/study/quran/reels enums (study enum stays the commit gate). Range/set CHECKs.                                                                                                                                                                                                                                   |
| 36  | Violation catalog                 | `bad_habit_violations(id, bad_habit_id FK, phrase text, active bool)` + `bad_habit_violation_hits(checkin FK→bad_habit_checkins.id, violation_id)`. RLS mirrors habit-checkin policies; catalog select-all, admin-write.                                                                                                                                                                                                                                      |
| 37  | `scoring_config` seed v2          | Rewrite `seed_round_scoring_config()`: ~25 keys (prayer early/mid/late, cong_bonus, after_window, friday_max, khutbah_portion, quran ×3, study ×4, reels ×3, qiyam_per2, adhkar_m/e, sunnah_each, duha). Band cutoffs live in the engine; points live here.                                                                                                                                                                                                   |
| 38  | Engine rewrite                    | `recalculate_scores()` v3 (in-memory pattern kept): thirds math from snapshot start/end, Friday branch (Cairo dow=Friday + dhuhr + congregation → khutbah logic; home → thirds), graded bands, bonus slices into **confirmed** via `breakdown{bonus_qiyam, bonus_adhkar, bonus_sunnah, bonus_duha}`. Mild violations earn half points rounded up (`ceil(points_per_day / 2.0)`) and advance the 4-day confirmation run without breaking it. New trigger: violation-catalog change replays affected ledgers. `recalculate_round` unchanged in shape. |
| 39  | `round_totals` fix                | Unchanged shape (sums `displayed_total`, so bonus flows through). Fix hardcoded exercise 20 → read `scoring_config` (pre-existing debt, noted in migration 13).                                                                                                                                                                                                                                                                                               |
| 40  | `reset_round` + `fresh-reset.sql` | Call v2 seed; extend `scripts/fresh-reset.sql` with new tables.                                                                                                                                                                                                                                                                                                                                                                                               |

Existing row-level triggers on daily/prayer/habit tables cover the new columns with no
trigger changes (replay is per participant+round). Cache refreshes never trigger replays
(snapshots are stored per prayer row).

## 2. Prayer-times pipeline

- Vercel Cron (daily) → service-role route: fetch Aladhan `timingsByCity`
  (Cairo, EG, method 5) for today+6, upsert into `prayer_times_cache`.
- Lazy backfill in the check-in path if a date is missing (single-day fetch).
  Never blocks submission: missing snapshot → prayer scores 0 until cache fills,
  then the normal trigger replays.
- Cached rows are the scoring source; API outages never block check-ins.

## 3. Server code (`lib/`, server actions)

- `lib/checkin.ts` — new types (prayed_at, khutbah, minutes/pages, bonus fields);
  Friday-detection helper (Cairo dow); thirds calculator (display only, engine owns truth).
- `app/(app)/challenge/actions.ts` — whitelist validation for all new fields
  (even rakat 0–20, minute ranges, sunnah bools, violation UUIDs); Friday mosque
  skips the time requirement; study `not_done` forces minutes NULL.
- `lib/habits.ts` — replay with mild half-point days + per-violation break flags
  (junction join).
- `lib/scoring-config.ts` — new key list + Arabic labels + groups
  (base / prayer / bands / bonus).
- `lib/dashboard.ts` — breakdown readers extended (bonus sums, tier display).
  Leaderboard untouched (still `round_totals`).

## 4. UI (Arabic RTL, existing kit in `components/ui/`)

- Challenge form rebuild: per-prayer time inputs + Friday Jumuah branch
  (mosque→khutbah toggle / home→time input); gated study durations; Quran pages;
  reels minutes; bonus card (qiyam stepper max 20, adhkar 4-state, 12-sunnah grid,
  duha); history cards show new values.
- Bad-habits page: تجنبت / كسكست → active violation multi-picker;
  destructive-confirm stays for break-flag violations.
- Admin: scoring manager (new keys, grouped), violation catalog CRUD,
  prayer-cache status/retry, check-in editor + review extended.
- Help (`help/content.tsx`), home dashboard (bonus row) rewritten to v2 numbers.
- New UI patterns (time input, sunnah grid) get documented in `docs/08-design-system.md`.

## 5. Verification (before shipping)

1. Engine fixture tests: thirds boundaries, after-window, Friday branches,
   Isha 00:30 attribution, all bands, bonus sums, mild-vs-break violations, gaps.
2. RLS tests incl. Friday guard, junction policies, cache write gate.
3. Full `daily_scores` truncate-and-rebuild equality.
4. Help/docs numbers cross-check against `scoring_config` seed.

## 6. Rollout phases

- **A:** migrations 33–40 + engine + cache pipeline.
- **B:** participant check-in + bad-habits UI.
- **C:** bonus UI + dashboard/history.
- **D:** admin + help.
- **E:** seed fresh round, hardening pass, archive old round.
