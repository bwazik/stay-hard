"use client";

// Logout — danger CTA with an ios-alert confirm, mirroring Fadebook
// resources/views/livewire/profile/index.blade.php:148-159 (logout pairs
// the danger button with open-ios-alert, never a bare tap).

import { useRouter } from "next/navigation";
import { useTransition } from "react";

import { logout } from "@/lib/auth/actions";
import { IosButton } from "@/components/ui/ios-button";
import { useIosAlert } from "@/components/ui/ios-alert";

export function LogoutButton() {
  const router = useRouter();
  const confirm = useIosAlert();
  const [isPending, startTransition] = useTransition();

  async function handleClick() {
    const ok = await confirm({
      title: "تسجيل الخروج؟",
      message: "ستحتاج اليوزرنيم والرقم السري للدخول مجدداً.",
      confirmText: "خروج",
      cancelText: "إلغاء",
    });
    if (!ok) return;
    startTransition(async () => {
      await logout();
      router.push("/login");
      router.refresh();
    });
  }

  return (
    <IosButton
      type="button"
      variant="danger"
      loading={isPending}
      onClick={handleClick}
    >
      تسجيل الخروج
    </IosButton>
  );
}
