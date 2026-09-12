"use client";

// iOS input — React port of Fadebook
// resources/views/components/ios-input.blade.php. Same skin, same props
// (label/type/dir/placeholder/value/onChange), wire:model becomes
// controlled value/onChange. No Alpine.

interface IosInputProps {
  label?: string;
  id: string;
  type?: "text" | "tel" | "password";
  dir?: "auto" | "ltr" | "rtl";
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  inputMode?: "text" | "numeric" | "tel";
  disabled?: boolean;
  required?: boolean;
}

export function IosInput({
  label,
  id,
  type = "text",
  dir = "auto",
  placeholder,
  value,
  onChange,
  autoComplete,
  inputMode,
  disabled,
  required,
}: IosInputProps) {
  return (
    <div>
      {label ? (
        <label
          htmlFor={id}
          className="block text-xs font-medium text-gray-600 dark:text-white/60 mb-1.5"
        >
          {label}
        </label>
      ) : null}
      <div className="relative">
        <input
          type={type}
          id={id}
          name={id}
          dir={dir}
          placeholder={placeholder}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          inputMode={inputMode}
          disabled={disabled}
          required={required}
          className={
            "liquid-transition w-full rounded-2xl bg-black/5 dark:bg-white/10 border-0 " +
            "text-gray-900 dark:text-white text-sm px-4 py-3.5 " +
            "focus:bg-white dark:focus:bg-[#3a3a3c] focus:ring-2 focus:ring-banhafade-accent/50 outline-none " +
            "disabled:opacity-50 " +
            " [&:-webkit-autofill]:[transition:background-color_9999999s_ease-in-out_0s]" +
            " [&:-webkit-autofill]:[-webkit-text-fill-color:inherit]" +
            " dark:[&:-webkit-autofill]:[-webkit-text-fill-color:#fff]"
          }
        />
      </div>
    </div>
  );
}
