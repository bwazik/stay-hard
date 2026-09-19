import "server-only";

// Prayer-times refresh (Aladhan → prayer_times_cache). Server-only; the cron
// route and the lazy backfill both funnel through refreshPrayerCache().
// Aladhan never sees user data — only "Cairo, Egypt" + date. Stored values
// are Cairo wall times converted to timestamptz (DST-safe via resolved offset).

export interface PrayerDay {
  date: string; // YYYY-MM-DD (Cairo calendar date)
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

/** "+02:00" style offset of Africa/Cairo at the given date (DST-safe). */
function cairoOffset(dateISO: string): string {
  const probe = new Date(`${dateISO}T12:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Africa/Cairo",
    timeZoneName: "longOffset",
  }).formatToParts(probe);
  const raw = parts.find((p) => p.type === "timeZoneName")?.value ?? "GMT+02:00";
  const m = raw.match(/GMT([+-])(\d{1,2}):(\d{2})/);
  if (!m) return "+02:00";
  return `${m[1]}${m[2].padStart(2, "0")}:${m[3]}`;
}

function shiftDate(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function toDmy(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
}

/** Fetch one Cairo day from Aladhan (method 5 = Egyptian General Authority).
 *  Coordinates endpoint (not city name): timingsByCity silently ignores the
 *  city parameter and returns wrong-location timings. */
export async function fetchPrayerDay(dateISO: string): Promise<PrayerDay> {
  const res = await fetch(
    `https://api.aladhan.com/v1/timings/${toDmy(dateISO)}?latitude=30.0444&longitude=31.2357&method=5`,
    { next: { revalidate: 86400 } },
  );
  if (!res.ok) {
    throw new Error(`Aladhan request failed for ${dateISO}: ${res.status}`);
  }
  const json = (await res.json()) as {
    data?: { timings?: Record<string, string> };
  };
  const t = json.data?.timings;
  if (!t?.Fajr || !t?.Sunrise || !t?.Dhuhr || !t?.Asr || !t?.Maghrib || !t?.Isha) {
    throw new Error(`Aladhan response missing timings for ${dateISO}`);
  }
  const off = cairoOffset(dateISO);
  const at = (hhmm: string) => `${dateISO}T${hhmm.slice(0, 5)}:00${off}`;
  return {
    date: dateISO,
    fajr: at(t.Fajr),
    sunrise: at(t.Sunrise),
    dhuhr: at(t.Dhuhr),
    asr: at(t.Asr),
    maghrib: at(t.Maghrib),
    isha: at(t.Isha),
  };
}

/**
 * Refresh the rolling cache (today + `days` ahead). Upserts via the admin
 * client (service role, RLS bypass). Throws on total failure; partial days
 * stay cached from earlier runs. Never blocks check-ins — callers catch.
 */
export async function refreshPrayerCache(
  todayISO: string,
  days = 6,
): Promise<{ updated: number; errors: string[] }> {
  const { getSupabaseAdmin } = await import("@/lib/supabase/admin");
  const admin = getSupabaseAdmin();
  let updated = 0;
  const errors: string[] = [];
  for (let i = 0; i <= days; i++) {
    const date = shiftDate(todayISO, i);
    try {
      const day = await fetchPrayerDay(date);
      const { error } = await admin.from("prayer_times_cache").upsert(
        {
          date: day.date,
          fajr: day.fajr,
          sunrise: day.sunrise,
          dhuhr: day.dhuhr,
          asr: day.asr,
          maghrib: day.maghrib,
          isha: day.isha,
          source: "aladhan",
          fetched_at: new Date().toISOString(),
        },
        { onConflict: "date" },
      );
      if (error) throw new Error(error.message);
      updated += 1;
    } catch (e) {
      errors.push(`${date}: ${e instanceof Error ? e.message : "unknown"}`);
    }
  }
  return { updated, errors };
}

/** Cairo calendar date for "now" (matches current_cairo_date). */
export function cairoTodayISO(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Ensure prayer_times_cache has an entry for dateISO. Fetches and caches if missing. */
export async function ensurePrayerCache(dateISO: string): Promise<void> {
  try {
    const { createClient } = await import("@/lib/supabase/server");
    const probe = await createClient();
    const { data } = await probe
      .from("prayer_times_cache")
      .select("date")
      .eq("date", dateISO)
      .maybeSingle();
    if (data) return;
    const day = await fetchPrayerDay(dateISO);
    const { getSupabaseAdmin } = await import("@/lib/supabase/admin");
    const admin = getSupabaseAdmin();
    await admin.from("prayer_times_cache").upsert(
      {
        date: day.date,
        fajr: day.fajr,
        sunrise: day.sunrise,
        dhuhr: day.dhuhr,
        asr: day.asr,
        maghrib: day.maghrib,
        isha: day.isha,
        source: "aladhan",
        fetched_at: new Date().toISOString(),
      },
      { onConflict: "date" },
    );
  } catch {
    // Intentionally silent: check-in must never depend on the API.
  }
}

