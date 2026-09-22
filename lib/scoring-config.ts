// Scoring-config metadata: the exact activity keys the v2 engine reads,
// with Arabic labels. Pure constants — safe to import anywhere (client or
// server). No values live here; values come from scoring_config per round.
// Bad-habit points are NOT here (they live in bad_habits); violation
// phrases are NOT here (bad_habit_violations). Band cutoffs live in the
// engine migration; only point values are configurable here.

export const EDITABLE_SCORING_KEYS = [
  "diet",
  "sleep",
  "exercise_week",
  "prayer_early",
  "prayer_middle",
  "prayer_late",
  "prayer_congregation_bonus",
  "prayer_after_window",
  "friday_max",
  "khutbah_portion",
  "quran_1_2",
  "quran_3_4",
  "quran_5_plus",
  "study_1_14",
  "study_15_39",
  "study_40_89",
  "study_90_plus",
  "reels_0",
  "reels_1_14",
  "reels_15_44",
  // qiyam_per_2 removed — formula is now hardcoded in the engine
  // (see migration 20260922165000_qiyam_ayat.sql)
  "adhkar_morning",
  "adhkar_evening",
  "sunnah_each",
  "duha",
] as const;

export type EditableScoringKey = (typeof EDITABLE_SCORING_KEYS)[number];

export interface ScoringFieldDef {
  key: EditableScoringKey;
  label: string;
  group: "base" | "prayer" | "bands" | "bonus" | "exercise";
}

export const SCORING_FIELD_DEFS: ScoringFieldDef[] = [
  { key: "diet", label: "النظام الغذائي", group: "base" },
  { key: "sleep", label: "النوم", group: "base" },
  { key: "prayer_early", label: "الثلث الأول", group: "prayer" },
  { key: "prayer_middle", label: "الثلث الأوسط", group: "prayer" },
  { key: "prayer_late", label: "الثلث الأخير", group: "prayer" },
  { key: "prayer_congregation_bonus", label: "مكافأة الجماعة", group: "prayer" },
  { key: "prayer_after_window", label: "بعد انتهاء الوقت", group: "prayer" },
  { key: "friday_max", label: "الجمعة (مسجد + خطبة)", group: "prayer" },
  { key: "khutbah_portion", label: "جزء الخطبة", group: "prayer" },
  { key: "quran_1_2", label: "قرآن 1–2 صفحة", group: "bands" },
  { key: "quran_3_4", label: "قرآن 3–4 صفحات", group: "bands" },
  { key: "quran_5_plus", label: "قرآن 5+ صفحات", group: "bands" },
  { key: "study_1_14", label: "دراسة 1–14 دقيقة", group: "bands" },
  { key: "study_15_39", label: "دراسة 15–39 دقيقة", group: "bands" },
  { key: "study_40_89", label: "دراسة 40–89 دقيقة", group: "bands" },
  { key: "study_90_plus", label: "دراسة 90+ دقيقة", group: "bands" },
  { key: "reels_0", label: "ريلز صفر", group: "bands" },
  { key: "reels_1_14", label: "ريلز 1–14 دقيقة", group: "bands" },
  { key: "reels_15_44", label: "ريلز 15–44 دقيقة", group: "bands" },
  // qiyam_per_2 removed — scoring is hardcoded tiers (every 10 ayat = 3 pts, max 30)
  { key: "adhkar_morning", label: "أذكار الصباح", group: "bonus" },
  { key: "adhkar_evening", label: "أذكار المساء", group: "bonus" },
  { key: "sunnah_each", label: "السنة (لكل ركعة)", group: "bonus" },
  { key: "duha", label: "الضحى", group: "bonus" },
  { key: "exercise_week", label: "إتمام الأسبوع الرياضي", group: "exercise" },
];

export const SCORING_GROUPS = [
  { id: "base", title: "القاعدة اليومية" },
  { id: "prayer", title: "الصلاة والجمعة" },
  { id: "bands", title: "الشرائح (قرآن/دراسة/ريلز)" },
  { id: "bonus", title: "النوافل" },
  { id: "exercise", title: "التمرين" },
] as const;
