import "server-only";

// In-app notification reads (Fadebook parity: full-page list + bell badge).
// Every number here is a stored server result — no scoring, no formulas.
// Writes (inserts) are server-side only; participants mark their own rows
// read through app/(app)/notifications/actions.ts.

import { createClient } from "@/lib/supabase/server";

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string | null;
  action_url: string | null;
  read_at: string | null;
  created_at: string;
}

export async function getNotifications(
  participantId: string,
  limit = 50,
): Promise<AppNotification[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, type, title, body, action_url, read_at, created_at")
    .eq("participant_id", participantId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) {
    throw error;
  }
  return (data as AppNotification[] | null) ?? [];
}

export async function getUnreadNotificationCount(
  participantId: string,
): Promise<number> {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("participant_id", participantId)
    .is("read_at", null);
  if (error) {
    throw error;
  }
  return count ?? 0;
}
