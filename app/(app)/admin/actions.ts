"use server";

// Admin participant management writes: display-name edits + enable/disable.
// Role and username are intentionally NOT accepted here (no self-promotion
// path, no role UI — see report). Creation reuses the existing
// createParticipant flow. Everything runs under the caller's session; the
// admin RLS policy authorizes, and every privileged entry re-checks it.

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { isCurrentUserAdmin } from "@/lib/auth/session";
import { isValidAvatarPath } from "@/lib/avatars";

export interface AdminActionResult {
  ok: boolean;
  error?: string;
}

const UNAUTHORIZED = "غير مصرّح لك بتنفيذ هذا الإجراء.";
const NOT_FOUND = "المشارك غير موجود.";
const INVALID_NAME = "الاسم مطلوب.";
const INVALID_STATUS = "الحالة غير صالحة.";
const INVALID_AVATAR = "مسار الصورة غير صالح.";
const INVALID_ID = "معرّف غير صالح.";
const SAVE_FAILED = "تعذر الحفظ، حاول مرة أخرى.";
const SOLE_ADMIN =
  "لا يمكن تعطيل حساب المشرف الوحيد النشط. عيّن مشرفاً آخر أولاً.";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function updateParticipant(input: {
  id: string;
  name: string;
  status: "active" | "disabled";
  /** undefined = leave photo untouched; null = remove; path = replace. */
  avatarPath?: string | null;
}): Promise<AdminActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  if (!isUuid(input.id)) {
    return { ok: false, error: INVALID_ID };
  }
  const name = input.name.trim();
  if (name.length === 0) {
    return { ok: false, error: INVALID_NAME };
  }
  if (input.status !== "active" && input.status !== "disabled") {
    return { ok: false, error: INVALID_STATUS };
  }
  if (
    input.avatarPath !== undefined &&
    input.avatarPath !== null &&
    !isValidAvatarPath(input.avatarPath)
  ) {
    return { ok: false, error: INVALID_AVATAR };
  }

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("participants")
    .select("id, role, status")
    .eq("id", input.id)
    .maybeSingle();
  const row = target as { id: string; role: string; status: string } | null;
  if (!row) {
    return { ok: false, error: NOT_FOUND };
  }

  // Safe server-side guard (specs define no exact behavior): never disable
  // the last remaining active admin. History is untouched either way.
  if (row.role === "admin" && row.status === "active" && input.status === "disabled") {
    const { data: others } = await supabase
      .from("participants")
      .select("id")
      .eq("role", "admin")
      .eq("status", "active")
      .neq("id", input.id)
      .limit(1);
    if (!others || (others as { id: string }[]).length === 0) {
      return { ok: false, error: SOLE_ADMIN };
    }
  }

  const { error } = await supabase
    .from("participants")
    .update({
      name,
      status: input.status,
      ...(input.avatarPath !== undefined
        ? { avatar_path: input.avatarPath }
        : null),
    })
    .eq("id", input.id);
  if (error) {
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/admin");
  return { ok: true };
}
