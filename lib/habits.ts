import "server-only";

// Bad-habit reads + streak replay — server-side only, caller's own session,
// RLS-enforced. No points are stored or trusted: confirmed/provisional state
// is recomputed from the raw bad_habit_checkins ledger on every load, so the
// ledger stays the single source of truth (replayable after any scoring fix).

import { createClient } from "@/lib/supabase/server";
import { getActiveRound, getCairoToday } from "@/lib/dashboard";

/** Arabic display labels keyed by the internal (English) habit name.
 *  Spec 02 explicitly allows a frontend string table; unknown names fall
 *  back to the raw name so admin-added habits never render blank. */
export const HABIT_NAMES_AR: Record<string, string> = {
  Smoking: "التدخين",
  "Vaping / Electronic Shisha": "الفيب / الشيشة الإلكترونية",
  "Pornography / Masturbation": "الإباحية والعادة السرية",
  Gossip: "الغيبة",
  Swearing: "السب والشتم",
  Lying: "الكذب",
};

export function habitLabel(name: string): string {
  return HABIT_NAMES_AR[name] ?? name;
}

export interface HabitCatalogEntry {
  id: string;
  name: string;
  pointsPerDay: number;
  active: boolean;
  description: string | null;
}

export interface RecentOutcome {
  date: string;
  avoided: boolean;
}

export interface HabitState {
  habitId: string;
  name: string;
  description: string | null;
  pointsPerDay: number;
  catalogActive: boolean;
  selected: boolean;
  selectionActive: boolean;
  /** Check-ins allowed only while selected AND catalog-active. */
  canCheckIn: boolean;
  confirmed: number;
  provisional: number;
  runLength: number;
  targetDate: string;
  isTargetToday: boolean;
  todayAvoided: boolean | null;
  recent: RecentOutcome[];
}

export interface HabitsPageState {
  round: { id: string; started_at: string } | null;
  roundStarted: boolean;
  today: string;
  habits: HabitState[];
  totals: { confirmed: number; provisional: number };
}

export interface LedgerRow {
  date: string;
  avoided: boolean;
}

function shiftDate(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * 4-day segment replay (docs/03-scoring-rules.md + the Day 1–7 worked example:
 * rule 72's "confirmed immediately" phrasing is superseded by the example and
 * the spec's own segment algorithm — segments of 4 confirm as units).
 * - success: run+1, provisional += ppd; every 4th folds the segment into
 *   confirmed and starts a fresh segment.
 * - failure: current segment's provisional is discarded; confirmed untouched.
 * - missing calendar day: breaks consecutiveness like a failure for the
 *   in-progress run (a non-row is not a success), confirmed untouched.
 */
export function replayStreak(
  rows: LedgerRow[],
  pointsPerDay: number,
): { confirmed: number; provisional: number; runLength: number } {
  const ordered = [...rows].sort((a, b) => (a.date < b.date ? -1 : 1));
  let confirmed = 0;
  let provisional = 0;
  let run = 0;
  let prevDate: string | null = null;
  for (const row of ordered) {
    if (prevDate !== null && shiftDate(prevDate, 1) !== row.date) {
      run = 0;
      provisional = 0;
    }
    if (row.avoided) {
      run += 1;
      provisional += pointsPerDay;
      if (run === 4) {
        confirmed += provisional;
        provisional = 0;
        run = 0;
      }
    } else {
      run = 0;
      provisional = 0;
    }
    prevDate = row.date;
  }
  return { confirmed, provisional, runLength: run };
}

interface SelectionRow {
  bad_habit_id: string;
  active: boolean;
}

interface CheckinRow {
  bad_habit_id: string;
  date: string;
  avoided: boolean;
}

export async function getHabitsPageState(
  participantId: string,
): Promise<HabitsPageState> {
  const empty: HabitsPageState = {
    round: null,
    roundStarted: false,
    today: "",
    habits: [],
    totals: { confirmed: 0, provisional: 0 },
  };
  const round = await getActiveRound();
  if (!round) return empty;

  const supabase = await createClient();
  const today = await getCairoToday();
  const roundStarted =
    new Date(round.started_at).getTime() <= Date.now();
  const yesterday = shiftDate(today, -1);

  const { data: catalogRows } = await supabase
    .from("bad_habits")
    .select("id, name, points_per_day, active, description")
    .order("name");
  const catalog = (
    (catalogRows as
      | { id: string; name: string; points_per_day: number | string; active: boolean; description: string | null }[]
      | null) ?? []
  ).map((c) => ({
    id: c.id,
    name: c.name,
    pointsPerDay: Number(c.points_per_day),
    active: c.active,
    description: c.description,
  }));

  const { data: selectionRows } = await supabase
    .from("participant_bad_habits")
    .select("bad_habit_id, active")
    .eq("participant_id", participantId);
  const selections = new Map(
    ((selectionRows as SelectionRow[] | null) ?? []).map((s) => [
      s.bad_habit_id,
      s.active,
    ]),
  );

  const { data: ledgerRows } = await supabase
    .from("bad_habit_checkins")
    .select("bad_habit_id, date, avoided")
    .eq("participant_id", participantId)
    .eq("round_id", round.id)
    .order("date");
  const ledger = (ledgerRows as CheckinRow[] | null) ?? [];
  const ledgerByHabit = new Map<string, LedgerRow[]>();
  for (const row of ledger) {
    const list = ledgerByHabit.get(row.bad_habit_id) ?? [];
    list.push({ date: row.date, avoided: row.avoided });
    ledgerByHabit.set(row.bad_habit_id, list);
  }

  // Shown = active catalog ∪ ever-selected (a deactivated habit keeps its
  // history visible but takes no new check-ins).
  const shown = catalog.filter(
    (c) => c.active || selections.has(c.id),
  );

  let yesterdayEditable = false;
  if (roundStarted) {
    const { data: editable } = await supabase.rpc("checkin_date_is_editable", {
      p_date: yesterday,
    });
    yesterdayEditable = editable === true;
  }

  const habits: HabitState[] = shown.map((c) => {
    const rows = ledgerByHabit.get(c.id) ?? [];
    const { confirmed, provisional, runLength } = replayStreak(
      rows,
      c.pointsPerDay,
    );
    const selectionActive = selections.get(c.id) ?? false;
    const selected = selections.has(c.id);
    const canCheckIn = roundStarted && selected && selectionActive && c.active;
    const hasYesterday = rows.some((r) => r.date === yesterday);
    const targetDate =
      yesterdayEditable && !hasYesterday ? yesterday : today;
    const todayRow = rows.find((r) => r.date === targetDate) ?? null;
    const recent = [...rows]
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 7);
    return {
      habitId: c.id,
      name: c.name,
      description: c.description,
      pointsPerDay: c.pointsPerDay,
      catalogActive: c.active,
      selected,
      selectionActive,
      canCheckIn,
      confirmed,
      provisional,
      runLength,
      targetDate,
      isTargetToday: targetDate === today,
      todayAvoided: todayRow ? todayRow.avoided : null,
      recent,
    };
  });

  return {
    round: { id: round.id, started_at: round.started_at },
    roundStarted,
    today,
    habits,
    totals: {
      confirmed: habits.reduce((s, h) => s + h.confirmed, 0),
      provisional: habits.reduce((s, h) => s + h.provisional, 0),
    },
  };
}
