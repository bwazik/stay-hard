"use server";

// Participant bad-habit writes: opt-in/out + raw daily avoided state.
// Points are never sent or computed here — the page replays the ledger
// server-side after every write. RLS re-enforces ownership, editability,
// active round and active status on every row.

import { revalidatePath } from "next/cache";

import { getCurrentParticipant } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { getActiveRound, getCairoToday } from "@/lib/dashboard";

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

function shiftDate(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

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
): Promise<HabitActionResult> {
  const participant = await getCurrentParticipant();
  if (!participant || participant.status !== "active") {
    return { ok: false, error: DISABLED };
  }
  if (!isUuid(habitId) || typeof avoided !== "boolean") {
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

  const round = await getActiveRound();
  if (!round) return { ok: false, error: NO_ROUND };
  if (new Date(round.started_at).getTime() > Date.now()) {
    return { ok: false, error: ROUND_NOT_STARTED };
  }

  // Canonical per-habit target date (never trusts a client date).
  const today = await getCairoToday();
  const yesterday = shiftDate(today, -1);
  const { data: yesterdayEditable } = await supabase.rpc(
    "checkin_date_is_editable",
    { p_date: yesterday },
  );
  let targetDate = today;
  if (yesterdayEditable === true) {
    const { data: yesterdayRow } = await supabase
      .from("bad_habit_checkins")
      .select("id")
      .eq("participant_id", participant.id)
      .eq("bad_habit_id", habitId)
      .eq("round_id", round.id)
      .eq("date", yesterday)
      .maybeSingle();
    if (!yesterdayRow) targetDate = yesterday;
  }

  const { error } = await supabase.from("bad_habit_checkins").upsert(
    {
      participant_id: participant.id,
      bad_habit_id: habitId,
      round_id: round.id,
      date: targetDate,
      avoided,
    },
    { onConflict: "participant_id,bad_habit_id,round_id,date" },
  );
  if (error) {
    if (error.code === "42501") {
      return { ok: false, error: DEADLINE_PASSED };
    }
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/bad-habits");
  revalidatePath("/home");
  revalidatePath("/leaderboard");
  return { ok: true };
}
