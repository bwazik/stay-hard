"use client";

// Filter chip — React port of Fadebook resources/views/components/chip.blade.php.
// Same skin: idle glass, active accent fill + scale. No Alpine.

import type { ReactNode } from "react";

interface ChipProps {
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}

export function Chip({ active, onClick, disabled = false, children }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={
        "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black " +
        "liquid-button whitespace-nowrap shrink-0 shadow-none outline-0 focus:outline-hidden ring-0 ring-offset-0 " +
        "disabled:opacity-50 " +
        (active
          ? "bg-banhafade-accent text-white scale-105 z-10 border border-banhafade-accent"
          : "liquid-glass bg-white/80 dark:bg-[#2c2c2e]/80 text-gray-500 dark:text-gray-400 shadow-none! border-transparent!")
      }
    >
      {children}
    </button>
  );
}
