"use client";

// Thin client shell over the login server action: no auth logic lives here.
// Username is an ios-input; the PIN uses the OTP digit boxes (digits=6,
// auto-submit on complete) like Fadebook's verification step. Errors surface
// through the global toast; success navigates to /home.

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { login } from "@/lib/auth/actions";
import { InfoCard } from "@/components/ui/info-card";
import { IosButton } from "@/components/ui/ios-button";
import { IosInput } from "@/components/ui/ios-input";
import { OtpInput } from "@/components/ui/otp-input";
import { useToast } from "@/components/ui/toast";

const keyIcon = (
  <svg
    className="w-4 h-4"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
    strokeWidth="2.5"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M15.75 5.25a3 3 0 0 1 3.803 3.72C19.707 9.197 20.25 9.75 20.25 11.25v1.5c0 .414.336.75.75.75h.75a.75.75 0 0 1 0 1.5H21a.75.75 0 0 1-.75-.75v-.008c0-.266-.105-.52-.29-.708l-2.36-2.36a3.037 3.037 0 0 0-2.1-.866h-.008a3 3 0 0 1-3-3v-.008a3 3 0 0 1 3-3h.008c.404 0 .797.08 1.166.234m-7.666 7.5h-.008a3 3 0 0 0-3 3v4.5a3 3 0 0 0 3 3h.008a3 3 0 0 0 3-3v-1.5a3 3 0 0 0-3-3h-2.25a3 3 0 0 1-3-3v-.008a3 3 0 0 1 3-3h.008c.404 0 .797.08 1.166.234M9 15.75h.008"
    />
  </svg>
);

export function LoginForm() {
  const router = useRouter();
  const { toast } = useToast();
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [isPending, startTransition] = useTransition();

  function submitWith(pinValue: string) {
    startTransition(async () => {
      const result = await login(username, pinValue);
      if (result.ok) {
        router.push("/home");
        router.refresh();
      } else {
        toast({ type: "error", message: result.error ?? "حدث خطأ غير متوقع" });
      }
    });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    submitWith(pin);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-4">
        <IosInput
          label="اليوزرنيم"
          id="username"
          type="text"
          dir="ltr"
          placeholder="ex: bazoka"
          value={username}
          onChange={setUsername}
          autoComplete="username"
          disabled={isPending}
          required
        />
        <div>
          <span className="block text-xs font-medium text-gray-600 dark:text-white/60 mb-1.5">
            الرقم السري
          </span>
          <div className="mb-4">
            <OtpInput
              id="pin"
              digits={6}
              value={pin}
              onChange={setPin}
              onComplete={(complete) => submitWith(complete)}
              disabled={isPending}
            />
          </div>
        </div>
      </div>

      <IosButton loading={isPending}>تسجيل الدخول</IosButton>
    </form>
  );
}
