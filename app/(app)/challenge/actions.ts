"use server";

// Participant daily check-in writes: raw choices only, never points.
// The server re-derives the canonical target date (never trusts a client
// date); RLS re-enforces ownership, editability window, active round and
// active status on every row. Duplicates are impossible by unique
// constraints — upserts converge instead of racing.
// Scoring v2: prayers carry self-reported prayed_at + location (+ khutbah on
// Friday mosque dhuhr); graded quantities ride on the daily row; bonus rides
// on the daily row. A lazy prayer-times backfill runs before prayer writes so
// snapshots are filled at write time (failures never block the save — the
// engine scores 0 until the cache fills, then replays automatically).

import { revalidatePath } from "next/cache";

import { getCurrentParticipant } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { getActiveRound, getCairoToday, getCheckinDate } from "@/lib/dashboard";
import {
  emitCompetitionEvents,
  getBoardSnapshot,
  type BoardRow,
} from "@/lib/competition";
import { isFridayDate, type AdhkarValue, type PrayerLocation, type PrayerName } from "@/lib/checkin";
import { ensurePrayerCache } from "@/lib/prayer-times";

export interface SaveCheckinResult {
  ok: boolean;
  error?: string;
}

export interface PrayerInput {
  name: PrayerName;
  /** "prayed" = prayed; "missed" = explicitly didn't pray; null = untouched/unselected. */
  choice?: "prayed" | "missed" | null;
  /** HH:MM self-reported; null = not prayed. */
  prayedAt: string | null;
  location: PrayerLocation | null;
  khutbah: boolean | null;
}

export interface BonusInput {
  qiyamAyat: number | null;
  adhkar: AdhkarValue | null;
  duha: boolean | null;
  sunnahFajrBefore2: boolean | null;
  sunnahDhuhrBefore4: boolean | null;
  sunnahDhuhrAfter2: boolean | null;
  sunnahMaghribAfter2: boolean | null;
  sunnahIshaAfter2: boolean | null;
}

export interface SaveCheckinInput {
  diet: string | null;
  sleep: string | null;
  quran: string | null;
  quranPages: number | null;
  study: string | null;
  studyMinutes: number | null;
  reels: string | null;
  reelsMinutes: number | null;
  prayers: PrayerInput[];
  bonus: BonusInput;
}

const SAVE_FAILED = "تعذر الحفظ، حاول مرة أخرى.";
const DEADLINE_PASSED = "انتهت مهلة التسجيل لهذا اليوم.";
const NO_ROUND = "لا توجد جولة نشطة حالياً.";
const ROUND_NOT_STARTED = "لم تبدأ الجولة بعد.";
const DISABLED = "تم إيقاف هذا الحساب. تواصل مع المشرف.";
const INVALID_VALUE = "قيمة غير صالحة في التسجيل.";
const INVALID_PRAYER = "بيانات الصلاة غير مكتملة: حدد الوقت والمكان لكل صلاة.";
const INVALID_FRIDAY = "صلاة الجمعة في المسجد لا تحتاج وقتاً — حدد الخطبة فقط.";

const PRAYER_NAMES: PrayerName[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];

function oneOf(value: string | null, allowed: string[]): boolean {
  return value === null || allowed.includes(value);
}

function validTime(value: string | null): boolean {
  if (value === null) return true;
  const m = /^(\d{2}):(\d{2})$/.exec(value);
  if (!m) return false;
  return Number(m[1]) <= 23 && Number(m[2]) <= 59;
}

function validInt(value: number | null, min: number, max: number): boolean {
  return value === null || (Number.isInteger(value) && value >= min && value <= max);
}

function cairoDateOf(isoDateTime: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(isoDateTime));
}

export async function saveCheckin(
  input: SaveCheckinInput,
): Promise<SaveCheckinResult> {
  const participant = await getCurrentParticipant();
  if (!participant || participant.status !== "active") {
    return { ok: false, error: DISABLED };
  }

  // Strict server-side whitelist validation (mirrors the DB check constraints).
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
    !validInt(input.reelsMinutes, 0, 1440) ||
    !validInt(input.bonus.qiyamAyat, 0, 200) ||
    !oneOf(input.bonus.adhkar, ["morning", "evening", "both"])
  ) {
    return { ok: false, error: INVALID_VALUE };
  }
  // Gates: quantities only behind a positive gate.
  if (input.quranPages !== null && input.quran !== "completed") {
    return { ok: false, error: INVALID_VALUE };
  }
  if (input.quran === "completed" && (input.quranPages === null || input.quranPages < 1)) {
    return { ok: false, error: "حدد عدد صفحات القرآن (صفحة واحدة على الأقل)." };
  }
  if (input.studyMinutes !== null && input.study !== "done") {
    return { ok: false, error: INVALID_VALUE };
  }
  if (input.reelsMinutes !== null && input.reels !== "yes") {
    return { ok: false, error: INVALID_VALUE };
  }
  if (input.reels === "yes" && (input.reelsMinutes === null || input.reelsMinutes < 1)) {
    return { ok: false, error: "حدد مدة مشاهدة الريلز (دقيقة واحدة على الأقل)." };
  }
  for (const b of [
    input.bonus.duha,
    input.bonus.sunnahFajrBefore2,
    input.bonus.sunnahDhuhrBefore4,
    input.bonus.sunnahDhuhrAfter2,
    input.bonus.sunnahMaghribAfter2,
    input.bonus.sunnahIshaAfter2,
  ]) {
    if (b !== null && typeof b !== "boolean") return { ok: false, error: INVALID_VALUE };
  }
  // The form always submits all five prayers (nulls for untouched) so stale
  // rows can never linger — participants have no DELETE path.
  if (input.prayers.length !== 5) {
    return { ok: false, error: INVALID_PRAYER };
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

  const supabase = await createClient();
  // Use getCheckinDate() — during 00:00-01:59 Cairo grace window this returns
  // yesterday so writes land on the same date the form was displaying.
  const today = await getCheckinDate();
  const targetDate = today;
  const isFriday = isFridayDate(targetDate);

  const seen = new Set<string>();
  for (const p of input.prayers) {
    if (!PRAYER_NAMES.includes(p.name) || seen.has(p.name)) {
      return { ok: false, error: INVALID_VALUE };
    }
    seen.add(p.name);
    const choice =
      p.choice !== undefined
        ? p.choice
        : p.prayedAt !== null || (isFriday && p.name === "dhuhr" && p.location === "congregation")
          ? "prayed"
          : "missed";
    if (choice === null) {
      // Untouched: skip validation
      continue;
    }
    if (choice === "missed") {
      if (p.prayedAt !== null || p.location !== null || p.khutbah !== null) {
        return { ok: false, error: INVALID_VALUE };
      }
      continue;
    }
    if (!validTime(p.prayedAt)) return { ok: false, error: INVALID_VALUE };
    const fridayMosque =
      isFriday && p.name === "dhuhr" && p.location === "congregation";
    if (fridayMosque) {
      // Friday mosque: no time input — khutbah choice only.
      if (p.prayedAt !== null) return { ok: false, error: INVALID_FRIDAY };
      if (typeof p.khutbah !== "boolean") return { ok: false, error: INVALID_PRAYER };
    } else {
      if (p.khutbah !== null) return { ok: false, error: INVALID_VALUE };
      if (p.prayedAt === null) {
        return { ok: false, error: INVALID_PRAYER };
      } else if (p.location !== "home" && p.location !== "congregation") {
        return { ok: false, error: INVALID_PRAYER };
      }
    }
  }

  // Lazy backfill BEFORE prayer writes so snapshots fill at write time.
  await ensurePrayerCache(targetDate);

  // Sleep is N/A on day 1 — forced NULL regardless of input.
  const sleep =
    cairoDateOf(round.started_at) === targetDate ? null : input.sleep;

  const { data: saved, error: saveError } = await supabase
    .from("daily_checkins")
    .upsert(
      {
        participant_id: participant.id,
        round_id: round.id,
        date: targetDate,
        diet: input.diet,
        sleep,
        quran: input.quran,
        quran_pages: input.quranPages,
        study: input.study,
        study_minutes: input.studyMinutes,
        reels: input.reels,
        reels_minutes: input.reelsMinutes,
        qiyam_ayat: input.bonus.qiyamAyat,
        adhkar: input.bonus.adhkar,
        duha: input.bonus.duha,
        sunnah_fajr_before_2: input.bonus.sunnahFajrBefore2,
        sunnah_dhuhr_before_4: input.bonus.sunnahDhuhrBefore4,
        sunnah_dhuhr_after_2: input.bonus.sunnahDhuhrAfter2,
        sunnah_maghrib_after_2: input.bonus.sunnahMaghribAfter2,
        sunnah_isha_after_2: input.bonus.sunnahIshaAfter2,
      },
      { onConflict: "participant_id,round_id,date" },
    )
    .select("id")
    .single();
  if (saveError || !saved) {
    if (saveError?.code === "42501") {
      return { ok: false, error: DEADLINE_PASSED };
    }
    return { ok: false, error: SAVE_FAILED };
  }
  const row = saved as { id: string };

  for (const p of input.prayers) {
    const choice =
      p.choice !== undefined
        ? p.choice
        : p.prayedAt !== null || (isFriday && p.name === "dhuhr" && p.location === "congregation")
          ? "prayed"
          : "missed";
    if (choice === null) {
      // Untouched: delete row if it existed so it does not count as missed
      const { error: delError } = await supabase
        .from("prayer_checkins")
        .delete()
        .eq("checkin_id", row.id)
        .eq("prayer_name", p.name);
      if (delError && delError.code !== "42501") {
        return { ok: false, error: SAVE_FAILED };
      }
      continue;
    }
    const { error: prayerError } = await supabase
      .from("prayer_checkins")
      .upsert(
        {
          checkin_id: row.id,
          prayer_name: p.name,
          prayed_at: choice === "prayed" ? p.prayedAt : null,
          location: choice === "prayed" ? p.location : null,
          khutbah: choice === "prayed" ? p.khutbah : null,
        },
        { onConflict: "checkin_id,prayer_name" },
      );
    if (prayerError) {
      if (prayerError.code === "42501") {
        return { ok: false, error: DEADLINE_PASSED };
      }
      return { ok: false, error: SAVE_FAILED };
    }
  }

  revalidatePath("/challenge");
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

const INVALID_COMMITMENT = "قيمة غير صالحة في تسجيل الرياضة.";
const NOT_FRIDAY = "تسجيل الرياضة متاح يوم الجمعة فقط.";

/**
 * Weekly exercise submit: raw completion state only (+20/0 scoring stays
 * server/database-side). The eligible week always comes from
 * current_cairo_week_start() — the client never supplies a date, so future
 * weeks and historical weeks are unaddressable by construction, and RLS
 * re-enforces all of it.
 */
export async function saveExercise(
  committed: boolean,
): Promise<SaveCheckinResult> {
  const participant = await getCurrentParticipant();
  if (!participant || participant.status !== "active") {
    return { ok: false, error: DISABLED };
  }
  if (typeof committed !== "boolean") {
    return { ok: false, error: INVALID_COMMITMENT };
  }

  const round = await getActiveRound();
  if (!round) return { ok: false, error: NO_ROUND };
  if (new Date(round.started_at).getTime() > Date.now()) {
    return { ok: false, error: ROUND_NOT_STARTED };
  }
  let beforeBoard: BoardRow[] | null = null;
  try {
    beforeBoard = await getBoardSnapshot(round.id);
  } catch {
    beforeBoard = null;
  }

  const supabase = await createClient();
  const today = await getCairoToday();
  // Friday-only submission (user-directed override of the spec's any-day
  // window). Calendar math on the server-provided Cairo date; RLS re-guards
  // the same rule against direct API calls.
  if (new Date(`${today}T00:00:00Z`).getUTCDay() !== 5) {
    return { ok: false, error: NOT_FRIDAY };
  }
  const { data: weekStart, error: weekError } = await supabase.rpc(
    "current_cairo_week_start",
  );
  if (weekError || typeof weekStart !== "string") {
    return { ok: false, error: SAVE_FAILED };
  }

  const { error } = await supabase.from("weekly_exercise").upsert(
    {
      participant_id: participant.id,
      round_id: round.id,
      week_start_date: weekStart,
      committed,
    },
    { onConflict: "participant_id,round_id,week_start_date" },
  );
  if (error) {
    if (error.code === "42501") {
      return { ok: false, error: DEADLINE_PASSED };
    }
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/challenge");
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
