"use client";

// Custom dropdown (single-select) — React port of Fadebook
// resources/views/components/ios-select.blade.php. Trigger mirrors the input
// skin; panel is liquid-panel z-100; rows accent+check when active; opens
// upward when <300px of space below. Alpine open/up logic re-implemented
// with React state + mesurerect (Section 9 mapping, no Alpine).
//
// The panel renders in a document.body portal with position:fixed, measured
// from the trigger rect — so it escapes overflow-hidden ancestors
// (GlassCard, BottomSheet body) instead of being clipped to the form box.
// It closes on outside tap, ancestor scroll, resize, or another select
// opening (single-open behavior).

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

export interface IosSelectOption {
  value: string;
  label: string;
}

interface IosSelectProps {
  options: IosSelectOption[] | Record<string, string>;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  disabled?: boolean;
  id?: string;
}

interface PanelGeometry {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
}

function toArray(
  options: IosSelectOption[] | Record<string, string>,
): IosSelectOption[] {
  return Array.isArray(options)
    ? options
    : Object.entries(options).map(([value, label]) => ({ value, label }));
}

export function IosSelect({
  options,
  value,
  onChange,
  placeholder = "اختار...",
  label,
  disabled = false,
  id,
}: IosSelectProps) {
  const list = toArray(options);
  const reactId = useId();
  const selectId = id ?? `ios-select-${reactId}`;
  const [open, setOpen] = useState(false);
  const [openUp, setOpenUp] = useState(false);
  const [geometry, setGeometry] = useState<PanelGeometry | null>(null);
  const [listMaxH, setListMaxH] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const active = list.find((o) => o.value === value) ?? null;

  // Portal needs document — skip it during SSR/prerender.
  const canPortal = typeof document !== "undefined";

  function toggle() {
    if (disabled) return;
    const next = !open;
    if (next) {
      window.dispatchEvent(
        new CustomEvent("ios-select-opened", { detail: selectId }),
      );
      const rect = triggerRef.current?.getBoundingClientRect();
      if (rect) {
        const vh = window.innerHeight;
        const up = vh - rect.bottom < 300 && rect.top > vh - rect.bottom;
        const GAP = 8;
        setOpenUp(up);
        setGeometry(
          up
            ? { left: rect.left, width: rect.width, bottom: vh - rect.top + GAP }
            : { left: rect.left, width: rect.width, top: rect.bottom + GAP },
        );
        // Never let the panel bleed off-screen: cap the list to the space
        // actually available on the open side (minus a breathing margin),
        // so the last option is always reachable by inner scroll.
        const available = up
          ? rect.top - GAP - 8
          : vh - rect.bottom - GAP - 16;
        setListMaxH(Math.max(120, Math.min(240, Math.floor(available))));
      }
    }
    setOpen(next);
  }

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e: MouseEvent | TouchEvent) {
      const t = e.target as Node;
      // Trigger taps are handled by toggle; option taps must reach the
      // option button's onClick (closing here would unmount it first).
      if (rootRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setOpen(false);
    }
    function onScroll(e: Event) {
      // Scrolling the option list itself is fine; any other scroll would
      // detach the fixed panel from its trigger, so close instead.
      if (panelRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    }
    function onOther(e: Event) {
      if ((e as CustomEvent<string>).detail !== selectId) setOpen(false);
    }
    function onViewportChange() {
      setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    document.addEventListener("scroll", onScroll, true);
    window.addEventListener("ios-select-opened", onOther);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener("orientationchange", onViewportChange);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("ios-select-opened", onOther);
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener("orientationchange", onViewportChange);
    };
  }, [open, selectId]);

  return (
    <div ref={rootRef} className="relative w-full">
      {label ? (
        <label
          htmlFor={`${selectId}-trigger`}
          className="block text-xs font-medium text-gray-600 dark:text-white/60 mb-1.5"
        >
          {label}
        </label>
      ) : null}
      <button
        ref={triggerRef}
        id={`${selectId}-trigger`}
        type="button"
        onClick={toggle}
        disabled={disabled}
        className={`w-full flex items-center justify-between rounded-2xl bg-black/5 dark:bg-white/10 text-gray-900 dark:text-white text-sm px-4 py-3.5 focus:outline-none focus:ring-2 focus:ring-banhafade-accent/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
          open ? "ring-2 ring-banhafade-accent/50 bg-white dark:bg-[#3a3a3c]" : ""
        }`}
      >
        <span className="flex items-center gap-2 truncate">
          <span
            className={`truncate ${
              active
                ? "font-bold"
                : "text-gray-400 dark:text-white/40"
            }`}
          >
            {active ? active.label : placeholder}
          </span>
        </span>
        <svg
          className={`w-4 h-4 text-gray-400 transition-transform duration-200 shrink-0 ${open ? "rotate-180" : ""}`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {canPortal && open && geometry
        ? createPortal(
            <div
              ref={panelRef}
              style={{
                left: geometry.left,
                width: geometry.width,
                top: geometry.top,
                bottom: geometry.bottom,
              }}
              className={`fixed z-[100] rounded-3xl liquid-panel overflow-hidden border border-white/20 shadow-2xl ${
                openUp ? "origin-bottom" : "origin-top"
              }`}
            >
              <ul
                style={{ maxHeight: listMaxH ?? 240 }}
                className="overflow-y-auto overscroll-contain py-1 pb-3 no-scrollbar"
              >
                {list.length === 0 ? (
                  <li>
                    <div className="px-4 py-4 text-xs text-gray-500 dark:text-white/40 text-center font-bold">
                      لا توجد اختيارات...
                    </div>
                  </li>
                ) : (
                  list.map((o) => {
                    const isActive = o.value === value;
                    return (
                      <li key={o.value}>
                        <button
                          type="button"
                          onClick={() => {
                            onChange(o.value);
                            setOpen(false);
                          }}
                          className={`w-full text-start px-4 py-4 text-xs flex items-center justify-between hover:bg-black/5 dark:hover:bg-white/10 transition-colors border-b border-black/5 dark:border-white/5 last:border-0 cursor-pointer ${
                            isActive
                              ? "text-banhafade-accent font-bold bg-banhafade-accent/5"
                              : "text-gray-700 dark:text-white/80"
                          }`}
                        >
                          <span className="truncate">{o.label}</span>
                          {isActive ? (
                            <svg
                              className="w-4 h-4 text-banhafade-accent shrink-0"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="2.5"
                                d="M5 13l4 4L19 7"
                              />
                            </svg>
                          ) : null}
                        </button>
                      </li>
                    );
                  })
                )}
              </ul>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
