"use server";

// Participant bad-habit writes: opt-in/out + raw daily avoided state +
// violation picks. Points are never sent or computed here — the page replays
// the ledger server-side after every write (engine v3 replays on every
// trigger). RLS re-enforces ownership, editability, active round and active
// status on every row.

import { revalidatePath } from "next/cache";

import { getCurrentParticipant } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { getActiveRound, getCheckinDate } from "@/lib/dashboard";
import {
  emitCompetitionEvents,
  getBoardSnapshot,
  type BoardRow,
} from "@/lib/competition";

export interface HabitActionResult {
  ok: boolean;
  error?: string;
}

const SAVE_FAILED = "تعذر الحفظ، حاول مرة أخرى.";
const DEADLINE_PASSED = "انتهت مهلة التسجيل لهذا اليوم.";
const NO_ROUND = "لا توجد جولة نشطة حالياً.";
const ROUND_NOT_STARTED = "لم تبدأ الجولة بعد.";
const DISABLED = "تم إيقاف هذا الحساب. تواصل مع المشرف.";
const NOT_SELECTED = "اشترك في هذه العادة أولاً.";
const HABIT_OFF = "هذه العادة متوقفة حالياً.";
const INVALID_VALUE = "قيمة غير صالحة في التسجيل.";
const INVALID_VIOLATIONS = "الكلمات المختارة غير صالحة.";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

/**
 * Opt in (active=true) or out (active=false). There is deliberately no
 * delete path — RLS grants participants no DELETE on selections, so opting
 * out flips the active flag (history stays intact).
 */
export async function setHabitSelection(
  habitId: string,
  active: boolean,
): Promise<HabitActionResult> {
  const participant = await getCurrentParticipant();
  if (!participant || participant.status !== "active") {
    return { ok: false, error: DISABLED };
  }
  if (!isUuid(habitId) || typeof active !== "boolean") {
    return { ok: false, error: INVALID_VALUE };
  }
  const supabase = await createClient();
  const { data: habit } = await supabase
    .from("bad_habits")
    .select("id")
    .eq("id", habitId)
    .eq("active", true)
    .maybeSingle();
  if (!habit) {
    return { ok: false, error: HABIT_OFF };
  }
  const { error } = await supabase.from("participant_bad_habits").upsert(
    {
      participant_id: participant.id,
      bad_habit_id: habitId,
      active,
    },
    { onConflict: "participant_id,bad_habit_id" },
  );
  if (error) {
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/bad-habits");
  return { ok: true };
}

export async function saveHabitCheckin(
  habitId: string,
  avoided: boolean,
  violationIds: string[] = [],
): Promise<HabitActionResult> {
  const participant = await getCurrentParticipant();
  if (!participant || participant.status !== "active") {
    return { ok: false, error: DISABLED };
  }
  if (!isUuid(habitId) || typeof avoided !== "boolean") {
    return { ok: false, error: INVALID_VALUE };
  }
  if (
    !Array.isArray(violationIds) ||
    violationIds.some((v) => typeof v !== "string" || !isUuid(v)) ||
    new Set(violationIds).size !== violationIds.length
  ) {
    return { ok: false, error: INVALID_VALUE };
  }
  if (avoided && violationIds.length > 0) {
    return { ok: false, error: INVALID_VALUE };
  }

  const supabase = await createClient();

  // Check-ins require an ACTIVE opt-in (FK alone doesn't check the flag).
  const { data: selection } = await supabase
    .from("participant_bad_habits")
    .select("active")
    .eq("participant_id", participant.id)
    .eq("bad_habit_id", habitId)
    .maybeSingle();
  const sel = selection as { active: boolean } | null;
  if (!sel) {
    return { ok: false, error: NOT_SELECTED };
  }
  if (!sel.active) {
    return { ok: false, error: NOT_SELECTED };
  }
  const { data: habit } = await supabase
    .from("bad_habits")
    .select("id")
    .eq("id", habitId)
    .eq("active", true)
    .maybeSingle();
  if (!habit) {
    return { ok: false, error: HABIT_OFF };
  }

  // Picks must be active catalog options of THIS habit — never trust ids blindly.
  if (violationIds.length > 0) {
    const { data: options } = await supabase
      .from("bad_habit_violations")
      .select("id")
      .eq("bad_habit_id", habitId)
      .eq("active", true)
      .in("id", violationIds);
    if (((options as { id: string }[] | null) ?? []).length !== violationIds.length) {
      return { ok: false, error: INVALID_VIOLATIONS };
    }
  }

  const round = await getActiveRound();
  if (!round) return { ok: false, error: NO_ROUND };
  if (new Date(round.started_at).getTime() > Date.now()) {
    return { ok: false, error: ROUND_NOT_STARTED };
  }
  // Leaderboard snapshot BEFORE the write — the competition engine diffs it
  // against the after-state on success. Best-effort: null skips events.
  let beforeBoard: BoardRow[] | null = null;
  try {
    beforeBoard = await getBoardSnapshot(round.id);
  } catch {
    beforeBoard = null;
  }

  // Grace window: returns yesterday during 00:00-01:59 Cairo, today otherwise.
  const today = await getCheckinDate();
  const targetDate = today;

  const { data: saved, error } = await supabase
    .from("bad_habit_checkins")
    .upsert(
      {
        participant_id: participant.id,
        bad_habit_id: habitId,
        round_id: round.id,
        date: targetDate,
        avoided,
      },
      { onConflict: "participant_id,bad_habit_id,round_id,date" },
    )
    .select("id")
    .single();
  if (error || !saved) {
    if (error?.code === "42501") {
      return { ok: false, error: DEADLINE_PASSED };
    }
    return { ok: false, error: SAVE_FAILED };
  }
  const checkinId = (saved as { id: string }).id;

  // Replace today's picks (scoped DELETE inside the edit window only —
  // locked days fail RLS on both statements).
  const { error: delError } = await supabase
    .from("bad_habit_violation_hits")
    .delete()
    .eq("checkin_id", checkinId);
  if (delError) {
    if (delError.code === "42501") {
      return { ok: false, error: DEADLINE_PASSED };
    }
    return { ok: false, error: SAVE_FAILED };
  }
  if (violationIds.length > 0) {
    const { error: hitsError } = await supabase
      .from("bad_habit_violation_hits")
      .insert(
        violationIds.map((violation_id) => ({
          checkin_id: checkinId,
          violation_id,
        })),
      );
    if (hitsError) {
      if (hitsError.code === "42501") {
        return { ok: false, error: DEADLINE_PASSED };
      }
      return { ok: false, error: SAVE_FAILED };
    }
  }
  revalidatePath("/bad-habits");
  revalidatePath("/home");
  revalidatePath("/leaderboard");
  if (beforeBoard) {
    try {
      const afterBoard = await getBoardSnapshot(round.id);
      await emitCompetitionEvents({
        roundId: round.id,
        before: beforeBoard,
        after: afterBoard,
      });
    } catch {
      // Events never break saves (the engine also swallows internally).
    }
  }
  return { ok: true };
}
