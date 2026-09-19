# 07 — Roadmap (scoring v2)

v1 is archived. Old rounds are disposable. Build order follows `docs/09-scoring-v2-plan.md`.

## Phase A — Data + engine

- [ ] Migrations 33–40 (`prayer_times_cache`, prayer rework + snapshot trigger, daily bonus/graded columns, violation catalog + hits, seed v2, engine v3, `round_totals` exercise fix, reset/fresh-reset updates)
- [ ] Prayer-times pipeline (Vercel Cron + lazy backfill)
- [ ] Engine fixture tests (thirds, after-window, Friday, Isha attribution, bands, bonus, mild/break violations, gaps) + RLS tests + truncate-and-rebuild equality

## Phase B — Participant scoring flow

- [ ] Challenge form rebuild (time inputs, Friday branch, gated study, pages/minutes, violation picker)
- [ ] Bad-habits page (تجنبت/كسكست → violations)

## Phase C — Bonus + visibility

- [ ] Bonus card (qiyam stepper, adhkar 4-state, sunnah grid, duha)
- [ ] Dashboard bonus row, history cards, breakdown display

## Phase D — Admin + help

- [ ] Scoring manager (new key groups), violation catalog CRUD, cache status/retry, editor + review extensions
- [ ] Help rewrite to v2 numbers

## Phase E — Launch

- [ ] Seed fresh round (v2 seed), hardening pass (no client-supplied points, no locked-day writes), archive old round
