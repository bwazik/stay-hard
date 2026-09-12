import { ScoringGuide } from "./content";

// Help center: how points work — static Arabic content straight from
// docs/03-scoring-rules.md. No per-user data, no queries. Body lives in
// ./content so the settings sheets reuse the identical reference.

export default function HelpPage() {
  return (
    <div className="w-full">
      <div className="mb-6 mt-4">
        <h1 className="text-2xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">
          كيف تُحسب النقاط؟
        </h1>
        <p className="text-sm text-gray-500 font-bold mt-1">
          القاعدة اليومية 100 نقطة — والمجموع الكلي بدون حد أقصى
        </p>
      </div>

      <div className="pb-8 px-2 w-full">
        <ScoringGuide />
      </div>
    </div>
  );
}
