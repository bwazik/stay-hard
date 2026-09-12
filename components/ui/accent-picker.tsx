"use client";

// Accent color dots — React port of Fadebook
// resources/views/components/accent-picker.blade.php. Five dots; selected
// gets an outer ring + white check; writes --color-banhafade-accent +
// localStorage.banhafade_accent (same key the pre-paint bootstrap reads).
// State via useSyncExternalStore (lint-safe store read, no setState-in-effect).

import { useReducer, useSyncExternalStore } from "react";

const ACCENT_KEY = "banhafade_accent";
const DEFAULT_ACCENT = "#ff9f0a";

const PALETTES = [
  { id: "classic", label: "كلاسيك", color: "#ff2d55" },
  { id: "ocean", label: "أوشن", color: "#007aff" },
  { id: "mint", label: "مينت", color: "#34c759" },
  { id: "sunset", label: "صنست", color: "#ff9f0a" },
  { id: "lavender", label: "لافندر", color: "#bf5af2" },
] as const;

function readAccent(): string {
  try {
    return localStorage.getItem(ACCENT_KEY) || DEFAULT_ACCENT;
  } catch {
    return DEFAULT_ACCENT;
  }
}

function subscribeAccent(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

export function AccentPicker() {
  const current = useSyncExternalStore(
    subscribeAccent,
    readAccent,
    () => DEFAULT_ACCENT,
  );
  const [, force] = useReducer((x: number) => x + 1, 0);

  function setAccent(color: string) {
    document.documentElement.style.setProperty(
      "--color-banhafade-accent",
      color,
    );
    try {
      localStorage.setItem(ACCENT_KEY, color);
    } catch {
      // Private mode — keep the live value, skip persistence.
    }
    force(); // same-tab storage events don't fire; re-read explicitly
  }

  return (
    <div className="flex items-center gap-3 justify-center py-2" dir="ltr">
      {PALETTES.map((palette) => {
        const selected =
          current.toLowerCase() === palette.color.toLowerCase();
        return (
          <button
            key={palette.id}
            type="button"
            onClick={() => setAccent(palette.color)}
            title={palette.label}
            aria-label={palette.label}
            aria-pressed={selected}
            className="w-9 h-9 rounded-full transition-all duration-200 active:scale-90 relative cursor-pointer"
            style={{ backgroundColor: palette.color }}
          >
            {selected ? (
              <>
                <div
                  className="absolute inset-x-[-4px] inset-y-[-4px] rounded-full border-2"
                  style={{ borderColor: palette.color }}
                />
                <svg
                  className="w-4 h-4 text-white absolute inset-0 m-auto"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="3"
                    d="M5 13l4 4L19 7"
                  />
                </svg>
              </>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
