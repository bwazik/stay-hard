<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Challenge Tracker — AI Agent Instructions

Read this file first, every session. Then read `specs/` in order before writing code — especially `specs/03-scoring-rules.md` before touching anything related to points or streaks, and `specs/06-open-decisions.md` to check nothing you're about to build depends on an unresolved decision.

## What this is
A private habit/accountability tracker for a small group of friends: daily/weekly self-reported check-ins (prayers, sleep, diet, exercise, Quran, study, bad habits, reels), points, streaks, and a leaderboard. Full context: `specs/00-overview.md`.

## Stack
- **Frontend:** Next.js (App Router), deployed on Vercel
- **Backend:** Supabase — Postgres, Row Level Security, Edge Functions only where Postgres functions aren't enough
- **No traditional always-on server.**

## Non-negotiable principles
These come directly from the project's data-safety requirements — don't deviate from them even if it seems like a shortcut:

1. **Raw check-in data is the source of truth. Computed scores are always derivable, never authoritative.** If a scoring bug is ever found, it must be possible to recompute all historical scores from the raw check-in tables.
2. **The client never supplies a point value.** The client submits *choices* (e.g. "prayed on time, in congregation"). A Postgres function or Edge Function computes points server-side from `scoring_config`.
3. **"Today" is a server-side fact, not a client-side one.** All day-boundary logic (what's editable, what's locked, which week an exercise entry belongs to) is evaluated against Postgres time in `Africa/Cairo`, never against a timestamp the client sends.
4. **Bad-habit streaks are a ledger, not a counter.** Store each day's raw outcome (`avoided: true/false`) and derive streak state (provisional/confirmed points, current streak length) by replaying that ledger. Never increment/decrement a stored point total directly.
5. **History is immutable and never deleted.** Resets zero out the *active round's* current standing; they never delete participants, check-ins, or past rounds.
6. **Disabling a participant hides them from the active leaderboard; it never deletes their data.**
7. **Admin manual point corrections are `score_adjustments` ledger entries (amount, reason, admin, round, timestamp) — never a direct overwrite of `daily_scores` or a raw check-in row.**

## Language
The app is Arabic-only: one language, RTL, no switcher, no i18n framework. `dir="rtl"` and `lang="ar"` on the root layout. The one exception is the login `username`, which is Latin/numeric only — see `specs/04-auth.md`. Everything else a user reads or types is Arabic.

## Where logic lives
- **Writes from the client:** simple inserts of raw choices into the check-in tables, gated by RLS (own rows, today's date only, active round only).
- **Scoring:** Postgres functions/views. Recomputable on demand.
- **Auth:** see `specs/04-auth.md` — resolved: Option A, synthetic email + Supabase Auth, with only username + PIN ever exposed to users.

## Conventions
- TypeScript strict mode.
- Supabase migrations are numbered and one concern per file (`supabase/migrations/`).
- Any time a decision in `specs/06-open-decisions.md` gets resolved, move the resolution into the relevant spec file and check it off — don't let decisions live only in chat history.

## Before you generate schema, auth, or scoring code
Check `specs/06-open-decisions.md`. All initial decisions are resolved — if something you're about to build depends on an ambiguity not covered by any spec file, stop and ask rather than guessing, and log it there once resolved.