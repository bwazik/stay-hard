"use server";

// Admin broadcast: one manual message to every active member of the active
// round (inbox + push). This is also the notification system test tool —
// send a broadcast and check the bell + push on a device. Each broadcast is
// an explicit admin intent, so no cooldown applies (event_key carries a
// timestamp to keep rows distinguishable).

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { isCurrentUserAdmin } from "@/lib/auth/session";
import { deliverPush } from "@/lib/push-send";

export interface BroadcastActionResult {
  ok: boolean;
  error?: string;
  count?: number;
}

const UNAUTHORIZED = "غير مصرّح لك بتنفيذ هذا الإجراء.";
const NO_ROUND = "لا توجد جولة نشطة حالياً.";
const INVALID_TITLE = "اكتب عنواناً (حتى ٨٠ حرفاً).";
const INVALID_BODY = "اكتب نص الرسالة (حتى ٥٠٠ حرف).";
const SAVE_FAILED = "تعذر إرسال الرسالة، حاول مرة أخرى.";

export async function sendBroadcast(input: {
  title: string;
  body: string;
}): Promise<BroadcastActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  const title = input.title.trim();
  const body = input.body.trim();
  if (title.length === 0 || title.length > 80) {
    return { ok: false, error: INVALID_TITLE };
  }
  if (body.length === 0 || body.length > 500) {
    return { ok: false, error: INVALID_BODY };
  }
  const supabase = await createClient();
  const { data: round } = await supabase
    .from("rounds")
    .select("id, started_at")
    .eq("is_active", true)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const active = round as { id: string; started_at: string } | null;
  if (!active || new Date(active.started_at).getTime() > Date.now()) {
    return { ok: false, error: NO_ROUND };
  }
  const { data: memberRows } = await supabase
    .from("participant_rounds")
    .select("participant_id, participants!inner(status)")
    .eq("round_id", active.id);
  const ids = (
    (memberRows as
      | { participant_id: string; participants: { status: string } }[]
      | null) ?? []
  )
    .filter((m) => m.participants.status === "active")
    .map((m) => m.participant_id);
  if (ids.length === 0) {
    return { ok: false, error: NO_ROUND };
  }
  const stamp = new Date().toISOString();
  const { error } = await supabase.from("notifications").insert(
    ids.map((id) => ({
      participant_id: id,
      round_id: active.id,
      type: "admin",
      event_key: `broadcast:${stamp}`,
      title,
      body,
      action_url: "/home",
    })),
  );
  if (error) {
    return { ok: false, error: SAVE_FAILED };
  }
  await deliverPush(
    ids.map((participantId) => ({
      participantId,
      title,
      body,
      actionUrl: "/home",
    })),
  );
  revalidatePath("/admin");
  revalidatePath("/notifications");
  revalidatePath("/home");
  return { ok: true, count: ids.length };
}
