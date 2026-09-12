import "server-only";

// Daily check-in reads — server-side only, caller's own session, RLS-enforced.
// Raw choices only; scoring stays server-side (daily_scores is read, never
// written, by the participant flow).

import { createClient } from "@/lib/supabase/server";
import { getActiveRound, getCairoToday, getTaskDescriptions } from "@/lib/dashboard";

export type PrayerName = "fajr" | "dhuhr" | "asr" | "maghrib" | "isha";
export type PrayerStatus = "not_prayed" | "late" | "on_time";
export type PrayerLocation = "home" | "congregation";

export interface CheckinValues {
  diet: string | null;
  sleep: string | null;
  quran: string | null;
  study: string | null;
  reels: string | null;
  prayers: { name: PrayerName; status: PrayerStatus; location: PrayerLocation | null }[];
}

export interface HistoryEntry {
  date: string;
  values: CheckinValues;
}

export interface CheckinPageState {
  round: { id: string; started_at: string } | null;
  roundStarted: boolean;
  today: string;
  /** The single date the form targets: yesterday while still editable and
   *  unsubmitted, otherwise today. Authorization is re-enforced by RLS. */
  targetDate: string;
  isTargetToday: boolean;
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
  study: string | null;
  reels: string | null;
}

interface PrayerRow {
  prayer_name: string;
  status: string;
  location: string | null;
}

function toValues(row: CheckinRow, prayers: PrayerRow[]): CheckinValues {
  return {
    diet: row.diet,
    sleep: row.sleep,
    quran: row.quran,
    study: row.study,
    reels: row.reels,
    prayers: prayers.map((p) => ({
      name: p.prayer_name as PrayerName,
      status: p.status as PrayerStatus,
      location: p.location as PrayerLocation | null,
    })),
  };
}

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
      existing: null,
      history: [],
      isDay1: false,
      scored: null,
      descriptions: {},
    };
  }

  const supabase = await createClient();
  const [today, descriptions] = await Promise.all([
    getCairoToday(),
    getTaskDescriptions(),
  ]);
  const roundStarted = new Date(round.started_at).getTime() <= Date.now();
  const yesterday = shiftDate(today, -1);

  // Yesterday stays editable until 03:00 Cairo; if it is still editable and
  // has no row yet, the form targets it (last chance), otherwise today.
  let yesterdayEditable = false;
  let yesterdayRow: CheckinRow | null = null;
  if (roundStarted) {
    const { data: editable } = await supabase.rpc("checkin_date_is_editable", {
      p_date: yesterday,
    });
    yesterdayEditable = editable === true;
    const { data: row } = await supabase
      .from("daily_checkins")
      .select("id, date, diet, sleep, quran, study, reels")
      .eq("participant_id", participantId)
      .eq("round_id", round.id)
      .eq("date", yesterday)
      .maybeSingle();
    yesterdayRow = (row as CheckinRow | null) ?? null;
  }
  const targetDate = yesterdayEditable && !yesterdayRow ? yesterday : today;

  const { data: targetRow } = await supabase
    .from("daily_checkins")
    .select("id, date, diet, sleep, quran, study, reels")
    .eq("participant_id", participantId)
    .eq("round_id", round.id)
    .eq("date", targetDate)
    .maybeSingle();
  const target = (targetRow as CheckinRow | null) ?? null;

  let targetPrayers: PrayerRow[] = [];
  if (target) {
    const { data: prayers } = await supabase
      .from("prayer_checkins")
      .select("prayer_name, status, location")
      .eq("checkin_id", target.id);
    targetPrayers = (prayers as PrayerRow[] | null) ?? [];
  }

  const { data: rows } = await supabase
    .from("daily_checkins")
    .select("id, date, diet, sleep, quran, study, reels")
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
      .select("checkin_id, prayer_name, status, location")
      .in("checkin_id", ids);
    allPrayers = (prayers as (PrayerRow & { checkin_id: string })[] | null) ?? [];
  }
  const byCheckin = new Map<string, PrayerRow[]>();
  for (const p of allPrayers) {
    const list = byCheckin.get(p.checkin_id ?? "") ?? [];
    list.push(p);
    byCheckin.set(p.checkin_id ?? "", list);
  }
  const history: HistoryEntry[] = checkins.map((c) => ({
    date: c.date,
    values: toValues(c, byCheckin.get(c.id) ?? []),
  }));

  let scored: CheckinPageState["scored"] = null;
  if (target) {
    const { data: score } = await supabase
      .from("daily_scores")
      .select("confirmed_total, displayed_total")
      .eq("participant_id", participantId)
      .eq("round_id", round.id)
      .eq("date", targetDate)
      .maybeSingle();
    const s = score as { confirmed_total: number | string; displayed_total: number | string } | null;
    if (s) {
      scored = { confirmed: Number(s.confirmed_total), displayed: Number(s.displayed_total) };
    }
  }

  return {
    round: { id: round.id, started_at: round.started_at },
    roundStarted,
    today,
    targetDate,
    isTargetToday: targetDate === today,
    existing: target ? toValues(target, targetPrayers) : null,
    history,
    isDay1: cairoDateOf(round.started_at) === today,
    scored,
    descriptions,
  };
}
