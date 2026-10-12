import "server-only";

// Competitive notification engine (docs/06-open-decisions.md: notification
// pipe entry). Pure diff over leaderboard snapshots — no scoring rules here,
// totals come from the public round_totals view exactly like getLeaderboard.
//
// Anti-spam contract (the whole point of this file):
// - Rank events fire ONLY on actual rank changes between the before/after
//   snapshots of a single score write (no polling, no repeats).
// - Close-gap events fire ONLY when a pair's gap ENTERS the threshold from
//   above (before > 10, after <= 10) — staying close never re-fires.
// - Top-3 / #1 fire ONLY on entry (before outside, after inside).
// - Every family has a cooldown, enforced against the notifications table
//   itself (no extra state tables): pass family 2h per participant, close
//   pairs / top-3 / #1 24h. "Regained #1" is detected from a prior rank_first
//   row in the same round.
// - One rank notification max per participant per write (priority:
//   #1 > top-3 > named pass > magnitude), plus at most one close-gap
//   notification. A pass between two people suppresses the close-gap message
//   for that pair in the same evaluation.
// - Events emit only for the ACTIVE round (admin edits on historical rounds
//   stay silent). Paths not hooked (scoring-config retunes, catalog/points
//   edits) shift ranks silently by design — documented, not a bug.
// - Type 10 ("close competition") is the heated variant of the close-gap
//   pair message (gap <= 3), not a third notification.

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { deliverPush } from "@/lib/push-send";

export interface BoardRow {
  participantId: string;
  name: string;
  total: number;
  rank: number;
}

/** "Close to passing" threshold (user spec: meaningful small gap). */
export const CLOSE_GAP_POINTS = 10;
/** "Heating up" variant threshold (user spec item 10). */
export const HEAT_GAP_POINTS = 3;

const PASS_FAMILY_COOLDOWN_MS = 2 * 3_600_000;
const CLOSE_COOLDOWN_MS = 24 * 3_600_000;
const TOP3_COOLDOWN_MS = 24 * 3_600_000;
const FIRST_COOLDOWN_MS = 24 * 3_600_000;

const PASS_PREFIXES = ["passed_you:", "you_passed:", "moved_up", "moved_down"];
const LEADERBOARD_URL = "/leaderboard";

interface Draft {
  participantId: string;
  eventKey: string;
  title: string;
  body: string;
  actionUrl: string;
  family: "pass" | "close" | "top3" | "first";
}

/**
 * Board snapshot with the exact ordering/ranking of getLeaderboard
 * (total desc, name ar, id; competition rank), but via the service-role
 * client so server actions AND cron share one code path. Only ids, names
 * and totals cross the boundary — same public surface as the leaderboard.
 */
export async function getBoardSnapshot(roundId: string): Promise<BoardRow[]> {
  const admin = getSupabaseAdmin();
  const { data: totals, error } = await admin
    .from("round_totals")
    .select("participant_id, total")
    .eq("round_id", roundId);
  if (error) throw error;
  const rows =
    (totals as { participant_id: string; total: number | string }[] | null) ??
    [];
  if (rows.length === 0) return [];
  const { data: names, error: namesError } = await admin
    .from("public_participants")
    .select("id, name, status")
    .in(
      "id",
      rows.map((r) => r.participant_id),
    );
  if (namesError) throw namesError;
  const infoById = new Map(
    (
      (names as { id: string; name: string; status: string }[] | null) ?? []
    ).map((n) => [n.id, n] as const),
  );
  const entries = rows
    .filter((r) => {
      const info = infoById.get(r.participant_id);
      return !info || info.status === "active";
    })
    .map((r) => ({
      participantId: r.participant_id,
      name: infoById.get(r.participant_id)?.name ?? "—",
      total: Number(r.total),
    }));
  entries.sort(
    (a, b) =>
      b.total - a.total ||
      a.name.localeCompare(b.name, "ar") ||
      (a.participantId < b.participantId ? -1 : 1),
  );
  return entries.map((e) => ({
    ...e,
    rank: entries.filter((o) => o.total > e.total).length + 1,
  }));
}

interface LogRow {
  participant_id: string;
  event_key: string;
  created_at: string;
}

function firstNameOf(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

function pairKey(a: string, b: string): string {
  return `close_gap:${a < b ? a : b}:${a < b ? b : a}`;
}

/** Never throws — notifications must not break scoring writes. */
export async function emitCompetitionEvents(input: {
  roundId: string;
  before: BoardRow[];
  after: BoardRow[];
}): Promise<void> {
  try {
    await emitInner(input);
  } catch {
    // Swallowed by contract (see header).
  }
}

import { isLeaderboardHidden } from "@/lib/settings";

async function emitInner(input: {
  roundId: string;
  before: BoardRow[];
  after: BoardRow[];
}): Promise<void> {
  const { roundId, before, after } = input;
  const admin = getSupabaseAdmin();

  const { data: round } = await admin
    .from("rounds")
    .select("is_active")
    .eq("id", roundId)
    .maybeSingle();
  if ((round as { is_active: boolean } | null)?.is_active !== true) return;
  if (await isLeaderboardHidden()) return;

  const beforeById = new Map(before.map((r) => [r.participantId, r]));
  const afterById = new Map(after.map((r) => [r.participantId, r]));

  // Cheap exit: same membership and identical totals → nothing can have fired.
  let changed = beforeById.size !== afterById.size;
  if (!changed) {
    for (const [id, b] of beforeById) {
      if (afterById.get(id)?.total !== b.total) {
        changed = true;
        break;
      }
    }
  }
  if (!changed) return;

  const now = Date.now();
  const dayAgo = new Date(now - 24 * 3_600_000).toISOString();
  const { data: recentRows } = await admin
    .from("notifications")
    .select("participant_id, event_key, created_at")
    .eq("round_id", roundId)
    .gte("created_at", dayAgo);
  const recent = (recentRows as LogRow[] | null) ?? [];
  const { data: firstRows } = await admin
    .from("notifications")
    .select("participant_id")
    .eq("round_id", roundId)
    .eq("event_key", "rank_first");
  const everFirst = new Set(
    ((firstRows as { participant_id: string }[] | null) ?? []).map(
      (r) => r.participant_id,
    ),
  );

  const recentKeys = new Map<string, number>(); // `${pid}|${key}` → timestamp
  for (const r of recent) {
    recentKeys.set(
      `${r.participant_id}|${r.event_key}`,
      new Date(r.created_at).getTime(),
    );
  }
  const cooled = (pid: string, key: string, ms: number): boolean => {
    const at = recentKeys.get(`${pid}|${key}`);
    return at !== undefined && now - at < ms;
  };
  const passFamilyCooled = (pid: string): boolean => {
    for (const r of recent) {
      if (
        r.participant_id === pid &&
        PASS_PREFIXES.some((p) => r.event_key.startsWith(p)) &&
        now - new Date(r.created_at).getTime() < PASS_FAMILY_COOLDOWN_MS
      ) {
        return true;
      }
    }
    return false;
  };

  const drafts: Draft[] = [];
  const passedPairs = new Set<string>(); // sorted "a|b" with a pass event

  // ---- Rank family: one notification max per participant (priority order).
  for (const p of after) {
    const b = beforeById.get(p.participantId);
    if (!b || p.rank === b.rank) continue;
    const delta = b.rank - p.rank; // >0 moved up
    if (passFamilyCooled(p.participantId)) continue;

    if (p.rank === 1 && b.rank > 1 && !cooled(p.participantId, "rank_first", FIRST_COOLDOWN_MS)) {
      const regained = everFirst.has(p.participantId);
      drafts.push({
        participantId: p.participantId,
        eventKey: "rank_first",
        title: regained ? "عدت إلى الصدارة!" : "أنت الآن رقم 1!",
        body: regained
          ? "المركز الأول رجعلك من جديد — حافظ عليه يا فحل."
          : "تصدّرت الترتيب — المركز الأول لك يا فحل!",
        actionUrl: LEADERBOARD_URL,
        family: "first",
      });
      continue;
    }
    if (p.rank <= 3 && b.rank > 3 && !cooled(p.participantId, "top3", TOP3_COOLDOWN_MS)) {
      drafts.push({
        participantId: p.participantId,
        eventKey: "top3",
        title: "أنت ضمن أول 3!",
        body: `وصلت إلى المركز ${p.rank} — حافظ على ترتيبك.`,
        actionUrl: LEADERBOARD_URL,
        family: "top3",
      });
      continue;
    }

    // Named counterpart: the one directly responsible for the swap.
    let other: BoardRow | null = null;
    if (delta < 0) {
      let best = Infinity;
      for (const q of after) {
        if (q.participantId === p.participantId || q.total <= p.total) continue;
        const qb = beforeById.get(q.participantId);
        if ((qb?.total ?? -Infinity) > b.total) continue;
        const gap = q.total - p.total;
        if (gap < best) {
          best = gap;
          other = q;
        }
      }
      if (delta === -1 && other) {
        const o = other as BoardRow;
        passedPairs.add(
          [p.participantId, o.participantId].sort().join("|"),
        );
        drafts.push({
          participantId: p.participantId,
          eventKey: `passed_you:${o.participantId}`,
          title: `${firstNameOf(o.name)} حط عليك!`,
          body: `${firstNameOf(o.name)} أصبح في المركز ${o.rank} وأنت في المركز ${p.rank}. فوق يعلق!`,
          actionUrl: LEADERBOARD_URL,
          family: "pass",
        });
      } else {
        drafts.push({
          participantId: p.participantId,
          eventKey: "moved_down",
          title: `انت كسكست ${-delta} ${-delta === 1 ? "مركز" : "مراكز"}.`,
          body: `أنت الآن في المركز ${p.rank}.`,
          actionUrl: LEADERBOARD_URL,
          family: "pass",
        });
      }
    } else {
      let best = Infinity;
      for (const q of after) {
        if (q.participantId === p.participantId || q.total >= p.total) continue;
        const qb = beforeById.get(q.participantId);
        if ((qb?.total ?? Infinity) < b.total) continue;
        const gap = p.total - q.total;
        if (gap < best) {
          best = gap;
          other = q;
        }
      }
      if (delta === 1 && other) {
        const o = other as BoardRow;
        passedPairs.add(
          [p.participantId, o.participantId].sort().join("|"),
        );
        drafts.push({
          participantId: p.participantId,
          eventKey: `you_passed:${o.participantId}`,
          title: `حطيت علي ${firstNameOf(o.name)}!`,
          body: `أنت الآن في المركز ${p.rank}. استمر!`,
          actionUrl: LEADERBOARD_URL,
          family: "pass",
        });
      } else {
        drafts.push({
          participantId: p.participantId,
          eventKey: "moved_up",
          title: `تقدمت ${delta} ${delta === 1 ? "مركز" : "مراكز"}!`,
          body: `أنت الآن في المركز ${p.rank}.`,
          actionUrl: LEADERBOARD_URL,
          family: "pass",
        });
      }
    }
  }

  // ---- Close-gap family: at most one per participant (tightest pair).
  for (const p of after) {
    const pb = beforeById.get(p.participantId);
    let best: { q: BoardRow; gap: number; ahead: boolean } | null = null;
    for (const q of after) {
      if (q.participantId === p.participantId) continue;
      const gap = q.total - p.total;
      if (gap <= 0 || gap > CLOSE_GAP_POINTS) continue;
      if (!best || gap < best.gap) best = { q, gap, ahead: true };
    }
    for (const q of after) {
      if (q.participantId === p.participantId) continue;
      const gap = p.total - q.total;
      if (gap <= 0 || gap > CLOSE_GAP_POINTS) continue;
      if (!best || gap < best.gap) best = { q, gap, ahead: false };
    }
    if (!best) continue;
    const { q, gap, ahead } = best;
    if (passedPairs.has([p.participantId, q.participantId].sort().join("|"))) {
      continue;
    }
    const key = pairKey(p.participantId, q.participantId);
    if (cooled(p.participantId, key, CLOSE_COOLDOWN_MS)) continue;
    // Edge-trigger: the pair must have ENTERED the threshold (before above
    // it, or incomparable). Staying close never re-fires.
    const qb = beforeById.get(q.participantId);
    const beforeGap =
      pb && qb ? Math.abs(qb.total - pb.total) : Number.POSITIVE_INFINITY;
    if (beforeGap <= CLOSE_GAP_POINTS) continue;

    const heated = gap <= HEAT_GAP_POINTS;
    const otherName = firstNameOf(q.name);
    if (ahead) {
      drafts.push({
        participantId: p.participantId,
        eventKey: key,
        title: heated ? "المنافسة شرسة!" : `باقي ${gap} نقاط فقط!`,
        body: heated
          ? `فارق ${gap} ${gap === 1 ? "نقطة" : gap === 2 ? "نقطتين" : "نقاط"} فقط بينك وبين ${otherName}.`
          : `باقي ${gap} ${gap === 1 ? "نقطة" : gap === 2 ? "نقطتين" : "نقاط"} فقط لتتجاوز ${otherName}!`,
        actionUrl: LEADERBOARD_URL,
        family: "close",
      });
    } else {
      drafts.push({
        participantId: p.participantId,
        eventKey: key,
        title: heated ? "المنافسة شرسة!" : `${otherName} قرب يحط عليك!`,
        body: heated
          ? `المنافسة شرسة! ${otherName} على بعد ${gap} ${gap === 1 ? "نقطة" : gap === 2 ? "نقطتين" : "نقاط"} منك.`
          : `${otherName} على بعد ${gap} ${gap === 1 ? "نقطة" : gap === 2 ? "نقطتين" : "نقاط"} فقط منك!`,
        actionUrl: LEADERBOARD_URL,
        family: "close",
      });
    }
  }

  if (drafts.length === 0) return;
  const { error } = await admin.from("notifications").insert(
    drafts.map((d) => ({
      participant_id: d.participantId,
      round_id: roundId,
      type: "leaderboard",
      event_key: d.eventKey,
      title: d.title,
      body: d.body,
      action_url: d.actionUrl,
    })),
  );
  if (error) return;
  await deliverPush(
    drafts.map((d) => ({
      participantId: d.participantId,
      title: d.title,
      body: d.body,
      actionUrl: d.actionUrl,
    })),
  );
}

/** New-round broadcast to every active member (called from resetRound). */
export async function broadcastNewRound(roundId: string): Promise<void> {
  try {
    const admin = getSupabaseAdmin();
    const { data: members } = await admin
      .from("participant_rounds")
      .select("participant_id, participants!inner(status)")
      .eq("round_id", roundId);
    const ids = (
      (members as
        | { participant_id: string; participants: { status: string } }[]
        | null) ?? []
    )
      .filter((m) => m.participants.status === "active")
      .map((m) => m.participant_id);
    if (ids.length === 0) return;
    const rows = ids.map((id) => ({
      participant_id: id,
      round_id: roundId,
      type: "admin",
      event_key: "new_round",
      title: "جولة جديدة بدأت!",
      body: "النقاط اتصفرت والجولة الجديدة ابتدت. بالتوفيق!",
      action_url: "/home",
    }));
    const { error } = await admin.from("notifications").insert(rows);
    if (error) return;
    await deliverPush(
      ids.map((participantId) => ({
        participantId,
        title: "جولة جديدة بدأت!",
        body: "النقاط اتصفرت والجولة الجديدة ابتدت. بالتوفيق!",
        actionUrl: "/home",
      })),
    );
  } catch {
    // Best-effort by contract.
  }
}
