"use client";

// Daily check-in form — collects RAW choices only (never points) and sends
// them to saveCheckin. All fields optional: an untouched field stays NULL and
// an unsubmitted day simply scores 0. Failed saves surface the action's
// Arabic error through the global toast.

import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Chip } from "@/components/ui/chip";
import { ChipGroup } from "@/components/ui/chip-group";
import { GlassCard } from "@/components/ui/glass-card";
import { InfoCard } from "@/components/ui/info-card";
import { IosButton } from "@/components/ui/ios-button";
import { SectionHeader } from "@/components/ui/section-header";
import { useToast } from "@/components/ui/toast";
import type {
  CheckinValues,
  PrayerLocation,
  PrayerName,
  PrayerStatus,
} from "@/lib/checkin";
import { saveCheckin } from "./actions";

const PRAYERS: { name: PrayerName; label: string }[] = [
  { name: "fajr", label: "الفجر" },
  { name: "dhuhr", label: "الظهر" },
  { name: "asr", label: "العصر" },
  { name: "maghrib", label: "المغرب" },
  { name: "isha", label: "العشاء" },
];

const CARD_CHIP_RAIL =
  "flex items-center gap-2 overflow-x-auto pb-1 -mx-5 px-5 no-scrollbar";

const clockIcon = (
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
      d="M12 8v4l3 3m6-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z"
    />
  </svg>
);

type PrayerState = Record<
  PrayerName,
  { status: PrayerStatus | null; location: PrayerLocation | null }
>;

function emptyPrayers(): PrayerState {
  return {
    fajr: { status: null, location: null },
    dhuhr: { status: null, location: null },
    asr: { status: null, location: null },
    maghrib: { status: null, location: null },
    isha: { status: null, location: null },
  };
}

function FieldLabel({
  children,
  hint,
}: {
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <span className="block text-xs font-medium text-gray-600 dark:text-white/60 mb-1.5">
      {children}
      {hint ? (
        <span className="mt-0.5 block text-[11px] font-normal text-gray-500 dark:text-gray-400">
          {hint}
        </span>
      ) : null}
    </span>
  );
}

function BinaryRow({
  label,
  hint,
  value,
  onChange,
  trueValue,
  trueLabel,
  falseValue,
  falseLabel,
  disabled,
}: {
  label: React.ReactNode;
  hint?: string;
  value: string | null;
  onChange: (next: string | null) => void;
  trueValue: string;
  trueLabel: React.ReactNode;
  falseValue: string;
  falseLabel: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <div>
      <FieldLabel hint={hint}>{label}</FieldLabel>
      <ChipGroup className={CARD_CHIP_RAIL}>
        <Chip
          active={value === trueValue}
          onClick={() => onChange(value === trueValue ? null : trueValue)}
          disabled={disabled}
        >
          {trueLabel}
        </Chip>
        <Chip
          active={value === falseValue}
          onClick={() => onChange(value === falseValue ? null : falseValue)}
          disabled={disabled}
        >
          {falseLabel}
        </Chip>
      </ChipGroup>
    </div>
  );
}

export function CheckinForm({
  initial,
  isDay1,
  isTargetToday,
  descriptions,
}: {
  initial: CheckinValues | null;
  isDay1: boolean;
  isTargetToday: boolean;
  descriptions: Record<string, string>;
}) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [diet, setDiet] = useState<string | null>(initial?.diet ?? null);
  const [sleep, setSleep] = useState<string | null>(initial?.sleep ?? null);
  const [quran, setQuran] = useState<string | null>(initial?.quran ?? null);
  const [study, setStudy] = useState<string | null>(initial?.study ?? null);
  const [reels, setReels] = useState<string | null>(initial?.reels ?? null);
  const [prayers, setPrayers] = useState<PrayerState>(() => {
    const base = emptyPrayers();
    for (const p of initial?.prayers ?? []) {
      base[p.name] = { status: p.status, location: p.location };
    }
    return base;
  });

  function setPrayerStatus(name: PrayerName, status: PrayerStatus | null) {
    setPrayers((prev) => ({
      ...prev,
      [name]:
        prev[name].status === status
          ? { status: null, location: null }
          : {
              status,
              location:
                status === "not_prayed" || status === null
                  ? null
                  : prev[name].location,
            },
    }));
  }

  function setPrayerLocation(
    name: PrayerName,
    location: PrayerLocation | null,
  ) {
    setPrayers((prev) => ({
      ...prev,
      [name]: {
        status: prev[name].status,
        location: prev[name].location === location ? null : location,
      },
    }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveCheckin({
        diet,
        sleep: isDay1 ? null : sleep,
        quran,
        study,
        reels,
        prayers: PRAYERS.flatMap((p) => {
          const state = prayers[p.name];
          if (state.status === null) return [];
          return [
            {
              name: p.name,
              status: state.status,
              location: state.location,
            },
          ];
        }),
      });
      if (result.ok) {
        toast({ type: "success", message: "تم الحفظ بنجاح" });
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {!isTargetToday ? (
        <InfoCard
          className=""
          color="amber"
          icon={clockIcon}
          title="تسجيل يوم أمس — متاح حتى الثالثة فجراً"
        />
      ) : null}

      <div>
        <SectionHeader title="الصلوات الخمس" />
        <GlassCard className="space-y-4">
          {PRAYERS.map((p) => {
            const state = prayers[p.name];
            const performed =
              state.status !== null && state.status !== "not_prayed";
            return (
              <div
                key={p.name}
                className="border-t border-black/5 dark:border-white/10 pt-3 first:border-0 first:pt-0"
              >
                <FieldLabel hint={descriptions[`prayer_${p.name}`]}>
                  {p.label}
                </FieldLabel>
                <ChipGroup className={CARD_CHIP_RAIL}>
                  <Chip
                    active={state.status === "not_prayed"}
                    onClick={() => setPrayerStatus(p.name, "not_prayed")}
                    disabled={isPending}
                  >
                    انا خول اوي ومصلتش
                  </Chip>
                  <Chip
                    active={state.status === "late"}
                    onClick={() => setPrayerStatus(p.name, "late")}
                    disabled={isPending}
                  >
                    انا خول وصليت متأخر
                  </Chip>
                  <Chip
                    active={state.status === "on_time"}
                    onClick={() => setPrayerStatus(p.name, "on_time")}
                    disabled={isPending}
                  >
                    صليت في الوقت
                  </Chip>
                </ChipGroup>
                {performed ? (
                  <div className="mt-2">
                    <ChipGroup className={CARD_CHIP_RAIL}>
                      <Chip
                        active={state.location === "home"}
                        onClick={() => setPrayerLocation(p.name, "home")}
                        disabled={isPending}
                      >
                        في البيت (انا محجبه)
                      </Chip>
                      <Chip
                        active={state.location === "congregation"}
                        onClick={() =>
                          setPrayerLocation(p.name, "congregation")
                        }
                        disabled={isPending}
                      >
                        جماعة
                      </Chip>
                    </ChipGroup>
                  </div>
                ) : null}
              </div>
            );
          })}
        </GlassCard>
      </div>

      <div>
        <SectionHeader title="العادات اليومية" />
        <GlassCard className="space-y-4">
          <BinaryRow
            label="النظام الغذائي"
            hint={descriptions.diet}
            value={diet}
            onChange={setDiet}
            trueValue="committed"
            trueLabel="التزمت"
            falseValue="not_committed"
            falseLabel="كسكست"
            disabled={isPending}
          />
          {isDay1 ? (
            <div>
              <FieldLabel>النوم</FieldLabel>
              <Badge color="gray">غير مطلوب في اليوم الأول</Badge>
            </div>
          ) : (
            <BinaryRow
              label="النوم"
              hint={descriptions.sleep}
              value={sleep}
              onChange={setSleep}
              trueValue="yes"
              trueLabel="التزمت"
              falseValue="no"
              falseLabel="كسكست"
              disabled={isPending}
            />
          )}
          <BinaryRow
            label="القرآن"
            hint={descriptions.quran}
            value={quran}
            onChange={setQuran}
            trueValue="completed"
            trueLabel="التزمت"
            falseValue="not_completed"
            falseLabel="كسكست"
            disabled={isPending}
          />
          <BinaryRow
            label="الدراسة أو عمل مفيد"
            hint={descriptions.study}
            value={study}
            onChange={setStudy}
            trueValue="done"
            trueLabel="التزمت"
            falseValue="not_done"
            falseLabel="كسكست"
            disabled={isPending}
          />
          <BinaryRow
            label="الريلز"
            hint={descriptions.reels}
            value={reels}
            onChange={setReels}
            trueValue="no"
            trueLabel={<>مشفتش ريلز</>}
            falseValue="yes"
            falseLabel={<>شفت ريلز</>}
            disabled={isPending}
          />
        </GlassCard>
      </div>

      <div className="pt-2">
        <IosButton loading={isPending}>حفظ التسجيل</IosButton>
      </div>
    </form>
  );
}
