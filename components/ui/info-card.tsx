"use client";

// Info banner row — React port of Fadebook
// resources/views/components/home/info-card.blade.php. Same colorways
// (accent / amber / red), icon disc, title + subtitle, chevron link variant,
// dismissible static variant. wire:click-dismiss becomes local visible state
// + optional onDismiss callback (Section 9 mapping, no Alpine).

import Link from "next/link";
import { useState } from "react";
import type { ReactNode } from "react";

type InfoCardColor = "accent" | "amber" | "red";

const COLOR_CLASSES: Record<
  InfoCardColor,
  { border: string; bg: string; iconBg: string }
> = {
  accent: {
    border: "border-banhafade-accent/20",
    bg: "bg-banhafade-accent/5",
    iconBg: "bg-banhafade-accent",
  },
  amber: {
    border: "border-amber-400/20",
    bg: "bg-amber-400/5",
    iconBg: "bg-amber-400",
  },
  red: {
    border: "border-red-400/20",
    bg: "bg-red-400/5",
    iconBg: "bg-red-400",
  },
};

interface InfoCardProps {
  title: string;
  subtitle?: string;
  color?: InfoCardColor;
  href?: string;
  icon: ReactNode;
  dismissible?: boolean;
  onDismiss?: () => void;
  /** Outer wrapper padding — defaults to the source's feed-level px-4. */
  className?: string;
}

export function InfoCard({
  title,
  subtitle,
  color = "accent",
  href,
  icon,
  dismissible = false,
  onDismiss,
  className = "px-4",
}: InfoCardProps) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;

  const colors = COLOR_CLASSES[color];
  const frame = `w-full liquid-glass rounded-2xl p-3 flex items-center gap-3 border ${colors.border} ${colors.bg}`;

  function handleDismiss() {
    setVisible(false);
    onDismiss?.();
  }

  const body = (
    <>
      <div
        className={`w-8 h-8 rounded-full ${colors.iconBg} text-white flex items-center justify-center shadow-sm shrink-0`}
      >
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-black text-gray-900 dark:text-white leading-tight">
          {title}
        </p>
        {subtitle ? (
          <p className="text-[11px] text-gray-500 dark:text-gray-400 font-bold leading-tight mt-0.5">
            {subtitle}
          </p>
        ) : null}
      </div>
    </>
  );

  return (
    <div className={className}>
      {href ? (
        <Link
          href={href}
          className={`${frame} liquid-button transition-all active:scale-[0.98]`}
        >
          {body}
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="2.5"
            stroke="currentColor"
            className="w-3.5 h-3.5 text-gray-400 rtl:rotate-180 shrink-0"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="m8.25 4.5 7.5 7.5-7.5 7.5"
            />
          </svg>
        </Link>
      ) : (
        <div className={`${frame} relative`}>
          {body}
          {dismissible ? (
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="إغلاق"
              className="p-1.5 -me-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-all cursor-pointer hover:scale-110 active:scale-95 shrink-0"
            >
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
                strokeWidth="2.5"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
