"use client";

// Admin manual adjustments — thin shells over createAdjustment. Selectors
// carry ids only; names/dates render from server-loaded props. History shows
// the full audit trail (admin eyes only — this page is admin-guarded and the
// action re-checks the role).

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { AdminAdjustmentEntry, AdminParticipantRow, AdminRoundRow } from "@/lib/admin";
import { Badge } from "@/components/ui/badge";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CircleAddButton } from "@/components/ui/circle-add-button";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { IosButton } from "@/components/ui/ios-button";
import { IosInput } from "@/components/ui/ios-input";
import { IosSelect } from "@/components/ui/ios-select";
import { useToast } from "@/components/ui/toast";
import { createAdjustment } from "./adjustment-actions";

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

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  return (
    parsed.toLocaleDateString("ar-EG", { timeZone: "Africa/Cairo", day: "numeric", month: "long" }) +
    "، " +
    parsed.toLocaleTimeString("ar-EG", { timeZone: "Africa/Cairo", hour: "2-digit", minute: "2-digit" })
  );
}

function roundLabel(round: AdminRoundRow): string {
  return `جولة ${formatDay(round.started_at)}${round.is_active ? " (نشطة)" : " (منتهية)"}`;
}

export function AdjustmentManager({
  participants,
  rounds,
  activeRoundId,
  initialAdjustments,
}: {
  participants: AdminParticipantRow[];
  rounds: AdminRoundRow[];
  activeRoundId: string | null;
  initialAdjustments: AdminAdjustmentEntry[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [participantId, setParticipantId] = useState("");
  const [roundId, setRoundId] = useState(activeRoundId ?? "");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");

  const participantOptions = participants.map((p) => ({
    value: p.id,
    label: `${p.name}${p.status === "disabled" ? " (موقوف)" : ""}${p.role === "admin" ? " (مشرف)" : ""}`,
  }));
  const roundOptions = rounds.map((r) => ({ value: r.id, label: roundLabel(r) }));

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed === 0) {
      toast({ type: "error", message: "أدخل قيمة نقاط صحيحة غير صفرية (مثال: 10 أو -5)." });
      return;
    }
    if (reason.trim().length === 0) {
      toast({ type: "error", message: "سبب التعديل مطلوب." });
      return;
    }
    startTransition(async () => {
      const result = await createAdjustment({
        participantId,
        roundId,
        amount: parsed,
        reason,
      });
      if (result.ok) {
        setAmount("");
        setReason("");
        toast({ type: "success", message: "تم تسجيل التعديل بنجاح" });
        router.refresh();
        setOpen(false);
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  const visible = initialAdjustments.filter((a) =>
    roundId ? a.roundId === roundId : true,
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1 mb-4">
        <h3 className="text-sm font-black text-gray-900 dark:text-white">
          السجل <span dir="ltr">({visible.length})</span>
        </h3>
        <CircleAddButton
          onAdd={() => setOpen(true)}
          label="تسجيل تعديل جديد"
        />
      </div>
      {visible.length === 0 ? (
        <GlassCard>
          <EmptyState title="لا توجد تعديلات مسجلة" />
        </GlassCard>
      ) : (
        visible.map((a) => (
          <section
            key={a.id}
            className="liquid-glass rounded-[1.5rem] p-4 border border-white/20 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-black text-gray-900 dark:text-white">
                  {a.participantName}
                </p>
                <p className="mt-1 text-xs text-gray-600 dark:text-gray-300">
                  {a.reason}
                </p>
                <p className="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                  بواسطة {a.adminName} · {formatDateTime(a.createdAt)}
                </p>
              </div>
              <Badge color={a.amount >= 0 ? "success" : "danger"} className="shrink-0">
                <span dir="ltr">{a.amount >= 0 ? `+${a.amount}` : a.amount}</span>
              </Badge>
            </div>
          </section>
        ))
      )}

      <BottomSheet open={open} onClose={() => setOpen(false)} title="تعديل جديد">
        <form onSubmit={handleSubmit} className="space-y-4">
          <IosSelect
            label="المشارك"
            placeholder="اختر مشاركاً"
            options={participantOptions}
            value={participantId}
            onChange={setParticipantId}
            disabled={isPending}
          />
          <IosSelect
            label="الجولة"
            placeholder="اختر جولة"
            options={roundOptions}
            value={roundId}
            onChange={setRoundId}
            disabled={isPending}
          />
          <IosInput
            label="النقاط (موجب للإضافة، سالب للخصم)"
            id="adj-amount"
            type="tel"
            dir="ltr"
            inputMode="numeric"
            placeholder="مثال: 10 أو -5"
            value={amount}
            onChange={setAmount}
            autoComplete="off"
            disabled={isPending}
            required
          />
          <IosInput
            label="السبب (مطلوب)"
            id="adj-reason"
            type="text"
            placeholder="مثال: تعويض عن خطأ في التسجيل"
            value={reason}
            onChange={setReason}
            autoComplete="off"
            disabled={isPending}
            required
          />
          <IosButton loading={isPending}>تسجيل التعديل</IosButton>
        </form>
      </BottomSheet>
    </div>
  );
}
