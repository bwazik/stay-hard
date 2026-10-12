import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentParticipant } from "@/lib/auth/actions";
import { cairoDayOf, getActiveRound, getLeaderboard, isRoundStarted } from "@/lib/dashboard";
import { isLeaderboardHidden } from "@/lib/settings";
import { AvatarZoom } from "@/components/ui/avatar-zoom";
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

  if (await isLeaderboardHidden()) {
    redirect("/home");
  }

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
        {/* Stats & Badges Banner */}
        {round && isRoundStarted(round) && (
          <Link
            href="/leaderboard/stats"
            className="block liquid-glass rounded-[1.5rem] p-4 border border-banhafade-accent/20 bg-banhafade-accent/5 liquid-button transition-all active:scale-[0.98] shadow-sm"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-banhafade-accent flex items-center justify-center shrink-0 shadow">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="1.8" stroke="currentColor" className="w-5 h-5 text-white">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 18.75h-9m9 0a3 3 0 0 1 3 3h-15a3 3 0 0 1 3-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 0 1-.982-3.172M9.497 14.25a7.454 7.454 0 0 0 .981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 0 0 7.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.726 6.726 0 0 0 2.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.492a46.32 46.32 0 0 1 2.916.52 6.003 6.003 0 0 1-5.395 4.972m0 0a6.726 6.726 0 0 1-2.749 1.35m0 0a6.772 6.772 0 0 1-3.044 0" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-black text-gray-900 dark:text-white leading-tight">
                  أوسمة وإحصائيات التحدي
                </p>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 font-bold mt-0.5">
                  أبطال الصلاة، قيام الليل، السنن، القرآن، الدراسة، والمزيد...
                </p>
              </div>
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2.5" stroke="currentColor" className="w-3.5 h-3.5 text-gray-400 rtl:rotate-180 shrink-0">
                <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
              </svg>
            </div>
          </Link>
        )}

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
                  <AvatarZoom name={entry.name} size="sm" src={entry.avatar} />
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
