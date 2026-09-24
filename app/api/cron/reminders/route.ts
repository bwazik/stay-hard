import { NextResponse } from "next/server";

import { runReminders } from "@/lib/reminders";

// Nightly cron (see vercel.json, 22:30 UTC ≈ 00:30–01:30 Cairo — after
// midnight, before the 4:00 AM lock): deadline nudges for missing check-ins,
// streak-at-risk warnings for open habit runs, Friday Jumuah reminder.
// Same CRON_SECRET bearer pattern as the prayer-times cron; date-scoped
// event_keys make every reminder once-per-day by construction.

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = request.headers.get("authorization");
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
    }
  }
  try {
    const result = await runReminders();
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "reminders failed" },
      { status: 500 },
    );
  }
}
