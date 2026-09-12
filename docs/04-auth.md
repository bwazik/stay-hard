# 04 — Authentication (RESOLVED)

## The requirement
Username + PIN login, as far as users are concerned. The PIN must be hashed, never stored or transmitted as plaintext. A participant can be logged in on multiple devices simultaneously.

## Decision: Option A — synthetic email + Supabase Auth

Each participant gets an internally generated email (e.g. `username@internal.challenge-tracker`), and Supabase Auth's normal email+password flow runs underneath it, with the "password" being the PIN. Supabase handles session issuance, refresh, and multi-device sessions natively.

**The synthetic email is purely an implementation detail.** Users type only a username and a PIN — they never see, enter, or need to know about the underlying email. The signup/login UI should never expose an email field.

## Why this over the custom-Edge-Function alternative
Less code, and multi-device sessions come for free from Supabase Auth instead of having to be built manually. Revisit only if a concrete limitation of Supabase Auth's password flow shows up during implementation.

## Username vs. display name (resolved — the app is Arabic-only)

The application itself is fully Arabic — no language switcher, no multilingual support, every piece of UI text in Arabic. That's separate from what the `username` field is allowed to contain:

- **`username`** — Latin/numeric characters only (e.g. `abdullah123`). Used purely as the login handle and to build the synthetic email for Supabase Auth. Never shown as the person's identity anywhere in the UI.
- **`name`** — the display name, shown everywhere a participant's identity appears (leaderboard, history, admin panel). Can be, and normally will be, Arabic (e.g. `عبدالله محمد`).

No transliteration layer is needed — participants simply pick a Latin/numeric username at signup, the same way they'd pick an email-style handle, while everything they read and see in the app is Arabic.

```
Username:      abdullah123
PIN:           ****
Display name:  عبدالله محمد
```

Enforce the Latin/numeric constraint on `username` with a simple check constraint or validation regex (e.g. `^[a-zA-Z0-9_]+$`) at signup.

## Regardless of implementation detail
- Hash PINs with bcrypt or argon2 — never anything reversible, never plaintext, never logged. (In practice, Supabase Auth handles this hashing itself when the PIN is passed as the "password.")
- `participants.role` (`'participant'` | `'admin'`) is just a column — check it in RLS policies via a helper function reading the authenticated user's row, not via a separate roles table.
- Disabled participants (`status = 'disabled'`) must be rejected at login, not just hidden from the leaderboard — check `status` before completing the sign-in flow, not only in RLS afterward.
- Enforce a minimum PIN length/format at signup, since it's standing in for a password field.
- Enforce the Latin/numeric-only constraint on `username` at signup (see above).
