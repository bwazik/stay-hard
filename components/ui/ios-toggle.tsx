"use client";

// On/off switch — React port of Fadebook
// resources/views/components/ios-toggle.blade.php. w-11 h-6 track, knob
// grows on press, RTL-aware slide, accent when on. Controlled via
// checked/onChange (Section 9 mapping, no Alpine).

interface IosToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: string;
  description?: string;
  disabled?: boolean;
}

export function IosToggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: IosToggleProps) {
  return (
    <div
      className={
        label || description
          ? "flex items-center justify-between py-1 px-4"
          : "inline-flex"
      }
    >
      {label || description ? (
        <div className="flex-1">
          <span className="text-sm font-black text-gray-900 dark:text-white pointer-events-none">
            {label}
          </span>
          {description ? (
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest pointer-events-none">
              {description}
            </p>
          ) : null}
        </div>
      ) : null}
      <label className="relative inline-flex items-center cursor-pointer">
        <input
          type="checkbox"
          className="sr-only peer"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          disabled={disabled}
        />
        <div className="w-11 h-6 bg-gray-200/50 dark:bg-white/20 peer-focus:outline-none rounded-full peer peer-checked:bg-banhafade-accent dark:peer-checked:bg-banhafade-accent transition-all duration-300 after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all after:duration-300 after:shadow-sm peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white active:after:w-6 transition-all" />
      </label>
    </div>
  );
}
