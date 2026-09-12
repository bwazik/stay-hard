"use client";

// Bottom slide-up panel — React port of Fadebook
// resources/views/components/bottom-sheet.blade.php. z-60 backdrop
// (bg-black/40 + blur-md), panel bg-white/80 blur-3xl rounded-t-2rem
// max-w-md max-h-85vh, drag handle, safe-area body, optional centered header
// with icon tile + uppercase title. Emits nav hide/show while open (React
// context instead of Alpine store).
//
// Robustness-first design: the enter animation runs via CSS keyframes and
// the markup carries NO hidden-state classes — the sheet renders fully
// visible by default, so even if animations never run it appears instantly
// instead of getting stuck invisible. Portaled to document.body, so no
// ancestor can capture, clip, or reorder the fixed overlay.

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavVisibility } from "./nav-visibility";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  icon?: ReactNode;
  children: ReactNode;
}

export function BottomSheet({
  open,
  onClose,
  title,
  icon,
  children,
}: BottomSheetProps) {
  const { setHidden } = useNavVisibility();

  useEffect(() => {
    setHidden(open);
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose, setHidden]);

  useEffect(() => {
    return () => setHidden(false);
  }, [setHidden]);

  // `open` starts false and only flips via user interaction (client-side),
  // so document.body is only ever touched outside SSR.
  if (!open) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-md flex items-end justify-center overflow-hidden animate-sheet-backdrop"
      onClick={onClose}
    >
      <div
        className="bg-white/80 dark:bg-[#1c1c1e]/80 backdrop-blur-3xl border-t border-white/50 dark:border-white/10 rounded-t-[2rem] w-full max-w-md shadow-2xl relative max-h-[85vh] flex flex-col mb-0 animate-sheet-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-4 pb-2 shrink-0 cursor-grab active:cursor-grabbing select-none">
          <div className="w-10 h-1.5 rounded-full bg-gray-300 dark:bg-white/20" />
        </div>
        <div className="p-6 pt-2 pb-[calc(1.5rem+env(safe-area-inset-bottom))] overflow-y-auto no-scrollbar flex-1">
          {title ? (
            <div className="flex flex-col items-center mb-6 text-center">
              {icon ? (
                <div className="w-16 h-16 rounded-2xl bg-banhafade-accent/10 flex items-center justify-center mb-4 shadow-inner text-banhafade-accent">
                  {icon}
                </div>
              ) : (
                <div className="w-12" />
              )}
              <h3 className="text-xl font-black text-gray-900 dark:text-white uppercase tracking-tighter">
                {title}
              </h3>
            </div>
          ) : null}
          <div className="relative">{children}</div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
