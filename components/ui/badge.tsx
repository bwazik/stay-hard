// Small status pill — React port of Fadebook
// resources/views/components/badge.blade.php. Same bg/text color maps;
// a custom bg- class in className overrides the default fill (source rule).

import type { ReactNode } from "react";

type BadgeColor =
  | "success"
  | "gray"
  | "pending"
  | "info"
  | "danger"
  | "accent"
  | "warning";

const BG_STYLES: Record<BadgeColor, string> = {
  success: "bg-green-500/15",
  gray: "bg-gray-400/15",
  pending: "bg-yellow-500/15",
  info: "bg-blue-500/15",
  danger: "bg-red-500/15",
  accent: "bg-banhafade-accent/15",
  warning: "bg-yellow-500/15",
};

const TEXT_STYLES: Record<BadgeColor, string> = {
  success: "text-green-700 dark:text-green-400",
  gray: "text-gray-500 dark:text-gray-400",
  pending: "text-yellow-600 dark:text-yellow-400",
  info: "text-blue-600 dark:text-blue-400",
  danger: "text-red-500",
  accent: "text-banhafade-accent",
  warning: "text-yellow-600 dark:text-yellow-400",
};

interface BadgeProps {
  color?: BadgeColor;
  className?: string;
  children: ReactNode;
}

export function Badge({ color = "gray", className = "", children }: BadgeProps) {
  const hasCustomBg = className.includes("bg-");
  const style = `${hasCustomBg ? "" : `${BG_STYLES[color]} `}${TEXT_STYLES[color]}`;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-xl text-xs font-semibold whitespace-nowrap ${style} ${className}`}
    >
      {children}
    </span>
  );
}
