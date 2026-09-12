"use client";

// Admin task/prayer display texts — thin shell over saveTaskText. Fixed key
// set only (daily tasks + five prayers); values are display-only Arabic
// microcopy, never scoring. Empty = nothing shown to participants.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { GlassCard } from "@/components/ui/glass-card";
import { IosButton } from "@/components/ui/ios-button";
import { IosTextarea } from "@/components/ui/ios-textarea";
import { useToast } from "@/components/ui/toast";
import {
  TASK_TEXT_KEYS,
  TASK_TEXT_LABELS,
  type TaskTextKey,
} from "@/lib/task-texts";
import { saveTaskText } from "./task-actions";

export function TasksManager({ initial }: { initial: Record<string, string> }) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [values, setValues] = useState<Record<TaskTextKey, string>>(() => {
    const init = {} as Record<TaskTextKey, string>;
    for (const key of TASK_TEXT_KEYS) {
      init[key] = initial[key] ?? "";
    }
    return init;
  });

  function set(key: TaskTextKey, v: string) {
    setValues((prev) => ({ ...prev, [key]: v }));
  }

  const dirtyKeys = TASK_TEXT_KEYS.filter(
    (key) => values[key].trim() !== (initial[key] ?? "").trim(),
  );
  const dirty = dirtyKeys.length > 0;

  function handleSaveAll() {
    startTransition(async () => {
      for (const key of dirtyKeys) {
        const result = await saveTaskText({ key, description: values[key] });
        if (!result.ok) {
          toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
          return;
        }
      }
      toast({ type: "success", message: "تم الحفظ بنجاح" });
      router.refresh();
    });
  }

  return (
    <GlassCard className="space-y-4">
      <p className="text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
        شروحات تظهر تحت كل مهمة وصلاة في صفحة التحدي. اتركها فارغة لإخفائها.
      </p>
      <div className="space-y-3">
        {TASK_TEXT_KEYS.map((key) => (
          <IosTextarea
            key={key}
            label={TASK_TEXT_LABELS[key]}
            id={`task-text-${key}`}
            rows={2}
            value={values[key]}
            onChange={(event) => set(key, event.target.value)}
            disabled={isPending}
            placeholder="اكتب شرحاً يظهر للمشاركين (اختياري)"
          />
        ))}
      </div>
      <div>
        <IosButton
          type="button"
          loading={isPending}
          disabled={!dirty}
          onClick={handleSaveAll}
        >
          حفظ
        </IosButton>
      </div>
    </GlassCard>
  );
}
