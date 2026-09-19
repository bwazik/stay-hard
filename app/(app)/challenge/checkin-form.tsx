"use client";

// Daily check-in form v2 — collects RAW choices only (never points) and sends
// them to saveCheckin. Prayers: self-reported time + location (Friday dhuhr
// becomes Jumuah: mosque → khutbah choice, home → time). Study/Quran gated
// behind a commit choice; quantities are numbers. Bonus card is optional.
// Failed saves surface the action's Arabic error through the global toast.

import { useState, useTransition } from "react";

import { Chip } from "@/components/ui/chip";
import { ChipGroup } from "@/components/ui/chip-group";
import { GlassCard } from "@/components/ui/glass-card";
import { InfoCard } from "@/components/ui/info-card";
import { IosButton } from "@/components/ui/ios-button";
import { SectionHeader } from "@/components/ui/section-header";
import { useToast } from "@/components/ui/toast";
import type {
  AdhkarValue,
  BonusValues,
  CheckinValues,
  PrayerLocation,
  PrayerName,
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

const TIME_INPUT_CLASS =
  "w-full rounded-2xl bg-black/5 dark:bg-white/10 border-0 text-sm px-4 py-3.5 text-center focus:bg-white dark:focus:bg-black focus:ring-2 focus:ring-banhafade-accent/50 outline-none";

const NUM_INPUT_CLASS =
  "w-24 rounded-2xl bg-black/5 dark:bg-white/10 border-0 text-sm px-3 py-2.5 text-center focus:bg-white dark:focus:bg-black focus:ring-2 focus:ring-banhafade-accent/50 outline-none";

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

export type PrayerChoice = "prayed" | "missed" | null;

type PrayerState = Record<
  PrayerName,
  {
    choice: PrayerChoice;
    prayedAt: string | null;
    location: PrayerLocation | null;
    khutbah: boolean | null;
  }
>;

function emptyPrayers(): PrayerState {
  return {
    fajr: { choice: null, prayedAt: null, location: null, khutbah: null },
    dhuhr: { choice: null, prayedAt: null, location: null, khutbah: null },
    asr: { choice: null, prayedAt: null, location: null, khutbah: null },
    maghrib: { choice: null, prayedAt: null, location: null, khutbah: null },
    isha: { choice: null, prayedAt: null, location: null, khutbah: null },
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

function QuantityRow({
  label,
  hint,
  value,
  onChange,
  presets,
  unit,
  min,
  max,
  disabled,
}: {
  label: React.ReactNode;
  hint?: string;
  value: number | null;
  onChange: (next: number | null) => void;
  presets: number[];
  unit: string;
  min: number;
  max: number;
  disabled?: boolean;
}) {
  return (
    <div>
      <FieldLabel hint={hint}>{label}</FieldLabel>
      <div className="flex items-center gap-2.5">
        <div className="flex-1 min-w-0 overflow-x-auto no-scrollbar py-1">
          <div className="inline-flex items-center gap-2">
            {presets.map((p) => (
              <Chip
                key={p}
                active={value === p}
                onClick={() => onChange(value === p ? null : p)}
                disabled={disabled}
              >
                <span dir="ltr">{p}</span> {unit}
              </Chip>
            ))}
          </div>
        </div>
        <div className="shrink-0 flex items-center gap-1.5">
          <input
            type="number"
            dir="ltr"
            min={min}
            max={max}
            placeholder="—"
            value={value ?? ""}
            disabled={disabled}
            onChange={(e) => {
              const v = e.target.value === "" ? null : Number(e.target.value);
              onChange(
                v !== null && Number.isInteger(v) && v >= min && v <= max
                  ? v
                  : null,
              );
            }}
            className="w-20 rounded-2xl bg-black/5 dark:bg-white/10 border-0 text-sm px-2.5 py-2 text-center focus:bg-white dark:focus:bg-black focus:ring-2 focus:ring-banhafade-accent/50 outline-none"
            aria-label={typeof label === "string" ? label : undefined}
          />
          <span className="text-xs text-gray-500 dark:text-gray-400 select-none">
            {unit}
          </span>
        </div>
      </div>
    </div>
  );
}

export function CheckinForm({
  initial,
  isDay1,
  isTargetToday,
  isFriday,
  descriptions,
}: {
  initial: CheckinValues | null;
  isDay1: boolean;
  isTargetToday: boolean;
  isFriday: boolean;
  descriptions: Record<string, string>;
}) {
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [diet, setDiet] = useState<string | null>(initial?.diet ?? null);
  const [sleep, setSleep] = useState<string | null>(initial?.sleep ?? null);
  const [quran, setQuran] = useState<string | null>(initial?.quran ?? null);
  const [quranPages, setQuranPages] = useState<number | null>(
    initial?.quranPages ?? null,
  );
  const [study, setStudy] = useState<string | null>(initial?.study ?? null);
  const [studyMinutes, setStudyMinutes] = useState<number | null>(
    initial?.studyMinutes ?? null,
  );
  const [reels, setReels] = useState<string | null>(initial?.reels ?? null);
  const [reelsMinutes, setReelsMinutes] = useState<number | null>(
    initial?.reelsMinutes ?? null,
  );
  const [prayers, setPrayers] = useState<PrayerState>(() => {
    const base = emptyPrayers();
    for (const p of initial?.prayers ?? []) {
      const prayed =
        p.prayedAt !== null ||
        p.location === "congregation" ||
        p.location === "home";
      base[p.name] = {
        choice: prayed ? "prayed" : "missed",
        prayedAt: p.prayedAt,
        location: p.location,
        khutbah: p.khutbah,
      };
    }
    return base;
  });
  const bonus0: BonusValues = initial?.bonus ?? {
    qiyamRakat: null,
    adhkar: null,
    duha: null,
    sunnahFajrBefore2: null,
    sunnahDhuhrBefore4: null,
    sunnahDhuhrAfter2: null,
    sunnahMaghribAfter2: null,
    sunnahIshaAfter2: null,
  };
  const [qiyam, setQiyam] = useState<number | null>(bonus0.qiyamRakat);
  const [adhkar, setAdhkar] = useState<AdhkarValue | null>(bonus0.adhkar);
  const [duha, setDuha] = useState<boolean | null>(bonus0.duha);
  const [sunnah, setSunnah] = useState<Record<string, boolean | null>>({
    fajr: bonus0.sunnahFajrBefore2,
    dhuhrBefore: bonus0.sunnahDhuhrBefore4,
    dhuhrAfter: bonus0.sunnahDhuhrAfter2,
    maghrib: bonus0.sunnahMaghribAfter2,
    isha: bonus0.sunnahIshaAfter2,
  });

  function patchPrayer(
    name: PrayerName,
    patch: Partial<PrayerState[PrayerName]>,
  ) {
    setPrayers((prev) => ({ ...prev, [name]: { ...prev[name], ...patch } }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveCheckin({
        diet,
        sleep: isDay1 ? null : sleep,
        quran,
        quranPages: quran === "completed" ? quranPages : null,
        study,
        studyMinutes: study === "done" ? studyMinutes : null,
        reels,
        reelsMinutes: reels === "yes" ? reelsMinutes : null,
        prayers: PRAYERS.map((p) => ({
          name: p.name,
          choice: prayers[p.name].choice,
          prayedAt:
            prayers[p.name].choice === "prayed"
              ? prayers[p.name].prayedAt || null
              : null,
          location:
            prayers[p.name].choice === "prayed"
              ? prayers[p.name].location
              : null,
          khutbah:
            prayers[p.name].choice === "prayed"
              ? prayers[p.name].khutbah
              : null,
        })),
        bonus: {
          qiyamRakat: qiyam,
          adhkar,
          duha,
          sunnahFajrBefore2: sunnah.fajr,
          sunnahDhuhrBefore4: sunnah.dhuhrBefore,
          sunnahDhuhrAfter2: sunnah.dhuhrAfter,
          sunnahMaghribAfter2: sunnah.maghrib,
          sunnahIshaAfter2: sunnah.isha,
        },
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
      <div>
        <SectionHeader title="الصلوات الخمس" />
        <GlassCard className="space-y-4">
          {PRAYERS.map((p) => {
            const state = prayers[p.name];
            const isJumuah = isFriday && p.name === "dhuhr";
            const label = isJumuah ? "صلاة الجمعة" : p.label;
            const prayed = state.choice === "prayed";
            const missed = state.choice === "missed";
            const mosque = state.location === "congregation";
            return (
              <div
                key={p.name}
                className="border-t border-black/5 dark:border-white/10 pt-3 first:border-0 first:pt-0"
              >
                <FieldLabel hint={descriptions[`prayer_${p.name}`]}>
                  {label}
                </FieldLabel>
                {isJumuah ? (
                  <ChipGroup className={CARD_CHIP_RAIL}>
                    <Chip
                      active={missed}
                      onClick={() =>
                        patchPrayer(p.name, {
                          choice: missed ? null : "missed",
                          prayedAt: null,
                          location: null,
                          khutbah: null,
                        })
                      }
                      disabled={isPending}
                    >
                      مصلتش عشان انا خول
                    </Chip>
                    <Chip
                      active={prayed && mosque}
                      onClick={() =>
                        patchPrayer(
                          p.name,
                          prayed && mosque
                            ? {
                                choice: null,
                                location: null,
                                khutbah: null,
                                prayedAt: null,
                              }
                            : {
                                choice: "prayed",
                                location: "congregation",
                                khutbah: state.khutbah ?? null,
                                prayedAt: null,
                              },
                        )
                      }
                      disabled={isPending}
                    >
                      في المسجد
                    </Chip>
                    <Chip
                      active={prayed && state.location === "home"}
                      onClick={() =>
                        patchPrayer(
                          p.name,
                          prayed && state.location === "home"
                            ? {
                                choice: null,
                                location: null,
                                khutbah: null,
                                prayedAt: null,
                              }
                            : {
                                choice: "prayed",
                                location: "home",
                                khutbah: null,
                                prayedAt: state.prayedAt ?? "",
                              },
                        )
                      }
                      disabled={isPending}
                    >
                      في البيت عشان انا محجبة
                    </Chip>
                  </ChipGroup>
                ) : (
                  <ChipGroup className={CARD_CHIP_RAIL}>
                    <Chip
                      active={missed}
                      onClick={() =>
                        patchPrayer(p.name, {
                          choice: missed ? null : "missed",
                          prayedAt: null,
                          location: null,
                          khutbah: null,
                        })
                      }
                      disabled={isPending}
                    >
                      مصلتش عشان انا خول
                    </Chip>
                    <Chip
                      active={prayed}
                      onClick={() =>
                        patchPrayer(
                          p.name,
                          prayed
                            ? { choice: null, prayedAt: null, location: null }
                            : {
                                choice: "prayed",
                                prayedAt: state.prayedAt ?? "",
                                location: state.location ?? "home",
                              },
                        )
                      }
                      disabled={isPending}
                    >
                      صليت
                    </Chip>
                  </ChipGroup>
                )}
                {isJumuah && prayed && mosque ? (
                  <div className="mt-2">
                    <ChipGroup className={CARD_CHIP_RAIL}>
                      <Chip
                        active={state.khutbah === true}
                        onClick={() =>
                          patchPrayer(p.name, {
                            khutbah: state.khutbah === true ? null : true,
                          })
                        }
                        disabled={isPending}
                      >
                        حضرت الخطبة
                      </Chip>
                      <Chip
                        active={state.khutbah === false}
                        onClick={() =>
                          patchPrayer(p.name, {
                            khutbah: state.khutbah === false ? null : false,
                          })
                        }
                        disabled={isPending}
                      >
                        صليت فقط
                      </Chip>
                    </ChipGroup>
                  </div>
                ) : null}
                {!isJumuah && prayed ? (
                  <div className="mt-2 space-y-2">
                    <input
                      type="time"
                      dir="ltr"
                      value={state.prayedAt ?? ""}
                      disabled={isPending}
                      onChange={(e) =>
                        patchPrayer(p.name, {
                          prayedAt:
                            e.target.value === "" ? null : e.target.value,
                        })
                      }
                      className={TIME_INPUT_CLASS}
                      aria-label={`وقت ${label}`}
                    />
                    <ChipGroup className={CARD_CHIP_RAIL}>
                      <Chip
                        active={state.location === "home"}
                        onClick={() =>
                          patchPrayer(p.name, {
                            location: "home",
                          })
                        }
                        disabled={isPending}
                      >
                        في البيت عشان انا محجبة
                      </Chip>
                      <Chip
                        active={state.location === "congregation"}
                        onClick={() =>
                          patchPrayer(p.name, {
                            location: "congregation",
                          })
                        }
                        disabled={isPending}
                      >
                        جماعة
                      </Chip>
                    </ChipGroup>
                  </div>
                ) : null}
                {isJumuah && prayed && state.location === "home" ? (
                  <div className="mt-2">
                    <input
                      type="time"
                      dir="ltr"
                      value={state.prayedAt ?? ""}
                      disabled={isPending}
                      onChange={(e) =>
                        patchPrayer(p.name, {
                          prayedAt:
                            e.target.value === "" ? null : e.target.value,
                        })
                      }
                      className={TIME_INPUT_CLASS}
                      aria-label="وقت صلاة الظهر في البيت عشان انا محجبة"
                    />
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
              <span className="text-xs font-bold text-gray-500 dark:text-gray-400">
                غير مطلوب في اليوم الأول
              </span>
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
            onChange={(v) => {
              setQuran(v);
              if (v !== "completed") setQuranPages(null);
            }}
            trueValue="completed"
            trueLabel="التزمت"
            falseValue="not_completed"
            falseLabel="كسكست"
            disabled={isPending}
          />
          {quran === "completed" ? (
            <QuantityRow
              label="عدد الصفحات"
              value={quranPages}
              onChange={setQuranPages}
              presets={[1, 2, 3, 5, 10]}
              unit="صفحة"
              min={0}
              max={604}
              disabled={isPending}
            />
          ) : null}
          <BinaryRow
            label="الدراسة أو عمل مفيد"
            hint={descriptions.study}
            value={study}
            onChange={(v) => {
              setStudy(v);
              if (v !== "done") setStudyMinutes(null);
            }}
            trueValue="done"
            trueLabel="التزمت"
            falseValue="not_done"
            falseLabel="كسكست"
            disabled={isPending}
          />
          {study === "done" ? (
            <QuantityRow
              label="المدة بالدقائق"
              value={studyMinutes}
              onChange={setStudyMinutes}
              presets={[15, 25, 45, 60, 90, 120]}
              unit="دقيقة"
              min={1}
              max={1440}
              disabled={isPending}
            />
          ) : null}
          <BinaryRow
            label="الريلز"
            hint={descriptions.reels}
            value={reels}
            onChange={(v) => {
              setReels(v);
              if (v !== "yes") setReelsMinutes(null);
            }}
            trueValue="no"
            trueLabel={<>مشفتش ريلز</>}
            falseValue="yes"
            falseLabel={<>شفت ريلز</>}
            disabled={isPending}
          />
          {reels === "yes" ? (
            <QuantityRow
              label="مدة المشاهدة بالدقائق"
              value={reelsMinutes}
              onChange={setReelsMinutes}
              presets={[5, 15, 30, 60, 120]}
              unit="دقيقة"
              min={1}
              max={1440}
              disabled={isPending}
            />
          ) : null}
        </GlassCard>
      </div>

      <div>
        <SectionHeader title="النوافل (اختياري)" />
        <GlassCard className="space-y-4">
          <div>
            <FieldLabel hint={descriptions.bonus_qiyam}>
              قيام الليل (ركعات)
            </FieldLabel>
            <ChipGroup className={CARD_CHIP_RAIL}>
              {[2, 4, 6, 8, 10, 12, 14, 16, 18, 20].map((r) => (
                <Chip
                  key={r}
                  active={qiyam === r}
                  onClick={() => setQiyam(qiyam === r ? null : r)}
                  disabled={isPending}
                >
                  <span dir="ltr">{r}</span>
                </Chip>
              ))}
            </ChipGroup>
          </div>
          <div>
            <FieldLabel hint={descriptions.bonus_adhkar}>الأذكار</FieldLabel>
            <ChipGroup className={CARD_CHIP_RAIL}>
              {(
                [
                  ["morning", "الصباح"],
                  ["evening", "المساء"],
                  ["both", "الاثنين"],
                ] as [AdhkarValue, string][]
              ).map(([v, label]) => (
                <Chip
                  key={v}
                  active={adhkar === v}
                  onClick={() => setAdhkar(adhkar === v ? null : v)}
                  disabled={isPending}
                >
                  {label}
                </Chip>
              ))}
            </ChipGroup>
          </div>
          <div>
            <FieldLabel hint={descriptions.bonus_duha}>صلاة الضحى</FieldLabel>
            <ChipGroup className={CARD_CHIP_RAIL}>
              <Chip
                active={duha === true}
                onClick={() => setDuha(duha === true ? null : true)}
                disabled={isPending}
              >
                صليت الضحى
              </Chip>
            </ChipGroup>
          </div>
          <div>
            <FieldLabel hint={descriptions.bonus_sunnah}>
              السنن الرواتب
            </FieldLabel>
            <ChipGroup className={CARD_CHIP_RAIL}>
              {(
                [
                  ["fajr", "سنة الفجر (ركعتان)"],
                  ["dhuhrBefore", "قبل الظهر (٤ ركعات)"],
                  ["dhuhrAfter", "بعد الظهر (ركعتان)"],
                  ["maghrib", "بعد المغرب (ركعتان)"],
                  ["isha", "بعد العشاء (ركعتان)"],
                ] as [string, string][]
              ).map(([k, label]) => (
                <Chip
                  key={k}
                  active={sunnah[k] === true}
                  onClick={() =>
                    setSunnah((s) => ({
                      ...s,
                      [k]: s[k] === true ? null : true,
                    }))
                  }
                  disabled={isPending}
                >
                  {label}
                </Chip>
              ))}
            </ChipGroup>
          </div>
        </GlassCard>
      </div>

      <div className="pt-2">
        <IosButton loading={isPending}>حفظ التسجيل</IosButton>
      </div>
    </form>
  );
}
