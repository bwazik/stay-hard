"use client";

// Admin broadcast composer — thin shell over sendBroadcast. Messages every
// active member of the active round (inbox + push). Confirm-gated like all
// fan-out actions: one tap reaches everyone.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { GlassCard } from "@/components/ui/glass-card";
import { IosButton } from "@/components/ui/ios-button";
import { IosInput } from "@/components/ui/ios-input";
import { IosTextarea } from "@/components/ui/ios-textarea";
import { SectionHeader } from "@/components/ui/section-header";
import { useToast } from "@/components/ui/toast";
import { useIosAlert } from "@/components/ui/ios-alert";
import { sendBroadcast } from "./broadcast-actions";

export function BroadcastManager() {
  const router = useRouter();
  const { toast } = useToast();
  const confirm = useIosAlert();
  const [isPending, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (title.trim().length === 0 || title.trim().length > 80) {
      toast({ type: "error", message: "اكتب عنواناً (حتى ٨٠ حرفاً)." });
      return;
    }
    if (body.trim().length === 0 || body.trim().length > 500) {
      toast({ type: "error", message: "اكتب نص الرسالة (حتى ٥٠٠ حرف)." });
      return;
    }
    // Confirm OUTSIDE the transition: the spinner must only cover the
    // network call, never the dialog wait — otherwise a stalled dialog
    // leaves the button loading forever with no request ever sent.
    const ok = await confirm({
      title: "إرسال للجميع؟",
      message: "الرسالة ستصل كل المشاركين النشطين في الجولة الحالية.",
      confirmText: "إرسال",
      cancelText: "رجوع",
    });
    if (!ok) return;
    startTransition(async () => {
      const result = await sendBroadcast({ title, body });
      if (result.ok) {
        setTitle("");
        setBody("");
        toast({
          type: "success",
          message: `تم الإرسال إلى ${result.count ?? 0} مشاركاً`,
        });
        router.refresh();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  return (
    <section>
      <SectionHeader title="بث رسالة" />
      <GlassCard>
        <form onSubmit={handleSubmit} className="space-y-4">
          <IosInput
            id="broadcast-title"
            label="العنوان"
            placeholder="مثال: تذكير"
            value={title}
            onChange={setTitle}
          />
          <IosTextarea
            id="broadcast-body"
            label="نص الرسالة"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            rows={3}
          />
          <IosButton type="submit" loading={isPending}>
            إرسال للجميع
          </IosButton>
        </form>
      </GlassCard>
    </section>
  );
}
