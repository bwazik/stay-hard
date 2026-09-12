// Privileged Supabase client (Auth admin API + RLS bypass). SERVER ONLY.
//
// - Uses SUPABASE_SECRET_KEY (an sb_secret_* key): a server-only env var,
//   NEVER prefixed with NEXT_PUBLIC_, never imported by client code.
// - `import "server-only"` makes any accidental client-side import a build
//   error instead of a silent secret leak.
// - Lazy construction (getSupabaseAdmin) so `next build` / lint never needs
//   the key to exist; it throws only when actually invoked without the key.

import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cached: SupabaseClient | null = null;

export function getSupabaseAdmin(): SupabaseClient {
  if (cached) {
    return cached;
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL environment variable.");
  }
  if (!secret) {
    throw new Error(
      "Missing SUPABASE_SECRET_KEY environment variable. " +
        "Add the project's sb_secret_* key to .env.local (server-only, no NEXT_PUBLIC_ prefix).",
    );
  }
  cached = createClient(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return cached;
}
