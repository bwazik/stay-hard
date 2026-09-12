// Horizontal snap chip rail — React port of Fadebook
// resources/views/components/chip-group.blade.php. Edge-bleed scroll rail
// for Chip rows. Padding is contextual (defaults to page-level -mx-4 px-4);
// pass className to re-base it inside cards (-mx-5 px-5).

import type { ReactNode } from "react";

export function ChipGroup({
  children,
  className = "flex items-center gap-2 overflow-x-auto pb-1 -mx-4 px-4 no-scrollbar",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={className}>{children}</div>;
}
