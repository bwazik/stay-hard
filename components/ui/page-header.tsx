import Link from "next/link";
import type { ReactNode } from "react";

// Page header — React port of Fadebook
// resources/views/components/page-header.blade.php: sticky glass bar with
// optional RTL-correct back chevron, truncating title, and actions slot.

interface PageHeaderProps {
  title: string;
  backHref?: string;
  actions?: ReactNode;
}

export function PageHeader({ title, backHref, actions }: PageHeaderProps) {
  return (
    <header className="sticky top-0 z-40 -mx-4 px-5 py-3 flex items-center gap-3 bg-white/80 dark:bg-[#1c1c1e]/80 backdrop-blur-2xl border-b border-black/5 dark:border-white/10 transition-colors duration-300">
      {backHref ? (
        <Link
          href={backHref}
          aria-label="رجوع"
          className="p-2 -me-1 rounded-full active:bg-black/5 dark:active:bg-white/10 transition-all text-banhafade-accent shrink-0"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            strokeWidth="2"
            stroke="currentColor"
            className="w-5 h-5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M8.25 4.5l7.5 7.5-7.5 7.5"
            />
          </svg>
        </Link>
      ) : null}
      <h1 className="flex-1 text-lg font-bold text-gray-900 dark:text-white truncate">
        {title}
      </h1>
      {actions ? (
        <div className="flex items-center gap-2 shrink-0">{actions}</div>
      ) : null}
    </header>
  );
}
