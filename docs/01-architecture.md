# 01 — Architecture

## High-level shape

```
                Vercel
                  │
            Next.js App
                  │
            Supabase SDK
                  │
        ┌─────────┴─────────┐
        │                   │
  Auth (see 04-auth.md)   PostgreSQL
                              │
                             RLS
                              │
                       Edge Functions
                        (auth + any
                      server-only scoring)
```

No always-on backend server. Business logic that must be trusted (scoring, day-boundary checks) lives in Postgres functions or Edge Functions — never in client-side JavaScript. The one external dependency is the Aladhan prayer-times API, used read-only to refresh the cached official prayer times (see below) — it never sees user data and never scores anything.

## Prayer-times pipeline (scoring v2)

Official prayer start times come from Aladhan `timingsByCity` (Cairo, EG, method 5),
refreshed by a daily Vercel Cron into `prayer_times_cache` (rolling 7-day window),
plus lazy single-day backfill. The cache is the scoring source of truth for windows;
API outages never block check-ins (missing snapshot → prayer scores 0 until the
cache fills, then triggers replay). Each `prayer_checkins` row snapshots its own
`official_start/end` at write time, so historical scores never shift when the cache
refreshes. No madhab calculation of our own — API times are authoritative for starts;
window ends chain to the next start (Fajr→Sunrise→…→Isha→12:00 AM Cairo clock).

## Data flow for a single check-in

1. Client submits raw choices (e.g. `{prayer: "fajr", prayed_at: "05:10", location: "congregation"}`) to Supabase.
2. RLS confirms: this is the caller's own row, for today's date (per Postgres server time, `Africa/Cairo`), in the active round. A trigger snapshots the official window start/end from `prayer_times_cache` onto the prayer row.
3. A Postgres function (trigger or on-demand) reads `scoring_config` for the active round and computes the point value: window thirds from the snapshot, graded bands for Quran/study/reels minutes/pages, per-item bonus values.
4. `daily_scores` is updated/recomputed for that participant/date — this is a cache, safe to fully rebuild from raw tables (+ cache snapshots) at any time. Bonus slices live in `breakdown` and count toward confirmed/displayed totals; weekly exercise and manual adjustments stay aggregated separately in `round_totals`.
5. Leaderboard queries read from `daily_scores`, filtered to the active round.

## Why scoring isn't done client-side
If the client computed and submitted a `points` value, any participant could submit an arbitrary score. Points must always be a function of `(raw choice, scoring_config)` evaluated somewhere the client can't influence — that's the whole reason `daily_scores` exists as a derived table rather than a field the client writes to directly.

## Timezone
Every date-sensitive operation — current day, deadline, weekly exercise period, countdown, reset — uses `Africa/Cairo`, evaluated server-side. Detail in `specs/05-timezone-and-deadlines.md`.

## Language & layout
The app is Arabic-only, so there's no i18n framework or locale routing to build — strings can be written directly into components (optionally centralized in one file for easier editing later). What does matter: `dir="rtl"` and `lang="ar"` on the root layout, an Arabic-appropriate web font, and using CSS logical properties (`margin-inline-start`, `padding-inline-end`, etc.) instead of hardcoded left/right so the layout doesn't silently break in RTL. Internal identifiers — database columns, enum values, activity keys like `prayer_on_time_congregation` — stay in English/Latin; that's a developer-readability choice and never surfaces in the UI. The one field with a real Latin-character constraint is the login `username` (see `specs/04-auth.md`); the `name` field and all other content are Arabic.
