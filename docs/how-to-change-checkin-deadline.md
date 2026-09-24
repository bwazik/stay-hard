# Changing the Daily Check-in Deadline

This document is a complete map of every file that must be touched when changing the daily lock time (currently **4:00 AM Africa/Cairo**).

---

## What the deadline does

After the deadline passes, the previous day's check-in becomes permanently read-only. Users cannot create or update rows for that date anymore.

A **grace window** exists between midnight and the deadline: during this window the system treats *yesterday* as the active editable date (both for displaying forms and for saving data).

---

## The canonical deadline value lives in **two** Postgres functions

Everything else derives from these two. Change the time here and the whole app follows.

### 1. `public.checkin_date_is_editable(p_date, p_now)`

**What it does:** Returns `true` if a given date is still editable. Used by every RLS policy that gates writes.

**File:** Create a new migration under `supabase/migrations/` (use `create or replace function`).

```sql
create or replace function public.checkin_date_is_editable(
  p_date date,
  p_now  timestamptz default now()
)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
    -- today is always open
    p_date = (p_now at time zone 'Africa/Cairo')::date
    or
    -- yesterday is open until HH:MM Cairo  ← CHANGE THIS TIME
    (
      p_date = (p_now at time zone 'Africa/Cairo')::date - 1
      and (p_now at time zone 'Africa/Cairo')::time < time '04:00:00'  -- ← change here
    );
$$;
```

**Current value:** `time '04:00:00'`

---

### 2. `public.current_checkin_date()`

**What it does:** Returns the date that check-in forms should target right now. During the grace window it returns yesterday; otherwise today. All frontend data fetchers call this.

**File:** Same migration as above (or its own migration).

```sql
create or replace function public.current_checkin_date()
returns date
language sql stable security definer set search_path = public
as $$
  select
    case
      when (now() at time zone 'Africa/Cairo')::time < time '04:00:00'  -- ← change here
      then (now() at time zone 'Africa/Cairo')::date - 1
      else (now() at time zone 'Africa/Cairo')::date
    end;
$$;
```

**Current value:** `time '04:00:00'`

> **Important:** Both functions must always use the **same time value**. If they differ, the form will show a date that RLS then rejects on save.

---

## Migration history

| Migration file | What it added |
|---|---|
| `20260921000000_2am_deadline.sql` | Replaced strict-midnight `checkin_date_is_editable` with the 2 AM version |
| `20260921002800_current_checkin_date.sql` | Added `current_checkin_date()` helper |
| `20260924031500_4am_deadline.sql` | Updated `checkin_date_is_editable` and `current_checkin_date` to 4 AM |

To change the deadline: write a **new** migration with `create or replace` on both functions. Never edit old migration files.

---

## TypeScript layer — `lib/dashboard.ts`

Contains the `getCheckinDate()` server function that calls `current_checkin_date()` from Postgres:

```ts
export async function getCheckinDate(): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("current_checkin_date");
  if (error || typeof data !== "string") {
    return getCairoToday(); // fallback
  }
  return data; // YYYY-MM-DD
}
```

**No changes needed here** — it just calls the Postgres function. Changing the SQL is enough.

Also in this file: `getHomeDashboard()` calls `getCheckinDate()` to compute `challengeDay`, `hasTodayRow`, and `todayEditable`.

---

## All callers of `getCheckinDate()` (must NOT be reverted to `getCairoToday()`)

These are the files that decide **which date to display or write to**. They all correctly use `getCheckinDate()`:

| File | Purpose |
|---|---|
| [`lib/checkin.ts`](../lib/checkin.ts) | Loads the challenge check-in form state (`targetDate`) |
| [`lib/dashboard.ts`](../lib/dashboard.ts) `getHomeDashboard` | Home page date label and `challengeDay` counter |
| [`lib/habits.ts`](../lib/habits.ts) | Loads bad-habits page state |
| [`lib/exercise.ts`](../lib/exercise.ts) | Loads exercise page state |
| [`app/(app)/challenge/actions.ts`](../app/(app)/challenge/actions.ts) `saveCheckin` | **Writes** the daily check-in row |
| [`app/(app)/bad-habits/actions.ts`](../app/(app)/bad-habits/actions.ts) | **Writes** bad-habit check-in rows |

> **Critical rule:** Display functions and write (server action) functions must use the **same** date function. If display says Sunday but the action writes to Monday, users get duplicate rows on different dates.

---

## What still correctly uses `getCairoToday()` (do not change)

These functions need the *actual current calendar date*, not the editable date:

| File | Why |
|---|---|
| `lib/dashboard.ts` `getCairoToday()` | The raw today function — used as fallback and in leaderboard/admin contexts |
| `app/(app)/challenge/actions.ts` `saveExercise` | Checks if it's Friday (calendar day, not editable day) |
| `lib/prayer-times.ts` `cairoTodayISO` | Fetching prayer times for the actual calendar date |
| Stats / leaderboard pages | Display only — don't gate writes |

---

## Spec doc to update

**File:** [`docs/05-timezone-and-deadlines.md`](./05-timezone-and-deadlines.md)

Update the **Daily lock** section with the new time, the new example, and the grace window description.

---

## Checklist for changing the deadline

1. - [ ] Write a new migration with updated `time 'HH:MM:00'` in **both** `checkin_date_is_editable` and `current_checkin_date`.
2. - [ ] Run `npx supabase db push` to apply it to the live DB.
3. - [ ] No TypeScript changes needed (all callers use `getCheckinDate()` which calls the Postgres function).
4. - [ ] Update `docs/05-timezone-and-deadlines.md`.
5. - [ ] Commit and push — Vercel redeploy picks up the spec change automatically (the DB change is instant).
6. - [ ] Verify in the app: at the new deadline time, yesterday's form should be locked.

---

## Example: changing from 2 AM to 3 AM

Only the migration changes:

```sql
-- change '02:00:00' → '03:00:00' in both functions

-- in checkin_date_is_editable:
and (p_now at time zone 'Africa/Cairo')::time < time '03:00:00'

-- in current_checkin_date:
when (now() at time zone 'Africa/Cairo')::time < time '03:00:00'
```

Everything else — RLS, the frontend, server actions — updates automatically.
