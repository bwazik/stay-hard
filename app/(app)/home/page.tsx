import Link from "next/link";

import { getCurrentParticipant } from "@/lib/auth/actions";
import { avatarPublicUrl } from "@/lib/avatars";
import {
  cairoDayOf,
  getHomeDashboard,
  getLeaderboard,
  type HomeDashboard,
} from "@/lib/dashboard";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { InfoCard } from "@/components/ui/info-card";
import { IosButton } from "@/components/ui/ios-button";
import { SectionHeader } from "@/components/ui/section-header";
import { StatBubble } from "@/components/ui/stat-bubble";

function formatDay(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  // timeZone pinned: YYYY-MM-DD inputs are Cairo calendar dates and must
  // render identically regardless of server timezone.
  return parsed.toLocaleDateString("ar-EG", {
    timeZone: "Africa/Cairo",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-white/70 dark:bg-[#1c1c1e]/70 backdrop-blur-2xl rounded-[2rem] p-5 shadow-sm border border-black/5 dark:border-white/10">
      {children}
    </section>
  );
}

function TaskRow({ label, badge }: { label: string; badge: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-sm font-bold text-gray-900 dark:text-white">
        {label}
      </span>
      {badge}
    </div>
  );
}

const clockIcon = (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth="2.5"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
    />
  </svg>
);

const checkIcon = (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth="2.5"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="m4.5 12.75 6 6 9-13.5"
    />
  </svg>
);

const lockIcon = (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth="2.5"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
    />
  </svg>
);

const trophyIcon = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="2"
    stroke="currentColor"
    className="w-3.5 h-3.5"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M16.5 18.75h-9m9 0a3 3 0 0 1 3 3h-15a3 3 0 0 1 3-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.007 0H9.497m5.007 0a7.454 7.454 0 0 1-.982-3.172M9.497 14.25a7.454 7.454 0 0 0 .981-3.172M5.25 4.236c-.982.143-1.954.317-2.916.52A6.003 6.003 0 0 0 7.73 9.728M5.25 4.236V4.5c0 2.108.966 3.99 2.48 5.228M5.25 4.236V2.721C7.456 2.41 9.71 2.25 12 2.25c2.291 0 4.545.16 6.75.47v1.516M7.73 9.728a6.003 6.003 0 0 0 2.748 1.35m8.272-6.842V4.5c0 2.108-.966 3.99-2.48 5.228m2.48-5.228a48.32 48.32 0 0 1-3.478 1.192m8.272-6.842V2.721c-2.205-.31-4.459-.47-6.75-.47-2.29 0-4.545.16-6.75.47"
    />
  </svg>
);

const calendarIcon = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="1.5"
    stroke="currentColor"
    className="size-6"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"
    />
  </svg>
);

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <StatBubble>
      <span
        dir="ltr"
        className="text-sm font-black text-gray-900 dark:text-white"
      >
        {value}
      </span>
      <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 whitespace-nowrap">
        {label}
      </span>
    </StatBubble>
  );
}

// Main daily dashboard (Server Component). Guard lives in the (app) layout;
// every number below is a stored server result (view rows, cache sums,
// counts) — no scoring rule is re-implemented here.
export default async function HomePage() {
  const participant = await getCurrentParticipant();
  if (!participant) return null;

  let dash: HomeDashboard | null = null;
  let rank: { rank: number; participants: number } | null = null;
  try {
    dash = await getHomeDashboard(participant.id);
    if (dash.round && dash.roundStarted) {
      // Rank from the same leaderboard source (active-only, competition
      // ranking) so the dashboard never disagrees with /leaderboard.
      const board = await getLeaderboard(dash.round.id);
      const me = board.find((e) => e.participantId === participant.id);
      if (me) {
        rank = { rank: me.rank, participants: board.length };
      }
    }
  } catch {
    return (
      <div className="w-full">
        <div className="pt-4 pb-8 px-2 w-full">
          <Card>
            <EmptyState
              title="تعذر تحميل البيانات"
              description="حاول مرة أخرى لاحقاً"
            />
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Brand + greeting hero (Fadebook home pattern: no sticky page header) */}
      <div className="px-4 pt-[calc(1rem+env(safe-area-inset-top))] pb-6">
        <div className="flex items-center justify-between mb-8">
          <div>
            <p className="text-[15px] font-black text-banhafade-accent uppercase tracking-[0.2em]">
              Stay Hard
            </p>
            <h2 className="text-2xl font-black text-gray-900 dark:text-white tracking-tight mt-1">
              بونجور يا {firstNameOf(participant.name)}
            </h2>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/settings"
              aria-label="الإعدادات"
              className="liquid-button rounded-full"
            >
              <Avatar
                name={participant.name}
                size="md"
                src={avatarPublicUrl(participant.avatar_path)}
              />
            </Link>
          </div>
        </div>

        {!dash.round || !dash.roundStarted ? null : (
          <p className="text-gray-500 dark:text-gray-400 font-bold mt-1">
            {formatDay(dash.today)} · اليوم {dash.challengeDay ?? "—"} من التحدي
          </p>
        )}
      </div>

      <div className="pb-8 px-2 w-full space-y-5">
        {!dash.round ? (
          <Card>
            <EmptyState
              icon={calendarIcon}
              title="لا توجد جولة نشطة حالياً"
              description="انتظر إعلان المشرف عن بداية الجولة الجديدة"
            />
          </Card>
        ) : !dash.roundStarted ? (
          <InfoCard
            className=""
            color="amber"
            icon={clockIcon}
            title={
              dash.daysUntilStart === 1
                ? "الجولة تبدأ غداً"
                : `الجولة تبدأ خلال ${dash.daysUntilStart ?? "—"} أيام`
            }
            subtitle={formatDay(cairoDayOf(dash.round.started_at))}
          />
        ) : (
          <>
            {/* Score hero */}
            <Card>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-black text-banhafade-accent uppercase tracking-[0.2em]">
                    مجموع نقاطك
                  </p>
                  <p
                    dir="ltr"
                    className="mt-1 text-4xl font-black tracking-tighter text-banhafade-accent"
                  >
                    {dash.total}
                  </p>
                </div>
                {rank ? (
                  <Link
                    href="/leaderboard"
                    className="liquid-button shrink-0 mt-1"
                  >
                    <Badge color="accent">
                      <span className="flex items-center gap-1">
                        {trophyIcon}
                        <span>
                          المركز {rank.rank} من {rank.participants}
                        </span>
                      </span>
                    </Badge>
                  </Link>
                ) : null}
              </div>
              <div className="mt-4 flex gap-2 overflow-x-auto no-scrollbar snap-x -mx-5 px-5 pb-1">
                <Stat
                  value={String(dash.habitsConfirmed)}
                  label="عادات مثبتة"
                />
                <Stat
                  value={String(dash.habitsProvisional)}
                  label="عادات مؤقتة"
                />
                <Stat
                  value={String(dash.exerciseWeeksDone)}
                  label="أسابيع رياضية"
                />
                <Stat
                  value={
                    dash.adjustmentsCount === 0
                      ? "لا يوجد"
                      : `${dash.adjustmentsSum >= 0 ? "+" : ""}${dash.adjustmentsSum}`
                  }
                  label="تعديلات المشرف"
                />
              </div>
            </Card>

            {/* Day status banner */}
            {(() => {
              const done =
                dash.remaining.prayersSubmitted +
                (dash.remaining.diet ? 1 : 0) +
                (dash.remaining.sleep || !dash.remaining.sleepApplicable
                  ? 1
                  : 0) +
                (dash.remaining.quran ? 1 : 0) +
                (dash.remaining.study ? 1 : 0) +
                (dash.remaining.reels ? 1 : 0);
              const total = 5 + 1 + 1 + 1 + 1 + 1; // prayers + diet + sleep + quran + study + reels
              const left = total - done;
              if (!dash.todayEditable) {
                return (
                  <InfoCard
                    className=""
                    color="red"
                    icon={lockIcon}
                    title="اليوم مغلق"
                    subtitle="انتهت مهلة التسجيل — الثالثة فجراً بتوقيت القاهرة"
                  />
                );
              }
              if (left === 0) {
                return (
                  <InfoCard
                    className=""
                    icon={checkIcon}
                    title="يومك مكتمل"
                    subtitle="سجلت كل مهام اليوم — استمر"
                  />
                );
              }
              return (
                <InfoCard
                  className=""
                  href="/challenge"
                  icon={clockIcon}
                  title={
                    dash.hasTodayRow
                      ? "أكمل تسجيل اليوم"
                      : "سجّل يومك قبل الثالثة فجراً"
                  }
                  subtitle={`متبقٍ ${left} من ${total} مهام`}
                />
              );
            })()}

            {/* Today's checklist */}
            <div>
              <SectionHeader title="تسجيل اليوم" />
              <Card>
                <div className="divide-y divide-black/5 dark:divide-white/10">
                  <TaskRow
                    label="الصلوات"
                    badge={
                      dash.remaining.prayersSubmitted >= 5 ? (
                        <Badge color="success">مكتملة</Badge>
                      ) : (
                        <Badge color="pending">
                          <span dir="ltr">
                            {dash.remaining.prayersSubmitted}/5
                          </span>
                        </Badge>
                      )
                    }
                  />
                  <TaskRow
                    label="النظام الغذائي"
                    badge={
                      dash.remaining.diet ? (
                        <Badge color="success">تم</Badge>
                      ) : (
                        <Badge color="pending">متبقٍ</Badge>
                      )
                    }
                  />
                  <TaskRow
                    label="النوم"
                    badge={
                      !dash.remaining.sleepApplicable ? (
                        <Badge color="gray">غير مطلوب اليوم</Badge>
                      ) : dash.remaining.sleep ? (
                        <Badge color="success">تم</Badge>
                      ) : (
                        <Badge color="pending">متبقٍ</Badge>
                      )
                    }
                  />
                  <TaskRow
                    label="القرآن"
                    badge={
                      dash.remaining.quran ? (
                        <Badge color="success">تم</Badge>
                      ) : (
                        <Badge color="pending">متبقٍ</Badge>
                      )
                    }
                  />
                  <TaskRow
                    label="الدراسة أو عمل مفيد"
                    badge={
                      dash.remaining.study ? (
                        <Badge color="success">تم</Badge>
                      ) : (
                        <Badge color="pending">متبقٍ</Badge>
                      )
                    }
                  />
                  <TaskRow
                    label="الريلز"
                    badge={
                      dash.remaining.reels ? (
                        <Badge color="success">تم</Badge>
                      ) : (
                        <Badge color="pending">متبقٍ</Badge>
                      )
                    }
                  />
                  <TaskRow
                    label="التمرين"
                    badge={
                      dash.exerciseCurrent === true ? (
                        <Badge color="success">تم</Badge>
                      ) : dash.exerciseCurrent === false ? (
                        <Badge color="gray">غير منجزة</Badge>
                      ) : (
                        <Badge color="pending">متبقٍ</Badge>
                      )
                    }
                  />
                </div>
                <div className="mt-4">
                  <IosButton href="/challenge">
                    {dash.hasTodayRow ? "تعديل تسجيل اليوم" : "تسجيل اليوم"}
                  </IosButton>
                </div>
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
