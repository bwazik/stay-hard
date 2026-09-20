import "server-only";

// Weekly exercise reads — server-side only, caller's own session,
// RLS-enforced. The eligible week always comes from the
// current_cairo_week_start() helper (Saturday, Africa/Cairo); the client
// never supplies a date. Scoring (+20/0) stays server/database-side.

import { createClient } from "@/lib/supabase/server";
import { getActiveRound, getCheckinDate, getTaskDescriptions } from "@/lib/dashboard";

export interface ExerciseWeekRow {
  weekStart: string;
  committed: boolean | null;
}

export interface ExerciseState {
  round: { id: string; started_at: string } | null;
  roundStarted: boolean;
  /** Saturday starting the current eligible week (Cairo). */
  weekStart: string;
  /** Submissions allowed Friday (Cairo) only — user-directed override. */
  isFriday: boolean;
  current: ExerciseWeekRow | null;
  history: ExerciseWeekRow[];
  /** Admin-managed display text for the exercise task. */
  description: string;
}

export async function getExerciseState(
  participantId: string,
): Promise<ExerciseState> {
  const empty: ExerciseState = {
    round: null,
    roundStarted: false,
    weekStart: "",
    isFriday: false,
    current: null,
    history: [],
    description: "",
  };
  const round = await getActiveRound();
  if (!round) return empty;

  const supabase = await createClient();
  const [today, descriptions] = await Promise.all([
    getCheckinDate(),
    getTaskDescriptions(),
  ]);
  const { data: weekStart, error: weekError } = await supabase.rpc(
    "current_cairo_week_start",
  );
  if (weekError || typeof weekStart !== "string") {
    throw new Error("تعذر تحديد الأسبوع الحالي");
  }

  const { data: rows, error } = await supabase
    .from("weekly_exercise")
    .select("week_start_date, committed")
    .eq("participant_id", participantId)
    .eq("round_id", round.id)
    .order("week_start_date", { ascending: false })
    .limit(8);
  if (error) {
    throw new Error("تعذر تحميل تسجيل الرياضة");
  }
  const list = ((rows as { week_start_date: string; committed: boolean | null }[] | null) ?? []).map(
    (r) => ({ weekStart: r.week_start_date, committed: r.committed }),
  );

  return {
    round: { id: round.id, started_at: round.started_at },
    roundStarted: new Date(round.started_at).getTime() <= Date.now(),
    weekStart,
    // Friday (Cairo): Postgres dow Sunday=0 … Friday=5. Calendar math on the
    // server-provided date only — never browser time.
    isFriday: new Date(`${today}T00:00:00Z`).getUTCDay() === 5,
    current: list.find((r) => r.weekStart === weekStart) ?? null,
    history: list.filter((r) => r.weekStart !== weekStart),
    description: descriptions.exercise ?? "",
  };
}
