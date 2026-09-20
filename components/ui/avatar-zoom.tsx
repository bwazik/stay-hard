"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Avatar } from "@/components/ui/avatar";

interface AvatarZoomProps {
  name: string;
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

export function AvatarZoom({ name, src, size = "md", className }: AvatarZoomProps) {
  const [open, setOpen] = useState(false);
  const overlayRef = useRef<HTMLDivElement>(null);

  // Close on ESC
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // Prevent body scroll while open
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-banhafade-accent active:scale-95 transition-transform ${className ?? ""}`}
        aria-label={`عرض صورة ${name}`}
      >
        <Avatar name={name} src={src} size={size} />
      </button>

      {open &&
        createPortal(
          <div
            ref={overlayRef}
            className="fixed inset-0 z-[9999] flex items-center justify-center"
            onClick={(e) => e.target === overlayRef.current && setOpen(false)}
          >
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/80 backdrop-blur-md" onClick={() => setOpen(false)} />

            {/* Modal */}
            <div className="relative flex flex-col items-center gap-5 p-6">
              {/* Large avatar */}
              <div
                className="relative rounded-full overflow-hidden shadow-2xl ring-4 ring-white/20"
                style={{ width: "min(75vw, 300px)", height: "min(75vw, 300px)" }}
              >
                {src ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={src}
                    alt={name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                    style={{ touchAction: "pinch-zoom" }}
                  />
                ) : (
                  <div className="w-full h-full bg-banhafade-accent/20 flex items-center justify-center">
                    <span className="font-black text-banhafade-accent" style={{ fontSize: "min(20vw, 96px)" }}>
                      {name.trim().split(/\s+/).slice(0, 2).map((w) => w[0] ?? "").join("") || "؟"}
                    </span>
                  </div>
                )}
              </div>

              {/* Name */}
              <p className="text-white font-black text-lg drop-shadow">{name}</p>

              {/* Close button */}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="absolute -top-2 -left-2 w-9 h-9 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white hover:bg-white/30 transition-colors"
                aria-label="إغلاق"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth="2.5" stroke="currentColor" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
