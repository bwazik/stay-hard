# 05 — Timezone & Deadlines

Everything date-sensitive in this app runs on `Africa/Cairo`, evaluated **server-side**. The client's clock, timezone setting, or claimed date is never trusted for anything that affects scoring or lock state.

## What this affects
- What "today" is, for check-in editability
- The daily lock time
- Which week a `weekly_exercise` entry belongs to
- The pre-launch countdown
- Round reset semantics

## Current day
Use a Postgres function:
```sql
create function current_cairo_date() returns date as $$
  select (now() at time zone 'Africa/Cairo')::date;
$$ language sql stable;
```
Every RLS policy and trigger that needs "today" calls this — never a `date` value sent from the client.

## Daily lock (resolved)
The deadline is **4:00 AM Africa/Cairo**. A participant can edit their current day's check-in until 4:00 AM of the *following* day; once 4:00 AM passes, that day becomes permanently read-only.

- **Grace window: 00:00 – 03:59 Cairo.** During this window, *yesterday's* date is still editable alongside today's.
- If a participant submits nothing for a day, that day scores **0 points** — it is not excluded from scoring, just recorded as zero across the board.
- The lock check must compare against Cairo-aware `now()`, never a client-sent timestamp.

```
Sunday's deadline → Monday 03:59:59 AM Africa/Cairo
At 04:00 AM Monday: Sunday = locked
```

## Weekly exercise
Week runs Saturday → Friday, Cairo time. `week_start_date` should always be normalized to the Saturday that starts the current week:
```sql
create function current_cairo_week_start() returns date as $$
  select current_cairo_date() - ((extract(dow from current_cairo_date())::int + 1) % 7);
$$ language sql stable;
```
(Verify this offset against a known date before relying on it — the goal is that it always resolves to the most recent Saturday on or before `current_cairo_date()`.)

## Prayer windows (scoring v2)

Official start times come from `prayer_times_cache` (Aladhan, Cairo/EG/method 5).
Window ends chain to the next start; no madhab calculation of our own:

- Fajr: API Fajr → Sunrise. Praying after sunrise = after-window state, not a delay band.
- Dhuhr: API Dhuhr → Asr start.
- Asr: API Asr → Maghrib.
- Maghrib: API Maghrib → Isha start.
- Isha: API Isha → **12:00 AM local Cairo clock time** (not astronomical midnight).

Each window divides into relative thirds from that date's actual start/end timestamps
(snapshotted per prayer row). Friday is detected server-side
(Cairo Friday + dhuhr); mosque needs no time input (khutbah branch), home requires
`prayed_at` against the Friday window.

## Pre-launch countdown
Purely cosmetic on the frontend — computed against the round's `started_at` timestamp. The actual gate ("no submissions before start") is enforced server-side by checking `rounds.started_at <= now()`, not by the countdown reaching zero client-side.

## Reset semantics (resolved)
A reset takes effect **immediately**, whenever the Admin triggers it — not at the next day boundary.

The calendar day on which the reset happens becomes **Day 1 of the new round**, even if it's already partway through:

```
Round 1: Mon, Tue, Wed, Thu ← Admin resets at 6 PM Thursday
Round 2: Thu (Day 1), Fri (Day 2), ...
```

Anything the participant already submitted for that day **before** the reset stays attached to the old round and is preserved in history untouched. If they submit again after the reset (still before the midnight deadline), that's a separate `daily_checkins` row under the new round — the unique constraint is `(participant_id, round_id, date)`, so the same calendar date can have one row per round without conflict. See `specs/02-database-schema.md` for the schema detail.

The new round starts with points and streaks at zero. Historical rounds are never deleted.
