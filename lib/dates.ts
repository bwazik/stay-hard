// Shared Cairo-calendar day label (YYYY-MM-DD → Arabic "weekday, day month").
// Pinned to Africa/Cairo so Cairo calendar dates render identically
// regardless of server/browser timezone. Single owner for this formatter —
// challenge page + exercise section both use it (dedupe).

export function formatCairoDay(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("ar-EG", {
    timeZone: "Africa/Cairo",
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

// Relative instant label ("منذ ساعتين", "أمس") — diffForHumans equivalent for
// the notifications feed. Server-rendered at request time, like Livewire.
export function formatCairoRelative(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return iso;
  const diffSec = Math.round((then - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat("ar", { numeric: "auto" });
  if (abs < 60) return rtf.format(diffSec, "second");
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  const diffHour = Math.round(diffMin / 60);
  if (Math.abs(diffHour) < 24) return rtf.format(diffHour, "hour");
  const diffDay = Math.round(diffHour / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(diffDay, "day");
  return formatCairoDay(iso.slice(0, 10));
}
