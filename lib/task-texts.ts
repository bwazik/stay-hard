// Task/prayer display-text keys + Arabic labels. Pure constants — safe to
// import from client components AND server actions (unlike task-actions.ts,
// which is "use server" and can only export async functions to the client).

export const TASK_TEXT_KEYS = [
  "diet",
  "sleep",
  "quran",
  "study",
  "reels",
  "exercise",
  "bonus_qiyam",
  "bonus_adhkar",
  "bonus_duha",
  "bonus_sunnah",
  "prayer_fajr",
  "prayer_dhuhr",
  "prayer_asr",
  "prayer_maghrib",
  "prayer_isha",
] as const;

export type TaskTextKey = (typeof TASK_TEXT_KEYS)[number];

export const TASK_TEXT_LABELS: Record<TaskTextKey, string> = {
  diet: "النظام الغذائي",
  sleep: "النوم",
  quran: "القرآن",
  study: "الدراسة أو عمل مفيد",
  reels: "الريلز",
  exercise: "التمرين",
  bonus_qiyam: "قيام الليل",
  bonus_adhkar: "الأذكار",
  bonus_duha: "صلاة الضحى",
  bonus_sunnah: "السنن الرواتب",
  prayer_fajr: "صلاة الفجر",
  prayer_dhuhr: "صلاة الظهر",
  prayer_asr: "صلاة العصر",
  prayer_maghrib: "صلاة المغرب",
  prayer_isha: "صلاة العشاء",
};
