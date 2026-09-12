// Shared auth rules (docs/04-auth.md).
// Pure functions/constants only — safe to import from anywhere, and directly
// unit-testable. PIN rule (exactly 6 ASCII digits) and admin-only creation were
// confirmed as implementation decisions; see docs/06-open-decisions.md.

/** Login handle: Latin letters, numbers, underscore — mirrors the DB check. */
export const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;

/** PIN: exactly 6 ASCII digits — the login UI uses fixed OTP digit boxes
 * (digits=6, per Fadebook's verification step), so variable-length PINs are
 * no longer enterable. Still satisfies Supabase Auth's default 6-character
 * password minimum. */
export const MIN_PIN_LENGTH = 6;
export const PIN_REGEX = /^[0-9]{6}$/;

/** Synthetic-email domain from docs/04-auth.md. IMPLEMENTATION DETAIL ONLY:
 *  never display it, never ask the user for it. */
export const SYNTHETIC_EMAIL_DOMAIN = "internal.challenge-tracker";

/**
 * participants.pin_hash is vestigial under Option A (Supabase Auth holds the
 * real hash — see docs/04-auth.md), but the column is NOT NULL, so inserts
 * use this sentinel. NOTHING may ever verify a PIN against this value;
 * verification happens only via supabase.auth.signInWithPassword.
 */
export const PIN_HASH_MANAGED_SENTINEL = "supabase-auth-managed";

export function isValidUsername(username: string): boolean {
  return USERNAME_REGEX.test(username);
}

export function isValidPin(pin: string): boolean {
  return PIN_REGEX.test(pin);
}

/**
 * Derives the internal Supabase Auth email for a username. Email local-parts
 * are case-insensitive, so the username is lowercased here to prevent two
 * usernames differing only by case from colliding. The participants.username
 * value itself is stored exactly as typed.
 */
export function syntheticEmailFor(username: string): string {
  return `${username.toLowerCase()}@${SYNTHETIC_EMAIL_DOMAIN}`;
}
