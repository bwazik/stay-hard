"use client";

// Floating back button — React port of Fadebook
// resources/views/components/sticky-back-button.blade.php. Sticky zero-height
// host, circular dark-glass button, top padding tightens past 50px scroll.
// (Uses v4 trailing-`!` important syntax for the dark override.)

import Link from "next/link";
import { useEffect, useState } from "react";

const arrowIcon = (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    strokeWidth="2.5"
    stroke="currentColor"
    className="w-5 h-5"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18"
    />
  </svg>
);

export function StickyBackButton({
  href = "/home",
  onClick,
}: {
  href?: string;
  onClick?: () => void;
}) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    function onScroll() {
      setScrolled(window.scrollY > 50);
    }
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const skin =
    "inline-flex items-center justify-center w-11 h-11 rounded-full liquid-glass bg-black/20! border-white/20! text-white shadow-xl transition-all active:scale-90 liquid-button pointer-events-auto";

  return (
    <div className="sticky top-0 z-50 h-0 pointer-events-none">
      <div
        className={`flex justify-end px-2 pointer-events-auto transition-all duration-300 ${
          scrolled ? "pt-4" : "pt-[calc(1rem+env(safe-area-inset-top))]"
        }`}
      >
        {onClick ? (
          <button type="button" onClick={onClick} aria-label="رجوع" className={skin}>
            {arrowIcon}
          </button>
        ) : (
          <Link href={href} aria-label="رجوع" className={skin}>
            {arrowIcon}
          </Link>
        )}
      </div>
    </div>
  );
}
