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

No always-on backend server. Business logic that must be trusted (scoring, day-boundary checks) lives in Postgres functions or Edge Functions — never in client-side JavaScript.

## Data flow for a single check-in

1. Client submits raw choices (e.g. `{prayer: "fajr", status: "on_time", location: "congregation"}`) to Supabase.
2. RLS confirms: this is the caller's own row, for today's date (per Postgres server time, `Africa/Cairo`), in the active round.
3. A Postgres function (trigger or on-demand) reads `scoring_config` for the active round and computes the point value for this entry.
4. `daily_scores` is updated/recomputed for that participant/date — this is a cache, safe to fully rebuild from raw tables at any time.
5. Leaderboard queries read from `daily_scores`, filtered to the active round.

## Why scoring isn't done client-side
If the client computed and submitted a `points` value, any participant could submit an arbitrary score. Points must always be a function of `(raw choice, scoring_config)` evaluated somewhere the client can't influence — that's the whole reason `daily_scores` exists as a derived table rather than a field the client writes to directly.

## Timezone
Every date-sensitive operation — current day, deadline, weekly exercise period, countdown, reset — uses `Africa/Cairo`, evaluated server-side. Detail in `specs/05-timezone-and-deadlines.md`.

## Language & layout
The app is Arabic-only, so there's no i18n framework or locale routing to build — strings can be written directly into components (optionally centralized in one file for easier editing later). What does matter: `dir="rtl"` and `lang="ar"` on the root layout, an Arabic-appropriate web font, and using CSS logical properties (`margin-inline-start`, `padding-inline-end`, etc.) instead of hardcoded left/right so the layout doesn't silently break in RTL. Internal identifiers — database columns, enum values, activity keys like `prayer_on_time_congregation` — stay in English/Latin; that's a developer-readability choice and never surfaces in the UI. The one field with a real Latin-character constraint is the login `username` (see `specs/04-auth.md`); the `name` field and all other content are Arabic.
