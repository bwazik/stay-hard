"use server";

// Admin historical check-in edits: raw choices only, pinned to an explicit
// (participant, round, date). Creates missing raw rows where the schema
// allows (upserts); never deletes; never writes scores. Participant deadline
// rules do not apply — the admin RLS policies (no date conditions) authorize
// these writes, while participant policies are untouched.

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { isCurrentUserAdmin } from "@/lib/auth/session";
import { getAdminCheckin, type AdminCheckinRecord } from "@/lib/admin";

export interface AdminCheckinResult {
  ok: boolean;
  error?: string;
}

export interface AdminPrayerInput {
  name: string;
  status: string;
  location: string | null;
}

export interface AdminHabitInput {
  habitId: string;
  avoided: boolean;
}

export interface SaveAdminCheckinInput {
  participantId: string;
  roundId: string;
  date: string;
  diet: string | null;
  sleep: string | null;
  quran: string | null;
  study: string | null;
  reels: string | null;
  prayers: AdminPrayerInput[];
  /** null = leave exercise untouched. */
  exercise: boolean | null;
  habits: AdminHabitInput[];
}

const UNAUTHORIZED = "غير مصرّح لك بتنفيذ هذا الإجراء.";
const INVALID_VALUE = "قيمة غير صالحة في التسجيل.";
const INVALID_PRAYER = "بيانات الصلاة غير مكتملة.";
const INVALID_HABIT = "بيانات العادات غير صالحة.";
const NOT_FOUND = "المشارك أو الجولة غير موجودة.";
const SAVE_FAILED = "تعذر الحفظ، حاول مرة أخرى.";

const PRAYER_NAMES = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
const PRAYER_STATUSES = ["not_prayed", "late", "on_time"];
const PRAYER_LOCATIONS = ["home", "congregation"];

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(ms);
}

function oneOf(value: string | null, allowed: string[]): boolean {
  return value === null || allowed.includes(value);
}

export async function saveAdminCheckin(
  input: SaveAdminCheckinInput,
): Promise<AdminCheckinResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  if (!isUuid(input.participantId) || !isUuid(input.roundId)) {
    return { ok: false, error: INVALID_VALUE };
  }
  if (!isValidDate(input.date)) {
    return { ok: false, error: INVALID_VALUE };
  }
  if (
    !oneOf(input.diet, ["committed", "not_committed"]) ||
    !oneOf(input.sleep, ["yes", "no"]) ||
    !oneOf(input.quran, ["completed", "not_completed"]) ||
    !oneOf(input.study, ["done", "not_done"]) ||
    !oneOf(input.reels, ["yes", "no"])
  ) {
    return { ok: false, error: INVALID_VALUE };
  }
  const seen = new Set<string>();
  for (const p of input.prayers) {
    if (
      !PRAYER_NAMES.includes(p.name) ||
      !PRAYER_STATUSES.includes(p.status) ||
      seen.has(p.name)
    ) {
      return { ok: false, error: INVALID_VALUE };
    }
    seen.add(p.name);
    if (p.status === "not_prayed") {
      if (p.location !== null) return { ok: false, error: INVALID_VALUE };
    } else if (!p.location || !PRAYER_LOCATIONS.includes(p.location)) {
      return { ok: false, error: INVALID_PRAYER };
    }
  }
  if (input.exercise !== null && typeof input.exercise !== "boolean") {
    return { ok: false, error: INVALID_VALUE };
  }
  const seenHabits = new Set<string>();
  for (const h of input.habits) {
    if (!isUuid(h.habitId) || typeof h.avoided !== "boolean" || seenHabits.has(h.habitId)) {
      return { ok: false, error: INVALID_HABIT };
    }
    seenHabits.add(h.habitId);
  }

  const supabase = await createClient();
  const { data: target } = await supabase
    .from("participants")
    .select("id")
    .eq("id", input.participantId)
    .maybeSingle();
  if (!target) {
    return { ok: false, error: NOT_FOUND };
  }
  const { data: round } = await supabase
    .from("rounds")
    .select("id")
    .eq("id", input.roundId)
    .maybeSingle();
  if (!round) {
    return { ok: false, error: NOT_FOUND };
  }

  // Daily row: upsert (creates the missing record when absent).
  const { data: saved, error: saveError } = await supabase
    .from("daily_checkins")
    .upsert(
      {
        participant_id: input.participantId,
        round_id: input.roundId,
        date: input.date,
        diet: input.diet,
        sleep: input.sleep,
        quran: input.quran,
        study: input.study,
        reels: input.reels,
      },
      { onConflict: "participant_id,round_id,date" },
    )
    .select("id")
    .single();
  if (saveError || !saved) {
    return { ok: false, error: SAVE_FAILED };
  }
  const row = saved as { id: string };

  for (const p of input.prayers) {
    const { error: prayerError } = await supabase
      .from("prayer_checkins")
      .upsert(
        {
          checkin_id: row.id,
          prayer_name: p.name,
          status: p.status,
          location: p.location,
        },
        { onConflict: "checkin_id,prayer_name" },
      );
    if (prayerError) {
      return { ok: false, error: SAVE_FAILED };
    }
  }

  if (input.exercise !== null) {
    // Saturday of the Cairo week containing the date (weekday is a property
    // of the calendar date itself — no timezone conversion involved).
    const dow = new Date(`${input.date}T00:00:00Z`).getUTCDay();
    const saturday = new Date(
      Date.parse(`${input.date}T00:00:00Z`) - ((dow + 1) % 7) * 86_400_000,
    )
      .toISOString()
      .slice(0, 10);
    const { error: exerciseError } = await supabase
      .from("weekly_exercise")
      .upsert(
        {
          participant_id: input.participantId,
          round_id: input.roundId,
          week_start_date: saturday,
          committed: input.exercise,
        },
        { onConflict: "participant_id,round_id,week_start_date" },
      );
    if (exerciseError) {
      return { ok: false, error: SAVE_FAILED };
    }
  }

  for (const h of input.habits) {
    // Opt-in is enforced by the composite FK; a row for a non-opted habit
    // fails there rather than silently creating scope.
    const { error: habitError } = await supabase
      .from("bad_habit_checkins")
      .upsert(
        {
          participant_id: input.participantId,
          bad_habit_id: h.habitId,
          round_id: input.roundId,
          date: input.date,
          avoided: h.avoided,
        },
        { onConflict: "participant_id,bad_habit_id,round_id,date" },
      );
    if (habitError) {
      return { ok: false, error: SAVE_FAILED };
    }
  }

  revalidatePath("/admin");
  revalidatePath("/home");
  revalidatePath("/leaderboard");
  return { ok: true };
}

export interface LoadAdminCheckinResult {
  ok: boolean;
  error?: string;
  record?: AdminCheckinRecord | null;
  lockedForParticipants?: boolean;
}

// Read path for the inline review tab: raw record + participant-lock state
// for an explicit (participant, round, date). Admin-only, read-only.
export async function loadAdminCheckin(input: {
  participantId: string;
  roundId: string;
  date: string;
}): Promise<LoadAdminCheckinResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  if (
    !isUuid(input.participantId) ||
    !isUuid(input.roundId) ||
    !isValidDate(input.date)
  ) {
    return { ok: false, error: INVALID_VALUE };
  }
  try {
    const record = await getAdminCheckin(
      input.participantId,
      input.roundId,
      input.date,
    );
    const supabase = await createClient();
    const { data: editable } = await supabase.rpc("checkin_date_is_editable", {
      p_date: input.date,
    });
    return {
      ok: true,
      record,
      lockedForParticipants: editable !== true,
    };
  } catch {
    return { ok: false, error: "تعذر تحميل التسجيل. حاول مرة أخرى." };
  }
}
