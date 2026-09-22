# 03 — Scoring Rules (scoring v2, LOCKED)

## General principle
No negative points from normal activity. Successful → points. Unsuccessful → 0. Points are only ever reduced via the bad-habit streak mechanic (forgoing unconfirmed points) or an explicit Admin adjustment (`score_adjustments`, which can be negative) — never as an arbitrary negative score. Daily totals never go negative.

## Daily base score — exactly 100 points

| Activity              | Max Points | Shape |
|-----------------------|-----------:|-------|
| Prayer                |         40 | 5 × 8: window thirds + congregation bonus |
| Diet                  |         10 | binary: committed 10 / not 0 |
| Sleep                 |         10 | binary: yes 10 / no 0 (Day 1 N/A) |
| Quran                 |         10 | pages tiers |
| Study / useful activity |       12 | gated time tiers |
| Reels                 |          8 | minutes bands |
| **Daily Base Total**  |    **100** | 40+10+10+10+12+8 |

Bonus activities and bad habits are **not** part of this 100 — scored and displayed separately (bonus adds to confirmed; habits have their own ledger).

| Activity | Input | Points |
|---|---|---|
| Diet | committed / not committed | 10 / 0 |
| Sleep | yes / no | 10 / 0. Day 1 of a round excluded (NULL) |
| Quran | pages read (only if completed) | 0→0 · 1–2→4 · 3–4→7 · 5+→10 |
| Study/useful | two-step: not committed → 0, stop; committed → duration | 1–14 min→2 · 15–39→5 · 40–89→8 · 90+→12 (0 min can never earn: the gate prevents it) |
| Reels | minutes watched | 0→8 · 1–14→6 · 15–44→3 · 45+→0. Not a bad habit — no streak |

## Prayer scoring (max 8 per prayer, 40/day)

Each prayer has an official window (API start → chained end; Isha → 12:00 AM Cairo clock — see `docs/05-timezone-and-deadlines.md`). The window divides into relative thirds from that day's actual start/end timestamps (snapshotted per row).

| State | Home | Mosque |
|---|---|---|
| Early third | 6 | 8 |
| Middle third | 5 | 7 |
| Late third | 4 | 6 |
| After window (qada) | 2 | 4 |
| Not prayed | 0 | 0 |

Congregation is a flat +2 bonus on every prayed state, including after-window — timing is primary, location is an independent constant bonus. `scoring_config` keys: `prayer_early`, `prayer_middle`, `prayer_late`, `prayer_congregation_bonus`, `prayer_after_window` (missed = 0, no key).

### Friday (max 8 — the day stays at 100)

`dhuhr` on a Cairo Friday is صلاة الجمعة. Mosque: no time input — khutbah attended → `friday_max` (8); prayed only → `friday_max − khutbah_portion` (6). Home: `prayed_at` required, scored on normal thirds against the Friday window, no congregation bonus.

## Religious bonus (outside the 100 — LOCKED values, no global cap)

| Activity | Points | Max/day |
|---|---|---|
| Qiyam al-Layl, by verses (1–10→3, +3 per 10 verses, 91+→30) | tiers: 1-10→3 ... 91+→30 | 30 |
| Morning Adhkar | +4 | 4 |
| Evening Adhkar | +4 | 4 (both = 8) |
| Each Rawatib rakat-unit: Fajr-before ×2, Dhuhr-before ×4, Dhuhr-after ×2, Maghrib-after ×2, Isha-after ×2 | +2 (`sunnah_each`) | 24 |
| Duha (binary) | +4 | 4 |
| **Ceiling** | | **66** |

Bonus has no provisional concept: it adds straight to confirmed. Per-item natural caps only (a sunnah happens once, qiyam capped at 30 pts for 91+ ayat).

## Bad habits (outside the 100, uncapped)

| Habit | Pts/day |
|---|---|
| الأفلام أو المسلسلات | 3 |
| الغيبة / الشتايم / الكذب / الأغاني | 4 |
| التدخين أو الشيشة / الڤيب / الإباحية / غض البصر | 5 |

More than 5 habits trackable per participant; no global cap.

### Streak ledger & violation scoring

- **Points accrue daily while avoided:** Full adherence (`avoided = true`) awards the full daily habit points (`points_per_day`).
- **4-Day confirmation window:** Points earned during an active run are initially **provisional**. Completing 4 consecutive days (whether fully avoided or mild slip) permanently **confirms** the segment. After confirmation, each subsequent 4-day block confirms as a unit.
- **Slip days & violations (`avoided = false`):**
  - **Mild violations (`breaks_streak = false` exclusively):**
    - Awards **half points rounded up**: `ceil(points_per_day / 2.0)`.
    - **5 pts/day habit** (التدخين / الفيب / غض البصر / الإباحية) → **3 pts**
    - **4 pts/day habit** (الشتايم / الغيبة / الكذب / الأغاني) → **2 pts**
    - **3 pts/day habit** (الأفلام أو المسلسلات) → **2 pts**
    - **Streak run advances:** The mild slip day counts as an active day in the run towards the 4-day confirmation (`run = run + 1`).
  - **Breaking violations (`breaks_streak = true` on any hit, or no hit selected):**
    - Awards **0 points**.
    - **Resets the active run:** `run = 0`. Any unconfirmed provisional points from the current open segment are discarded.
    - Previously confirmed points are 100% protected and never touched.
- **Calendar gaps:** A missed check-in day breaks the run and discards open provisional points.
- **No negative points:** Ledger calculation never produces negative scores.
- **Provisional display:** Provisional points show live in the user dashboard and leaderboard, clearly distinguished from confirmed points. Replayed dynamically from the raw ledger + violation hits.

## Weekly exercise (unchanged)

+20 per completed week (`exercise_week`), Saturday→Friday Cairo, Friday-only submission, outside the 100.

## Total score formula

```
Sum of daily_scores.displayed_total   (100-pt base + habit ledger + bonus, per day)
+ Weekly exercise points              (+20 per completed week)
+ Admin score_adjustments             (positive or negative)
= Round total (uncapped)
```

## Scoring engine
PostgreSQL `recalculate_scores()` + triggers (no Edge Function for scoring). Band cutoffs and thirds math live in the engine migration; point values live in `scoring_config`. The prayer-times cache + per-row snapshots are replay inputs, never trusted from the client. Per-activity breakdown (`daily_scores.breakdown`) stays visible per date so disputes are self-serve.
