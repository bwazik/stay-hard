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
// While open, page scroll/resize REPOSITIONS the panel (it stays glued to
// its trigger) instead of closing it — closing on scroll made the list
// unusable on mobile, where the URL bar fires scroll/resize mid-gesture.
// It closes on outside tap, Escape, or another select opening
// (single-open behavior).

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

  /** Current trigger geometry, or null when the trigger is gone. */
  function measurePanel(): {
    up: boolean;
    geometry: PanelGeometry;
    listMaxH: number;
  } | null {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return null;
    const vh = window.innerHeight;
    const up = vh - rect.bottom < 300 && rect.top > vh - rect.bottom;
    const GAP = 8;
    const geometry: PanelGeometry = up
      ? { left: rect.left, width: rect.width, bottom: vh - rect.top + GAP }
      : { left: rect.left, width: rect.width, top: rect.bottom + GAP };
    // Never let the panel bleed off-screen: cap the list to the space
    // actually available on the open side (minus a breathing margin),
    // so the last option is always reachable by inner scroll.
    const available = up ? rect.top - GAP - 8 : vh - rect.bottom - GAP - 16;
    const listMaxH = Math.max(120, Math.min(240, Math.floor(available)));
    return { up, geometry, listMaxH };
  }

  function applyMeasurement(m: {
    up: boolean;
    geometry: PanelGeometry;
    listMaxH: number;
  }) {
    setOpenUp(m.up);
    setGeometry(m.geometry);
    setListMaxH(m.listMaxH);
  }

  function toggle() {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    window.dispatchEvent(
      new CustomEvent("ios-select-opened", { detail: selectId }),
    );
    const m = measurePanel();
    if (m) applyMeasurement(m);
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    let raf = 0;
    // Keep the fixed panel glued to its trigger across page scroll and
    // viewport changes (mobile URL bar). Only give up when the trigger
    // itself is gone.
    function reposition() {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const m = measurePanel();
        if (!m) {
          setOpen(false);
          return;
        }
        applyMeasurement(m);
      });
    }
    function onPointerDown(e: MouseEvent | TouchEvent) {
      const t = e.target as Node;
      // Trigger taps are handled by toggle; option taps must reach the
      // option button's onClick (closing here would unmount it first).
      if (rootRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setOpen(false);
    }
    function onInnerSafeScroll(e: Event) {
      // Scrolling the option list itself needs no work; anything else
      // moves the trigger, so re-glue the panel.
      if (panelRef.current?.contains(e.target as Node)) return;
      reposition();
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    function onOther(e: Event) {
      if ((e as CustomEvent<string>).detail !== selectId) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown, { passive: true });
    document.addEventListener("scroll", onInnerSafeScroll, {
      capture: true,
      passive: true,
    });
    window.addEventListener("resize", reposition);
    window.addEventListener("keydown", onKey);
    window.addEventListener("ios-select-opened", onOther);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
      document.removeEventListener("scroll", onInnerSafeScroll, {
        capture: true,
      } as EventListenerOptions);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("ios-select-opened", onOther);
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
