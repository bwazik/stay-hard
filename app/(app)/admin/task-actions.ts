"use server";

// Admin task/prayer display texts: upsert-only against the fixed documented
// key set (daily tasks + five prayers). Display-only rows — never scoring,
// never required. Unknown keys are rejected so no new namespaces appear.

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { isCurrentUserAdmin } from "@/lib/auth/session";
import { TASK_TEXT_KEYS } from "@/lib/task-texts";

export interface TaskTextActionResult {
  ok: boolean;
  error?: string;
}

const UNAUTHORIZED = "غير مصرّح لك بتنفيذ هذا الإجراء.";
const INVALID_KEY = "مفتاح غير صالح.";
const SAVE_FAILED = "تعذر الحفظ، حاول مرة أخرى.";

export async function saveTaskText(input: {
  key: string;
  description: string;
}): Promise<TaskTextActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  if (!(TASK_TEXT_KEYS as readonly string[]).includes(input.key)) {
    return { ok: false, error: INVALID_KEY };
  }
  const description =
    typeof input.description === "string" ? input.description.trim() : "";

  const supabase = await createClient();
  const { error } = await supabase
    .from("task_descriptions")
    .upsert(
      { key: input.key, description },
      { onConflict: "key" },
    );
  if (error) {
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/admin");
  revalidatePath("/challenge");
  revalidatePath("/bad-habits");
  return { ok: true };
}
