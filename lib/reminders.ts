import "server-only";

// Nightly reminders (cron): deadline nudge, streak-at-risk, Friday Jumuah.
// One pipe, one run, date-scoped event_keys (`deadline:<date>` etc.) so each
// fires at most once per day per participant by construction. All reads go
// through the service-role client (cron has no user session); all numbers
// are stored server results, no scoring re-implemented here.
//
// "Incomplete" = no daily_checkins row for the current checkin date (the
// form always submits the full day, so a row means a completed day).
// Streak-at-risk = yesterday's habit row kept the run open (avoided, or a
// mild slip with only non-breaking violations) and today has no row yet —
// a missed today would discard the open provisional segment at lock.

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { deliverPush } from "@/lib/push-send";

function shiftDate(iso: string, days: number): string {
  const ms = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Noon UTC is safely inside the Cairo calendar day in both DST states. */
function isCairoFriday(dateIso: string): boolean {
  return (
    new Intl.DateTimeFormat("en-US", {
      timeZone: "Africa/Cairo",
      weekday: "short",
    }).format(new Date(`${dateIso}T12:00:00Z`)) === "Fri"
  );
}

export interface ReminderResult {
  ok: boolean;
  deadline: number;
  streak: number;
  friday: number;
}

interface Draft {
  participantId: string;
  type: string;
  eventKey: string;
  title: string;
  body: string;
  actionUrl: string;
}

export async function runReminders(): Promise<ReminderResult> {
  const empty: ReminderResult = { ok: true, deadline: 0, streak: 0, friday: 0 };
  const admin = getSupabaseAdmin();

  const { data: roundRow } = await admin
    .from("rounds")
    .select("id, started_at")
    .eq("is_active", true)
    .order("started_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const round = roundRow as { id: string; started_at: string } | null;
  if (!round || new Date(round.started_at).getTime() > Date.now()) {
    return empty;
  }

  const { data: targetData } = await admin.rpc("current_checkin_date");
  if (typeof targetData !== "string") {
    throw new Error("تعذر تحديد تاريخ التسجيل");
  }
  const targetDate = targetData;
  const yesterday = shiftDate(targetDate, -1);

  const { data: memberRows } = await admin
    .from("participant_rounds")
    .select("participant_id, participants!inner(status)")
    .eq("round_id", round.id);
  const memberIds = (
    (memberRows as
      | { participant_id: string; participants: { status: string } }[]
      | null) ?? []
  )
    .filter((m) => m.participants.status === "active")
    .map((m) => m.participant_id);
  if (memberIds.length === 0) return empty;

  // ---- Deadline: no daily row for the current checkin date.
  const { data: dailyRows } = await admin
    .from("daily_checkins")
    .select("participant_id")
    .eq("round_id", round.id)
    .eq("date", targetDate);
  const submitted = new Set(
    ((dailyRows as { participant_id: string }[] | null) ?? []).map(
      (r) => r.participant_id,
    ),
  );
  const drafts: Draft[] = memberIds
    .filter((id) => !submitted.has(id))
    .map((id) => ({
      participantId: id,
      type: "reminder",
      eventKey: `deadline:${targetDate}`,
      title: "سجّل يومك قبل القفل!",
      body: "التسجيل هيقفل 4:00 فجراً بتوقيت القاهرة — سجّل عشان بازوكا مش هيسجلك مش ناقصة خصي.",
      actionUrl: "/challenge",
    }));

  // ---- Friday Jumuah: everyone, once.
  if (isCairoFriday(targetDate)) {
    for (const id of memberIds) {
      drafts.push({
        participantId: id,
        type: "reminder",
        eventKey: `friday:${targetDate}`,
        title: "لا تنس صلاة الجمعة!",
        body: "الجمعة النهاردة — سجّل صلاتك.",
        actionUrl: "/challenge",
      });
    }
  }

  // ---- Streak at risk: open run yesterday, nothing logged today.
  const { data: selectionRows } = await admin
    .from("participant_bad_habits")
    .select("participant_id, bad_habit_id, bad_habits!inner(name, active)")
    .eq("active", true)
    .in("participant_id", memberIds);
  const selections = (
    (selectionRows as
      | {
          participant_id: string;
          bad_habit_id: string;
          bad_habits: { name: string; active: boolean };
        }[]
      | null) ?? []
  ).filter((s) => s.bad_habits.active);
  if (selections.length > 0) {
    const { data: habitRows } = await admin
      .from("bad_habit_checkins")
      .select("id, participant_id, bad_habit_id, date, avoided")
      .eq("round_id", round.id)
      .in("date", [yesterday, targetDate]);
    const habitList = (habitRows as {
      id: string;
      participant_id: string;
      bad_habit_id: string;
      date: string;
      avoided: boolean;
    }[] | null) ?? [];
    const yIds = habitList.filter((r) => r.date === yesterday).map((r) => r.id);
    const breaksByCheckin = new Map<string, boolean[]>();
    if (yIds.length > 0) {
      const { data: hitRows } = await admin
        .from("bad_habit_violation_hits")
        .select("checkin_id, bad_habit_violations!inner(breaks_streak)")
        .in("checkin_id", yIds);
      for (const h of ((hitRows as {
        checkin_id: string;
        bad_habit_violations:
          | { breaks_streak: boolean }
          | { breaks_streak: boolean }[];
      }[] | null) ?? [])) {
        const v = Array.isArray(h.bad_habit_violations)
          ? h.bad_habit_violations[0]
          : h.bad_habit_violations;
        if (!v) continue;
        const list = breaksByCheckin.get(h.checkin_id) ?? [];
        list.push(v.breaks_streak);
        breaksByCheckin.set(h.checkin_id, list);
      }
    }
    const rowOf = (pid: string, hid: string, date: string) =>
      habitList.find(
        (r) =>
          r.participant_id === pid && r.bad_habit_id === hid && r.date === date,
      );
    for (const s of selections) {
      if (rowOf(s.participant_id, s.bad_habit_id, targetDate)) continue;
      const y = rowOf(s.participant_id, s.bad_habit_id, yesterday);
      if (!y) continue;
      const hits = breaksByCheckin.get(y.id) ?? [];
      const runOpen =
        y.avoided || (hits.length > 0 && hits.every((br) => br === false));
      if (!runOpen) continue;
      const habitName = s.bad_habits.name.trim().split(/\s+/)[0] ?? "العادات";
      drafts.push({
        participantId: s.participant_id,
        type: "streak",
        eventKey: `streak:${s.bad_habit_id}:${targetDate}`,
        title: "سلسلتك في خطر!",
        body: `عندك سلسلة ${habitName} مفتوحة ولسه ما سجلت النهاردة — سجل قبل ما تتكسكس.`,
        actionUrl: "/bad-habits",
      });
    }
  }

  if (drafts.length === 0) return empty;
  const { error } = await admin.from("notifications").insert(
    drafts.map((d) => ({
      participant_id: d.participantId,
      round_id: round.id,
      type: d.type,
      event_key: d.eventKey,
      title: d.title,
      body: d.body,
      action_url: d.actionUrl,
    })),
  );
  if (error) throw error;
  await deliverPush(
    drafts.map((d) => ({
      participantId: d.participantId,
      title: d.title,
      body: d.body,
      actionUrl: d.actionUrl,
    })),
  );
  return {
    ok: true,
    deadline: drafts.filter((d) => d.eventKey.startsWith("deadline:")).length,
    streak: drafts.filter((d) => d.eventKey.startsWith("streak:")).length,
    friday: drafts.filter((d) => d.eventKey.startsWith("friday:")).length,
  };
}
