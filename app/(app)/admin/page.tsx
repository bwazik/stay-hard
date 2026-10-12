import { redirect } from "next/navigation";

import { getCurrentParticipant } from "@/lib/auth/actions";
import { getAllAdjustments, getAllHabits, getAllParticipants, getAllRounds, getRoundScoringConfig } from "@/lib/admin";
import { cairoDayOf, getActiveRound, getTaskDescriptions } from "@/lib/dashboard";
import { formatCairoDay } from "@/lib/dates";
import { GlassCard } from "@/components/ui/glass-card";
import { SegmentedTabs } from "@/components/ui/segmented-tabs";
import { StickyBackButton } from "@/components/ui/sticky-back-button";
import { AdjustmentManager } from "./adjustment-forms";
import { BroadcastManager } from "./broadcast-form";
import { CheckinsReview } from "./checkins-review";
import { HabitsManager } from "./habit-forms";
import { ParticipantsManager } from "./participant-forms";
import { RoundsManager } from "./rounds-forms";
import { ScoringManager } from "./scoring-forms";
import { TasksManager } from "./task-forms";

import { isLeaderboardHidden } from "@/lib/settings";
import { LeaderboardVisibilityToggle } from "./leaderboard-visibility-toggle";

function AdminHeading() {
  return (
    <div className="mb-6 mt-4">
      <h1 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">
        الإدارة
      </h1>
      <p className="text-sm text-gray-500 font-bold mt-1">
        إدارة المشاركين والعادات والنقاط والجولات
      </p>
    </div>
  );
}

// Admin panel (Phase 5): five sections behind bookings-style segmented
// tabs — review first, destructive rounds last. Double-guarded: reachable
// only via settings for admins AND redirected here; every mutation
// re-checks the admin role server-side in its action.
export default async function AdminPage() {
  const participant = await getCurrentParticipant();
  if (!participant || participant.role !== "admin" || participant.status !== "active") {
    redirect("/home");
  }

  let participants = null;
  let habits = null;
  let scoring = null;
  let rounds = null;
  let adjustments = null;
  let taskTexts: Record<string, string> = {};
  let roundId: string | null = null;
  let leaderboardHidden = false;
  try {
    const round = await getActiveRound();
    roundId = round ? round.id : null;
    const [p, h, r, adj, tt, lh] = await Promise.all([
      getAllParticipants(),
      getAllHabits(),
      getAllRounds(),
      getAllAdjustments(),
      getTaskDescriptions(),
      isLeaderboardHidden(),
    ]);
    participants = p;
    habits = h;
    rounds = r;
    adjustments = adj;
    taskTexts = tt;
    leaderboardHidden = lh;
    scoring = roundId ? await getRoundScoringConfig(roundId) : null;
  } catch {
    return (
      <div className="w-full">
        <StickyBackButton href="/settings" />
        <AdminHeading />
        <div className="pt-4 pb-8 px-2 w-full">
          <GlassCard className="text-center">
            <p className="text-sm font-bold text-gray-600 dark:text-gray-300">
              تعذر تحميل بيانات الإدارة. حاول مرة أخرى.
            </p>
          </GlassCard>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      <StickyBackButton href="/settings" />
      <AdminHeading />
      <div className="pb-8 px-2 w-full space-y-6">
        <LeaderboardVisibilityToggle initialHidden={leaderboardHidden} />
        <SegmentedTabs
          tabs={[
            {
              id: "review",
              label: "المراجعة",
              content: (
                <CheckinsReview
                  rounds={rounds.map((r) => ({
                    id: r.id,
                    label: `جولة ${formatCairoDay(cairoDayOf(r.started_at))}${r.is_active ? " (نشطة)" : " (منتهية)"}`,
                  }))}
                  participants={participants.map((p) => ({
                    id: p.id,
                    name: p.name,
                  }))}
                  activeRoundId={roundId ?? ""}
                />
              ),
            },
            {
              id: "people",
              label: "الناس",
              content: <ParticipantsManager initial={participants} />,
            },
            {
              id: "content",
              label: "المحتوى",
              content: (
                <div className="space-y-6">
                  <HabitsManager initial={habits} />
                  <TasksManager initial={taskTexts} />
                </div>
              ),
            },
            {
              id: "points",
              label: "النقاط",
              content: (
                <div className="space-y-6">
                  <div>
                    {roundId && scoring ? (
                      <ScoringManager
                        roundId={roundId}
                        initial={scoring.values}
                        initialized={scoring.initialized}
                      />
                    ) : (
                      <GlassCard className="text-center">
                        <p className="text-sm font-bold text-gray-600 dark:text-gray-300">
                          لا توجد جولة نشطة حالياً
                        </p>
                      </GlassCard>
                    )}
                  </div>
                  <AdjustmentManager
                    participants={participants}
                    rounds={rounds}
                    activeRoundId={roundId}
                    initialAdjustments={adjustments}
                  />
                </div>
              ),
            },
            {
              id: "rounds",
              label: "الجولات",
              content: <RoundsManager initial={rounds} />,
            },
            {
              id: "broadcast",
              label: "البث",
              content: <BroadcastManager />,
            },
          ]}
        />
      </div>
    </div>
  );
}
