"use server";

// Admin round reset: single rpc call into reset_round(), which closes the
// current round, opens the new one, seeds its scoring and attaches members
// atomically in one transaction. Never multiple browser requests, never
// direct table writes from the UI layer.

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { isCurrentUserAdmin } from "@/lib/auth/session";
import { broadcastNewRound } from "@/lib/competition";

export interface ResetActionResult {
  ok: boolean;
  error?: string;
  newRoundId?: string;
}

const UNAUTHORIZED = "غير مصرّح لك بتنفيذ هذا الإجراء.";
const RESET_FAILED = "تعذر بدء جولة جديدة، حاول مرة أخرى.";

export async function resetRound(): Promise<ResetActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  const supabase = await createClient();
  // The function itself re-checks is_admin() and serializes concurrent
  // calls; the partial unique index below it hard-guards a single active
  // round even under races.
  const { data, error } = await supabase.rpc("reset_round");
  if (error || typeof data !== "string") {
    return { ok: false, error: RESET_FAILED };
  }
  for (const path of ["/", "/home", "/leaderboard", "/challenge", "/admin"]) {
    revalidatePath(path);
  }
  // New-round broadcast to every active member (inbox + push, best-effort —
  // never fails the reset).
  await broadcastNewRound(data);
  return { ok: true, newRoundId: data };
}
