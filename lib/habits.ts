import "server-only";

// Bad-habit reads + streak replay — server-side only, caller's own session,
// RLS-enforced. No points are stored or trusted: confirmed/provisional state
// is recomputed from the raw bad_habit_checkins ledger (+ violation hits) on
// every load, so the ledger stays the single source of truth (replayable
// after any scoring fix). Mirrors engine v3 semantics (migration 39).

import { createClient } from "@/lib/supabase/server";
import { getActiveRound, getCheckinDate } from "@/lib/dashboard";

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

export interface ViolationOption {
  id: string;
  phrase: string;
  breaksStreak: boolean;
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
  /** Violation ids selected for the target date (empty when avoided/null). */
  todayHits: string[];
  /** Active catalog options for the slip picker. */
  violations: ViolationOption[];
  recent: RecentOutcome[];
}

export interface HabitsPageState {
  round: { id: string; started_at: string } | null;
  roundStarted: boolean;
  today: string;
  habits: HabitState[];
  totals: { confirmed: number; provisional: number };
}

/** Day state: 1 = success, 0 = failure, 2 = neutral (mild-only slip). */
export interface LedgerDay {
  date: string;
  state: 1 | 0 | 2;
}

function shiftDate(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * 4-day segment replay (docs/03-scoring-rules.md v2 + engine v3).
 * - success: run+1, provisional += ppd; every 4th folds into confirmed.
 * - failure: current segment's provisional discarded; confirmed untouched.
 * - neutral: skipped entirely — no points, no reset, consecutiveness across
 *   it preserved (matches the engine's CONTINUE semantics).
 * - missing calendar day: breaks the run like a failure for the open segment.
 */
export function replayStreak(
  rows: LedgerDay[],
  pointsPerDay: number,
): { confirmed: number; provisional: number; runLength: number } {
  const ordered = [...rows].sort((a, b) => (a.date < b.date ? -1 : 1));
  let confirmed = 0;
  let provisional = 0;
  let run = 0;
  let prevDate: string | null = null;
  const mildPoints = Math.ceil(pointsPerDay / 2);
  for (const row of ordered) {
    if (prevDate !== null && shiftDate(prevDate, 1) !== row.date) {
      run = 0;
      provisional = 0;
    }
    if (row.state === 1 || row.state === 2) {
      run += 1;
      provisional += row.state === 1 ? pointsPerDay : mildPoints;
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
  id: string;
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
  const today = await getCheckinDate();
  const roundStarted =
    new Date(round.started_at).getTime() <= Date.now();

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
    .select("id, bad_habit_id, date, avoided")
    .eq("participant_id", participantId)
    .eq("round_id", round.id)
    .order("date");
  const ledger = (ledgerRows as CheckinRow[] | null) ?? [];

  // Violation hits for this round's check-ins + active catalog options.
  const checkinIds = ledger.map((r) => r.id);
  const hitsByCheckin = new Map<string, { violationId: string; breaks: boolean }[]>();
  if (checkinIds.length > 0) {
    const { data: hitRows } = await supabase
      .from("bad_habit_violation_hits")
      .select("checkin_id, violation_id, bad_habit_violations!inner(breaks_streak)")
      .in("checkin_id", checkinIds);
    for (const h of ((hitRows as {
      checkin_id: string;
      violation_id: string;
      bad_habit_violations: { breaks_streak: boolean } | { breaks_streak: boolean }[];
    }[] | null) ?? [])) {
      const v = Array.isArray(h.bad_habit_violations)
        ? h.bad_habit_violations[0]
        : h.bad_habit_violations;
      const list = hitsByCheckin.get(h.checkin_id) ?? [];
      list.push({ violationId: h.violation_id, breaks: v?.breaks_streak ?? true });
      hitsByCheckin.set(h.checkin_id, list);
    }
  }
  const { data: violationRows } = await supabase
    .from("bad_habit_violations")
    .select("id, bad_habit_id, phrase, breaks_streak")
    .eq("active", true)
    .order("phrase");
  const violationsByHabit = new Map<string, ViolationOption[]>();
  for (const v of ((violationRows as {
    id: string; bad_habit_id: string; phrase: string; breaks_streak: boolean;
  }[] | null) ?? [])) {
    const list = violationsByHabit.get(v.bad_habit_id) ?? [];
    list.push({ id: v.id, phrase: v.phrase, breaksStreak: v.breaks_streak });
    violationsByHabit.set(v.bad_habit_id, list);
  }

  const ledgerByHabit = new Map<string, { id: string; date: string; avoided: boolean }[]>();
  for (const row of ledger) {
    const list = ledgerByHabit.get(row.bad_habit_id) ?? [];
    list.push({ id: row.id, date: row.date, avoided: row.avoided });
    ledgerByHabit.set(row.bad_habit_id, list);
  }

  // Shown = active catalog ∪ ever-selected (a deactivated habit keeps its
  // history visible but takes no new check-ins).
  const shown = catalog.filter(
    (c) => c.active || selections.has(c.id),
  );

  const habits: HabitState[] = shown.map((c) => {
    const rows = ledgerByHabit.get(c.id) ?? [];
    const days: LedgerDay[] = rows.map((r) => {
      if (r.avoided) return { date: r.date, state: 1 as const };
      const hits = hitsByCheckin.get(r.id) ?? [];
      if (hits.length === 0 || hits.some((h) => h.breaks)) {
        return { date: r.date, state: 0 as const };
      }
      return { date: r.date, state: 2 as const };
    });
    const { confirmed, provisional, runLength } = replayStreak(
      days,
      c.pointsPerDay,
    );
    const selectionActive = selections.get(c.id) ?? false;
    const selected = selections.has(c.id);
    const canCheckIn = roundStarted && selected && selectionActive && c.active;
    const targetDate = today;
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
      todayHits: todayRow ? (hitsByCheckin.get(todayRow.id) ?? []).map((h) => h.violationId) : [],
      violations: violationsByHabit.get(c.id) ?? [],
      recent: recent.map((r) => ({ date: r.date, avoided: r.avoided })),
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
