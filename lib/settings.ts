import "server-only";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { isCurrentUserAdmin } from "@/lib/auth/session";

/**
 * Checks whether the leaderboard and statistics pages are currently hidden
 * from users (including admin).
 */
export async function isLeaderboardHidden(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("is_leaderboard_hidden");
    if (!error && typeof data === "boolean") {
      return data;
    }

    // Fallback directly to app_settings table
    const { data: row, error: rowError } = await supabase
      .from("app_settings")
      .select("value")
      .eq("key", "leaderboard_hidden")
      .maybeSingle();

    if (rowError || !row) return false;
    return row.value === true || row.value === "true";
  } catch {
    return false;
  }
}

/**
 * Admin action to toggle the leaderboard and statistics visibility.
 */
export async function setLeaderboardHidden(
  hidden: boolean,
): Promise<{ ok: boolean; error?: string }> {
  const isAdmin = await isCurrentUserAdmin();
  if (!isAdmin) {
    return { ok: false, error: "غير مصرح لك بتغيير هذا الإعداد" };
  }

  try {
    const supabase = await createClient();
    const { error } = await supabase
      .from("app_settings")
      .upsert({
        key: "leaderboard_hidden",
        value: hidden,
        updated_at: new Date().toISOString(),
      });

    if (error) {
      return { ok: false, error: "تعذر حفظ الإعداد، حاول مرة أخرى" };
    }

    revalidatePath("/", "layout");
    revalidatePath("/home");
    revalidatePath("/leaderboard");
    revalidatePath("/leaderboard/stats");
    revalidatePath("/settings");
    revalidatePath("/admin");

    return { ok: true };
  } catch {
    return { ok: false, error: "حدث خطأ غير متوقع" };
  }
}
