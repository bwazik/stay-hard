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
import { ensurePrayerCache } from "@/lib/prayer-times";
import {
  emitCompetitionEvents,
  getBoardSnapshot,
  type BoardRow,
} from "@/lib/competition";

export interface AdminCheckinResult {
  ok: boolean;
  error?: string;
}

export interface AdminPrayerInput {
  name: string;
  prayedAt: string | null;
  location: string | null;
  khutbah: boolean | null;
}

export interface AdminHabitInput {
  habitId: string;
  avoided: boolean;
}

export interface AdminBonusInput {
  qiyamAyat: number | null;
  adhkar: string | null;
  duha: boolean | null;
  sunnahFajrBefore2: boolean | null;
  sunnahDhuhrBefore4: boolean | null;
  sunnahDhuhrAfter2: boolean | null;
  sunnahMaghribAfter2: boolean | null;
  sunnahIshaAfter2: boolean | null;
}

export interface SaveAdminCheckinInput {
  participantId: string;
  roundId: string;
  date: string;
  diet: string | null;
  sleep: string | null;
  quran: string | null;
  quranPages: number | null;
  study: string | null;
  studyMinutes: number | null;
  reels: string | null;
  reelsMinutes: number | null;
  prayers: AdminPrayerInput[];
  bonus: AdminBonusInput | null;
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
const PRAYER_LOCATIONS = ["home", "congregation"];

function validTime(value: string | null): boolean {
  if (value === null) return true;
  const m = /^(\d{2}):(\d{2})$/.exec(value);
  if (!m) return false;
  return Number(m[1]) <= 23 && Number(m[2]) <= 59;
}

function validInt(value: number | null, min: number, max: number): boolean {
  return value === null || (Number.isInteger(value) && value >= min && value <= max);
}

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
  // Leaderboard snapshot BEFORE the writes — the competition engine diffs it
  // against the after-state on success (the engine itself stays silent for
  // non-active rounds). Best-effort: null skips events.
  let beforeBoard: BoardRow[] | null = null;
  try {
    beforeBoard = await getBoardSnapshot(input.roundId);
  } catch {
    beforeBoard = null;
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
  if (
    !validInt(input.quranPages, 0, 604) ||
    !validInt(input.studyMinutes, 0, 1440) ||
    !validInt(input.reelsMinutes, 0, 1440)
  ) {
    return { ok: false, error: INVALID_VALUE };
  }
  if (input.quranPages !== null && input.quran !== "completed") {
    return { ok: false, error: INVALID_VALUE };
  }
  if (input.studyMinutes !== null && input.study !== "done") {
    return { ok: false, error: INVALID_VALUE };
  }
  const isFriday = new Date(`${input.date}T00:00:00Z`).getUTCDay() === 5;
  const seen = new Set<string>();
  for (const p of input.prayers) {
    if (!PRAYER_NAMES.includes(p.name) || seen.has(p.name)) {
      return { ok: false, error: INVALID_VALUE };
    }
    seen.add(p.name);
    if (!validTime(p.prayedAt)) return { ok: false, error: INVALID_VALUE };
    const fridayMosque =
      isFriday && p.name === "dhuhr" && p.location === "congregation";
    if (fridayMosque) {
      if (p.prayedAt !== null) return { ok: false, error: INVALID_PRAYER };
      if (typeof p.khutbah !== "boolean") return { ok: false, error: INVALID_PRAYER };
    } else {
      if (p.khutbah !== null && p.khutbah !== undefined) {
        return { ok: false, error: INVALID_VALUE };
      }
      if (p.prayedAt === null) {
        if (p.location !== null) return { ok: false, error: INVALID_VALUE };
      } else if (!p.location || !PRAYER_LOCATIONS.includes(p.location)) {
        return { ok: false, error: INVALID_PRAYER };
      }
    }
  }
  if (input.bonus !== null && input.bonus !== undefined) {
    const b = input.bonus;
    if (
      !validInt(b.qiyamAyat, 0, 200) ||
      !oneOf(b.adhkar, ["morning", "evening", "both"])
    ) {
      return { ok: false, error: INVALID_VALUE };
    }
    for (const v of [
      b.duha,
      b.sunnahFajrBefore2,
      b.sunnahDhuhrBefore4,
      b.sunnahDhuhrAfter2,
      b.sunnahMaghribAfter2,
      b.sunnahIshaAfter2,
    ]) {
      if (v !== null && typeof v !== "boolean") return { ok: false, error: INVALID_VALUE };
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

  // Daily row: upsert (creates the missing record when absent). The editor
  // sends full state initialized from the record, so all columns ride along.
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
        quran_pages: input.quranPages,
        study: input.study,
        study_minutes: input.studyMinutes,
        reels: input.reels,
        reels_minutes: input.reelsMinutes,
        qiyam_ayat: input.bonus?.qiyamAyat ?? null,
        adhkar: input.bonus?.adhkar ?? null,
        duha: input.bonus?.duha ?? null,
        sunnah_fajr_before_2: input.bonus?.sunnahFajrBefore2 ?? null,
        sunnah_dhuhr_before_4: input.bonus?.sunnahDhuhrBefore4 ?? null,
        sunnah_dhuhr_after_2: input.bonus?.sunnahDhuhrAfter2 ?? null,
        sunnah_maghrib_after_2: input.bonus?.sunnahMaghribAfter2 ?? null,
        sunnah_isha_after_2: input.bonus?.sunnahIshaAfter2 ?? null,
      },
      { onConflict: "participant_id,round_id,date" },
    )
    .select("id")
    .single();
  if (saveError || !saved) {
    return { ok: false, error: SAVE_FAILED };
  }
  const row = saved as { id: string };

  // Backfill prayer cache so prayer snapshots and scores are properly calculated.
  await ensurePrayerCache(input.date);

  for (const p of input.prayers) {
    const { error: prayerError } = await supabase
      .from("prayer_checkins")
      .upsert(
        {
          checkin_id: row.id,
          prayer_name: p.name,
          prayed_at: p.prayedAt,
          location: p.location,
          khutbah: p.khutbah ?? null,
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
