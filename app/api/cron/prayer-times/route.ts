import { NextResponse } from "next/server";

import { cairoTodayISO, refreshPrayerCache } from "@/lib/prayer-times";

// Daily cron (see vercel.json): refreshes the rolling 7-day prayer-times
// cache. Service-role client inside refreshPrayerCache bypasses RLS.
// Auth: Vercel Cron sends Authorization: Bearer <CRON_SECRET> automatically
// when CRON_SECRET is set. If CRON_SECRET is unset (local dev), the route
// still runs — never expose destructive logic here (this only upserts cache).

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
  }
  try {
    const result = await refreshPrayerCache(cairoTodayISO(), 6);
    return NextResponse.json({ ok: true, ...result });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "refresh failed" },
      { status: 500 },
    );
  }
}
