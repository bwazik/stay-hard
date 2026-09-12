"use client";

// Inline review flow for the admin review page: pick (round, participant,
// date), load the raw record through a server action, edit it in place.
// State lives here (not in the URL), so it survives editor saves.

import { useState, useTransition } from "react";

import type { AdminCheckinRecord } from "@/lib/admin";
import { EmptyState } from "@/components/ui/empty-state";
import { GlassCard } from "@/components/ui/glass-card";
import { useToast } from "@/components/ui/toast";
import { CheckinBrowser, type CheckinTarget } from "./checkins/browser";
import { CheckinEditor } from "./checkins/editor";
import { loadAdminCheckin } from "./checkins/actions";

function formatDay(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("ar-EG", {
    timeZone: "Africa/Cairo",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

interface Loaded {
  target: CheckinTarget;
  record: AdminCheckinRecord | null;
  lockedForParticipants: boolean;
}

export function CheckinsReview({
  rounds,
  participants,
  activeRoundId,
}: {
  rounds: { id: string; label: string }[];
  participants: { id: string; name: string }[];
  activeRoundId: string;
}) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState(false);

  function handleLoad(target: CheckinTarget) {
    setLoadError(false);
    startTransition(async () => {
      const result = await loadAdminCheckin(target);
      if (!result.ok) {
        setLoaded(null);
        setLoadError(true);
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
        return;
      }
      setLoaded({
        target,
        record: result.record ?? null,
        lockedForParticipants: result.lockedForParticipants ?? true,
      });
    });
  }

  const targetName = loaded
    ? (participants.find((p) => p.id === loaded.target.participantId)?.name ?? "")
    : "";

  return (
    <div className="space-y-4">
      <CheckinBrowser
        rounds={rounds}
        participants={participants}
        initialRoundId={activeRoundId}
        onLoad={handleLoad}
      />
      {isPending ? (
        <GlassCard>
          <EmptyState title="جارٍ تحميل التسجيل..." />
        </GlassCard>
      ) : null}
      {!isPending && loadError ? (
        <GlassCard>
          <EmptyState title="تعذر تحميل التسجيل. حاول مرة أخرى." />
        </GlassCard>
      ) : null}
      {!isPending && !loadError && loaded?.record ? (
        <>
          <p className="text-xs font-bold text-gray-500 dark:text-gray-400">
            {targetName} · {formatDay(loaded.target.date)}
          </p>
          <CheckinEditor
            key={`${loaded.target.roundId}-${loaded.target.participantId}-${loaded.target.date}`}
            roundId={loaded.target.roundId}
            participantId={loaded.target.participantId}
            date={loaded.target.date}
            record={loaded.record}
            lockedForParticipants={loaded.lockedForParticipants}
          />
        </>
      ) : null}
    </div>
  );
}
