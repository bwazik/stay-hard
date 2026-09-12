"use client";

// Dark-mode row — React port of the appearance toggle in Fadebook
// resources/views/livewire/profile/app-settings.blade.php:18-33. Flips the
// `dark` class + localStorage.darkMode (same contract as the pre-paint
// bootstrap in app/layout.tsx). State via useSyncExternalStore so external
// changes (another tab) reflect without setState-in-effect.

import { useSyncExternalStore } from "react";
import { IosToggle } from "@/components/ui/ios-toggle";

function readDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

function subscribeDark(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

export function DarkModeToggle() {
  const isDark = useSyncExternalStore(subscribeDark, readDark, () => false);

  function setDark(next: boolean) {
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("darkMode", String(next));
    } catch {
      // Private mode — keep the live value, skip persistence.
    }
  }

  return (
    <IosToggle
      checked={isDark}
      onChange={setDark}
      label="الوضع الداكن"
      description="مريح للعين ليلاً"
    />
  );
}
