import "server-only";

// Dashboard data helpers — server-side only. Every read uses the caller's own
// session (publishable key), so RLS enforces itself; the secret key is never
// involved. Totals come from the public round_totals view; per-activity
// breakdowns of other participants are never selected.

import { createClient } from "@/lib/supabase/server";
import { avatarPublicUrl } from "@/lib/avatars";

export interface ActiveRound {
  id: string;
  started_at: string;
  ended_at: string | null;
}

/** Today's date on the server clock (Africa/Cairo calendar date). */
export async function getCairoToday(): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("current_cairo_date");
  if (error || typeof data !== "string") {
    throw new Error("تعذر تحديد تاريخ اليوم");
  }
  return data; // YYYY-MM-DD
}

/**
 * The date that check-in forms should target right now.
 * During the 4 AM grace window (00:00–03:59 Cairo) this returns yesterday,
 * so users finish the previous day's entry. At 04:00+ it matches getCairoToday().
 */
export async function getCheckinDate(): Promise<string> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("current_checkin_date");
  if (error || typeof data !== "string") {
    // Fallback: just use today
    return getCairoToday();
  }
  return data; // YYYY-MM-DD
}


/** The currently active round, if any (most recently started wins). */
export async function getActiveRound(): Promise<ActiveRound | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("rounds")
    .select("id, started_at, ended_at")
    .eq("is_active", true)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    throw new Error("تعذر تحميل الجولة الحالية");
  }
  return (data as ActiveRound | null) ?? null;
}

export interface LeaderboardEntry {
  participantId: string;
  name: string;
  /** Public photo URL (null = initials fallback). From the public projection. */
  avatar: string | null;
  total: number;
  rank: number;
}

/**
 * Active-round leaderboard from the public round_totals view + public display
 * names. Disabled participants are excluded via the `status` column of the
 * public (id, name, status) projection — the only other-participant status
 * signal the RLS model exposes. Display order: total desc, then name (Arabic
 * locale), then id — display tie-breakers only, never scoring rules. Rank is
 * competition ranking (1 + strictly greater totals), so ties share a rank:
 * 120, 120, 110 → ranks 1, 1, 3. Only ids, names, statuses and totals cross
 * the boundary — no check-ins, prayers, choices, habits or breakdowns.
 */
export async function getLeaderboard(
  roundId: string,
): Promise<LeaderboardEntry[]> {
  const supabase = await createClient();
  const { data: totals, error: totalsError } = await supabase
    .from("round_totals")
    .select("participant_id, total")
    .eq("round_id", roundId);
  if (totalsError) {
    throw new Error("تعذر تحميل الترتيب");
  }
  const rows =
    (totals as { participant_id: string; total: number | string }[] | null) ??
    [];
  if (rows.length === 0) return [];

  const { data: names, error: namesError } = await supabase
    .from("public_participants")
    .select("id, name, status, avatar_path")
    .in(
      "id",
      rows.map((r) => r.participant_id),
    );
  if (namesError) {
    throw new Error("تعذر تحميل الترتيب");
  }
  const infoById = new Map(
    (
      (names as
        | { id: string; name: string; status: string; avatar_path: string | null }[]
        | null) ?? []
    ).map((n) => [n.id, n] as const),
  );

  const entries = rows
    .filter((r) => {
      const info = infoById.get(r.participant_id);
      // Every round_totals row has a participant row behind it (FK), so a
      // missing projection row is impossible; keep it visible rather than
      // silently dropping a total.
      return !info || info.status === "active";
    })
    .map((r) => ({
      participantId: r.participant_id,
      name: infoById.get(r.participant_id)?.name ?? "—",
      avatar: avatarPublicUrl(
        infoById.get(r.participant_id)?.avatar_path ?? null,
      ),
      total: Number(r.total),
    }));
  entries.sort(
    (a, b) =>
      b.total - a.total ||
      a.name.localeCompare(b.name, "ar") ||
      (a.participantId < b.participantId ? -1 : 1),
  );
  return entries.map((e) => ({
    ...e,
    rank: entries.filter((o) => o.total > e.total).length + 1,
  }));
}
/** Whether the round's start moment has passed (pre-launch gate mirror).
 * Plain helper (not a component) so render-purity lint stays happy. */
export function isRoundStarted(round: { started_at: string }): boolean {
  return new Date(round.started_at).getTime() <= Date.now();
}

/**
 * Admin-managed display texts keyed by task/prayer key (see migration 31).
 * Display-only map; RLS gates reads to authenticated callers.
 */
export async function getTaskDescriptions(): Promise<Record<string, string>> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("task_descriptions")
    .select("key, description");
  if (error) {
    throw new Error("تعذر تحميل الشروحات");
  }
  const map: Record<string, string> = {};
  for (const row of (data as { key: string; description: string }[] | null) ?? []) {
    map[row.key] = row.description;
  }
  return map;
}

/** Cumulative leaderboard total for one participant in one round. */
export async function getMyRoundTotal(
  participantId: string,
  roundId: string,
): Promise<number> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("round_totals")
    .select("total")
    .eq("participant_id", participantId)
    .eq("round_id", roundId)
    .maybeSingle();
  if (error) {
    throw new Error("تعذر تحميل مجموع النقاط");
  }
  const row = data as { total: number | string } | null;
  return row ? Number(row.total) : 0;
}

export interface RoundRank {
  rank: number;
  participants: number;
}

/**
 * Leaderboard rank from the public round_totals view (competition ranking:
 * rank = 1 + number of strictly greater totals, so ties share a rank).
 * Only ids + totals are read — never anyone's private breakdown.
 */
export async function getRoundRank(
  roundId: string,
  myTotal: number,
): Promise<RoundRank> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("round_totals")
    .select("participant_id, total")
    .eq("round_id", roundId)
    .order("total", { ascending: false });
  if (error) {
    throw new Error("تعذر تحميل الترتيب");
  }
  const rows = (data as { participant_id: string; total: number | string }[] | null) ?? [];
  const rank = rows.filter((row) => Number(row.total) > myTotal).length + 1;
  return { rank, participants: rows.length };
}

/** Whether the participant already submitted today's check-in this round. */
export async function getTodayCheckinStatus(
  participantId: string,
  roundId: string,
  today: string,
): Promise<{ submitted: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("daily_checkins")
    .select("id")
    .eq("participant_id", participantId)
    .eq("round_id", roundId)
    .eq("date", today)
    .maybeSingle();
  if (error) {
    throw new Error("تعذر تحميل حالة تسجيل اليوم");
  }
  return { submitted: data !== null };
}

function cairoDateOf(isoDateTime: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(isoDateTime));
}

/** Cairo calendar day (YYYY-MM-DD) of an instant. Use for instants
 *  (started_at/ended_at/created_at) — never slice(0,10), which is UTC. */
export function cairoDayOf(isoDateTime: string): string {
  return cairoDateOf(isoDateTime);
}

function diffDays(a: string, b: string): number {
  return Math.round(
    (Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000,
  );
}

export interface TodayRemaining {
  prayersSubmitted: number;
  diet: boolean;
  sleep: boolean;
  sleepApplicable: boolean;
  quran: boolean;
  study: boolean;
  reels: boolean;
}

export interface HomeDashboard {
  round: ActiveRound | null;
  roundStarted: boolean;
  today: string;
  todayEditable: boolean;
  /** 1-based challenge day, null when the round hasn't started. */
  challengeDay: number | null;
  /** Days until start (pre-launch countdown), null once started. */
  daysUntilStart: number | null;
  isDay1: boolean;
  total: number;
  dailySum: number;
  daysSubmitted: number;
  habitsConfirmed: number;
  habitsProvisional: number;
  /** Religious bonus sum (outside the 100, straight to confirmed). */
  bonusTotal: number;
  adjustmentsSum: number;
  adjustmentsCount: number;
  exerciseWeeksDone: number;
  exerciseCurrent: boolean | null;
  hasTodayRow: boolean;
  remaining: TodayRemaining;
}

/**
 * Everything /home needs in one call-site (parallel own-scoped reads).
 * Display-only aggregation (sums/counts of stored server results) — no
 * scoring rule, matrix or streak algorithm is re-implemented here. Streak
 * displays are deliberately omitted: no streak state exists in the
 * architecture outside the per-habit ledger replay (shown on its own page).
 */
export async function getHomeDashboard(
  participantId: string,
): Promise<HomeDashboard> {
  const round = await getActiveRound();
  const supabase = await createClient();
  const today = await getCheckinDate();

  const base: HomeDashboard = {
    round,
    roundStarted: false,
    today,
    todayEditable: false,
    challengeDay: null,
    daysUntilStart: null,
    isDay1: false,
    total: 0,
    dailySum: 0,
    daysSubmitted: 0,
    habitsConfirmed: 0,
    habitsProvisional: 0,
    bonusTotal: 0,
    adjustmentsSum: 0,
    adjustmentsCount: 0,
    exerciseWeeksDone: 0,
    exerciseCurrent: null,
    hasTodayRow: false,
    remaining: {
      prayersSubmitted: 0,
      diet: false,
      sleep: false,
      sleepApplicable: true,
      quran: false,
      study: false,
      reels: false,
    },
  };
  if (!round) return base;

  const started = isRoundStarted(round);
  base.roundStarted = started;
  const startDay = cairoDateOf(round.started_at);
  if (!started) {
    base.daysUntilStart = diffDays(startDay, today);
    return base;
  }
  base.challengeDay = diffDays(today, startDay) + 1;
  base.isDay1 = startDay === today;

  const [
    editableRes,
    totalRes,
    scoresRes,
    adjustmentsRes,
    exerciseRes,
    weekStartRes,
    checkinRes,
  ] = await Promise.all([
    supabase.rpc("checkin_date_is_editable", { p_date: today }),
    supabase
      .from("round_totals")
      .select("total")
      .eq("participant_id", participantId)
      .eq("round_id", round.id)
      .maybeSingle(),
    supabase
      .from("daily_scores")
      .select("breakdown, displayed_total")
      .eq("participant_id", participantId)
      .eq("round_id", round.id),
    supabase
      .from("score_adjustments")
      .select("amount")
      .eq("participant_id", participantId)
      .eq("round_id", round.id),
    supabase
      .from("weekly_exercise")
      .select("week_start_date, committed")
      .eq("participant_id", participantId)
      .eq("round_id", round.id),
    supabase.rpc("current_cairo_week_start"),
    supabase
      .from("daily_checkins")
      .select("id, diet, sleep, quran, study, reels")
      .eq("participant_id", participantId)
      .eq("round_id", round.id)
      .eq("date", today)
      .maybeSingle(),
  ]);

  if (editableRes.error) throw new Error("تعذر تحميل حالة التسجيل");
  base.todayEditable = editableRes.data === true;

  if (totalRes.error) throw new Error("تعذر تحميل مجموع النقاط");
  const totalRow = totalRes.data as { total: number | string } | null;
  base.total = totalRow ? Number(totalRow.total) : 0;

  if (scoresRes.error) throw new Error("تعذر تحميل النقاط اليومية");
  const scoreRows =
    (scoresRes.data as { breakdown: Record<string, unknown>; displayed_total: number | string }[] | null) ?? [];
  base.daysSubmitted = scoreRows.length;
  base.dailySum = scoreRows.reduce((s, r) => s + Number(r.displayed_total), 0);
  base.habitsConfirmed = scoreRows.reduce(
    (s, r) => s + Number(r.breakdown?.bad_habits_confirmed ?? 0),
    0,
  );
  base.habitsProvisional = scoreRows.reduce(
    (s, r) => s + Number(r.breakdown?.bad_habits_provisional ?? 0),
    0,
  );
  base.bonusTotal = scoreRows.reduce(
    (s, r) =>
      s +
      Number(r.breakdown?.bonus_qiyam ?? 0) +
      Number(r.breakdown?.bonus_adhkar ?? 0) +
      Number(r.breakdown?.bonus_sunnah ?? 0) +
      Number(r.breakdown?.bonus_duha ?? 0),
    0,
  );

  if (adjustmentsRes.error) throw new Error("تعذر تحميل التعديلات");
  const adjustmentRows =
    (adjustmentsRes.data as { amount: number | string }[] | null) ?? [];
  base.adjustmentsCount = adjustmentRows.length;
  base.adjustmentsSum = adjustmentRows.reduce((s, r) => s + Number(r.amount), 0);

  if (exerciseRes.error) throw new Error("تعذر تحميل الرياضة");
  const exerciseRows =
    (exerciseRes.data as { week_start_date: string; committed: boolean | null }[] | null) ?? [];
  base.exerciseWeeksDone = exerciseRows.filter((r) => r.committed === true).length;
  if (!weekStartRes.error && typeof weekStartRes.data === "string") {
    const current = exerciseRows.find((r) => r.week_start_date === weekStartRes.data);
    base.exerciseCurrent = current ? current.committed : null;
  }

  if (checkinRes.error) throw new Error("تعذر تحميل تسجيل اليوم");
  const checkin = checkinRes.data as {
    id: string;
    diet: string | null;
    sleep: string | null;
    quran: string | null;
    study: string | null;
    reels: string | null;
  } | null;
  base.hasTodayRow = checkin !== null;
  if (checkin) {
    const { data: prayerRows, error: prayerError } = await supabase
      .from("prayer_checkins")
      .select("id")
      .eq("checkin_id", checkin.id);
    if (prayerError) throw new Error("تعذر تحميل الصلوات");
    base.remaining = {
      prayersSubmitted: ((prayerRows as { id: string }[] | null) ?? []).length,
      diet: checkin.diet !== null,
      sleep: checkin.sleep !== null,
      sleepApplicable: !base.isDay1,
      quran: checkin.quran !== null,
      study: checkin.study !== null,
      reels: checkin.reels !== null,
    };
  } else {
    base.remaining.sleepApplicable = !base.isDay1;
  }

  return base;
}
