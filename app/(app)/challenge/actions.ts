"use server";

// Participant daily check-in writes: raw choices only, never points.
// The server re-derives the canonical target date (never trusts a client
// date); RLS re-enforces ownership, editability window, active round and
// active status on every row. Duplicates are impossible by unique
// constraints — upserts converge instead of racing.

import { revalidatePath } from "next/cache";

import { getCurrentParticipant } from "@/lib/auth/actions";
import { createClient } from "@/lib/supabase/server";
import { getActiveRound, getCairoToday } from "@/lib/dashboard";
import type { PrayerLocation, PrayerName, PrayerStatus } from "@/lib/checkin";

export interface SaveCheckinResult {
  ok: boolean;
  error?: string;
}

export interface PrayerInput {
  name: PrayerName;
  status: PrayerStatus;
  location: PrayerLocation | null;
}

export interface SaveCheckinInput {
  diet: string | null;
  sleep: string | null;
  quran: string | null;
  study: string | null;
  reels: string | null;
  prayers: PrayerInput[];
}

const SAVE_FAILED = "تعذر الحفظ، حاول مرة أخرى.";
const DEADLINE_PASSED = "انتهت مهلة التسجيل لهذا اليوم.";
const NO_ROUND = "لا توجد جولة نشطة حالياً.";
const ROUND_NOT_STARTED = "لم تبدأ الجولة بعد.";
const DISABLED = "تم إيقاف هذا الحساب. تواصل مع المشرف.";
const INVALID_VALUE = "قيمة غير صالحة في التسجيل.";
const INVALID_PRAYER = "بيانات الصلاة غير مكتملة: حدد المكان لكل صلاة تمت.";

const PRAYER_NAMES: PrayerName[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
const PRAYER_STATUSES: PrayerStatus[] = ["not_prayed", "late", "on_time"];
const PRAYER_LOCATIONS: PrayerLocation[] = ["home", "congregation"];

function oneOf(value: string | null, allowed: string[]): boolean {
  return value === null || allowed.includes(value);
}

function shiftDate(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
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

  const round = await getActiveRound();
  if (!round) return { ok: false, error: NO_ROUND };
  if (new Date(round.started_at).getTime() > Date.now()) {
    return { ok: false, error: ROUND_NOT_STARTED };
  }

  const supabase = await createClient();
  const today = await getCairoToday();
  const yesterday = shiftDate(today, -1);
  const { data: yesterdayEditable } = await supabase.rpc(
    "checkin_date_is_editable",
    { p_date: yesterday },
  );
  let targetDate = today;
  if (yesterdayEditable === true) {
    const { data: yesterdayRow } = await supabase
      .from("daily_checkins")
      .select("id")
      .eq("participant_id", participant.id)
      .eq("round_id", round.id)
      .eq("date", yesterday)
      .maybeSingle();
    if (!yesterdayRow) targetDate = yesterday;
  }

  // Sleep is N/A on day 1 — forced NULL regardless of input.
  const sleep =
    cairoDateOf(round.started_at) === today ? null : input.sleep;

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
        study: input.study,
        reels: input.reels,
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
      if (prayerError.code === "42501") {
        return { ok: false, error: DEADLINE_PASSED };
      }
      return { ok: false, error: SAVE_FAILED };
    }
  }

  revalidatePath("/challenge");
  revalidatePath("/home");
  revalidatePath("/leaderboard");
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
  return { ok: true };
}
