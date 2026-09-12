"use client";

// Native-style confirm dialog — React port of Fadebook
// resources/views/components/ios-alert.blade.php. z-110 backdrop-blur card
// w-270px rounded-1.25rem with split Back/Confirm buttons. Livewire
// callback becomes a Promise<boolean> via dialog context (same
// `open-ios-alert` naming idea, Section 9 mapping — no Alpine, no Livewire).

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";

export interface IosAlertOptions {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
}

type Request = IosAlertOptions & { resolve: (confirmed: boolean) => void };

const AlertContext = createContext<(o: IosAlertOptions) => Promise<boolean>>(
  () => Promise.resolve(false),
);

export function useIosAlert() {
  return useContext(AlertContext);
}

export function IosAlertProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const confirm = useCallback((opts: IosAlertOptions) => {
    return new Promise<boolean>((resolve) => {
      if (timer.current) clearTimeout(timer.current);
      setRequest({ ...opts, resolve });
      requestAnimationFrame(() =>
        requestAnimationFrame(() => setShown(true)),
      );
    });
  }, []);

  function close(confirmed: boolean) {
    setShown(false);
    timer.current = setTimeout(() => {
      setRequest((req) => {
        req?.resolve(confirmed);
        return null;
      });
    }, 150);
  }

  return (
    <AlertContext.Provider value={confirm}>
      {children}
      {request ? (
        <div
          className={`fixed inset-0 z-[110] flex items-center justify-center bg-black/40 backdrop-blur-sm transition-opacity duration-200 ${
            shown ? "opacity-100" : "opacity-0"
          }`}
        >
          <div
            className={`w-[270px] bg-white/80 dark:bg-[#2c2c2e]/80 backdrop-blur-3xl rounded-[1.25rem] flex flex-col text-center overflow-hidden border border-black/5 dark:border-white/10 shadow-2xl transition-all duration-200 ${
              shown ? "opacity-100 scale-100" : "opacity-0 scale-90"
            }`}
          >
            <div className="px-5 pt-5 pb-4">
              <h3 className="text-[17px] font-black text-gray-900 dark:text-white mb-1 leading-tight">
                {request.title}
              </h3>
              {request.message ? (
                <p className="text-[13px] text-gray-500 dark:text-gray-400 font-medium leading-relaxed">
                  {request.message}
                </p>
              ) : null}
            </div>
            <div className="border-t border-black/5 dark:border-white/10 flex">
              <button
                type="button"
                onClick={() => close(false)}
                className="flex-1 py-3 text-[17px] font-bold text-gray-400 dark:text-gray-500 border-e border-black/5 dark:border-white/10 active:bg-black/5 dark:active:bg-white/10 transition-colors cursor-pointer"
              >
                {request.cancelText ?? "رجوع"}
              </button>
              <button
                type="button"
                onClick={() => close(true)}
                className="flex-1 py-3 text-[17px] font-black text-banhafade-accent active:bg-black/5 dark:active:bg-white/10 transition-colors cursor-pointer"
              >
                {request.confirmText ?? "تأكيد"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AlertContext.Provider>
  );
}
