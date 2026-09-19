"use client";

// Bottom tab navigation — React port of the tabs pill in Fadebook
// resources/views/components/bottom-nav.blade.php. Kept: floating position,
// liquid-glass pill, gradient overlay, sliding active pill, icon + label tabs
// with accent glow on active. Dropped (no such features here): notification
// bell, search button, badges, swipe-to-switch, hide-on-sheet store.
// Active tab is matched from the router pathname (Section 9 mapping).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef, useState } from "react";
import { useNavVisibility } from "./nav-visibility";

export interface NavItem {
  href: string;
  label: string;
  /** SVG path data (24x24 outline icon, same language as source). */
  icon: string;
}

function isActiveTab(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function BottomNav({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const { hidden } = useNavVisibility();
  const navRef = useRef<HTMLElement | null>(null);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const [pill, setPill] = useState({ width: 0, offset: 0 });
  const [instant, setInstant] = useState(true);

  useLayoutEffect(() => {
    function snap(animate: boolean) {
      const nav = navRef.current;
      if (!nav) return;
      const index = items.findIndex((item) => isActiveTab(pathname, item.href));
      const el = linkRefs.current[index < 0 ? 0 : index];
      if (!el) return;
      // RTL-robust: measure from the right edge like the Blade source
      // (parentRect.right - elRect.right), not offsetLeft.
      const navRect = nav.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      setInstant(!animate);
      setPill({ width: elRect.width, offset: elRect.right - navRect.right });
    }
    snap(false);
    const onResize = () => snap(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [pathname, items]);

  return (
    <div
      className={`fixed bottom-[calc(2rem+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2
                 flex items-center gap-1.5 z-50
                 transition-all duration-300 ease-out ${
                   hidden
                     ? "opacity-0 translate-y-24 pointer-events-none"
                     : ""
                 }`}
      dir="ltr"
    >
      <nav
        ref={navRef}
        dir="rtl"
        className="flex items-center p-1 rounded-[2rem] liquid-glass transform-gpu relative max-w-[calc(100vw-2rem)] overflow-x-auto no-scrollbar"
      >
        {/* Glass gradient overlay */}
        <div className="absolute inset-0 rounded-[2rem] pointer-events-none bg-gradient-to-b from-white/70 via-white/20 to-white/5 dark:from-white/10 dark:via-white/5 dark:to-transparent" />

        {/* Animated active pill */}
        <div
          aria-hidden
          className="absolute top-1 bottom-1 right-0 bg-white/40 dark:bg-white/10 backdrop-blur-md rounded-full pointer-events-none"
          style={{
            width: pill.width,
            transform: `translateX(${pill.offset}px)`,
            transition: instant
              ? "none"
              : "transform 0.4s cubic-bezier(0.32,0.72,0,1), width 0.4s cubic-bezier(0.32,0.72,0,1)",
            willChange: "transform, width",
          }}
        />

        {items.map((item, i) => {
          const active = isActiveTab(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              ref={(el) => {
                linkRefs.current[i] = el;
              }}
              aria-current={active ? "page" : undefined}
              className={`flex flex-col items-center justify-center py-1.5 px-[0.65rem] relative z-10 liquid-transition whitespace-nowrap ${
                active
                  ? "text-banhafade-accent drop-shadow-[0_0_8px_rgba(255,159,10,0.4)]"
                  : "text-gray-500 dark:text-gray-400"
              }`}
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={active ? 2 : 1.5}
                stroke="currentColor"
                className={`w-[22px] h-[22px] liquid-transition ${active ? "scale-110" : "scale-100"}`}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d={item.icon}
                />
              </svg>
              <span className="text-[10px] font-semibold mt-0.5">
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
