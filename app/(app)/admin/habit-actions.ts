"use server";

// Admin bad-habit catalog management: add + edit (name, points, active flag).
// There is deliberately NO delete path — habits may own selections, ledger
// rows and history, so disabling via the active flag is the only removal.
// Points edits change the single mutable points_per_day value, which the
// ledger replay reads live (see report + decisions log for the consequence).
// Raw check-in rows are never touched here, and no participant data is read.

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { isCurrentUserAdmin } from "@/lib/auth/session";

export interface HabitActionResult {
  ok: boolean;
  error?: string;
}

const UNAUTHORIZED = "غير مصرّح لك بتنفيذ هذا الإجراء.";
const NOT_FOUND = "العادة غير موجودة.";
const INVALID_NAME = "اسم العادة مطلوب.";
const INVALID_POINTS = "النقاط يجب أن تكون رقماً صحيحاً موجباً.";
const DUPLICATE_NAME = "يوجد عادة بهذا الاسم بالفعل.";
const INVALID_ID = "معرّف غير صالح.";
const SAVE_FAILED = "تعذر الحفظ، حاول مرة أخرى.";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function createHabit(input: {
  name: string;
  points: number;
  description?: string;
}): Promise<HabitActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  const name = input.name.trim();
  if (name.length === 0) {
    return { ok: false, error: INVALID_NAME };
  }
  if (!Number.isInteger(input.points) || input.points < 1) {
    return { ok: false, error: INVALID_POINTS };
  }

  const supabase = await createClient();
  // Uniqueness is enforced here: the schema defines no unique constraint on
  // bad_habits.name, so this pre-check (plus the admin-only surface) is the
  // guard. A concurrent double-submit could still race past it.
  const { data: existing } = await supabase
    .from("bad_habits")
    .select("id")
    .eq("name", name)
    .limit(1);
  if (existing && (existing as { id: string }[]).length > 0) {
    return { ok: false, error: DUPLICATE_NAME };
  }

  const description =
    typeof input.description === "string" && input.description.trim().length > 0
      ? input.description.trim()
      : null;

  const { error } = await supabase.from("bad_habits").insert({
    name,
    points_per_day: input.points,
    active: true,
    description,
  });
  if (error) {
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/admin");
  return { ok: true };
}

export async function updateHabit(input: {
  id: string;
  name: string;
  points: number;
  active: boolean;
  description?: string;
}): Promise<HabitActionResult> {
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
  if (!Number.isInteger(input.points) || input.points < 1) {
    return { ok: false, error: INVALID_POINTS };
  }
  if (typeof input.active !== "boolean") {
    return { ok: false, error: SAVE_FAILED };
  }

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("bad_habits")
    .select("id")
    .eq("id", input.id)
    .maybeSingle();
  if (!target) {
    return { ok: false, error: NOT_FOUND };
  }
  const { data: clash } = await supabase
    .from("bad_habits")
    .select("id")
    .eq("name", name)
    .neq("id", input.id)
    .limit(1);
  if (clash && (clash as { id: string }[]).length > 0) {
    return { ok: false, error: DUPLICATE_NAME };
  }

  const { error } = await supabase
    .from("bad_habits")
    .update({
      name,
      points_per_day: input.points,
      active: input.active,
      description:
        typeof input.description === "string" && input.description.trim().length > 0
          ? input.description.trim()
          : null,
    })
    .eq("id", input.id);
  if (error) {
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/admin");
  revalidatePath("/bad-habits");
  return { ok: true };
}
