"use client";

// Thin client shells over the bad-habit server actions: no auth, date or
// points logic lives here. Check-in sends only the raw avoided boolean.

import { useState, useTransition } from "react";

import { Chip } from "@/components/ui/chip";
import { ChipGroup } from "@/components/ui/chip-group";
import { IosButton } from "@/components/ui/ios-button";
import { useIosAlert } from "@/components/ui/ios-alert";
import { useToast } from "@/components/ui/toast";
import type { ViolationOption } from "@/lib/habits";
import { saveHabitCheckin, setHabitSelection } from "./actions";

export function OptToggle({
  habitId,
  selected,
}: {
  habitId: string;
  selected: boolean;
}) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  function handleClick() {
    startTransition(async () => {
      const result = await setHabitSelection(habitId, !selected);
      if (!result.ok) {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      } else if (!selected) {
        toast({ type: "success", message: "تمت الإضافة إلى عاداتك" });
      }
    });
  }

  return (
    <Chip active={selected} onClick={handleClick} disabled={isPending}>
      {selected ? "مشترك ✓" : "اشترك"}
    </Chip>
  );
}

export function HabitCheckin({
  habitId,
  current,
  initialHits,
  violations,
  disabled,
}: {
  habitId: string;
  /** Current submitted value for the target date, if any. */
  current: boolean | null;
  /** Violation ids selected for the target date. */
  initialHits: string[];
  /** Active catalog options for the slip picker. */
  violations: ViolationOption[];
  disabled?: boolean;
}) {
  const { toast } = useToast();
  const confirm = useIosAlert();
  const [isPending, startTransition] = useTransition();
  const [picked, setPicked] = useState<string[]>(initialHits);
  const [slipping, setSlipping] = useState(current === false);

  function save(avoided: boolean, hits: string[]) {
    startTransition(async () => {
      const result = await saveHabitCheckin(habitId, avoided, hits);
      if (result.ok) {
        toast({ type: "success", message: "تم الحفظ بنجاح" });
        if (avoided) {
          setSlipping(false);
          setPicked([]);
        }
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  function handleAvoid() {
    if (current === true || isPending) return;
    save(true, []);
  }

  function togglePick(id: string) {
    setPicked((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleConfirmSlip() {
    if (isPending) return;
    const breaks =
      picked.length === 0 ||
      violations.some((v) => picked.includes(v.id) && v.breaksStreak);
    if (breaks) {
      const ok = await confirm({
        title: "تأكيد كسكسة السلسلة",
        message:
          "عدم تجنب العادة (أو اختيار مخالفة تكسكسة السلسلة) سيحذف النقاط المؤقتة ويصفّر تقدمك الحالي. هل أنت متأكد؟",
        confirmText: "كسكسة السلسلة",
        cancelText: "رجوع",
      });
      if (!ok) return;
    }
    save(false, picked);
  }

  if (!slipping) {
    return (
      <div className="flex flex-wrap gap-2">
        <Chip
          active={current === true}
          onClick={handleAvoid}
          disabled={disabled || isPending}
        >
          التزمت
        </Chip>
        <Chip
          active={false}
          onClick={() => {
            if (isPending) return;
            setPicked(initialHits);
            setSlipping(true);
          }}
          disabled={disabled || isPending}
        >
          كسكست
        </Chip>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
        {violations.length > 0
          ? "اختر ما حدث فعلاً:"
          : "سيُسجَّل تعثر بدون تفاصيل:"}
      </p>
      {violations.length > 0 ? (
        <ChipGroup className="flex flex-wrap gap-2">
          {violations.map((v) => (
            <Chip
              key={v.id}
              active={picked.includes(v.id)}
              onClick={() => togglePick(v.id)}
              disabled={disabled || isPending}
            >
              {v.phrase}
            </Chip>
          ))}
        </ChipGroup>
      ) : null}
      <div className="flex items-center gap-2 pt-1">
        <IosButton
          type="button"
          size="sm"
          variant="danger"
          className="w-auto px-4"
          loading={isPending}
          onClick={handleConfirmSlip}
        >
          تأكيد الكسكسة
        </IosButton>
        <Chip
          active={false}
          onClick={() => {
            if (isPending) return;
            setSlipping(false);
            setPicked(initialHits);
          }}
          disabled={disabled || isPending}
        >
          رجوع
        </Chip>
      </div>
    </div>
  );
}
