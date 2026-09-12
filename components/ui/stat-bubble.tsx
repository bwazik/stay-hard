// Tiny glass stat pill — React port of Fadebook
// resources/views/components/shop/stat-bubble.blade.php.

import type { ReactNode } from "react";

export function StatBubble({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`snap-start shrink-0 flex items-center gap-1.5 liquid-glass px-3.5 py-2.5 rounded-xl border-white/20 shadow-none ${className}`}
    >
      {children}
    </div>
  );
}
