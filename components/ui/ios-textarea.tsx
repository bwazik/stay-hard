"use client";

// Multiline text field — React port of Fadebook
// resources/views/components/ios-textarea.blade.php. Same skin as ios-input
// + resize-none, muted placeholder.

import type { TextareaHTMLAttributes } from "react";

interface IosTextareaProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
}

export function IosTextarea({ label, id, ...rest }: IosTextareaProps) {
  return (
    <div>
      {label ? (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-gray-600 dark:text-white/60 mb-1.5"
        >
          {label}
        </label>
      ) : null}
      <textarea
        id={id}
        {...rest}
        className="liquid-transition w-full rounded-2xl bg-black/5 dark:bg-white/10 border-0 text-gray-900 dark:text-white text-sm px-4 py-3 focus:bg-white dark:focus:bg-[#3a3a3c] focus:ring-2 focus:ring-banhafade-accent/50 outline-none transition-all resize-none placeholder-gray-400 dark:placeholder-white/30 disabled:opacity-50"
      />
    </div>
  );
}
