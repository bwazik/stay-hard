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
