"use client";

// Admin check-in editor: edits RAW choices only (never scores). Every field
// is optional-touch: null means "don't include in this save" (existing data
// stays as-is; nothing is ever deleted). Prayer rows are only upserted for
// prayers given an explicit status.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import type { AdminCheckinRecord } from "@/lib/admin";
import { Chip } from "@/components/ui/chip";
import { ChipGroup } from "@/components/ui/chip-group";
import { GlassCard } from "@/components/ui/glass-card";
import { InfoCard } from "@/components/ui/info-card";
import { IosButton } from "@/components/ui/ios-button";
import { useToast } from "@/components/ui/toast";
import { saveAdminCheckin } from "./actions";

const PRAYERS = [
  { name: "fajr", label: "الفجر" },
  { name: "dhuhr", label: "الظهر" },
  { name: "asr", label: "العصر" },
  { name: "maghrib", label: "المغرب" },
  { name: "isha", label: "العشاء" },
] as const;

type PrayerName = (typeof PRAYERS)[number]["name"];

const EMPTY_HINT = "فارغ = عدم المساس بالقيمة الحالية";
const RAIL_CLASS =
  "flex items-center gap-2 overflow-x-auto pb-1 -mx-5 px-5 no-scrollbar";
const LABEL_CLASS =
  "mb-1.5 block text-xs font-medium text-gray-600 dark:text-white/60";

export function CheckinEditor({
  roundId,
  participantId,
  date,
  record,
  lockedForParticipants,
}: {
  roundId: string;
  participantId: string;
  date: string;
  record: AdminCheckinRecord;
  lockedForParticipants: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [diet, setDiet] = useState<string | null>(record.diet);
  const [sleep, setSleep] = useState<string | null>(record.sleep);
  const [quran, setQuran] = useState<string | null>(record.quran);
  const [study, setStudy] = useState<string | null>(record.study);
  const [reels, setReels] = useState<string | null>(record.reels);
  const [prayers, setPrayers] = useState<
    Record<PrayerName, { status: string | null; location: string | null }>
  >(() => {
    const base: Record<
      PrayerName,
      { status: string | null; location: string | null }
    > = {
      fajr: { status: null, location: null },
      dhuhr: { status: null, location: null },
      asr: { status: null, location: null },
      maghrib: { status: null, location: null },
      isha: { status: null, location: null },
    };
    for (const p of record.prayers) {
      if (p.prayer_name in base) {
        base[p.prayer_name as PrayerName] = {
          status: p.status,
          location: p.location,
        };
      }
    }
    return base;
  });
  const [exercise, setExercise] = useState<boolean | null>(
    record.exercise ? record.exercise.committed : null,
  );
  const [habits, setHabits] = useState<Record<string, boolean | null>>(() =>
    Object.fromEntries(record.habits.map((h) => [h.habitId, h.avoided])),
  );

  function toggle(
    current: string | null,
    value: string,
    set: (v: string | null) => void,
  ) {
    set(current === value ? null : value);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveAdminCheckin({
        participantId,
        roundId,
        date,
        diet,
        sleep,
        quran,
        study,
        reels,
        prayers: PRAYERS.flatMap((p) => {
          const s = prayers[p.name];
          if (s.status === null) return [];
          return [{ name: p.name, status: s.status, location: s.location }];
        }),
        exercise,
        habits: Object.entries(habits).flatMap(([habitId, avoided]) =>
          avoided === null ? [] : [{ habitId, avoided }],
        ),
      });
      if (result.ok) {
        toast({ type: "success", message: "تم حفظ التعديل بنجاح" });
        router.refresh();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <InfoCard
        color="amber"
        title={
          !record.exists
            ? "لا يوجد تسجيل لهذا اليوم — سيتم إنشاؤه عند الحفظ."
            : "يوجد تسجيل لهذا اليوم — سيتم تحديثه."
        }
        subtitle={
          lockedForParticipants
            ? "اليوم مغلق أمام المشاركين (تعديل إداري)."
            : "اليوم متاح للمشارك."
        }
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
              d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z"
            />
          </svg>
        }
      />

      <GlassCard className="space-y-4">
        <h3 className="text-sm font-black text-gray-900 dark:text-white">
          الصلوات
        </h3>
        {PRAYERS.map((p) => {
          const s = prayers[p.name];
          const performed = s.status !== null && s.status !== "not_prayed";
          return (
            <div
              key={p.name}
              className="border-t border-black/5 dark:border-white/10 pt-3 first:border-0 first:pt-0"
            >
              <p className={LABEL_CLASS}>{p.label}</p>
              <ChipGroup className={RAIL_CLASS}>
                <Chip
                  active={s.status === "not_prayed"}
                  onClick={() =>
                    setPrayers((prev) => ({
                      ...prev,
                      [p.name]:
                        prev[p.name].status === "not_prayed"
                          ? { status: null, location: null }
                          : { status: "not_prayed", location: null },
                    }))
                  }
                  disabled={isPending}
                >
                  لم يصلِّ
                </Chip>
                <Chip
                  active={s.status === "late"}
                  onClick={() =>
                    setPrayers((prev) => ({
                      ...prev,
                      [p.name]:
                        prev[p.name].status === "late"
                          ? { status: null, location: null }
                          : { status: "late", location: null },
                    }))
                  }
                  disabled={isPending}
                >
                  متأخر
                </Chip>
                <Chip
                  active={s.status === "on_time"}
                  onClick={() =>
                    setPrayers((prev) => ({
                      ...prev,
                      [p.name]:
                        prev[p.name].status === "on_time"
                          ? { status: null, location: null }
                          : { status: "on_time", location: null },
                    }))
                  }
                  disabled={isPending}
                >
                  في الوقت
                </Chip>
              </ChipGroup>
              {performed ? (
                <ChipGroup className={`${RAIL_CLASS} mt-2`}>
                  <Chip
                    active={s.location === "home"}
                    onClick={() =>
                      setPrayers((prev) => ({
                        ...prev,
                        [p.name]: {
                          status: prev[p.name].status,
                          location:
                            prev[p.name].location === "home" ? null : "home",
                        },
                      }))
                    }
                    disabled={isPending}
                  >
                    البيت
                  </Chip>
                  <Chip
                    active={s.location === "congregation"}
                    onClick={() =>
                      setPrayers((prev) => ({
                        ...prev,
                        [p.name]: {
                          status: prev[p.name].status,
                          location:
                            prev[p.name].location === "congregation"
                              ? null
                              : "congregation",
                        },
                      }))
                    }
                    disabled={isPending}
                  >
                    جماعة
                  </Chip>
                </ChipGroup>
              ) : null}
            </div>
          );
        })}
        <p className="text-[11px] text-gray-500 dark:text-gray-400">
          {EMPTY_HINT}
        </p>
      </GlassCard>

      <GlassCard className="space-y-4">
        <h3 className="text-sm font-black text-gray-900 dark:text-white">
          الأنشطة اليومية
        </h3>
        {(
          [
            [
              "النظام الغذائي",
              diet,
              setDiet,
              [
                ["committed", "التزمت"],
                ["not_committed", "كسكست"],
              ],
            ],
            [
              "النوم",
              sleep,
              setSleep,
              [
                ["yes", "التزمت"],
                ["no", "كسكست"],
              ],
            ],
            [
              "القرآن",
              quran,
              setQuran,
              [
                ["completed", "التزمت"],
                ["not_completed", "كسكست"],
              ],
            ],
            [
              "الدراسة أو عمل مفيد",
              study,
              setStudy,
              [
                ["done", "التزمت"],
                ["not_done", "كسكست"],
              ],
            ],
            [
              "الريلز",
              reels,
              setReels,
              [
                ["no", "لم يشاهد"],
                ["yes", "شاهد"],
              ],
            ],
          ] as const
        ).map(([label, value, set, options]) => (
          <div key={label}>
            <p className={LABEL_CLASS}>{label}</p>
            <ChipGroup className={RAIL_CLASS}>
              {options.map(([v, l]) => (
                <Chip
                  key={v}
                  active={value === v}
                  onClick={() => toggle(value, v, set)}
                  disabled={isPending}
                >
                  {l}
                </Chip>
              ))}
            </ChipGroup>
          </div>
        ))}
        <p className="text-[11px] text-gray-500 dark:text-gray-400">
          {EMPTY_HINT}
        </p>
      </GlassCard>

      <GlassCard className="space-y-3">
        <h3 className="text-sm font-black text-gray-900 dark:text-white">
          التمرين
        </h3>
        <ChipGroup className={RAIL_CLASS}>
          <Chip
            active={exercise === true}
            onClick={() => setExercise(exercise === true ? null : true)}
            disabled={isPending}
          >
            تم الإنجاز
          </Chip>
          <Chip
            active={exercise === false}
            onClick={() => setExercise(exercise === false ? null : false)}
            disabled={isPending}
          >
            لم يتم
          </Chip>
        </ChipGroup>
        <p className="text-[11px] text-gray-500 dark:text-gray-400">
          فارغ = عدم المساس بتسجيل الأسبوع الحالي
        </p>
      </GlassCard>

      {record.habits.length > 0 ? (
        <GlassCard className="space-y-4">
          <h3 className="text-sm font-black text-gray-900 dark:text-white">
            العادات المشترك بها
          </h3>
          {record.habits.map((h) => (
            <div key={h.habitId}>
              <p className={LABEL_CLASS}>{h.name}</p>
              <ChipGroup className={RAIL_CLASS}>
                <Chip
                  active={habits[h.habitId] === true}
                  onClick={() =>
                    setHabits((prev) => ({
                      ...prev,
                      [h.habitId]: prev[h.habitId] === true ? null : true,
                    }))
                  }
                  disabled={isPending}
                >
                  تجنب
                </Chip>
                <Chip
                  active={habits[h.habitId] === false}
                  onClick={() =>
                    setHabits((prev) => ({
                      ...prev,
                      [h.habitId]: prev[h.habitId] === false ? null : false,
                    }))
                  }
                  disabled={isPending}
                >
                  لم يتجنب
                </Chip>
              </ChipGroup>
            </div>
          ))}
          <p className="text-[11px] text-gray-500 dark:text-gray-400">
            {EMPTY_HINT}
          </p>
        </GlassCard>
      ) : null}

      <IosButton loading={isPending}>حفظ التعديل</IosButton>
    </form>
  );
}
