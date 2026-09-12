"use client";

// Admin scoring-config form — edits the 10 configurable values; every input
// is validated client-side AND server-side (non-negative finite numbers).
// prayer_not_prayed renders locked at 0. Derived totals shown are computed
// displays, never submitted fields.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { GlassCard } from "@/components/ui/glass-card";
import { IosButton } from "@/components/ui/ios-button";
import { IosInput } from "@/components/ui/ios-input";
import { useToast } from "@/components/ui/toast";
import {
  LOCKED_SCORING_KEY,
  SCORING_FIELD_DEFS,
  SCORING_GROUPS,
} from "@/lib/scoring-config";
import { saveScoringConfig, seedRoundScoring } from "./scoring-actions";

function parseValue(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export function ScoringManager({
  roundId,
  initial,
  initialized,
}: {
  roundId: string;
  initial: Record<string, number>;
  initialized: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    for (const def of SCORING_FIELD_DEFS) {
      const v = initial[def.key];
      init[def.key] = typeof v === "number" ? String(v) : "";
    }
    return init;
  });

  function set(key: string, v: string) {
    setValues((prev) => ({ ...prev, [key]: v }));
  }

  function handleSeed() {
    startTransition(async () => {
      const result = await seedRoundScoring(roundId);
      if (result.ok) {
        toast({ type: "success", message: "تمت تهيئة القيم الافتراضية" });
        router.refresh();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed: Record<string, number> = {};
    for (const def of SCORING_FIELD_DEFS) {
      const n = parseValue(values[def.key] ?? "");
      if (n === null) {
        toast({ type: "error", message: "أدخل أرقاماً غير سالبة لجميع الحقول." });
        return;
      }
      parsed[def.key] = n;
    }
    startTransition(async () => {
      const result = await saveScoringConfig({ roundId, values: parsed });
      if (result.ok) {
        toast({ type: "success", message: "تم حفظ إعدادات النقاط" });
        router.refresh();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  if (!initialized) {
    return (
      <GlassCard className="text-center">
        <p className="text-sm font-bold text-gray-600 dark:text-gray-300">
          لا توجد إعدادات نقاط لهذه الجولة بعد
        </p>
        <div className="mt-4">
          <IosButton loading={isPending} onClick={handleSeed}>
            تهيئة القيم الافتراضية
          </IosButton>
        </div>
      </GlassCard>
    );
  }

  const num = (key: string): number => parseValue(values[key] ?? "") ?? 0;
  const prayerMax = 5 * num("prayer_on_time_congregation");
  const baseTotal =
    prayerMax + num("diet") + num("sleep") + num("quran") + num("study") + num("reels");

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {SCORING_GROUPS.map((group) => (
        <GlassCard key={group.id} className="space-y-4">
          <h3 className="text-sm font-black text-gray-900 dark:text-white">
            {group.title}
          </h3>
          {SCORING_FIELD_DEFS.filter((d) => d.group === group.id).map((def) => (
            <IosInput
              key={def.key}
              label={def.label}
              id={`scoring-${def.key}`}
              type="tel"
              dir="ltr"
              inputMode="numeric"
              value={values[def.key] ?? ""}
              onChange={(v) => set(def.key, v)}
              autoComplete="off"
              disabled={isPending}
              required
            />
          ))}
          {group.id === "prayer" ? (
            <>
              <div>
                <span className="block text-xs font-medium text-gray-600 dark:text-white/60 mb-1.5">
                  لم تُصلَّ (ثابتة)
                </span>
                <p dir="ltr" className="text-left text-sm font-black text-gray-400 dark:text-gray-500">
                  0
                </p>
              </div>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                الحد الأقصى اليومي للصلاة (محسوب):{" "}
                <span dir="ltr" className="font-black text-gray-900 dark:text-white">
                  {prayerMax}
                </span>
              </p>
            </>
          ) : null}
        </GlassCard>
      ))}

      <GlassCard className="text-center">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          مجموع القاعدة اليومية (محسوب):{" "}
          <span dir="ltr" className="text-lg font-black text-banhafade-accent">
            {baseTotal}
          </span>
        </p>
        <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
          مفتاح <span dir="ltr">{LOCKED_SCORING_KEY}</span> محفوظ تلقائياً بصفر ولا يقبل التعديل
        </p>
      </GlassCard>

      <IosButton loading={isPending}>حفظ الإعدادات</IosButton>
    </form>
  );
}
