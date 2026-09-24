import "server-only";

// Server-side push fan-out (FCM HTTP v1 via firebase-admin, same Gymz
// Firebase project). Best-effort by contract: inbox rows are always stored
// first by the caller; push only mirrors them. Any failure here — missing
// credential, expired tokens, network — is swallowed so scoring writes and
// cron runs never break because of notifications.
//
// Required env (server-only, NEVER NEXT_PUBLIC_):
//   FCM_SERVICE_ACCOUNT_JSON — the service-account JSON of the reused Gymz
//   Firebase project (from its storage/app/firebase-credentials.json).
// Unset → inbox-only mode, push silently skipped.

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import {
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";

export interface PushItem {
  participantId: string;
  title: string;
  body: string;
  actionUrl: string;
}

function serviceAccount(): {
  project_id: string;
  client_email: string;
  private_key: string;
} | { error: string } {
  const raw = process.env.FCM_SERVICE_ACCOUNT_JSON;
  if (!raw) return { error: "env-absent" };
  // Candidates: verbatim value, trimmed value, base64-decoded value (the
  // CLI transport has twice mangled raw JSON — base64 is bulletproof).
  const candidates = [raw];
  const trimmed = raw.trim();
  if (trimmed !== raw) candidates.push(trimmed);
  try {
    const decoded = Buffer.from(trimmed, "base64").toString("utf8");
    if (decoded.includes("private_key")) candidates.push(decoded);
  } catch {
    // Not base64 — ignore.
  }
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate) as Record<string, unknown>;
      if (
        typeof parsed.project_id === "string" &&
        typeof parsed.client_email === "string" &&
        typeof parsed.private_key === "string"
      ) {
        return {
          project_id: parsed.project_id,
          client_email: parsed.client_email,
          private_key: parsed.private_key,
        };
      }
    } catch {
      // Try the next candidate.
    }
  }
  return { error: `unparsable len=${raw.trim().length} head=${raw.trim().slice(0, 12)}` };
}

export async function deliverPush(items: PushItem[]): Promise<void> {
  if (items.length === 0) return;
  const sa = serviceAccount();
  if ("error" in sa) {
    console.error(
      `[push] skipped: ${sa.error} deploy=${process.env.VERCEL_URL ?? "local"}`,
    );
    return;
  }
  try {
    if (getApps().length === 0) {
      initializeApp({
        credential: cert(sa as ServiceAccount),
        projectId: sa.project_id,
      });
    }
    const db = getSupabaseAdmin();
    const ids = [...new Set(items.map((i) => i.participantId))];
    const { data: tokenRows } = await db
      .from("fcm_tokens")
      .select("token, participant_id")
      .in("participant_id", ids);
    const byParticipant = new Map<string, string[]>();
    for (const r of ((tokenRows as {
      token: string;
      participant_id: string;
    }[] | null) ?? [])) {
      const list = byParticipant.get(r.participant_id) ?? [];
      list.push(r.token);
      byParticipant.set(r.participant_id, list);
    }
    for (const item of items) {
      const tokens = byParticipant.get(item.participantId) ?? [];
      if (tokens.length === 0) continue;
      const res = await getMessaging().sendEachForMulticast({
        tokens,
        notification: { title: item.title, body: item.body },
        data: { url: item.actionUrl },
      });
      console.log(
        `[push] to ${item.participantId.slice(0, 8)}: ${res.successCount} ok, ${res.failureCount} failed`,
      );
      const dead: string[] = [];
      res.responses.forEach((r, idx) => {
        const code = (r.error as { code?: string } | undefined)?.code;
        if (
          !r.success &&
          (code === "messaging/registration-token-not-registered" ||
            code === "messaging/invalid-registration-token")
        ) {
          const t = tokens[idx];
          if (t) dead.push(t);
        }
      });
      if (dead.length > 0) {
        await db.from("fcm_tokens").delete().in("token", dead);
      }
    }
  } catch (e) {
    // Inbox rows already stored — never fail the caller over push.
    console.error(
      "[push] failed:",
      e instanceof Error ? e.message.slice(0, 200) : "unknown",
    );
  }
}
