"use client";

// Push wiring — silent heartbeat + settings toggle (Gymz app.blade.php:236 /
// profile.blade.php:28 pattern, React-ified). Nothing here ever prompts on
// its own: Notification.requestPermission() runs only inside enablePush(),
// which PushToggle calls from an explicit tap.

import { useEffect, useState } from "react";

import { enablePush, listenForegroundPush } from "@/lib/firebase";
import { IosToggle } from "@/components/ui/ios-toggle";
import { useToast } from "@/components/ui/toast";

export function PushInit() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!("Notification" in window) || Notification.permission !== "granted") {
      return;
    }
    const off = listenForegroundPush((title, body) => {
      window.dispatchEvent(
        new CustomEvent("toast", {
          detail: {
            type: "success",
            message: body ? `${title} — ${body}` : title,
          },
        }),
      );
    });
    // Refresh + re-sync the token (heartbeat, no prompt: permission granted).
    enablePush();
    return off;
  }, []);
  return null;
}

export function PushToggle() {
  const { toast } = useToast();
  // Lazy initial: permission is a browser fact, readable on first render.
  const [on, setOn] = useState<boolean>(
    () =>
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "granted",
  );
  const [busy, setBusy] = useState(false);

  async function handle(next: boolean) {
    if (!next) {
      toast({
        type: "error",
        message: "لإيقاف الإشعارات امنعها من إعدادات المتصفح.",
      });
      return;
    }
    setBusy(true);
    const res = await enablePush();
    setBusy(false);
    if (res.ok) {
      setOn(true);
      toast({ type: "success", message: "تم تفعيل إشعارات المتصفح." });
    } else {
      toast({ type: "error", message: res.error ?? "تعذر التفعيل." });
    }
  }

  if (typeof window !== "undefined" && !("Notification" in window)) {
    return null;
  }

  return (
    <IosToggle
      checked={on}
      onChange={handle}
      disabled={busy}
      label="إشعارات المتصفح"
      description="تنبيه قبل قفل التسجيل وأخبار الترتيب"
    />
  );
}
