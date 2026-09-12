// Default frosted container — React port of Fadebook
// resources/views/components/glass-card.blade.php. Single owner for the
// card skin (was copy-pasted ~36x across app/).

import type { ReactNode } from "react";

export function GlassCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`relative overflow-hidden bg-white/70 dark:bg-[#1c1c1e]/70 backdrop-blur-2xl border border-black/5 dark:border-white/10 rounded-[2rem] p-5 shadow-sm transition-all duration-300 ${className}`}
    >
      {children}
    </section>
  );
}
