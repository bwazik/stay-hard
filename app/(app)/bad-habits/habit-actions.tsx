"use client";

// Thin client shells over the bad-habit server actions: no auth, date or
// points logic lives here. Check-in sends only the raw avoided boolean.

import { useTransition } from "react";

import { Chip } from "@/components/ui/chip";
import { useIosAlert } from "@/components/ui/ios-alert";
import { useToast } from "@/components/ui/toast";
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
  disabled,
}: {
  habitId: string;
  /** Current submitted value for the target date, if any. */
  current: boolean | null;
  disabled?: boolean;
}) {
  const { toast } = useToast();
  const confirm = useIosAlert();
  const [isPending, startTransition] = useTransition();

  function save(avoided: boolean) {
    startTransition(async () => {
      const result = await saveHabitCheckin(habitId, avoided);
      if (result.ok) {
        toast({ type: "success", message: "تم الحفظ بنجاح" });
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  function handleAvoid() {
    if (current === true || isPending) return;
    save(true);
  }

  async function handleBreak() {
    if (current === false || isPending) return;
    const ok = await confirm({
      title: "تأكيد كسر السلسلة",
      message: "كسر السلسلة سيحذف النقاط المؤقتة ويصفّر تقدمك الحالي. هل أنت متأكد؟",
      confirmText: "كسر السلسلة",
      cancelText: "رجوع",
    });
    if (!ok) return;
    save(false);
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Chip active={current === true} onClick={handleAvoid} disabled={disabled || isPending}>
        تجنبت اليوم
      </Chip>
      <Chip active={current === false} onClick={handleBreak} disabled={disabled || isPending}>
        لم أتجنب
      </Chip>
    </div>
  );
}
