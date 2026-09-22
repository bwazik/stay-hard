# 00 — Overview

## What this is
A group of friends starts a personal-development challenge on an agreed date. Each person self-reports daily/weekly activity; the app scores it and shows a leaderboard. There is no verification layer — the entire system runs on trust between participants.

## Language
The application is Arabic-only — one language throughout, right-to-left, with no language switcher and no multilingual support. All UI text, labels, buttons, messages, and navigation are Arabic. This spec describes activities and logic using English terms for developer clarity, but that's a documentation choice, not a UI one. The one exception is the login `username`, which is Latin/numeric by design — see `specs/04-auth.md`.

## Tracked activities
- Prayers (5 daily, actual prayed-at time vs official window thirds + location; Friday Jumuah special case with khutbah)
- Sleep (binary: "did I fix my sleep today")
- Diet (binary: committed / not committed)
- Exercise (weekly, Saturday–Friday, Friday-only submission)
- Quran (pages-per-day tiers)
- Study / useful activity (gated time tiers: commit first, then duration)
- Personal bad habits (Admin-defined list, participant opts in per-habit, streak-scored; per-habit violation catalog — participant picks the actual word/act on a slip day)
- Reels avoidance (minutes-per-day tiers, no streak mechanic)
- Religious bonus, outside the 100 (Duha, Qiyam al-Layl by verses (ayat) count, morning/evening Adhkar, 12 Rawatib Sunnahs — per-item caps, no global cap)

## Roles
- **Participant:** logs in, submits/edits *today's* check-in only, views own history and the leaderboard.
- **Admin:** everything a participant can do, plus manage participants, bad habits, scoring config, and round resets. The Admin is also a participant and appears on the leaderboard.

## Rounds
The challenge has no end date — it runs until the Admin resets it. A reset starts a new round (fresh scores, fresh streaks) without touching any historical data. Old rounds stay fully viewable in history forever.

## Late joiners
Someone joining after the round has started begins from the current day with 0 points — no backfill, no handicap adjustment.

## Explicitly out of scope (v1)
Verification/photo proof, GPS, automatic detection of whether the user prayed or slept, health/wearable integrations, push notifications, social feed, chat, public registration, payments, negative scoring. Note: the prayer-times API used for *official* prayer times is not verification — the participant's actual prayed-at time is still self-reported on trust. Keeping this list visible matters — the temptation to add "just one verification feature" will come up, and it undermines the honor-system premise this app is built on.
