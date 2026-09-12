"use client";

// Settings row (link or action) — React port of the grouped rows in Fadebook
// resources/views/livewire/profile/index.blade.php:84-144. Label + chevron,
// dividers via last:border-0, chevron nudges on hover. Either href (renders
// a Next.js Link) or onClick (renders a button) must be provided.

import Link from "next/link";
import type { ReactNode } from "react";

interface GroupRowProps {
  label: string;
  href?: string;
  onClick?: () => void;
  chevron?: boolean;
  children?: ReactNode;
}

function Chevron() {
  return (
    <svg
      className="w-4 h-4 text-gray-400 rtl:rotate-180 group-hover:translate-x-[-4px] transition-transform shrink-0"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.5"
        d="M15 19l-7-7 7-7"
      />
    </svg>
  );
}

export function GroupRow({
  label,
  href,
  onClick,
  chevron = true,
  children,
}: GroupRowProps) {
  const skin =
    "flex items-center justify-between gap-3 p-4 border-b border-black/5 dark:border-white/10 last:border-0 hover:bg-black/5 dark:hover:bg-white/5 transition-colors group w-full text-start cursor-pointer";
  const body = (
    <>
      <span className="text-sm font-medium text-gray-900 dark:text-white">
        {label}
      </span>
      <span className="flex items-center gap-2 shrink-0">
        {children}
        {chevron ? <Chevron /> : null}
      </span>
    </>
  );
  if (href) {
    return (
      <Link href={href} className={skin}>
        {body}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={skin}>
      {body}
    </button>
  );
}
