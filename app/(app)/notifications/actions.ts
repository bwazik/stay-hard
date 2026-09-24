"use server";

// Notification reads: mark one / mark all. Inserts are server-side only (no
// participant insert policy exists by design). RLS + the immutable-columns
// trigger re-enforce read-only content on every write.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getCurrentParticipant } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";

export interface NotificationActionResult {
  ok: boolean;
  error?: string;
}

const DISABLED = "تم إيقاف هذا الحساب. تواصل مع المشرف.";
const SAVE_FAILED = "تعذر تحديث الإشعار، حاول مرة أخرى.";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

/** Internal paths only — never redirect to an external URL from a stored row. */
function safeActionUrl(value: string | null): string {
  if (typeof value === "string" && value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }
  return "/notifications";
}

export async function markNotificationRead(
  id: string,
): Promise<NotificationActionResult> {
  const participant = await getCurrentParticipant();
  if (!participant || participant.status !== "active") {
    return { ok: false, error: DISABLED };
  }
  if (!isUuid(id)) {
    return { ok: false, error: SAVE_FAILED };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", id)
    .eq("participant_id", participant.id)
    .is("read_at", null);
  if (error) {
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/notifications");
  revalidatePath("/home");
  return { ok: true };
}

export async function openNotification(
  id: string,
  actionUrl: string | null,
): Promise<never> {
  const participant = await getCurrentParticipant();
  if (participant && participant.status === "active" && isUuid(id)) {
    const supabase = await createClient();
    await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", id)
      .eq("participant_id", participant.id)
      .is("read_at", null);
  }
  revalidatePath("/notifications");
  revalidatePath("/home");
  redirect(safeActionUrl(actionUrl));
}

export async function markAllNotificationsRead(): Promise<NotificationActionResult> {
  const participant = await getCurrentParticipant();
  if (!participant || participant.status !== "active") {
    return { ok: false, error: DISABLED };
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("participant_id", participant.id)
    .is("read_at", null);
  if (error) {
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/notifications");
  revalidatePath("/home");
  return { ok: true };
}
