"use client";

// iOS button — React port of Fadebook
// resources/views/components/ios-button.blade.php. Same variants and skin;
// wire:loading becomes the `loading` prop (spinner replaces label).

import type { ReactNode } from "react";
import Link from "next/link";

type IosButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT_CLASSES: Record<IosButtonVariant, string> = {
  primary: "bg-banhafade-accent text-white shadow-md",
  secondary: "bg-black/5 dark:bg-white/10 text-gray-700 dark:text-white/70",
  ghost: "bg-transparent text-banhafade-accent border border-banhafade-accent/30",
  danger: "bg-red-500 text-white shadow-md shadow-red-500/30",
};

interface IosButtonProps {
  variant?: IosButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  type?: "submit" | "button";
  onClick?: () => void;
  /** When set, renders a Next.js Link with the same skin instead of a button. */
  href?: string;
  children: ReactNode;
}

export function IosButton({
  variant = "primary",
  loading = false,
  disabled = false,
  type = "submit",
  onClick,
  href,
  children,
}: IosButtonProps) {
  const skin =
    "liquid-button w-full py-4 px-4 rounded-2xl font-bold text-sm " +
    "disabled:opacity-50 disabled:cursor-not-allowed " +
    "flex justify-center items-center gap-2 " +
    VARIANT_CLASSES[variant];
  const inner = loading ? (
    <span className="w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
  ) : (
    children
  );
  if (href) {
    return (
      <Link href={href} className={skin}>
        {inner}
      </Link>
    );
  }
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={skin}
    >
      {inner}
    </button>
  );
}
