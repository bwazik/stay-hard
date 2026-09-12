// Server-side session helpers: who is calling, and which participant row is
// theirs. The mapping participants.id = auth.uid() is the RLS assumption
// (migration 20260910170017); getUser() validates the JWT with Supabase Auth
// rather than trusting cookie contents.

import type { User } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";

export type ParticipantRole = "participant" | "admin";
export type ParticipantStatus = "active" | "disabled";

export interface SessionParticipant {
  id: string;
  username: string;
  name: string;
  role: ParticipantRole;
  status: ParticipantStatus;
  avatar_path: string | null;
}

export interface AuthSession {
  user: User;
  /** Null when the Auth user has no participant row (must not happen for
   *  logins created through createParticipant — treated as an error). */
  participant: SessionParticipant | null;
}

interface ParticipantRow {
  id: string;
  username: string;
  name: string;
  role: string;
  status: string;
  avatar_path: string | null;
}

/** Current session, or null when unauthenticated. Never throws for guests. */
export async function getAuthSession(): Promise<AuthSession | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }
  // RLS policy participants_select_own allows exactly this row.
  const { data } = await supabase
    .from("participants")
    .select("id, username, name, role, status, avatar_path")
    .eq("id", user.id)
    .maybeSingle();
  const row = data as ParticipantRow | null;
  return {
    user,
    participant: row
      ? {
          id: row.id,
          username: row.username,
          name: row.name,
          role: row.role as ParticipantRole,
          status: row.status as ParticipantStatus,
          avatar_path: row.avatar_path,
        }
      : null,
  };
}

/** True only for an authenticated, active admin (role column, never client-side). */
export async function isCurrentUserAdmin(): Promise<boolean> {
  const session = await getAuthSession();
  return (
    session?.participant?.role === "admin" &&
    session.participant.status === "active"
  );
}
