"use client";

// Toast — React port of Fadebook resources/views/components/toast.blade.php.
// Same contract: top-center popup, success/error icon, 3s auto-dismiss with a
// conic progress ring. Alpine x-data/x-show/transitions become React state +
// conditional classes (Section 9 mapping); the window-event trigger becomes a
// small context with the same {type, message} payload shape.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type ToastType = "success" | "error";

interface ToastPayload {
  type: ToastType;
  message: string;
}

interface ToastContextValue {
  toast: (payload: ToastPayload) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used inside <ToasterProvider>");
  }
  return ctx;
}

const DURATION_MS = 3000;

function ToastViewport() {
  const [visible, setVisible] = useState(false);
  const [entering, setEntering] = useState(false);
  const [message, setMessage] = useState("");
  const [type, setType] = useState<ToastType>("success");
  const [progress, setProgress] = useState(100);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const show = useCallback((data: ToastPayload) => {
    setMessage(data.message || "");
    setType(data.type || "success");
    setVisible(true);
    setProgress(100);
    // Enter transition on the next frame (mirrors x-transition enter).
    requestAnimationFrame(() => {
      requestAnimationFrame(() => setEntering(true));
    });

    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    if (intervalRef.current) clearInterval(intervalRef.current);

    const startTime = Date.now();
    intervalRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const next = Math.max(0, 100 - (elapsed / DURATION_MS) * 100);
      setProgress(next);
      if (next === 0 && intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    }, 16); // ~60fps, same as source

    timeoutRef.current = setTimeout(() => {
      setEntering(false);
      // Match the 200ms leave transition before unmounting.
      setTimeout(() => setVisible(false), 200);
      if (intervalRef.current) clearInterval(intervalRef.current);
    }, DURATION_MS);
  }, []);

  useEffect(() => {
    const handler = (event: Event) => {
      show((event as CustomEvent<ToastPayload>).detail);
    };
    window.addEventListener("toast", handler);
    return () => {
      window.removeEventListener("toast", handler);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [show]);

  if (!visible) return null;

  const ringColor = type === "error" ? "rgb(239 68 68)" : "rgb(34 197 94)";

  return (
    <div className="fixed top-[calc(1rem+env(safe-area-inset-top))] left-1/2 -translate-x-1/2 z-[100]">
      <div
        className={`relative transition ease-out duration-300 ${
          entering
            ? "opacity-100 translate-y-0 scale-100"
            : "opacity-0 -translate-y-4 scale-95"
        }`}
      >
        {/* Progress Border Ring */}
        <div
          className="absolute -inset-[2px] rounded-[1.9rem] pointer-events-none transition-none"
          style={{
            background: `conic-gradient(from -90deg, ${ringColor} 0% ${progress}%, transparent ${progress}% 100%)`,
          }}
        />

        {/* Toast Content */}
        <div className="relative flex items-center gap-3 liquid-panel rounded-[1.8rem] px-5 py-3 transition-all duration-300 shadow-xl border border-white/20 dark:border-white/10 w-max max-w-[calc(100vw-3rem)] sm:max-w-md mx-auto">
          {type === "success" ? (
            <div className="w-6 h-6 rounded-full bg-green-500/15 flex items-center justify-center shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2.5"
                stroke="currentColor"
                className="w-3.5 h-3.5 text-green-500"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4.5 12.75l6 6 9-13.5"
                />
              </svg>
            </div>
          ) : (
            <div className="w-6 h-6 rounded-full bg-red-500/15 flex items-center justify-center shrink-0">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth="2.5"
                stroke="currentColor"
                className="w-3.5 h-3.5 text-red-500"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </div>
          )}

          <span
            className={`text-xs font-black leading-tight tracking-tight whitespace-normal ${
              type === "error"
                ? "text-red-500 dark:text-red-400"
                : "text-gray-900 dark:text-white"
            }`}
          >
            {message}
          </span>
        </div>
      </div>
    </div>
  );
}

export function ToasterProvider({ children }: { children: ReactNode }) {
  const toast = useCallback((payload: ToastPayload) => {
    // Route through the same window event name the source uses, so any future
    // non-React code can trigger toasts identically.
    window.dispatchEvent(new CustomEvent<ToastPayload>("toast", { detail: payload }));
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <ToastViewport />
    </ToastContext.Provider>
  );
}
