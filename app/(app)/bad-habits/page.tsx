import { getCurrentParticipant } from "@/lib/auth/actions";
import { getHabitsPageState, habitLabel } from "@/lib/habits";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { SectionHeader } from "@/components/ui/section-header";
import { StatBubble } from "@/components/ui/stat-bubble";
import { SummaryRow } from "@/components/ui/summary-row";
import { HabitCheckin, OptToggle } from "./habit-actions";

import { formatCairoDay } from "@/lib/dates";

// Guard lives in the (app) layout; data + streak math resolve server-side.
export default async function BadHabitsPage() {
  const participant = await getCurrentParticipant();
  if (!participant) return null;

  const state = await getHabitsPageState(participant.id);
  const selected = state.habits.filter((h) => h.selected && h.selectionActive);

  return (
    <div className="w-full">
      <div className="mb-6 mt-4">
        <h1 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">
          العادات السيئة
        </h1>
        <p className="text-sm text-gray-500 font-bold mt-1">
          نقاط العادات (إضافية خارج قاعدة الـ100)
        </p>
      </div>

      <div className="pb-8 px-2 w-full space-y-4">
        {!state.round ? (
          <GlassCard>
            <EmptyState title="لا توجد جولة نشطة حالياً" />
          </GlassCard>
        ) : !state.roundStarted ? (
          <GlassCard>
            <EmptyState title="لم تبدأ الجولة بعد — التسجيل غير متاح" />
          </GlassCard>
        ) : (
          <>
            <div className="flex items-center justify-center gap-2">
              <StatBubble>
                <span
                  dir="ltr"
                  className="text-sm font-black text-banhafade-accent"
                >
                  {state.totals.confirmed}
                </span>
                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 whitespace-nowrap">
                  مثبتة
                </span>
              </StatBubble>
              <StatBubble>
                <span
                  dir="ltr"
                  className="text-sm font-black text-gray-900 dark:text-white"
                >
                  {state.totals.provisional}
                </span>
                <span className="text-[10px] font-bold text-gray-500 dark:text-gray-400 whitespace-nowrap">
                  مؤقتة
                </span>
              </StatBubble>
            </div>

            <div>
              <SectionHeader title="عاداتي" />
              {selected.length > 0 ? (
                <div className="space-y-4">
                  {state.habits
                    .filter((h) => h.selected)
                    .map((h) => (
                      <GlassCard key={h.habitId}>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex-1 min-w-0">
                            <h2 className="text-sm font-black text-gray-900 dark:text-white">
                              {habitLabel(h.name)}
                            </h2>
                            {h.description ? (
                              <p className="mt-0.5 text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                                {h.description}
                              </p>
                            ) : null}
                          </div>
                          <OptToggle habitId={h.habitId} selected={h.selectionActive} />
                        </div>

                        <div className="mt-3 space-y-2">
                          <SummaryRow
                            label="النقاط / يوم"
                            value={<span dir="ltr">+{h.pointsPerDay}</span>}
                          />
                          <SummaryRow
                            label="السلسلة الحالية"
                            value={<span dir="ltr">{h.runLength}</span>}
                          />
                          <SummaryRow
                            label="مثبتة"
                            value={<span dir="ltr">{h.confirmed}</span>}
                          />
                          <SummaryRow
                            label="مؤقتة"
                            value={<span dir="ltr">{h.provisional}</span>}
                          />
                        </div>

                        {!h.catalogActive ? (
                          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                            هذه العادة متوقفة من المشرف — السجل محفوظ ولا يقبل تسجيلاً جديداً
                          </p>
                        ) : !h.selectionActive ? (
                          <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                            أعد الاشتراك لتسجيل الأيام الجديدة
                          </p>
                        ) : (
                          <div className="mt-3 space-y-2">
                            <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
                              تسجيل يوم {formatCairoDay(h.targetDate)}
                              {h.todayAvoided === null ? "" : h.todayAvoided ? " — تم التسجيل" : " — مسجل تعثر"}
                            </p>
                            <HabitCheckin habitId={h.habitId} current={h.todayAvoided} initialHits={h.todayHits} violations={h.violations} />
                            {h.todayAvoided === false && h.todayHits.length > 0 ? (
                              <p className="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
                                المسجل: {h.todayHits.map((id) => h.violations.find((v) => v.id === id)?.phrase ?? "—").join("، ")}
                              </p>
                            ) : null}
                          </div>
                        )}

                        {h.recent.length > 0 ? (
                          <div className="mt-3 space-y-1 border-t border-black/5 dark:border-white/10 pt-3">
                            {h.recent.map((r) => (
                              <div key={r.date} className="flex items-center justify-between gap-3">
                                <span className="text-[11px] text-gray-500 dark:text-gray-400">
                                  {formatCairoDay(r.date)}
                                </span>
                                {r.avoided ? (
                                  <Badge color="success">تجنبت ✓</Badge>
                                ) : (
                                  <Badge color="danger">تعثرت</Badge>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : null}
                      </GlassCard>
                    ))}
                </div>
              ) : (
                <GlassCard>
                  <EmptyState title="لم تشترك في أي عادة بعد — اختر من القائمة بالأسفل" />
                </GlassCard>
              )}
            </div>

            <div>
              <SectionHeader title="كل العادات" />
              {state.habits.length === 0 ? (
                <GlassCard>
                  <EmptyState title="لا توجد عادات متاحة حالياً" />
                </GlassCard>
              ) : (
                <div className="space-y-2">
                  {state.habits.map((h) => (
                    <GlassCard key={h.habitId}>
                      <div className="flex items-center gap-3">
                        <p className="flex-1 min-w-0 truncate text-sm font-black text-gray-900 dark:text-white">
                          {habitLabel(h.name)}
                        </p>
                        <Badge color="accent">
                          <span dir="ltr">+{h.pointsPerDay}</span>
                          <span>&nbsp;/ يوم</span>
                        </Badge>
                        <OptToggle habitId={h.habitId} selected={h.selectionActive} />
                      </div>
                    </GlassCard>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
