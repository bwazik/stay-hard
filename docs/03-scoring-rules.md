# 03 — Scoring Rules

## General principle
No negative points from normal activity. Successful → points. Unsuccessful → 0. Points are only ever removed via the bad-habit streak clawback (removing previously-provisional points) or an explicit Admin adjustment (`score_adjustments`, which can be negative) — never as an arbitrary negative score for failing something.

## Daily base score — 100 points

| Activity              | Max Points |
|-----------------------|-----------:|
| Prayer                |         40 |
| Diet                  |         15 |
| Sleep                 |         10 |
| Quran                 |         10 |
| Study / Productivity  |         15 |
| Reels                 |         10 |
| **Daily Base Total**  |    **100** |

Bad habits and exercise are **not** part of this 100-point base — they're scored and displayed separately.

| Activity | Options | Notes |
|---|---|---|
| Diet | committed / not committed | 15 pts if committed |
| Sleep | yes / no | 10 pts if yes. Day 1 of a round is excluded (no prior day to evaluate against) |
| Quran | completed / not completed | 10 pts if completed |
| Study/productive | done / not done | 15 pts if done. UI wording differs by whether the participant is a student; backend treats it identically |
| Reels | yes / no | 10 pts if avoided. Not a bad habit — no streak mechanic |

## Prayer scoring

Five prayers/day, each worth a maximum of 8 points — 40 points/day total.

| Status         | Home | Congregation |
|----------------|-----:|--------------:|
| Did not pray   |    0 |           N/A |
| Prayed late    |    4 |             6 |
| Prayed on time |    6 |             8 |

`location` is `null` when `status = 'not_prayed'`. `scoring_config` keys these as `prayer_on_time_congregation`, `prayer_late_home`, etc.

## Weekly exercise

```
Completed weekly commitment    → +20 points
Did not complete                → +0 points
```

No scaling by number of workouts. Tracked Saturday → Friday, Africa/Cairo. Outside the 100-point daily base.

## Bad habits — resolved list and values

Bad habits are entirely separate from, and additive to, the 100-point daily base — there's **no overall cap**. A participant can work on all six simultaneously and accumulate all six streaks' points independently.

| Bad Habit                   | Points/day |
|------------------------------|----------:|
| Smoking                      |        +7 |
| Vaping / Electronic Shisha    |        +7 |
| Pornography / Masturbation    |        +8 |
| Gossip                        |        +4 |
| Swearing                      |        +4 |
| Lying                         |        +5 |

`Pornography / Masturbation` is one combined habit, not two separate ones. All six are globally visible to every participant regardless of whether they've opted in; each participant chooses which ones to track for themselves, and each selected habit is scored on its own independent streak.

### The streak ledger

Design it as an append-only ledger you replay, not a counter you increment.

**Rules:**
- Points accrue daily as long as the habit is avoided (`avoided = true`).
- The first 4 consecutive successful days are **provisional**.
- On the 4th consecutive success, those 4 days' points become **confirmed** permanently.
- After confirmation, each further successful day is confirmed immediately.
- A failure **before** the first 4-day milestone wipes all provisional points for that streak back to zero; the streak restarts.
- A failure **after** a confirmed milestone only removes points earned *since the last confirmed milestone* — everything already confirmed stays confirmed. A fresh 4-day provisional streak then begins.

**Provisional points are shown live** on the leaderboard, clearly labeled separately from confirmed, and count toward the participant's displayed total:

```
Ahmed
Confirmed:   120 pts
Provisional:   6 pts
Total:       126 pts
```

### Worked examples

Failure before first milestone (Lying, +5/day):
```
Day 1 ✅ +5 provisional
Day 2 ✅ +5 provisional
Day 3 ❌ → provisional wiped, streak resets to 0
```

Failure after a confirmed milestone (Pornography / Masturbation, +8/day):
```
Day 1–4 ✅✅✅✅ → confirmed = 32
Day 5 ✅ +8 (provisional, new streak)
Day 6 ✅ +8 (provisional, new streak)
Day 7 ❌ → remove Day 5 + Day 6 (16 points) from displayed total, confirmed total stays 32
```

### Implementation approach
Compute this by reading `bad_habit_checkins` in date order for a given `(participant_bad_habit_id, round_id)` and replaying:

1. Walk chronologically, tracking `streak_length` and `confirmed_points`.
2. On `avoided = true`: increment `streak_length`; when it crosses a multiple of 4 for the current uninterrupted run since the last confirmation, fold the last 4 days' points into `confirmed_points`.
3. On `avoided = false`: if the current run since the last confirmation hasn't reached a 4-day milestone yet, discard those unconfirmed days entirely. If it has, `confirmed_points` is untouched — only the days since the last milestone are discarded. Reset `streak_length` to 0 and start a new run.
4. `confirmed_points` plus any in-progress provisional points from the current unconfirmed run together make up the habit's contribution to `displayed_total` at any point in time.

Never "trust the last stored counter" — that's exactly the kind of state that drifts silently. Recompute from the ledger.

## Total score formula (uncapped)

For a given round, a participant's leaderboard total (`round_totals.total`, see `specs/02-database-schema.md`) is:

```
  Sum of daily_scores.displayed_total   (100-pt daily base + that day's bad-habit ledger contribution, per day)
+ Weekly exercise points earned          (+20 per completed week)
+ Admin score_adjustments                (can be positive or negative)
= Round total
```

There's no ceiling — the 100-point figure is a per-day base, not a cap on what's achievable overall.

## Scoring engine
Handled entirely by PostgreSQL functions/triggers — no Edge Function needed for scoring. The frontend submits only raw choices (`diet = true`, `quran = true`, etc.); the database determines points from raw check-in data, the current round, `scoring_config`, the prayer matrix, and bad-habit streak state. An Edge Function can be introduced later if a genuine need appears, but nothing in v1 requires it.

## Score breakdown
Every participant should be able to see, for any date, the per-activity point contributions that summed to their daily total (`daily_scores.breakdown` jsonb) — this is what makes disputes ("why did I only get X points today") self-serve rather than a support request to the Admin.
