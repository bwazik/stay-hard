"use client";

// Weekly exercise section — raw completion state only. The eligible week and
// its Saturday–Friday range are computed server-side and passed in as props;
// this component only submits committed true/false. Deliberately separate
// from the daily check-in form (different cadence, different table).

import { useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Chip } from "@/components/ui/chip";
import { ChipGroup } from "@/components/ui/chip-group";
import { GlassCard } from "@/components/ui/glass-card";
import { InfoCard } from "@/components/ui/info-card";
import { SectionHeader } from "@/components/ui/section-header";
import { useToast } from "@/components/ui/toast";
import { formatCairoDay } from "@/lib/dates";
import { saveExercise } from "./actions";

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

const infoIcon = (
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
      d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z"
    />
  </svg>
);

export function ExerciseSection({
  weekStart,
  weekEnd,
  current,
  isFriday,
  description,
}: {
  /** Saturday starting the eligible week (YYYY-MM-DD, server-computed). */
  weekStart: string;
  /** Friday ending it. */
  weekEnd: string;
  /** Submitted value for this week, if any. */
  current: boolean | null;
  /** Submissions allowed Friday (Cairo) only. */
  isFriday: boolean;
  /** Admin-managed display text (empty = nothing shown). */
  description: string;
}) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const locked = !isFriday;

  function submit(committed: boolean) {
    if (current === committed || isPending || locked) return;
    startTransition(async () => {
      const result = await saveExercise(committed);
      if (result.ok) {
        toast({ type: "success", message: "تم الحفظ بنجاح" });
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  return (
    <div>
      <SectionHeader title="التمرين" />
      <GlassCard className="space-y-3">
        <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
          أسبوع {formatCairoDay(weekStart)} — {formatCairoDay(weekEnd)}
        </p>
        {description ? (
          <InfoCard className="" icon={infoIcon} title={description} />
        ) : null}
        <div className={locked ? "opacity-50 grayscale" : ""}>
          <ChipGroup className="flex items-center gap-2 overflow-x-auto pb-1 -mx-5 px-5 no-scrollbar">
            <Chip
              active={current === true}
              onClick={() => submit(true)}
              disabled={isPending || locked}
            >
              تم الإنجاز
            </Chip>
            <Chip
              active={current === false}
              onClick={() => submit(false)}
              disabled={isPending || locked}
            >
              لم يتم
            </Chip>
          </ChipGroup>
        </div>
        {locked ? (
          <InfoCard
            className=""
            color="amber"
            icon={lockIcon}
            title="التسجيل متاح يوم الجمعة فقط"
          />
        ) : null}
        <div>
          <Badge color="accent">
            عند الإنجاز: <span dir="ltr">+20</span> نقطة (خارج قاعدة الـ100
            اليومية)
          </Badge>
        </div>
      </GlassCard>
    </div>
  );
}
