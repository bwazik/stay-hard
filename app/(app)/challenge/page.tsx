import { getCurrentParticipant } from "@/lib/auth/actions";
import {
  getCheckinPageState,
  type CheckinValues,
  type HistoryEntry,
  type PrayerName,
} from "@/lib/checkin";
import { formatCairoDay } from "@/lib/dates";
import { getExerciseState } from "@/lib/exercise";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { InfoCard } from "@/components/ui/info-card";
import { SectionHeader } from "@/components/ui/section-header";
import { SummaryRow } from "@/components/ui/summary-row";
import { CheckinForm } from "./checkin-form";
import { ExerciseSection } from "./exercise-section";

const PRAYER_LABELS: Record<string, string> = {
  fajr: "الفجر",
  dhuhr: "الظهر",
  asr: "العصر",
  maghrib: "المغرب",
  isha: "العشاء",
};

const LOCATION_LABELS: Record<string, string> = {
  home: "البيت",
  congregation: "جماعة",
};

function prayerText(
  p:
    | {
        prayedAt: string | null;
        location: string | null;
        khutbah: boolean | null;
      }
    | undefined,
): string {
  if (!p) return "مصلتش";
  if (p.location === "congregation" && p.khutbah !== null) {
    return p.khutbah ? "في المسجد (مع الخطبة)" : "في المسجد (صليت فقط)";
  }
  if (p.prayedAt === null) return "مصلتش";
  const when = p.prayedAt;
  const where = p.location ? (LOCATION_LABELS[p.location] ?? "") : "";
  return `${when} ${where}`.trim();
}

function shiftDate(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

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

function formatScoreBadge(points: number | undefined) {
  if (points === undefined || points === 0) return null;
  return (
    <Badge color={points > 0 ? "accent" : "gray"}>
      <span dir="ltr">{points > 0 ? `+${points}` : points}</span>
    </Badge>
  );
}

function HistoryCard({
  date,
  values,
  score,
}: {
  date: string;
  values: CheckinValues;
  score?: HistoryEntry["score"];
}) {
  const prayerByName = new Map(values.prayers.map((p) => [p.name, p]));
  const order: PrayerName[] = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
  const b = values.bonus;
  const sunnahDone = [
    b.sunnahFajrBefore2,
    b.sunnahDhuhrBefore4,
    b.sunnahDhuhrAfter2,
    b.sunnahMaghribAfter2,
    b.sunnahIshaAfter2,
  ].filter((v) => v === true).length;
  const bd = score?.breakdown;

  return (
    <GlassCard>
      <div className="flex items-center justify-between gap-2 pb-2 mb-3 border-b border-black/5 dark:border-white/10">
        <h3 className="text-sm font-bold text-gray-900 dark:text-white">
          {formatCairoDay(date)}
        </h3>
        {score ? (
          <Badge color="accent">
            <span dir="ltr">&ensp;+{score.displayed}</span> نقطة
          </Badge>
        ) : null}
      </div>
      <div className="space-y-2">
        {order.map((name) => (
          <SummaryRow
            key={name}
            label={PRAYER_LABELS[name]}
            value={prayerText(prayerByName.get(name))}
          />
        ))}
        {bd?.prayer ? (
          <div className="flex justify-end -mt-1 mb-1">
            <Badge color="accent">مجموع الصلاة: +{bd.prayer}</Badge>
          </div>
        ) : null}
        <SummaryRow
          label="النظام الغذائي"
          value={
            <span className="flex items-center gap-1.5">
              {values.diet === "committed"
                ? "التزمت"
                : values.diet === null
                  ? "—"
                  : "كسكست"}
              {formatScoreBadge(bd?.diet)}
            </span>
          }
        />
        <SummaryRow
          label="النوم"
          value={
            <span className="flex items-center gap-1.5">
              {values.sleep === null
                ? "—"
                : values.sleep === "yes"
                  ? "التزمت"
                  : "كسكست"}
              {formatScoreBadge(bd?.sleep)}
            </span>
          }
        />
        <SummaryRow
          label="القرآن"
          value={
            <span className="flex items-center gap-1.5">
              {values.quran === "completed"
                ? `التزمت (${values.quranPages ?? "—"} صفحة)`
                : values.quran === null
                  ? "—"
                  : "كسكست"}
              {formatScoreBadge(bd?.quran)}
            </span>
          }
        />
        <SummaryRow
          label="الدراسة أو عمل مفيد"
          value={
            <span className="flex items-center gap-1.5">
              {values.study === "done"
                ? `التزمت (${values.studyMinutes ?? "—"} دقيقة)`
                : values.study === null
                  ? "—"
                  : "كسكست"}
              {formatScoreBadge(bd?.study)}
            </span>
          }
        />
        <SummaryRow
          label="الريلز"
          value={
            <span className="flex items-center gap-1.5">
              {values.reels === null
                ? "—"
                : values.reels === "no"
                  ? "لم يشاهد"
                  : `شاهد (${values.reelsMinutes ?? "—"} دقيقة)`}
              {formatScoreBadge(bd?.reels)}
            </span>
          }
        />
        <SummaryRow
          label="قيام الليل"
          value={
            <span className="flex items-center gap-1.5">
              {b.qiyamRakat === null ? (
                "—"
              ) : (
                <span dir="ltr">{b.qiyamRakat} ركعات</span>
              )}
              {formatScoreBadge(bd?.bonus_qiyam)}
            </span>
          }
        />
        <SummaryRow
          label="الأذكار"
          value={
            <span className="flex items-center gap-1.5">
              {b.adhkar === null
                ? "—"
                : b.adhkar === "morning"
                  ? "الصباح"
                  : b.adhkar === "evening"
                    ? "المساء"
                    : "الاثنين"}
              {formatScoreBadge(bd?.bonus_adhkar)}
            </span>
          }
        />
        <SummaryRow
          label="الضحى"
          value={
            <span className="flex items-center gap-1.5">
              {b.duha === null ? "—" : b.duha ? "صليت" : "لا"}
              {formatScoreBadge(bd?.bonus_duha)}
            </span>
          }
        />
        <SummaryRow
          label="السنن"
          value={
            <span className="flex items-center gap-1.5">
              {sunnahDone === 0 ? "—" : <span dir="ltr">{sunnahDone}/5</span>}
              {formatScoreBadge(bd?.bonus_sunnah)}
            </span>
          }
        />
      </div>
    </GlassCard>
  );
}

// Guard lives in the (app) layout; this page adds the round states.
export default async function ChallengePage() {
  const participant = await getCurrentParticipant();
  if (!participant) return null;

  const [state, exercise] = await Promise.all([
    getCheckinPageState(participant.id),
    getExerciseState(participant.id),
  ]);

  return (
    <div className="w-full">
      {/* Page heading (bookings/offers pattern: title + subtitle, no brand) */}
      <div className="mb-6 mt-4">
        <h1 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">
          التحدي اليومي
        </h1>
        {state.round && state.roundStarted ? (
          <p className="text-sm text-gray-500 font-bold mt-1">
            تسجيل يوم {formatCairoDay(state.targetDate)}
          </p>
        ) : null}
      </div>

      <div className="pt-4 pb-8 px-2 w-full space-y-4">
        {!state.round ? (
          <GlassCard>
            <EmptyState icon={calendarIcon} title="لا توجد جولة نشطة حالياً" />
          </GlassCard>
        ) : !state.roundStarted ? (
          <GlassCard>
            <EmptyState
              icon={calendarIcon}
              title="لم تبدأ الجولة بعد"
              description="التسجيل غير متاح"
            />
          </GlassCard>
        ) : (
          <>
            <div>
              <SectionHeader title="تسجيل اليوم" />
              {state.existing ? (
                <p className="px-1 pb-3 text-xs font-bold text-gray-500 dark:text-gray-400">
                  تم التسجيل — يمكن التعديل
                </p>
              ) : null}
              <CheckinForm
                initial={state.existing}
                isDay1={state.isDay1}
                isTargetToday={state.isTargetToday}
                isFriday={state.isFriday}
                descriptions={state.descriptions}
              />
            </div>
            {state.scored ? (
              <div>
                <SectionHeader title="نقاط اليوم" />
                <GlassCard className="text-center">
                  <p
                    dir="ltr"
                    className="mt-1 text-3xl font-black tracking-tighter text-banhafade-accent"
                  >
                    {state.scored.displayed}
                  </p>
                  <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                    المثبت: <span dir="ltr">{state.scored.confirmed}</span>
                  </p>
                </GlassCard>
              </div>
            ) : (
              <InfoCard
                className=""
                color="accent"
                icon={checkIcon}
                title="تُحسب النقاط تلقائياً بعد الحفظ"
              />
            )}
            {exercise.round && exercise.roundStarted ? (
              <>
                <ExerciseSection
                  weekStart={exercise.weekStart}
                  weekEnd={shiftDate(exercise.weekStart, 6)}
                  current={exercise.current?.committed ?? null}
                  isFriday={exercise.isFriday}
                  description={exercise.description}
                />
                {exercise.history.length > 0 ? (
                  <div>
                    <SectionHeader title="الأسابيع السابقة" />
                    <GlassCard>
                      <div className="space-y-2">
                        {exercise.history.map((w) => (
                          <div
                            key={w.weekStart}
                            className="flex items-center justify-between gap-3"
                          >
                            <span className="text-[11px] text-gray-500 dark:text-gray-400">
                              أسبوع {formatCairoDay(w.weekStart)}
                            </span>
                            {w.committed === null ? (
                              <span className="text-[11px] text-gray-500 dark:text-gray-400">
                                —
                              </span>
                            ) : (
                              <Badge color={w.committed ? "success" : "gray"}>
                                {w.committed ? "تم ✓" : "لم يتم"}
                              </Badge>
                            )}
                          </div>
                        ))}
                      </div>
                    </GlassCard>
                  </div>
                ) : null}
              </>
            ) : null}
          </>
        )}

        {state.history.length > 0 ? (
          <div>
            <SectionHeader title="الأيام السابقة" />
            <div className="space-y-4">
              {state.history.map((entry) => (
                <HistoryCard
                  key={`${entry.date}`}
                  date={entry.date}
                  values={entry.values}
                  score={entry.score}
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
