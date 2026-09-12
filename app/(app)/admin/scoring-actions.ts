"use server";

// Admin scoring-config writes for the CURRENT round only. Reads use the
// session (admin RLS policy); seeding uses the service-role client because
// EXECUTE on seed_round_scoring_config() is deliberately not granted to
// authenticated (same precedent as createParticipant). Client components
// never touch either key path — all through these actions.

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { isCurrentUserAdmin } from "@/lib/auth/session";
import { getActiveRound } from "@/lib/dashboard";
import {
  EDITABLE_SCORING_KEYS,
  LOCKED_SCORING_KEY,
  LOCKED_SCORING_VALUE,
  type EditableScoringKey,
} from "@/lib/scoring-config";

export interface ScoringActionResult {
  ok: boolean;
  error?: string;
}

const UNAUTHORIZED = "غير مصرّح لك بتنفيذ هذا الإجراء.";
const WRONG_ROUND = "يمكن تعديل إعدادات الجولة النشطة فقط.";
const INVALID_VALUE = "قيمة غير صالحة: أدخل أرقاماً غير سالبة لجميع الحقول.";
const SAVE_FAILED = "تعذر الحفظ، حاول مرة أخرى.";
const SEED_FAILED = "تعذرت تهيئة القيم الافتراضية، حاول مرة أخرى.";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

async function requireActiveRoundId(roundId: string): Promise<string | null> {
  if (!isUuid(roundId)) return null;
  const round = await getActiveRound();
  if (!round || round.id !== roundId) return null;
  return round.id;
}

/**
 * Seeds the documented defaults for the active round via the existing
 * seed_round_scoring_config() helper. Idempotent (ON CONFLICT DO NOTHING):
 * fills missing keys only, never overwrites values the admin already set.
 */
export async function seedRoundScoring(
  roundId: string,
): Promise<ScoringActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  const id = await requireActiveRoundId(roundId);
  if (!id) {
    return { ok: false, error: WRONG_ROUND };
  }
  try {
    const admin = getSupabaseAdmin();
    const { error } = await admin.rpc("seed_round_scoring_config", {
      p_round_id: id,
    });
    if (error) {
      return { ok: false, error: SEED_FAILED };
    }
  } catch {
    return { ok: false, error: SEED_FAILED };
  }
  revalidatePath("/admin");
  return { ok: true };
}

/**
 * Replaces the active round's full 11-key configuration in one upsert.
 * prayer_not_prayed is forced to 0 server-side (spec principle:
 * unsuccessful → 0) regardless of what the client sends. Other rounds are
 * never touched (round_id is pinned to the active round, PK-scoped).
 */
export async function saveScoringConfig(input: {
  roundId: string;
  values: Record<string, number>;
}): Promise<ScoringActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  const id = await requireActiveRoundId(input.roundId);
  if (!id) {
    return { ok: false, error: WRONG_ROUND };
  }
  for (const key of EDITABLE_SCORING_KEYS) {
    const v = (input.values as Record<string, unknown>)[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) {
      return { ok: false, error: INVALID_VALUE };
    }
  }

  const rows: { round_id: string; activity_key: string; points: number }[] =
    EDITABLE_SCORING_KEYS.map((key: EditableScoringKey) => ({
      round_id: id,
      activity_key: key,
      points: (input.values as Record<string, number>)[key],
    }));
  rows.push({
    round_id: id,
    activity_key: LOCKED_SCORING_KEY,
    points: LOCKED_SCORING_VALUE,
  });

  const supabase = await createClient();
  const { error } = await supabase
    .from("scoring_config")
    .upsert(rows, { onConflict: "round_id,activity_key" });
  if (error) {
    return { ok: false, error: SAVE_FAILED };
  }
  revalidatePath("/admin");
  return { ok: true };
}
