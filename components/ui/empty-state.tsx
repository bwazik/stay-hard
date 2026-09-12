// Centered placeholder — React port of Fadebook
// resources/views/components/empty-state.blade.php. Icon tile + title +
// description + optional action slot.

import type { ReactNode } from "react";

interface EmptyStateProps {
  icon?: ReactNode;
  title?: string;
  description?: string;
  children?: ReactNode;
}

export function EmptyState({
  icon,
  title,
  description,
  children,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-6 text-center">
      {icon ? (
        <div className="w-16 h-16 rounded-3xl bg-black/5 dark:bg-white/10 flex items-center justify-center mb-4 text-gray-400">
          {icon}
        </div>
      ) : null}
      {title ? (
        <p className="text-base font-bold text-gray-900 dark:text-white mb-1">
          {title}
        </p>
      ) : null}
      {description ? (
        <p className="text-sm text-gray-500 dark:text-white/40 leading-relaxed">
          {description}
        </p>
      ) : null}
      {children ? <div className="mt-6">{children}</div> : null}
    </div>
  );
}
