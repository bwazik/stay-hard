"use client";

// Segmented tab control — React port of the tabs in Fadebook
// resources/views/livewire/booking/booking-list.blade.php:9-34.
// liquid-panel track, sliding white indicator (rect-measured, right-anchored
// for RTL), flex-1 uppercase micro labels. Switches content: only the
// active tab renders.

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export interface SegmentedTab {
  id: string;
  label: string;
  content: ReactNode;
}

export function SegmentedTabs({
  tabs,
  initialId,
}: {
  tabs: SegmentedTab[];
  initialId?: string;
}) {
  const [active, setActive] = useState(initialId ?? tabs[0]?.id);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [pill, setPill] = useState({ width: 0, offset: 0 });
  const [instant, setInstant] = useState(true);

  useLayoutEffect(() => {
    function snap(animate: boolean) {
      const track = trackRef.current;
      if (!track) return;
      const index = Math.max(
        0,
        tabs.findIndex((t) => t.id === active),
      );
      const el = btnRefs.current[index];
      if (!el) return;
      const trackRect = track.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      setInstant(!animate);
      setPill({
        width: elRect.width,
        // Negative-or-zero: how far LEFT of the track's right edge the
        // tab's right edge sits. Applied as-is (right-anchored pill).
        offset: elRect.right - trackRect.right,
      });
    }
    snap(false);
    const t = setTimeout(() => snap(true), 0);
    const onResize = () => snap(false);
    window.addEventListener("resize", onResize);
    return () => {
      clearTimeout(t);
      window.removeEventListener("resize", onResize);
    };
  }, [active, tabs]);

  const current = tabs.find((t) => t.id === active) ?? tabs[0];

  return (
    <div>
      <div
        ref={trackRef}
        className="flex liquid-panel bg-black/[0.03] dark:bg-transparent p-1 rounded-[1.2rem] mb-6 relative"
      >
        <div
          aria-hidden
          className="absolute inset-y-1 right-0 bg-white/90 dark:bg-white/10 rounded-xl shadow-sm pointer-events-none"
          style={{
            width: pill.width,
            transform: `translateX(${pill.offset}px)`,
            transition: instant
              ? "none"
              : "transform 0.5s cubic-bezier(0.2,0.8,0.2,1), width 0.5s cubic-bezier(0.2,0.8,0.2,1)",
            willChange: "transform, width",
          }}
        />
        {tabs.map((tab, i) => {
          const isActive = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                btnRefs.current[i] = el;
              }}
              type="button"
              onClick={() => setActive(tab.id)}
              aria-selected={isActive}
              role="tab"
              className={`flex-1 py-2 text-[11px] font-black relative z-10 transition-colors uppercase tracking-wider cursor-pointer whitespace-nowrap ${
                isActive
                  ? "text-gray-900 dark:text-white"
                  : "text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {current ? <div key={current.id}>{current.content}</div> : null}
    </div>
  );
}
