"use client";

// Round → participant → date selectors for the inline review tab.
// Controlled by the parent: selections report up via onLoad, which loads
// the record through a server action. No URL, no data fetching here.

import { useState } from "react";

import { Chip } from "@/components/ui/chip";
import { GlassCard } from "@/components/ui/glass-card";
import { IosButton } from "@/components/ui/ios-button";
import { IosSelect } from "@/components/ui/ios-select";

const DATE_CLASS =
  "liquid-transition w-full rounded-2xl bg-black/5 dark:bg-white/10 border-0 " +
  "text-gray-900 dark:text-white text-sm px-4 py-3.5 " +
  "focus:bg-white dark:focus:bg-[#3a3a3c] focus:ring-2 focus:ring-banhafade-accent/50 outline-none " +
  "text-start";

export interface CheckinTarget {
  roundId: string;
  participantId: string;
  date: string;
}

export function CheckinBrowser({
  rounds,
  participants,
  initialRoundId,
  onLoad,
}: {
  rounds: { id: string; label: string }[];
  participants: { id: string; name: string }[];
  initialRoundId: string;
  onLoad: (target: CheckinTarget) => void;
}) {
  const [roundId, setRoundId] = useState(initialRoundId);
  const [participantId, setParticipantId] = useState("");
  const [date, setDate] = useState("");

  const todayStr = new Date().toLocaleDateString("en-CA", {
    timeZone: "Africa/Cairo",
  });

  return (
    <GlassCard className="space-y-4">
      <IosSelect
        label="الجولة"
        placeholder="اختر جولة"
        options={rounds.map((r) => ({ value: r.id, label: r.label }))}
        value={roundId}
        onChange={setRoundId}
      />
      <IosSelect
        label="المشارك"
        placeholder="اختر مشاركاً"
        options={participants.map((p) => ({ value: p.id, label: p.name }))}
        value={participantId}
        onChange={setParticipantId}
      />
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor="ck-date" className="block text-xs font-medium text-gray-600 dark:text-white/60">
            التاريخ
          </label>
          <Chip active={date !== "" && date === todayStr} onClick={() => setDate(todayStr)}>
            اليوم
          </Chip>
        </div>
        <input
          id="ck-date"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={DATE_CLASS}
          dir="ltr"
        />
      </div>
      <IosButton
        type="button"
        disabled={!roundId || !participantId || !date}
        onClick={() => onLoad({ roundId, participantId, date })}
      >
        عرض التسجيل
      </IosButton>
    </GlassCard>
  );
}
