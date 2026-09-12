# 00 — Overview

## What this is
A group of friends starts a personal-development challenge on an agreed date. Each person self-reports daily/weekly activity; the app scores it and shows a leaderboard. There is no verification layer — the entire system runs on trust between participants.

## Language
The application is Arabic-only — one language throughout, right-to-left, with no language switcher and no multilingual support. All UI text, labels, buttons, messages, and navigation are Arabic. This spec describes activities and logic using English terms for developer clarity, but that's a documentation choice, not a UI one. The one exception is the login `username`, which is Latin/numeric by design — see `specs/04-auth.md`.

## Tracked activities
- Prayers (5 daily, with status + location)
- Sleep (binary: "did I fix my sleep today")
- Diet (binary: committed / not committed)
- Exercise (weekly, Saturday–Friday)
- Quran (binary: completed / not)
- Study / productive activity (wording differs for students vs. non-students, same backend model)
- Personal bad habits (Admin-defined list, participant opts in per-habit, streak-scored)
- Reels avoidance (separate from bad habits — no streak mechanic)

## Roles
- **Participant:** logs in, submits/edits *today's* check-in only, views own history and the leaderboard.
- **Admin:** everything a participant can do, plus manage participants, bad habits, scoring config, and round resets. The Admin is also a participant and appears on the leaderboard.

## Rounds
The challenge has no end date — it runs until the Admin resets it. A reset starts a new round (fresh scores, fresh streaks) without touching any historical data. Old rounds stay fully viewable in history forever.

## Late joiners
Someone joining after the round has started begins from the current day with 0 points — no backfill, no handicap adjustment.

## Explicitly out of scope (v1)
Verification/photo proof, GPS, automatic prayer-time or sleep detection, health/wearable integrations, push notifications, social feed, chat, public registration, payments, negative scoring. Keeping this list visible matters — the temptation to add "just one verification feature" will come up, and it undermines the honor-system premise this app is built on.
