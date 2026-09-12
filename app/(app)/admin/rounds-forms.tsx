"use client";

// Admin rounds section — current round card, historical rounds list, and the
// reset flow. Reset is a single rpc call (atomic server-side); the UI adds an
// explicit confirmation dialog plus pending-disable against accidents.

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import type { AdminRoundRow } from "@/lib/admin";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { InfoCard } from "@/components/ui/info-card";
import { IosButton } from "@/components/ui/ios-button";
import { SummaryRow } from "@/components/ui/summary-row";
import { useIosAlert } from "@/components/ui/ios-alert";
import { useToast } from "@/components/ui/toast";
import { resetRound } from "./round-actions";

function formatDay(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toLocaleDateString("ar-EG", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

export function RoundsManager({ initial }: { initial: AdminRoundRow[] }) {
  const router = useRouter();
  const { toast } = useToast();
  const confirm = useIosAlert();
  const [isPending, startTransition] = useTransition();

  const current = initial.find((r) => r.is_active) ?? null;
  const history = initial.filter((r) => !r.is_active);

  async function handleReset() {
    const ok = await confirm({
      title: "بدء جولة جديدة",
      message: "سيتم إنهاء الجولة الحالية وبدء جولة جديدة. البيانات التاريخية لن تُحذف.",
      confirmText: "بدء جولة جديدة",
      cancelText: "إلغاء",
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await resetRound();
      if (result.ok) {
        toast({ type: "success", message: "بدأت جولة جديدة بنجاح" });
        router.refresh();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  return (
    <div className="space-y-4">
      <GlassCard className="space-y-3">
        <h3 className="text-sm font-black text-gray-900 dark:text-white">
          الجولة الحالية
        </h3>
        {current ? (
          <div className="space-y-2">
            <SummaryRow label="بدأت في" value={formatDay(current.started_at)} />
            <SummaryRow
              label="الحالة"
              value={<Badge color="success">نشطة</Badge>}
            />
            <SummaryRow
              label="المشاركون"
              value={<span dir="ltr">{current.memberCount}</span>}
            />
          </div>
        ) : (
          <p className="text-xs text-gray-500 dark:text-gray-400">
            لا توجد جولة نشطة حالياً
          </p>
        )}
        <InfoCard
          color="red"
          title="سيتم إنهاء الجولة الحالية وبدء جولة جديدة."
          subtitle="البيانات التاريخية لن تُحذف."
          icon={
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="2"
              stroke="currentColor"
              className="w-4 h-4"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
              />
            </svg>
          }
          className=""
        />
        <div>
          <IosButton
            type="button"
            variant="danger"
            loading={isPending}
            onClick={handleReset}
          >
            بدء جولة جديدة
          </IosButton>
        </div>
      </GlassCard>

      <h3 className="px-1 pt-2 text-sm font-black text-gray-900 dark:text-white">
        الجولات السابقة <span dir="ltr">({history.length})</span>
      </h3>
      {history.length === 0 ? (
        <GlassCard>
          <EmptyState title="لا توجد جولات سابقة" />
        </GlassCard>
      ) : (
        history.map((r) => (
          <section
            key={r.id}
            className="relative overflow-hidden bg-white/70 dark:bg-[#1c1c1e]/70 backdrop-blur-2xl rounded-[1.5rem] p-4 shadow-sm border border-black/5 dark:border-white/10"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 text-sm font-black text-gray-900 dark:text-white">
                {formatDay(r.started_at)}
                {r.ended_at ? ` — ${formatDay(r.ended_at)}` : ""}
              </p>
              <Badge color="gray" className="shrink-0">
                منتهية
              </Badge>
            </div>
            <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
              المشاركون: <span dir="ltr">{r.memberCount}</span>
            </p>
          </section>
        ))
      )}
    </div>
  );
}
