// Label/value summary line — React port of Fadebook
// resources/views/components/booking/summary-row.blade.php.

import type { ReactNode } from "react";

interface SummaryRowProps {
  label: string;
  value: ReactNode;
  border?: boolean;
  valueClass?: string;
}

export function SummaryRow({
  label,
  value,
  border = false,
  valueClass = "text-gray-900 dark:text-white",
}: SummaryRowProps) {
  return (
    <div
      className={`flex justify-between items-center gap-3 ${border ? "pb-4 border-b border-gray-100 dark:border-gray-800" : ""}`}
    >
      <span className="text-sm text-gray-500 dark:text-gray-400 font-bold tracking-tight">
        {label}
      </span>
      <span className={`text-sm font-black ${valueClass}`}>{value}</span>
    </div>
  );
}
