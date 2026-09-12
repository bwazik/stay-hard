# 02 — Database Schema

Schema is now fully specified — auth, scoring, and RLS decisions are all resolved. One new entity (`score_adjustments`) was added to support the Admin's audited manual point corrections, and one new view (`round_totals`) to support the public leaderboard without exposing private per-activity detail.

Design principle: **raw data and computed data are separate tables.** Nothing here relies on a single mutable `total_points` field as the source of truth.

## Identity & rounds

```sql
participants (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,           -- display name, shown everywhere in the UI — can be Arabic
  username      text unique not null,    -- login handle — Latin/numeric only, see specs/04-auth.md
  pin_hash      text not null,           -- never store plaintext; see 04-auth.md
  role          text not null default 'participant', -- 'participant' | 'admin'
  status        text not null default 'active',       -- 'active' | 'disabled'
  created_at    timestamptz not null default now()
)

rounds (
  id            uuid primary key default gen_random_uuid(),
  started_at    timestamptz not null,
  ended_at      timestamptz,
  is_active     boolean not null default true
)

participant_rounds (
  participant_id  uuid references participants(id),
  round_id        uuid references rounds(id),
  joined_at       timestamptz not null default now(),
  primary key (participant_id, round_id)
)
```

`participant_rounds` is what makes late-joining clean: a participant can exist for months but only have a row here from the day they actually joined the *current* round.

**Reset note:** a reset takes effect immediately (see `specs/05-timezone-and-deadlines.md`) — the calendar day of the reset becomes Day 1 of the new round. Because `daily_checkins` is uniquely keyed on `(participant_id, round_id, date)`, a participant can have two rows for the same calendar date (one under the old round, one under the new) if they'd already submitted before the reset happened that day.

## Raw daily activity (append-only once locked)

```sql
daily_checkins (
  id            uuid primary key default gen_random_uuid(),
  participant_id uuid references participants(id),
  round_id      uuid references rounds(id),
  date          date not null,           -- Africa/Cairo calendar date
  diet          text,                    -- 'committed' | 'not_committed'
  sleep         text,                    -- 'yes' | 'no' | null on day 1 (N/A)
  quran         text,                    -- 'completed' | 'not_completed'
  study         text,                    -- 'done' | 'not_done'
  reels         text,                    -- 'yes' | 'no'
  locked_at     timestamptz,             -- set once the Cairo day passes 3:00 AM
  submitted_at  timestamptz not null default now(),
  unique (participant_id, round_id, date)
)

prayer_checkins (
  id            uuid primary key default gen_random_uuid(),
  checkin_id    uuid references daily_checkins(id),
  prayer_name   text not null,           -- fajr | dhuhr | asr | maghrib | isha
  status        text not null,           -- not_prayed | late | on_time
  location      text,                    -- home | congregation | null (null when not_prayed)
  unique (checkin_id, prayer_name)
)

weekly_exercise (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid references participants(id),
  round_id       uuid references rounds(id),
  week_start_date date not null,          -- always a Saturday, Africa/Cairo
  committed      boolean,
  unique (participant_id, round_id, week_start_date)
)
```

## Bad habits (streak-scored)

```sql
bad_habits (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  points_per_day numeric not null,
  active         boolean not null default true
)
```

### Seed data (resolved)

```sql
insert into bad_habits (name, points_per_day) values
  ('Smoking', 7),
  ('Vaping / Electronic Shisha', 7),
  ('Pornography / Masturbation', 8),
  ('Gossip', 4),
  ('Swearing', 4),
  ('Lying', 5);
```

`Pornography / Masturbation` is one combined habit, not two. There's no overall cap on bad-habit points — a participant working on all six simultaneously accumulates all six streaks' points with no ceiling. Bad-habit points are entirely separate from, and additive to, the 100-point daily base. `name` here is the internal/developer-facing label — the Arabic label shown in the UI is a display concern, not a schema one (could be a second column, e.g. `name_ar`, or handled entirely in the frontend's string table — implementation detail, not a spec-level decision).

```sql
participant_bad_habits (
  participant_id  uuid references participants(id),
  bad_habit_id    uuid references bad_habits(id),
  selected_at     timestamptz not null default now(),
  active          boolean not null default true,
  primary key (participant_id, bad_habit_id)
)

bad_habit_checkins (
  id                       uuid primary key default gen_random_uuid(),
  participant_bad_habit_id uuid references participant_bad_habits(participant_id, bad_habit_id),
  round_id                 uuid references rounds(id),
  date                     date not null,
  avoided                  boolean not null,
  unique (participant_bad_habit_id, round_id, date)
)
```

`bad_habit_checkins` is the ledger described in `specs/03-scoring-rules.md` — streak state is *computed* from this table, never stored as a mutable counter on it.

## Configurable scoring

```sql
scoring_config (
  round_id      uuid references rounds(id),
  activity_key  text not null,     -- 'diet' | 'sleep' | 'quran' | 'study' | 'reels' | 'exercise_week'
                                    -- | 'prayer_<status>_<location>' e.g. 'prayer_on_time_congregation'
  points        numeric not null,
  primary key (round_id, activity_key)
)
```

Scoped per round so an Admin changing point values mid-round doesn't retroactively alter last round's already-settled history. Seed this table from the resolved values in `specs/03-scoring-rules.md` when a round is created.

## Manual point adjustments (new — audit trail for Admin corrections)

```sql
score_adjustments (
  id             uuid primary key default gen_random_uuid(),
  participant_id uuid references participants(id),
  round_id       uuid references rounds(id),
  amount         numeric not null,          -- positive or negative
  reason         text not null,
  created_by     uuid references participants(id),  -- the admin who made the change
  created_at     timestamptz not null default now()
)
```

Whenever the Admin manually adds or removes points, it's an insert here — never a direct edit of `daily_scores` or a raw check-in row. This keeps every point on the leaderboard traceable to either a check-in or an explicit, reasoned, timestamped adjustment.

## Computed / cache layer

```sql
daily_scores (
  participant_id  uuid references participants(id),
  round_id        uuid references rounds(id),
  date            date not null,
  breakdown       jsonb not null,   -- { "prayer": 40, "diet": 15, ..., "bad_habits_confirmed": 8, "bad_habits_provisional": 4 }
                                     -- does NOT include weekly exercise or manual adjustments — those are aggregated
                                     -- separately in round_totals below
  confirmed_total numeric not null, -- sum excluding unconfirmed bad-habit provisional points
  displayed_total numeric not null, -- confirmed_total + current bad-habit provisional points
  primary key (participant_id, round_id, date)
)
```

This table should be fully rebuildable at any time by replaying `daily_checkins` + `prayer_checkins` + `bad_habit_checkins` against the `scoring_config` for that round. If it ever disagrees with what the raw tables imply, the raw tables win.

```sql
create view round_totals as
with score_totals as (
  select participant_id, round_id, sum(displayed_total) as amount
  from daily_scores
  group by participant_id, round_id
),
exercise_totals as (
  select participant_id, round_id,
         sum(case when committed then 20 else 0 end) as amount
         -- pull the 20 from scoring_config in the real implementation, not hardcoded
  from weekly_exercise
  group by participant_id, round_id
),
adjustment_totals as (
  select participant_id, round_id, sum(amount) as amount
  from score_adjustments
  group by participant_id, round_id
)
select
  pr.participant_id,
  pr.round_id,
  coalesce(s.amount, 0) + coalesce(e.amount, 0) + coalesce(a.amount, 0) as total
from participant_rounds pr
left join score_totals s on s.participant_id = pr.participant_id and s.round_id = pr.round_id
left join exercise_totals e on e.participant_id = pr.participant_id and e.round_id = pr.round_id
left join adjustment_totals a on a.participant_id = pr.participant_id and a.round_id = pr.round_id;
```

`round_totals` is what the public leaderboard reads from — it's the only place "other participants' totals and rankings" get exposed, and it deliberately excludes the per-activity `breakdown`, which stays private to the owner and the Admin.

## RLS — finalized permission model

### Participants

| Table | Can | Cannot |
|---|---|---|
| `daily_checkins` / `prayer_checkins` / `bad_habit_checkins` / `weekly_exercise` | `SELECT` own rows, any date, any round. `INSERT`/`UPDATE` own row only for `date = current_cairo_date()`, before the 3:00 AM Cairo deadline, only within the active round, only while `status = 'active'` | `SELECT` other participants' rows. Any write for a past or future date. Any write once disabled. Any write before `rounds.started_at`. `DELETE`, ever. |
| `daily_scores` | `SELECT` own rows, any round | `SELECT` other participants' rows — the breakdown is private |
| `round_totals` (view) | `SELECT` all rows — this is the public leaderboard | — |
| `bad_habits` | `SELECT` all (the full list is visible to everyone, selected or not) | `INSERT`/`UPDATE`/`DELETE` |
| `participant_bad_habits` | `SELECT`/`INSERT`/`UPDATE` own selections | Others' selections |
| `scoring_config`, `rounds` | `SELECT` (read-only — needed to show point values/round status in the UI) | `INSERT`/`UPDATE`/`DELETE` |
| `score_adjustments` | `SELECT` own rows (so a participant can see why their total changed) | `INSERT`/`UPDATE`/`DELETE`; `SELECT` on others' adjustments |
| `participants` | `SELECT` own full row | `INSERT`/`UPDATE` any row, including their own `role`/`status` |

### Admin
Full `SELECT`/`INSERT`/`UPDATE`/`DELETE` on every table above, including editing or backfilling another participant's past check-ins, resetting rounds, and managing bad habits/scoring config. The one procedural rule: point corrections go through `score_adjustments`, never a silent overwrite of `daily_scores` or a raw check-in row.

### Enforced server-side, never trusted from the client
- Authoritative date/time is always Postgres `now()`/`current_cairo_date()` — never a client-sent value.
- The 3:00 AM Africa/Cairo deadline and the round's `started_at` gate are both evaluated server-side.
- Point values are always computed server-side from `scoring_config` and the streak replay — the client only ever sends raw choices, never a point value.
- RLS is the actual enforcement layer. A participant calling the Supabase API directly (bypassing the frontend entirely) must be stopped by the same rules the UI enforces — nothing here is enforced only by the UI hiding a button.

RLS will be written as `CREATE POLICY` statements and tested against seed data once this schema is applied to Supabase.
