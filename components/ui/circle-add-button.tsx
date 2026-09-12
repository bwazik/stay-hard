// Circular accent add button — React port of the create button in Fadebook
// resources/views/livewire/dashboard/manage-barbers.blade.php:12-18.
// Opens the bottom-sheet create form; same slot in every manager header row.

"use client";

import type { ReactNode } from "react";

export function CircleAddButton({
  onAdd,
  label,
  children,
}: {
  onAdd: () => void;
  label: string;
  children?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onAdd}
      aria-label={label}
      title={label}
      className="w-10 h-10 rounded-full bg-banhafade-accent text-white flex items-center justify-center shadow-md shadow-banhafade-accent/30 active:scale-95 transition-transform cursor-pointer shrink-0"
    >
      {children ?? (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth="2.5"
          stroke="currentColor"
          className="w-5 h-5"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 4.5v15m7.5-7.5h-15"
          />
        </svg>
      )}
    </button>
  );
}
