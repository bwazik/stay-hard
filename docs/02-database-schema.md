# 02 — Database Schema (scoring v2)

Design principle: **raw data and computed data are separate tables.** Nothing here relies on a single mutable `total_points` field as the source of truth.

v2 changes vs v1: prayer rows carry self-reported `prayed_at` + a server-side official-window snapshot; `daily_checkins` gains graded quantity columns (pages/minutes) and bonus columns; bad habits gain a per-habit violation catalog + hit junction; `scoring_config` seed is rewritten with ~25 keys. Old rounds are disposable for this redesign.

## Identity & rounds

Unchanged: `participants`, `rounds`, `participant_rounds` (late-join via membership row; reset makes the reset day Day 1 of the new round; unique `(participant_id, round_id, date)` allows one row per round per calendar date).

## Prayer-times cache (new — scoring source for official windows)

```sql
prayer_times_cache (
  date          date primary key,      -- Africa/Cairo calendar date
  fajr          timestamptz not null,
  sunrise       timestamptz not null,
  dhuhr         timestamptz not null,
  asr           timestamptz not null,
  maghrib       timestamptz not null,
  isha          timestamptz not null,
  source        text not null default 'aladhan',
  fetched_at    timestamptz not null default now()
)
```

Refreshed by daily Vercel Cron (Aladhan `timingsByCity`, Cairo/EG/method 5, rolling 7 days) + lazy single-day backfill. RLS: select-all authenticated; write admin/service-role only. Window ends are derived by chaining (Fajr→Sunrise→Dhuhr→Asr→Maghrib→Isha→12:00 AM Cairo clock) — see `docs/05-timezone-and-deadlines.md`.

## Raw daily activity (append-only once locked)

```sql
daily_checkins (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid references participants(id),
  round_id        uuid references rounds(id),
  date            date not null,           -- Africa/Cairo logical date
  diet            text,                    -- 'committed' | 'not_committed'
  sleep           text,                    -- 'yes' | 'no' | null on day 1 (N/A)
  quran           text,                    -- 'completed' | 'not_completed' (commit gate)
  quran_pages     int,                     -- null unless quran = 'completed'
  study           text,                    -- 'done' | 'not_done' (commit gate)
  study_minutes   int,                     -- null unless study = 'done'
  reels           text,                    -- 'yes' | 'no' (kept for compat)
  reels_minutes   int,                     -- actual minutes watched
  qiyam_ayat      int,                     -- 0–200 verses, null = skipped
  adhkar          text,                    -- 'morning' | 'evening' | 'both', null = none
  duha            boolean,                 -- null = skipped
  sunnah_fajr_before_2    boolean,         -- 12 Rawatib columns, null = skipped
  sunnah_dhuhr_before_4   boolean,         -- (stored per unit; Dhuhr-before counts ×4
  sunnah_dhuhr_after_2    boolean,         --  in scoring, see 03-scoring-rules.md)
  sunnah_maghrib_after_2  boolean,
  sunnah_isha_after_2     boolean,
  locked_at       timestamptz,
  submitted_at    timestamptz not null default now(),
  unique (participant_id, round_id, date)
)
```

Five boolean columns cover the 12 Rawatib rakats in their natural prayer groups,
weighted by rakat count — Fajr-before ×2, Dhuhr-before ×4, Dhuhr-after ×2,
Maghrib-after ×2, Isha-after ×2 — at `sunnah_each` (+2) per rakat-unit, 24 max.
One toggle per group in the UI; each toggle credits its full rakat count.
Column-per-group keeps the write path on the daily row (same RLS, no extra tables).

```sql
prayer_checkins (
  id              uuid primary key default gen_random_uuid(),
  checkin_id      uuid references daily_checkins(id),
  prayer_name     text not null,           -- fajr | dhuhr | asr | maghrib | isha
  prayed_at       time,                    -- self-reported HH:MM, null = not prayed
  location        text,                    -- home | congregation (null when not prayed)
  official_start  timestamptz,             -- server snapshot from cache at write
  official_end    timestamptz,             -- server snapshot from cache at write
  khutbah         boolean,                 -- Friday dhuhr + congregation only
  unique (checkin_id, prayer_name)
)
```

"No row" and "row with `prayed_at` null" both mean not prayed (0 pts). A trigger fills `official_start/end` from `prayer_times_cache` on write — the snapshot is what the engine scores from, so cache refreshes never rewrite history. Friday: `prayer_name = 'dhuhr'` on a Cairo Friday is rendered as صلاة الجمعة; mosque = `location = 'congregation'` (no time required, khutbah asked); home requires `prayed_at` scored against the Friday window.

```sql
weekly_exercise (
  id              uuid primary key default gen_random_uuid(),
  participant_id  uuid references participants(id),
  round_id        uuid references rounds(id),
  week_start_date date not null,           -- always a Saturday, Africa/Cairo
  committed       boolean,
  unique (participant_id, round_id, week_start_date)
)
```

Friday-only submission (USER OVERRIDE, unchanged).

## Bad habits (streak-scored) + violation catalog (new)

```sql
bad_habits (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  points_per_day  numeric not null,        -- v2: 3–5 by difficulty
  active          boolean not null default true
)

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

bad_habit_violations (                         -- per-habit catalog, admin-managed
  id              uuid primary key default gen_random_uuid(),
  bad_habit_id    uuid references bad_habits(id),
  phrase          text not null,               -- the actual word/act shown to users
  breaks_streak   boolean not null default true,
  active          boolean not null default true
)

bad_habit_violation_hits (                     -- what the participant picked
  checkin_id      uuid references bad_habit_checkins(id),
  violation_id    uuid references bad_habit_violations(id),
  primary key (checkin_id, violation_id)
)
```

Flow: تجنبت → `avoided = true`, no hits. كسكست → `avoided = false` + selected violation rows. Replay: a slip day with any `breaks_streak` violation earns 0 and discards open provisional points; mild hits (`breaks_streak = false` exclusively) earn half points rounded up (`ceil(points_per_day / 2.0)`) and advance the 4-day streak run towards confirmation. Confirmed points are never touched. Generic across habits (swearing first; reusable).

v2 values: الأفلام أو المسلسلات 3 · الغيبة/الشتايم/الكذب/الأغاني 4 · التدخين أو الشيشة/الڤيب/الإباحية/غض البصر 5. Uncapped, additive, outside the 100. No global cap; more than 5 habits trackable.

## Configurable scoring

```sql
scoring_config (
  round_id      uuid references rounds(id),
  activity_key  text not null,
  points        numeric not null,
  primary key (round_id, activity_key)
)
```

v2 keys (band cutoffs live in the engine; points live here): `diet`, `sleep`,
`prayer_early`, `prayer_middle`, `prayer_late`, `prayer_congregation_bonus`,
`prayer_after_window`, `friday_max`, `khutbah_portion`,
`quran_1_2`, `quran_3_4`, `quran_5_plus`,
`study_1_14`, `study_15_39`, `study_40_89`, `study_90_plus`,
`reels_0`, `reels_1_14`, `reels_15_44` (45+ = 0, no key),
`exercise_week`, `qiyam_per_2`, `adhkar_morning`, `adhkar_evening`,
`sunnah_each`, `duha`. Scoped per round; seeded by `seed_round_scoring_config()` v2 on round creation.

## Manual point adjustments (unchanged)

`score_adjustments` as before — inserts only, never overwrites.

## Computed / cache layer

```sql
daily_scores (
  participant_id  uuid references participants(id),
  round_id        uuid references rounds(id),
  date            date not null,
  breakdown       jsonb not null,   -- { prayer, diet, sleep, quran, study, reels,
                                    --   bad_habits_confirmed, bad_habits_provisional,
                                    --   bonus_qiyam, bonus_adhkar, bonus_sunnah, bonus_duha }
                                    -- exercise + adjustments aggregated in round_totals
  confirmed_total numeric not null, -- base + confirmed habits + bonus (no provisional concept)
  displayed_total numeric not null, -- confirmed_total + provisional habits
  primary key (participant_id, round_id, date)
)
```

Fully rebuildable by replaying `daily_checkins` + `prayer_checkins` (+ snapshots) + habit ledger + violation hits against `scoring_config`. Raw tables win on disagreement.

`round_totals` view: unchanged shape (`participant_id, round_id, total` = daily displayed sum + exercise + adjustments). Bonus flows through `displayed_total`, so the view needs no bonus leg. (Fix included: exercise points read from `scoring_config` instead of hardcoded 20.)

## RLS — deltas vs v1 model

- New columns inherit their table's policies (own rows, today-only, pre-3AM, active round, active status; no DELETE).
- `prayer_times_cache`: select-all authenticated; write admin/service-role only.
- `bad_habit_violations`: select-all authenticated; write admin only.
- `bad_habit_violation_hits`: select/insert/update own rows under the same date/round/status gates as the parent check-in; no DELETE.
- Everything else per the v1 model (own breakdowns private, `round_totals` public, `score_adjustments` own-only reads).
