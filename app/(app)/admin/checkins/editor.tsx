"use client";

// Admin check-in editor: edits RAW choices only (never scores). Daily fields
// initialize from the record (untouched = current values re-sent; nothing is
// ever deleted). Prayer rows are only upserted for prayers the admin touches.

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
const TIME_CLASS =
  "w-full rounded-2xl bg-black/5 dark:bg-white/10 border-0 text-sm px-4 py-3 text-center focus:bg-white dark:focus:bg-black focus:ring-2 focus:ring-banhafade-accent/50 outline-none";
const NUM_CLASS =
  "w-28 rounded-2xl bg-black/5 dark:bg-white/10 border-0 text-sm px-3 py-2.5 text-center focus:bg-white dark:focus:bg-black focus:ring-2 focus:ring-banhafade-accent/50 outline-none";

interface PrayerEdit {
  touched: boolean;
  prayedAt: string | null;
  location: string | null;
  khutbah: boolean | null;
}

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
  const isFriday = new Date(`${date}T00:00:00Z`).getUTCDay() === 5;

  const [diet, setDiet] = useState<string | null>(record.diet);
  const [sleep, setSleep] = useState<string | null>(record.sleep);
  const [quran, setQuran] = useState<string | null>(record.quran);
  const [quranPages, setQuranPages] = useState<string>(
    record.quranPages === null ? "" : String(record.quranPages),
  );
  const [study, setStudy] = useState<string | null>(record.study);
  const [studyMinutes, setStudyMinutes] = useState<string>(
    record.studyMinutes === null ? "" : String(record.studyMinutes),
  );
  const [reels, setReels] = useState<string | null>(record.reels);
  const [reelsMinutes, setReelsMinutes] = useState<string>(
    record.reelsMinutes === null ? "" : String(record.reelsMinutes),
  );
  const [prayers, setPrayers] = useState<Record<PrayerName, PrayerEdit>>(() => {
    const base: Record<PrayerName, PrayerEdit> = {
      fajr: { touched: false, prayedAt: null, location: null, khutbah: null },
      dhuhr: { touched: false, prayedAt: null, location: null, khutbah: null },
      asr: { touched: false, prayedAt: null, location: null, khutbah: null },
      maghrib: {
        touched: false,
        prayedAt: null,
        location: null,
        khutbah: null,
      },
      isha: { touched: false, prayedAt: null, location: null, khutbah: null },
    };
    for (const p of record.prayers) {
      if (p.prayer_name in base) {
        base[p.prayer_name as PrayerName] = {
          touched: false,
          prayedAt: p.prayed_at,
          location: p.location,
          khutbah: p.khutbah,
        };
      }
    }
    return base;
  });
  const [qiyam, setQiyam] = useState<string>(
    record.bonus.qiyamRakat === null ? "" : String(record.bonus.qiyamRakat),
  );
  const [adhkar, setAdhkar] = useState<string | null>(record.bonus.adhkar);
  const [duha, setDuha] = useState<boolean | null>(record.bonus.duha);
  const [sunnah, setSunnah] = useState<Record<string, boolean | null>>({
    fajr: record.bonus.sunnahFajrBefore2,
    dhuhrBefore: record.bonus.sunnahDhuhrBefore4,
    dhuhrAfter: record.bonus.sunnahDhuhrAfter2,
    maghrib: record.bonus.sunnahMaghribAfter2,
    isha: record.bonus.sunnahIshaAfter2,
  });
  const [exercise, setExercise] = useState<boolean | null>(
    record.exercise ? record.exercise.committed : null,
  );
  const [habits, setHabits] = useState<Record<string, boolean | null>>(() =>
    Object.fromEntries(record.habits.map((h) => [h.habitId, h.avoided])),
  );

  function touch(name: PrayerName, patch: Partial<PrayerEdit>) {
    setPrayers((prev) => ({
      ...prev,
      [name]: { ...prev[name], ...patch, touched: true },
    }));
  }

  function toggle(
    current: string | null,
    value: string,
    set: (v: string | null) => void,
  ) {
    set(current === value ? null : value);
  }

  function parseNum(raw: string): number | null {
    if (raw.trim() === "") return null;
    const n = Number(raw);
    return Number.isInteger(n) && n >= 0 ? n : null;
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const qp = parseNum(quranPages);
    const sm = parseNum(studyMinutes);
    const rm = parseNum(reelsMinutes);
    const qy = parseNum(qiyam);
    if (
      (quranPages.trim() !== "" && qp === null) ||
      (studyMinutes.trim() !== "" && sm === null) ||
      (reelsMinutes.trim() !== "" && rm === null) ||
      (qiyam.trim() !== "" && (qy === null || qy > 20 || qy % 2 !== 0))
    ) {
      toast({ type: "error", message: "قيمة رقمية غير صالحة." });
      return;
    }
    startTransition(async () => {
      const result = await saveAdminCheckin({
        participantId,
        roundId,
        date,
        diet,
        sleep,
        quran,
        quranPages: qp,
        study,
        studyMinutes: sm,
        reels,
        reelsMinutes: rm,
        prayers: PRAYERS.flatMap((p) => {
          const s = prayers[p.name];
          if (!s.touched) return [];
          return [
            {
              name: p.name,
              prayedAt: s.prayedAt,
              location: s.location,
              khutbah: s.khutbah,
            },
          ];
        }),
        bonus: {
          qiyamRakat: qy,
          adhkar,
          duha,
          sunnahFajrBefore2: sunnah.fajr,
          sunnahDhuhrBefore4: sunnah.dhuhrBefore,
          sunnahDhuhrAfter2: sunnah.dhuhrAfter,
          sunnahMaghribAfter2: sunnah.maghrib,
          sunnahIshaAfter2: sunnah.isha,
        },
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
          const isJumuah = isFriday && p.name === "dhuhr";
          const prayed = s.prayedAt !== null;
          return (
            <div
              key={p.name}
              className="border-t border-black/5 dark:border-white/10 pt-3 first:border-0 first:pt-0"
            >
              <p className={LABEL_CLASS}>
                {isJumuah ? "صلاة الجمعة" : p.label}
              </p>
              <ChipGroup className={RAIL_CLASS}>
                <Chip
                  active={s.touched && !prayed && s.location === null}
                  onClick={() =>
                    touch(p.name, {
                      prayedAt: null,
                      location: null,
                      khutbah: null,
                    })
                  }
                  disabled={isPending}
                >
                  مصلتش
                </Chip>
                {isJumuah ? (
                  <Chip
                    active={s.location === "congregation"}
                    onClick={() =>
                      touch(
                        p.name,
                        s.location === "congregation"
                          ? { location: null, khutbah: null }
                          : { prayedAt: null, location: "congregation" },
                      )
                    }
                    disabled={isPending}
                  >
                    مسجد
                  </Chip>
                ) : null}
                <Chip
                  active={s.location === "home" || (!isJumuah && prayed)}
                  onClick={() =>
                    touch(p.name, { location: "home", khutbah: null })
                  }
                  disabled={isPending}
                >
                  {isJumuah ? "البيت" : "صليت (حدد الوقت والمكان)"}
                </Chip>
              </ChipGroup>
              {!(isJumuah && s.location === "congregation") &&
              (prayed || s.location === "home") ? (
                <div className="mt-2 space-y-2">
                  <input
                    type="time"
                    dir="ltr"
                    value={s.prayedAt ?? ""}
                    disabled={isPending}
                    onChange={(e) =>
                      touch(
                        p.name,
                        e.target.value === ""
                          ? { prayedAt: null }
                          : { prayedAt: e.target.value },
                      )
                    }
                    className={TIME_CLASS}
                    aria-label={`وقت ${p.label}`}
                  />
                  <ChipGroup className={RAIL_CLASS}>
                    <Chip
                      active={s.location === "home"}
                      onClick={() =>
                        touch(p.name, {
                          location: s.location === "home" ? null : "home",
                          khutbah: null,
                        })
                      }
                      disabled={isPending}
                    >
                      البيت
                    </Chip>
                    {!isJumuah ? (
                      <Chip
                        active={s.location === "congregation"}
                        onClick={() =>
                          touch(p.name, {
                            location:
                              s.location === "congregation"
                                ? null
                                : "congregation",
                          })
                        }
                        disabled={isPending}
                      >
                        جماعة
                      </Chip>
                    ) : null}
                  </ChipGroup>
                </div>
              ) : null}
              {isJumuah && s.location === "congregation" ? (
                <ChipGroup className={`${RAIL_CLASS} mt-2`}>
                  <Chip
                    active={s.khutbah === true}
                    onClick={() =>
                      touch(p.name, {
                        khutbah: s.khutbah === true ? null : true,
                      })
                    }
                    disabled={isPending}
                  >
                    حضر الخطبة
                  </Chip>
                  <Chip
                    active={s.khutbah === false}
                    onClick={() =>
                      touch(p.name, {
                        khutbah: s.khutbah === false ? null : false,
                      })
                    }
                    disabled={isPending}
                  >
                    صلى فقط
                  </Chip>
                </ChipGroup>
              ) : null}
            </div>
          );
        })}
        <p className="text-[11px] text-gray-500 dark:text-gray-400">
          الصلاة غير الملموسة لا تُمس — المس صلاة لتعديلها.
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
        <div className="grid grid-cols-3 gap-2">
          <div>
            <p className={LABEL_CLASS}>صفحات القرآن</p>
            <input
              type="number"
              dir="ltr"
              min={0}
              max={604}
              value={quranPages}
              onChange={(e) => setQuranPages(e.target.value)}
              disabled={isPending}
              placeholder="—"
              className={NUM_CLASS}
            />
          </div>
          <div>
            <p className={LABEL_CLASS}>دقائق الدراسة</p>
            <input
              type="number"
              dir="ltr"
              min={0}
              max={1440}
              value={studyMinutes}
              onChange={(e) => setStudyMinutes(e.target.value)}
              disabled={isPending}
              placeholder="—"
              className={NUM_CLASS}
            />
          </div>
          <div>
            <p className={LABEL_CLASS}>دقائق الريلز</p>
            <input
              type="number"
              dir="ltr"
              min={0}
              max={1440}
              value={reelsMinutes}
              onChange={(e) => setReelsMinutes(e.target.value)}
              disabled={isPending}
              placeholder="—"
              className={NUM_CLASS}
            />
          </div>
        </div>
        <p className="text-[11px] text-gray-500 dark:text-gray-400">
          {EMPTY_HINT}
        </p>
      </GlassCard>

      <GlassCard className="space-y-4">
        <h3 className="text-sm font-black text-gray-900 dark:text-white">
          النوافل
        </h3>
        <div>
          <p className={LABEL_CLASS}>قيام الليل (ركعات زوجية حتى 20)</p>
          <input
            type="number"
            dir="ltr"
            min={0}
            max={20}
            step={2}
            value={qiyam}
            onChange={(e) => setQiyam(e.target.value)}
            disabled={isPending}
            placeholder="—"
            className={NUM_CLASS}
          />
        </div>
        <div>
          <p className={LABEL_CLASS}>الأذكار</p>
          <ChipGroup className={RAIL_CLASS}>
            {(
              [
                ["morning", "الصباح"],
                ["evening", "المساء"],
                ["both", "الاثنين"],
              ] as const
            ).map(([v, l]) => (
              <Chip
                key={v}
                active={adhkar === v}
                onClick={() => setAdhkar(adhkar === v ? null : v)}
                disabled={isPending}
              >
                {l}
              </Chip>
            ))}
          </ChipGroup>
        </div>
        <div>
          <p className={LABEL_CLASS}>الضحى</p>
          <ChipGroup className={RAIL_CLASS}>
            <Chip
              active={duha === true}
              onClick={() => setDuha(duha === true ? null : true)}
              disabled={isPending}
            >
              صلى
            </Chip>
            <Chip
              active={duha === false}
              onClick={() => setDuha(duha === false ? null : false)}
              disabled={isPending}
            >
              لا
            </Chip>
          </ChipGroup>
        </div>
        <div>
          <p className={LABEL_CLASS}>السنن الرواتب</p>
          <ChipGroup className={RAIL_CLASS}>
            {(
              [
                ["fajr", "سنة الفجر"],
                ["dhuhrBefore", "قبل الظهر"],
                ["dhuhrAfter", "بعد الظهر"],
                ["maghrib", "بعد المغرب"],
                ["isha", "بعد العشاء"],
              ] as const
            ).map(([k, l]) => (
              <Chip
                key={k}
                active={sunnah[k] === true}
                onClick={() =>
                  setSunnah((s) => ({ ...s, [k]: s[k] === true ? null : true }))
                }
                disabled={isPending}
              >
                {l}
              </Chip>
            ))}
          </ChipGroup>
        </div>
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
