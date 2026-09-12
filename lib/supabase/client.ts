// Browser-side Supabase client (Client Components only). Publishable key;
// RLS still enforced per JWT — this adds no privilege. Used for direct
// admin avatar uploads to Storage (policies gate to admins).

import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    throw new Error("Missing Supabase environment variables.");
  }
  return createBrowserClient(url, key);
}
