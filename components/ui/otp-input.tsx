"use client";

// OTP / PIN digits — React port of Fadebook
// resources/views/components/otp-input.blade.php (as used with digits=6 on
// the forgot-password step). Same skin and behavior: N boxes in an ltr row,
// digits-only, auto-advance, backspace moves back, paste splits across boxes,
// auto-submit callback when complete. Alpine state becomes useState + refs;
// the form-submit side effect becomes the onComplete callback prop.

import { useRef } from "react";
interface OtpInputProps {
  digits?: number;
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  disabled?: boolean;
  id?: string;
}

export function OtpInput({
  digits = 6,
  value,
  onChange,
  onComplete,
  disabled = false,
  id = "otp",
}: OtpInputProps) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  // Auto-submit only on the incomplete → complete transition. Without this,
  // every keystroke inside an already-complete row (e.g. correcting one digit
  // after a failed login) would fire onComplete again and re-submit.
  const wasCompleteRef = useRef(false);

  const chars = Array.from({ length: digits }, (_, i) => value[i] ?? "");

  function focusBox(index: number) {
    inputsRef.current[index]?.focus();
  }

  function setAndEmit(next: string[]) {
    const joined = next.join("");
    const complete = next.every((digit) => digit !== "");
    const becameComplete = complete && !wasCompleteRef.current;
    wasCompleteRef.current = complete;
    onChange(joined);
    if (becameComplete) {
      onComplete?.(joined);
    }
  }

  function handleInput(
    event: React.FormEvent<HTMLInputElement>,
    index: number,
  ) {
    const target = event.currentTarget;
    const stripped = target.value.replace(/\D/g, "");
    const digit = stripped ? stripped[stripped.length - 1] : "";

    const next = [...chars];
    next[index] = digit;
    // Keep the DOM box showing exactly one digit (mirrors source).
    target.value = digit;
    setAndEmit(next);

    if (digit) {
      if (index < digits - 1) {
        focusBox(index + 1);
      }
      // Complete case is handled by setAndEmit -> onComplete (auto-submit).
    }
  }

  function handleBackspace(
    event: React.KeyboardEvent<HTMLInputElement>,
    index: number,
  ) {
    if (event.key !== "Backspace") return;
    if (!event.currentTarget.value && index > 0) {
      focusBox(index - 1);
    }
  }

  function handlePaste(event: React.ClipboardEvent<HTMLInputElement>) {
    const text = (event.clipboardData?.getData("text") ?? "")
      .trim()
      .replace(/\D/g, "");
    if (text.length >= digits) {
      const next = Array.from({ length: digits }, (_, i) => text[i]);
      setAndEmit(next);
      focusBox(digits - 1);
    }
    event.preventDefault();
  }

  return (
    <div className="flex gap-2 w-full" dir="ltr">
      {chars.map((char, i) => (
        <input
          key={i}
          ref={(el) => {
            inputsRef.current[i] = el;
          }}
          type="tel"
          maxLength={1}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          aria-label={`الرقم ${i + 1}`}
          disabled={disabled}
          value={char}
          onInput={(event) => handleInput(event, i)}
          onKeyDown={(event) => handleBackspace(event, i)}
          onPaste={handlePaste}
          id={i === 0 ? id : `${id}-${i + 1}`}
          className="flex-1 min-w-0 h-14 text-center text-xl font-black rounded-2xl
                     bg-black/5 dark:bg-white/10
                     border-2 border-transparent
                     focus:border-banhafade-accent focus:ring-0 focus:bg-white dark:focus:bg-[#2c2c2e]
                     text-gray-900 dark:text-white
                     transition-all duration-300 outline-none
                     disabled:opacity-50
                     [&:-webkit-autofill]:[transition:background-color_9999999s_ease-in-out_0s]
                     [&:-webkit-autofill]:[-webkit-text-fill-color:inherit]"
        />
      ))}
    </div>
  );
}
