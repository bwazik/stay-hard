import "server-only";

// Admin reads — server-side only, caller's own session. The admin RLS policy
// permits full SELECT on participants; this module deliberately selects ONLY
// the non-sensitive columns (never pin_hash), so hashes can't leak even
// through a future UI mistake.

import { createClient } from "@/lib/supabase/server";
import type { ParticipantRole, ParticipantStatus } from "@/lib/auth/session";

export interface AdminParticipantRow {
  id: string;
  name: string;
  username: string;
  role: ParticipantRole;
  status: ParticipantStatus;
  avatar_path: string | null;
  created_at: string;
}

export async function getAllParticipants(): Promise<AdminParticipantRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("participants")
    .select("id, name, username, role, status, avatar_path, created_at")
    .order("created_at", { ascending: true });
  if (error) {
    throw new Error("تعذر تحميل المشاركين");
  }
  const rows = (data as AdminParticipantRow[] | null) ?? [];
  return rows.filter(
    (r) => (r.role === "admin" || r.role === "participant") && (r.status === "active" || r.status === "disabled"),
  );
}

export interface AdminHabitRow {
  id: string;
  name: string;
  points_per_day: number;
  active: boolean;
  description: string | null;
}

/** Full catalog for admins (catalog is SELECT-visible to everyone per RLS;
 *  only admins reach the mutations). No participant data is selected here. */
export async function getAllHabits(): Promise<AdminHabitRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bad_habits")
    .select("id, name, points_per_day, active, description")
    .order("name");
  if (error) {
    throw new Error("تعذر تحميل العادات");
  }
  const rows =
    (data as { id: string; name: string; points_per_day: number | string; active: boolean; description: string | null }[] | null) ?? [];
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    points_per_day: Number(r.points_per_day),
    active: r.active,
    description: r.description,
  }));
}

export interface AdminRoundRow {
  id: string;
  started_at: string;
  ended_at: string | null;
  is_active: boolean;
  memberCount: number;
}

/** All rounds, newest first, with member counts (round selector, history,
 *  reset section). Basic metadata only — no analytics. */
export async function getAllRounds(): Promise<AdminRoundRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rounds")
    .select("id, started_at, ended_at, is_active")
    .order("started_at", { ascending: false });
  if (error) {
    throw new Error("تعذر تحميل الجولات");
  }
  const rounds =
    (data as { id: string; started_at: string; ended_at: string | null; is_active: boolean }[] | null) ?? [];
  const { data: memberships } = await supabase
    .from("participant_rounds")
    .select("round_id");
  const counts = new Map<string, number>();
  for (const m of (memberships as { round_id: string }[] | null) ?? []) {
    counts.set(m.round_id, (counts.get(m.round_id) ?? 0) + 1);
  }
  return rounds.map((r) => ({ ...r, memberCount: counts.get(r.id) ?? 0 }));
}

export interface AdminAdjustmentEntry {
  id: string;
  participantId: string;
  participantName: string;
  roundId: string;
  amount: number;
  reason: string;
  adminName: string;
  createdAt: string;
}

/**
 * Full adjustment ledger (admin eyes only). Names resolve through the public
 * id/name projection — no private participant fields are selected. The
 * participant-facing app never reads this; it sees resulting totals only.
 */
export async function getAllAdjustments(): Promise<AdminAdjustmentEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("score_adjustments")
    .select("id, participant_id, round_id, amount, reason, created_by, created_at")
    .order("created_at", { ascending: false });
  if (error) {
    throw new Error("تعذر تحميل التعديلات");
  }
  const rows =
    (data as
      | {
          id: string;
          participant_id: string;
          round_id: string;
          amount: number | string;
          reason: string;
          created_by: string;
          created_at: string;
        }[]
      | null) ?? [];
  if (rows.length === 0) return [];

  const { data: names } = await supabase
    .from("public_participants")
    .select("id, name");
  const nameById = new Map(
    ((names as { id: string; name: string }[] | null) ?? []).map((n) => [
      n.id,
      n.name,
    ]),
  );
  return rows.map((r) => ({
    id: r.id,
    participantId: r.participant_id,
    participantName: nameById.get(r.participant_id) ?? "—",
    roundId: r.round_id,
    amount: Number(r.amount),
    reason: r.reason,
    adminName: nameById.get(r.created_by) ?? "—",
    createdAt: r.created_at,
  }));
}

export interface RoundScoringConfig {
  /** True when the round has at least one scoring_config row. */
  initialized: boolean;
  values: Record<string, number>;
}

/** Current-round scoring rows (admin reads via the read policy; the page
 *  itself is admin-guarded). Returns raw values keyed by activity_key. */
export async function getRoundScoringConfig(
  roundId: string,
): Promise<RoundScoringConfig> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scoring_config")
    .select("activity_key, points")
    .eq("round_id", roundId);
  if (error) {
    throw new Error("تعذر تحميل إعدادات النقاط");
  }
  const rows =
    (data as { activity_key: string; points: number | string }[] | null) ?? [];
  const values: Record<string, number> = {};
  for (const r of rows) {
    values[r.activity_key] = Number(r.points);
  }
  return { initialized: rows.length > 0, values };
}

export interface AdminCheckinRecord {
  exists: boolean;
  diet: string | null;
  sleep: string | null;
  quran: string | null;
  quranPages: number | null;
  study: string | null;
  studyMinutes: number | null;
  reels: string | null;
  reelsMinutes: number | null;
  bonus: {
    qiyamRakat: number | null;
    adhkar: string | null;
    duha: boolean | null;
    sunnahFajrBefore2: boolean | null;
    sunnahDhuhrBefore4: boolean | null;
    sunnahDhuhrAfter2: boolean | null;
    sunnahMaghribAfter2: boolean | null;
    sunnahIshaAfter2: boolean | null;
  };
  prayers: { prayer_name: string; prayed_at: string | null; location: string | null; khutbah: boolean | null }[];
  exercise: { weekStart: string; committed: boolean | null } | null;
  habits: { habitId: string; name: string; avoided: boolean | null }[];
}

/**
 * One participant's raw data for one (round, date): daily row + prayers,
 * the exercise row of the Cairo week containing the date, and one entry per
 * opted-in habit with that date's ledger value (null = not submitted).
 * Admin full-read policies authorize every select; nothing is computed here.
 */
export async function getAdminCheckin(
  participantId: string,
  roundId: string,
  date: string,
): Promise<AdminCheckinRecord> {
  const supabase = await createClient();

  const { data: daily, error: dailyError } = await supabase
    .from("daily_checkins")
    .select(
      "id, diet, sleep, quran, quran_pages, study, study_minutes, reels, reels_minutes, qiyam_rakat, adhkar, duha, sunnah_fajr_before_2, sunnah_dhuhr_before_4, sunnah_dhuhr_after_2, sunnah_maghrib_after_2, sunnah_isha_after_2",
    )
    .eq("participant_id", participantId)
    .eq("round_id", roundId)
    .eq("date", date)
    .maybeSingle();
  if (dailyError) {
    throw new Error("تعذر تحميل التسجيل");
  }
  const row = daily as
    | {
        id: string;
        diet: string | null;
        sleep: string | null;
        quran: string | null;
        quran_pages: number | string | null;
        study: string | null;
        study_minutes: number | string | null;
        reels: string | null;
        reels_minutes: number | string | null;
        qiyam_rakat: number | string | null;
        adhkar: string | null;
        duha: boolean | null;
        sunnah_fajr_before_2: boolean | null;
        sunnah_dhuhr_before_4: boolean | null;
        sunnah_dhuhr_after_2: boolean | null;
        sunnah_maghrib_after_2: boolean | null;
        sunnah_isha_after_2: boolean | null;
      }
    | null;

  let prayers: AdminCheckinRecord["prayers"] = [];
  if (row) {
    const { data: prayerRows, error: prayerError } = await supabase
      .from("prayer_checkins")
      .select("prayer_name, prayed_at, location, khutbah")
      .eq("checkin_id", row.id);
    if (prayerError) {
      throw new Error("تعذر تحميل الصلوات");
    }
    prayers =
      ((prayerRows as { prayer_name: string; prayed_at: string | null; location: string | null; khutbah: boolean | null }[] | null) ?? []).map(
        (p) => ({ ...p, prayed_at: p.prayed_at ? p.prayed_at.slice(0, 5) : null }),
      );
  }

  // Saturday starting the Cairo week that contains the date (weekday is a
  // property of the calendar date itself — no timezone conversion involved).
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
  const saturday = new Date(Date.parse(`${date}T00:00:00Z`) - ((dow + 1) % 7) * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const { data: exerciseRow, error: exerciseError } = await supabase
    .from("weekly_exercise")
    .select("committed")
    .eq("participant_id", participantId)
    .eq("round_id", roundId)
    .eq("week_start_date", saturday)
    .maybeSingle();
  if (exerciseError) {
    throw new Error("تعذر تحميل الرياضة");
  }
  const ex = exerciseRow as { committed: boolean | null } | null;

  const { data: selections } = await supabase
    .from("participant_bad_habits")
    .select("bad_habit_id")
    .eq("participant_id", participantId)
    .eq("active", true);
  const habitIds = ((selections as { bad_habit_id: string }[] | null) ?? []).map(
    (s) => s.bad_habit_id,
  );
  let habits: AdminCheckinRecord["habits"] = [];
  if (habitIds.length > 0) {
    const { data: catalog } = await supabase
      .from("bad_habits")
      .select("id, name")
      .in("id", habitIds);
    const { data: ledger } = await supabase
      .from("bad_habit_checkins")
      .select("bad_habit_id, avoided")
      .eq("participant_id", participantId)
      .eq("round_id", roundId)
      .eq("date", date)
      .in("bad_habit_id", habitIds);
    const nameById = new Map(
      ((catalog as { id: string; name: string }[] | null) ?? []).map((c) => [c.id, c.name]),
    );
    const avoidedById = new Map(
      ((ledger as { bad_habit_id: string; avoided: boolean }[] | null) ?? []).map((l) => [
        l.bad_habit_id,
        l.avoided,
      ]),
    );
    habits = habitIds.map((id) => ({
      habitId: id,
      name: nameById.get(id) ?? "—",
      avoided: avoidedById.has(id) ? (avoidedById.get(id) as boolean) : null,
    }));
  }

  return {
    exists: row !== null,
    diet: row?.diet ?? null,
    sleep: row?.sleep ?? null,
    quran: row?.quran ?? null,
    quranPages: row?.quran_pages === null || row?.quran_pages === undefined ? null : Number(row.quran_pages),
    study: row?.study ?? null,
    studyMinutes: row?.study_minutes === null || row?.study_minutes === undefined ? null : Number(row.study_minutes),
    reels: row?.reels ?? null,
    reelsMinutes: row?.reels_minutes === null || row?.reels_minutes === undefined ? null : Number(row.reels_minutes),
    bonus: {
      qiyamRakat: row?.qiyam_rakat === null || row?.qiyam_rakat === undefined ? null : Number(row.qiyam_rakat),
      adhkar: row?.adhkar ?? null,
      duha: row?.duha ?? null,
      sunnahFajrBefore2: row?.sunnah_fajr_before_2 ?? null,
      sunnahDhuhrBefore4: row?.sunnah_dhuhr_before_4 ?? null,
      sunnahDhuhrAfter2: row?.sunnah_dhuhr_after_2 ?? null,
      sunnahMaghribAfter2: row?.sunnah_maghrib_after_2 ?? null,
      sunnahIshaAfter2: row?.sunnah_isha_after_2 ?? null,
    },
    prayers,
    exercise: ex ? { weekStart: saturday, committed: ex.committed } : null,
    habits,
  };
}
