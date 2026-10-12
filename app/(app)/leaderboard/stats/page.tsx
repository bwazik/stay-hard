import { redirect } from "next/navigation";
import { getCurrentParticipant } from "@/lib/auth/actions";
import { cairoDayOf, getActiveRound, isRoundStarted } from "@/lib/dashboard";
import { isLeaderboardHidden } from "@/lib/settings";
import { getRoundStats, type StatBadge } from "@/lib/stats";
import { AvatarZoom } from "@/components/ui/avatar-zoom";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { StickyBackButton } from "@/components/ui/sticky-back-button";

// Cache for 60 s — prevents repeated server renders on every navigation
export const revalidate = 60;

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

// ─── Category meta ────────────────────────────────────────────────────────────
const CATEGORY_SECTIONS = [
  {
    key: "prayers",
    title: "أبطال الصلاة والفرائض",
    color: "text-sky-500",
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        strokeWidth="2"
        stroke="currentColor"
        className="w-5 h-5"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 3v2.25m6.364.386-1.591 1.591M21 12h-2.25m-.386 6.364-1.591-1.591M12 18.75V21m-4.773-4.227-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0Z"
        />
      </svg>
    ),
  },
  {
    key: "sunnah",
    title: "أبطال النوافل والذكر",
    color: "text-violet-500",
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        strokeWidth="2"
        stroke="currentColor"
        className="w-5 h-5"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z"
        />
      </svg>
    ),
  },
  {
    key: "productivity",
    title: "أبطال الإنتاجية والعزيمة",
    color: "text-emerald-500",
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        strokeWidth="2"
        stroke="currentColor"
        className="w-5 h-5"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z"
        />
      </svg>
    ),
  },
  {
    key: "records",
    title: "أرقام قياسية وتحديات",
    color: "text-amber-500",
    icon: (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
        strokeWidth="2"
        stroke="currentColor"
        className="w-5 h-5"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M16.5 18.75h-9m9 0a3 3 0 0 1 3 3h-15a3 3 0 0 1 3-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 0 1-.982-3.172M9.497 14.25a7.454 7.454 0 0 0 .981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 0 0 7.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.726 6.726 0 0 0 2.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.492a46.32 46.32 0 0 1 2.916.52 6.003 6.003 0 0 1-5.395 4.972m0 0a6.726 6.726 0 0 1-2.749 1.35m0 0a6.772 6.772 0 0 1-3.044 0"
        />
      </svg>
    ),
  },
] as const;

// ─── Badge card ───────────────────────────────────────────────────────────────
function BadgeCard({ badge }: { badge: StatBadge }) {
  const hasWinner = badge.winners.length > 0;
  const multipleWinners = badge.winners.length > 1;

  return (
    <div className="liquid-glass rounded-[1.5rem] p-4 border border-black/5 dark:border-white/10 shadow-sm space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black text-gray-900 dark:text-white">
            {badge.title}
          </p>
          <p className="text-[10px] text-gray-400 dark:text-gray-500 font-bold mt-0.5 leading-tight">
            {badge.description}
          </p>
        </div>
      </div>

      {/* Winner(s) */}
      {!hasWinner ? (
        <div className="flex items-center gap-2 py-1">
          <div className="w-9 h-9 rounded-full bg-black/5 dark:bg-white/5 flex items-center justify-center shrink-0">
            <span className="text-base">⏳</span>
          </div>
          <p className="text-xs font-bold text-gray-400">
            في انتظار الفحل الأول...
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {/* Gold winner(s) */}
          <div className={`${multipleWinners ? "space-y-2" : ""}`}>
            {badge.winners.map((w) => (
              <div
                key={w.participantId}
                className="flex items-center gap-2.5 bg-amber-400/10 border border-amber-400/20 rounded-2xl p-2.5"
              >
                <div className="relative">
                  <AvatarZoom name={w.name} src={w.avatarUrl} size="sm" />
                  <span className="absolute -top-1 -right-1 text-sm leading-none pointer-events-none">
                    🥇
                  </span>
                </div>
                <span className="flex-1 min-w-0 text-sm font-black text-gray-900 dark:text-white truncate">
                  {w.name}
                </span>
                <div className="text-left shrink-0">
                  <span
                    dir="ltr"
                    className="text-base font-black text-banhafade-accent"
                  >
                    {w.score.toLocaleString("ar-EG")}
                  </span>
                  <p className="text-[9px] text-gray-400 font-bold text-left">
                    {badge.unit}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Runner-up */}
          {badge.runnerUp && (
            <div className="flex items-center gap-2.5 rounded-2xl p-2 opacity-70">
              <div className="relative">
                <AvatarZoom
                  name={badge.runnerUp.name}
                  src={badge.runnerUp.avatarUrl}
                  size="xs"
                />
                <span className="absolute -top-0.5 -right-0.5 text-xs leading-none pointer-events-none">
                  🥈
                </span>
              </div>
              <span className="flex-1 min-w-0 text-xs font-bold text-gray-600 dark:text-gray-400 truncate">
                {badge.runnerUp.name}
              </span>
              <span
                dir="ltr"
                className="text-xs font-black text-gray-500 shrink-0"
              >
                {badge.runnerUp.score.toLocaleString("ar-EG")} {badge.unit}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────
export default async function StatsPage() {
  const participant = await getCurrentParticipant();
  if (!participant) return null;

  if (await isLeaderboardHidden()) {
    redirect("/home");
  }

  let round = null;
  let stats: StatBadge[] = [];
  let loadError = false;

  try {
    round = await getActiveRound();
    if (round && isRoundStarted(round)) {
      stats = await getRoundStats(round.id);
    }
  } catch {
    loadError = true;
  }

  return (
    <div className="w-full">
      <StickyBackButton href="/leaderboard" />

      {/* Page header */}
      <div className="mb-6 mt-4">
        <h1 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">
          أوسمة التحدي
        </h1>
        {round && !loadError ? (
          <p className="text-sm text-gray-500 font-bold mt-1">
            الجولة النشطة — بدأت في {formatDay(cairoDayOf(round.started_at))}
          </p>
        ) : null}
      </div>

      <div className="pb-8 px-2 w-full space-y-8">
        {loadError ? (
          <GlassCard>
            <EmptyState title="تعذر تحميل الإحصائيات. حاول مرة أخرى." />
          </GlassCard>
        ) : !round ? (
          <GlassCard>
            <EmptyState title="لا توجد جولة نشطة حالياً" />
          </GlassCard>
        ) : !isRoundStarted(round) ? (
          <GlassCard>
            <EmptyState title="لم تبدأ الجولة بعد" />
          </GlassCard>
        ) : stats.length === 0 ? (
          <GlassCard>
            <EmptyState title="لا توجد بيانات كافية بعد" />
          </GlassCard>
        ) : (
          CATEGORY_SECTIONS.map((cat) => {
            const categoryBadges = stats.filter((b) => b.category === cat.key);
            if (categoryBadges.length === 0) return null;
            return (
              <section key={cat.key}>
                <div className="flex items-center gap-2 px-1 mb-4">
                  <span className={cat.color}>{cat.icon}</span>
                  <h2
                    className={`text-[11px] font-black ${cat.color} uppercase tracking-[0.2em] whitespace-nowrap`}
                  >
                    {cat.title}
                  </h2>
                  <div
                    className={`flex-1 h-px ${cat.color.replace("text-", "bg-")}/10`}
                  />
                </div>
                <div className="space-y-3">
                  {categoryBadges.map((badge) => (
                    <BadgeCard key={badge.key} badge={badge} />
                  ))}
                </div>
              </section>
            );
          })
        )}
      </div>
    </div>
  );
}
