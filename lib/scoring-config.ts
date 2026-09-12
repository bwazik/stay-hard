// Scoring-config metadata: the exact activity keys the schema/spec define,
// with Arabic labels. Pure constants — safe to import anywhere (client or
// server). No values live here; values come from scoring_config per round.
// Bad-habit points are NOT here (they live in bad_habits, separate page).

export const EDITABLE_SCORING_KEYS = [
  "diet",
  "sleep",
  "quran",
  "study",
  "reels",
  "exercise_week",
  "prayer_on_time_congregation",
  "prayer_on_time_home",
  "prayer_late_congregation",
  "prayer_late_home",
] as const;

export type EditableScoringKey = (typeof EDITABLE_SCORING_KEYS)[number];

/** prayer_not_prayed is a real seed key but locked at 0: the spec's general
 *  principle (unsuccessful → 0) forbids scoring a missed prayer. Display-only. */
export const LOCKED_SCORING_KEY = "prayer_not_prayed" as const;
export const LOCKED_SCORING_VALUE = 0;

export interface ScoringFieldDef {
  key: EditableScoringKey;
  label: string;
  group: "base" | "prayer" | "exercise";
}

export const SCORING_FIELD_DEFS: ScoringFieldDef[] = [
  { key: "diet", label: "النظام الغذائي", group: "base" },
  { key: "sleep", label: "النوم", group: "base" },
  { key: "quran", label: "القرآن", group: "base" },
  { key: "study", label: "الدراسة أو عمل مفيد", group: "base" },
  { key: "reels", label: "تجنب الريلز", group: "base" },
  { key: "prayer_on_time_congregation", label: "في وقتها + جماعة", group: "prayer" },
  { key: "prayer_on_time_home", label: "في وقتها + في البيت", group: "prayer" },
  { key: "prayer_late_congregation", label: "متأخرة + جماعة", group: "prayer" },
  { key: "prayer_late_home", label: "متأخرة + في البيت", group: "prayer" },
  { key: "exercise_week", label: "إتمام الأسبوع الرياضي", group: "exercise" },
];

export const SCORING_GROUPS = [
  { id: "base", title: "القاعدة اليومية" },
  { id: "prayer", title: "نقاط كل صلاة" },
  { id: "exercise", title: "التمرين" },
] as const;
