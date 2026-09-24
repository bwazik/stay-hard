"use server";

// Admin manual point adjustments: insert-only audit ledger entries.
// Exactly one row per adjustment; the round_totals view counts it once.
// Never an overwrite of daily_scores or a check-in row. Round-scoped by
// construction (round_id is required); historical rounds allowed per the
// documented admin capabilities — no new restriction invented.

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { getAuthSession } from "@/lib/auth/session";
import {
  emitCompetitionEvents,
  getBoardSnapshot,
  type BoardRow,
} from "@/lib/competition";

export interface AdjustmentActionResult {
  ok: boolean;
  error?: string;
}

const UNAUTHORIZED = "غير مصرّح لك بتنفيذ هذا الإجراء.";
const INVALID_PARTICIPANT = "اختر مشاركاً صالحاً.";
const INVALID_ROUND = "اختر جولة صالحة.";
const INVALID_AMOUNT = "أدخل قيمة نقاط صحيحة غير صفرية (مثال: 10 أو -5).";
const INVALID_REASON = "سبب التعديل مطلوب.";
const SAVE_FAILED = "تعذر الحفظ، حاول مرة أخرى.";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function createAdjustment(input: {
  participantId: string;
  roundId: string;
  amount: number;
  reason: string;
}): Promise<AdjustmentActionResult> {
  const session = await getAuthSession();
  if (
    !session?.participant ||
    session.participant.role !== "admin" ||
    session.participant.status !== "active"
  ) {
    return { ok: false, error: UNAUTHORIZED };
  }
  if (!isUuid(input.participantId)) {
    return { ok: false, error: INVALID_PARTICIPANT };
  }
  if (!isUuid(input.roundId)) {
    return { ok: false, error: INVALID_ROUND };
  }
  if (
    typeof input.amount !== "number" ||
    !Number.isFinite(input.amount) ||
    input.amount === 0
  ) {
    return { ok: false, error: INVALID_AMOUNT };
  }
  const reason = input.reason.trim();
  if (reason.length === 0) {
    return { ok: false, error: INVALID_REASON };
  }

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("participants")
    .select("id")
    .eq("id", input.participantId)
    .maybeSingle();
  if (!target) {
    return { ok: false, error: INVALID_PARTICIPANT };
  }
  const { data: round } = await supabase
    .from("rounds")
    .select("id")
    .eq("id", input.roundId)
    .maybeSingle();
  if (!round) {
    return { ok: false, error: INVALID_ROUND };
  }

  // Leaderboard snapshot BEFORE the insert — the competition engine diffs
  // it against the after-state on success (adjustments move totals, so ranks
  // can shift for everyone). Best-effort: null skips events.
  let beforeBoard: BoardRow[] | null = null;
  try {
    beforeBoard = await getBoardSnapshot(input.roundId);
  } catch {
    beforeBoard = null;
  }

  const { error } = await supabase.from("score_adjustments").insert({
    participant_id: input.participantId,
    round_id: input.roundId,
    amount: input.amount,
    reason,
    created_by: session.participant.id,
  });
  if (error) {
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/admin");
  revalidatePath("/home");
  revalidatePath("/leaderboard");
  if (beforeBoard) {
    try {
      const afterBoard = await getBoardSnapshot(input.roundId);
      await emitCompetitionEvents({
        roundId: input.roundId,
        before: beforeBoard,
        after: afterBoard,
      });
    } catch {
      // Events never break saves (the engine also swallows internally).
    }
  }
  return { ok: true };
}
