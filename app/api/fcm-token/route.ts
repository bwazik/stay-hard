import { NextResponse } from "next/server";

// Device token registration (Gymz PushNotificationController::updateToken
// port). One row per device token (multi-device); RLS re-enforces ownership
// (fcm_tokens_insert_own) on top of the session check here.

import { getAuthSession } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: Request) {
  const session = await getAuthSession();
  if (!session?.participant || session.participant.status !== "active") {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  let token: unknown;
  try {
    token = (await req.json()).token;
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (typeof token !== "string" || token.length < 10 || token.length > 512) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  const supabase = await createClient();
  const { error } = await supabase.from("fcm_tokens").upsert(
    {
      token,
      participant_id: session.participant.id,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "token" },
  );
  if (error) {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
