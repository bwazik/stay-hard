import { getCurrentParticipant } from "@/lib/auth/actions";
import { cairoDayOf, getActiveRound, getLeaderboard, isRoundStarted } from "@/lib/dashboard";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";

function formatDay(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("ar-EG", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Public leaderboard for the active round. Server Component: totals come
// exclusively from the round_totals view (authoritative, uncapped), names
// from the public id/name projection. No private data is selected anywhere
// on this page. Guard lives in the (app) layout.
export default async function LeaderboardPage() {
  const participant = await getCurrentParticipant();
  if (!participant) return null;

  let round = null;
  let loadError = false;
  try {
    round = await getActiveRound();
  } catch {
    loadError = true;
  }

  let entries: Awaited<ReturnType<typeof getLeaderboard>> | null = null;
  if (!loadError && round && isRoundStarted(round)) {
    try {
      entries = await getLeaderboard(round.id);
    } catch {
      entries = null;
      loadError = true;
    }
  }

  const showBoard =
    !loadError && round && isRoundStarted(round) && entries !== null;

  return (
    <div className="w-full">
      <div className="mb-6 mt-4">
        <h1 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">
          الترتيب
        </h1>
        {round && !loadError ? (
          <p className="text-sm text-gray-500 font-bold mt-1">
            الجولة النشطة — بدأت في {formatDay(cairoDayOf(round.started_at))}
          </p>
        ) : null}
      </div>

      <div className="pb-8 px-2 w-full space-y-4">
        {loadError ? (
          <GlassCard>
            <EmptyState title="تعذر تحميل الترتيب. حاول مرة أخرى." />
          </GlassCard>
        ) : !round ? (
          <GlassCard>
            <EmptyState title="لا توجد جولة نشطة حالياً" />
          </GlassCard>
        ) : !isRoundStarted(round) ? (
          <GlassCard>
            <EmptyState title="لم تبدأ الجولة بعد" />
          </GlassCard>
        ) : entries === null || !showBoard ? (
          <GlassCard>
            <EmptyState title="تعذر تحميل الترتيب. حاول مرة أخرى." />
          </GlassCard>
        ) : entries.length === 0 ? (
          <GlassCard>
            <EmptyState title="لا يوجد مشاركون في هذه الجولة بعد" />
          </GlassCard>
        ) : (
          <ol className="space-y-2">
            {entries.map((entry) => {
              const isMe = entry.participantId === participant.id;
              const topThree = entry.rank <= 3;
              return (
                <li
                  key={entry.participantId}
                  className={
                    "liquid-transition relative overflow-hidden backdrop-blur-2xl rounded-[1.5rem] p-4 shadow-sm flex items-center gap-3 " +
                    (isMe
                      ? "border-2 border-banhafade-accent bg-banhafade-accent/5 dark:bg-banhafade-accent/10"
                      : "border border-black/5 dark:border-white/10 bg-white/70 dark:bg-[#1c1c1e]/70")
                  }
                >
                  <Avatar name={entry.name} size="sm" src={entry.avatar} />
                  <span className="flex-1 min-w-0 truncate text-sm font-black text-gray-900 dark:text-white">
                    {entry.name}
                  </span>
                  {isMe ? <Badge color="accent">أنت</Badge> : null}
                  <Badge color={topThree ? "accent" : "gray"}>
                    <span dir="ltr">{entry.rank}</span>
                  </Badge>
                  <span
                    dir="ltr"
                    className="shrink-0 text-lg font-black text-banhafade-accent"
                  >
                    {entry.total}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
