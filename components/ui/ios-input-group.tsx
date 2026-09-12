// Grouped rows in one glass panel — React port of Fadebook
// resources/views/components/ios-input-group.blade.php. Wraps 2+ rows
// (settings rows, inputs) into a single rounded-3xl panel.

import type { ReactNode } from "react";

export function IosInputGroup({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-white/70 dark:bg-[#1c1c1e]/70 backdrop-blur-3xl border border-black/5 dark:border-white/10 rounded-3xl overflow-hidden shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}
