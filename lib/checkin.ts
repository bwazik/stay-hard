import "server-only";

// Daily check-in reads — server-side only, caller's own session, RLS-enforced.
// Raw choices only; scoring stays server-side (daily_scores is read, never
// written, by the participant flow).

import { createClient } from "@/lib/supabase/server";
import { getActiveRound, getCairoToday, getCheckinDate, getTaskDescriptions } from "@/lib/dashboard";

export type PrayerName = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";
export type PrayerLocation = "home" | "congregation";

export interface PrayerValue {
  name: PrayerName;
  /** Self-reported HH:MM; null = not prayed (0 points). */
  prayedAt: string | null;
  location: PrayerLocation | null;
  /** Friday dhuhr + congregation only. */
  khutbah: boolean | null;
}

export type AdhkarValue = "morning" | "evening" | "both";

export interface BonusValues {
  qiyamRakat: number | null;
  adhkar: AdhkarValue | null;
  duha: boolean | null;
  sunnahFajrBefore2: boolean | null;
  sunnahDhuhrBefore4: boolean | null;
  sunnahDhuhrAfter2: boolean | null;
  sunnahMaghribAfter2: boolean | null;
  sunnahIshaAfter2: boolean | null;
}

export interface CheckinValues {
  diet: string | null;
  sleep: string | null;
  quran: string | null;
  quranPages: number | null;
  study: string | null;
  studyMinutes: number | null;
  reels: string | null;
  reelsMinutes: number | null;
  prayers: PrayerValue[];
  bonus: BonusValues;
}

export interface HistoryScoreBreakdown {
  prayer: number;
  diet: number;
  sleep: number;
  quran: number;
  study: number;
  reels: number;
  bad_habits_confirmed: number;
  bad_habits_provisional: number;
  bonus_qiyam: number;
  bonus_adhkar: number;
  bonus_sunnah: number;
  bonus_duha: number;
}

export interface HistoryEntry {
  date: string;
  values: CheckinValues;
  score: {
    confirmed: number;
    displayed: number;
    breakdown: Partial<HistoryScoreBreakdown>;
  } | null;
}

export interface CheckinPageState {
  round: { id: string; started_at: string } | null;
  roundStarted: boolean;
  today: string;
  targetDate: string;
  isTargetToday: boolean;
  /** True when the target date is a Cairo Friday (Jumuah flow for dhuhr). */
  isFriday: boolean;
  existing: CheckinValues | null;
  history: HistoryEntry[];
  /** Sleep is N/A on day 1 (no prior day) — stored as NULL. */
  isDay1: boolean;
  /** Own computed score for the target date, if the scoring engine produced one. */
  scored: { confirmed: number; displayed: number } | null;
  /** Admin-managed display texts (task/prayer keys → text). */
  descriptions: Record<string, string>;
}

function shiftDate(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Cairo Friday check on a server-provided YYYY-MM-DD (dow 5 = Friday). */
export function isFridayDate(iso: string): boolean {
  return new Date(`${iso}T00:00:00Z`).getUTCDay() === 5;
}

function cairoDateOf(isoDateTime: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(isoDateTime));
}

interface CheckinRow {
  id: string;
  date: string;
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

interface PrayerRow {
  prayer_name: string;
  prayed_at: string | null;
  location: string | null;
  khutbah: boolean | null;
}

const BONUS_COLUMNS =
  "qiyam_rakat, adhkar, duha, sunnah_fajr_before_2, sunnah_dhuhr_before_4, sunnah_dhuhr_after_2, sunnah_maghrib_after_2, sunnah_isha_after_2";

function toBonus(row: CheckinRow): BonusValues {
  return {
    qiyamRakat: row.qiyam_rakat === null ? null : Number(row.qiyam_rakat),
    adhkar: (row.adhkar as AdhkarValue | null) ?? null,
    duha: row.duha,
    sunnahFajrBefore2: row.sunnah_fajr_before_2,
    sunnahDhuhrBefore4: row.sunnah_dhuhr_before_4,
    sunnahDhuhrAfter2: row.sunnah_dhuhr_after_2,
    sunnahMaghribAfter2: row.sunnah_maghrib_after_2,
    sunnahIshaAfter2: row.sunnah_isha_after_2,
  };
}

function toValues(row: CheckinRow, prayers: PrayerRow[]): CheckinValues {
  return {
    diet: row.diet,
    sleep: row.sleep,
    quran: row.quran,
    quranPages: row.quran_pages === null ? null : Number(row.quran_pages),
    study: row.study,
    studyMinutes: row.study_minutes === null ? null : Number(row.study_minutes),
    reels: row.reels,
    reelsMinutes: row.reels_minutes === null ? null : Number(row.reels_minutes),
    prayers: prayers.map((p) => ({
      name: p.prayer_name as PrayerName,
      prayedAt: p.prayed_at ? p.prayed_at.slice(0, 5) : null,
      location: p.location as PrayerLocation | null,
      khutbah: p.khutbah,
    })),
    bonus: toBonus(row),
  };
}

const DAILY_COLUMNS = `id, date, diet, sleep, quran, quran_pages, study, study_minutes, reels, reels_minutes, ${BONUS_COLUMNS}`;

export async function getCheckinPageState(
  participantId: string,
): Promise<CheckinPageState> {
  const round = await getActiveRound();
  if (!round) {
    return {
      round: null,
      roundStarted: false,
      today: "",
      targetDate: "",
      isTargetToday: true,
      isFriday: false,
      existing: null,
      history: [],
      isDay1: false,
      scored: null,
      descriptions: {},
    };
  }

  const supabase = await createClient();
  const [today, descriptions] = await Promise.all([
    getCheckinDate(),
    getTaskDescriptions(),
  ]);
  const roundStarted = new Date(round.started_at).getTime() <= Date.now();
  // targetDate: yesterday during 00:00–01:59 Cairo grace window, today otherwise.
  const targetDate = today;

  const { data: targetRow } = await supabase
    .from("daily_checkins")
    .select(DAILY_COLUMNS)
    .eq("participant_id", participantId)
    .eq("round_id", round.id)
    .eq("date", targetDate)
    .maybeSingle();
  const target = (targetRow as CheckinRow | null) ?? null;

  let targetPrayers: PrayerRow[] = [];
  if (target) {
    const { data: prayers } = await supabase
      .from("prayer_checkins")
      .select("prayer_name, prayed_at, location, khutbah")
      .eq("checkin_id", target.id);
    targetPrayers = (prayers as PrayerRow[] | null) ?? [];
  }

  const { data: rows } = await supabase
    .from("daily_checkins")
    .select(DAILY_COLUMNS)
    .eq("participant_id", participantId)
    .eq("round_id", round.id)
    .order("date", { ascending: false })
    .limit(8);
  const checkins = (rows as CheckinRow[] | null) ?? [];
  const ids = checkins.map((c) => c.id);
  let allPrayers: Array<PrayerRow & { checkin_id?: string }> = [];
  if (ids.length > 0) {
    const { data: prayers } = await supabase
      .from("prayer_checkins")
      .select("checkin_id, prayer_name, prayed_at, location, khutbah")
      .in("checkin_id", ids);
    allPrayers = (prayers as (PrayerRow & { checkin_id: string })[] | null) ?? [];
  }
  const byCheckin = new Map<string, PrayerRow[]>();
  for (const p of allPrayers) {
    const list = byCheckin.get(p.checkin_id ?? "") ?? [];
    list.push(p);
    byCheckin.set(p.checkin_id ?? "", list);
  }

  // Load computed daily scores + breakdowns for all history days
  const checkinDates = checkins.map((c) => c.date);
  const { data: scoreRows } =
    checkinDates.length > 0
      ? await supabase
          .from("daily_scores")
          .select("date, confirmed_total, displayed_total, breakdown")
          .eq("participant_id", participantId)
          .eq("round_id", round.id)
          .in("date", checkinDates)
      : { data: [] };

  const scoresByDate = new Map<
    string,
    { confirmed: number; displayed: number; breakdown: Partial<HistoryScoreBreakdown> }
  >();
  for (const s of (scoreRows as
    | {
        date: string;
        confirmed_total: number | string;
        displayed_total: number | string;
        breakdown: Record<string, unknown>;
      }[]
    | null) ?? []) {
    scoresByDate.set(s.date, {
      confirmed: Number(s.confirmed_total),
      displayed: Number(s.displayed_total),
      breakdown: (s.breakdown as unknown as Partial<HistoryScoreBreakdown>) ?? {},
    });
  }

  const history: HistoryEntry[] = checkins.map((c) => ({
    date: c.date,
    values: toValues(c, byCheckin.get(c.id) ?? []),
    score: scoresByDate.get(c.date) ?? null,
  }));

  const scored = scoresByDate.get(targetDate) ?? null;

  return {
    round: { id: round.id, started_at: round.started_at },
    roundStarted,
    today,
    targetDate,
    isTargetToday: true,
    isFriday: isFridayDate(targetDate),
    existing: target ? toValues(target, targetPrayers) : null,
    history,
    isDay1: cairoDateOf(round.started_at) === targetDate,
    scored,
    descriptions,
  };
}
