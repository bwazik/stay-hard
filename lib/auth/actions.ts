"use server";

// Auth flows (docs/04-auth.md): username + PIN only, synthetic email stays
// internal. Login runs server-side so the session cookies are set
// authoritatively; user creation is admin-only (no public registration per
// docs/00-overview.md) and uses the privileged server client.

import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getAuthSession, isCurrentUserAdmin } from "@/lib/auth/session";
import {
  PIN_HASH_MANAGED_SENTINEL,
  isValidPin,
  isValidUsername,
  syntheticEmailFor,
} from "@/lib/auth/validation";

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  userId?: string;
}

// Generic on purpose: must not reveal whether the username exists.
const INVALID_CREDENTIALS = "اليوزرنيم أو الرقم السري غير صحيح";
const DISABLED_ACCOUNT = "تم إيقاف هذا الحساب. تواصل مع المشرف.";
const INCOMPLETE_ACCOUNT = "الحساب غير مكتمل. تواصل مع المشرف.";
const UNAUTHORIZED = "غير مصرّح لك بتنفيذ هذا الإجراء.";
const CREATE_FAILED = "تعذر إنشاء الحساب. حاول مرة أخرى.";
const USERNAME_TAKEN = "اليوزرنيم مسجّل بالفعل.";
const INVALID_USERNAME =
  "اليوزرنيم يجب أن يحتوي على حروف لاتينية وأرقام وشرطة سفلية فقط.";
const INVALID_PIN = "الرقم السري يجب أن يتكون من ٦ أرقام.";
const INVALID_NAME = "الاسم مطلوب.";
const INVALID_ROLE = "الدور غير صالح.";
const RESET_FAILED = "تعذر تحديث الرقم السري. حاول مرة أخرى.";
const NOT_FOUND = "المشارك غير موجود.";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function login(
  username: string,
  pin: string,
): Promise<AuthActionResult> {
  const cleanUsername = username.trim();
  if (!isValidUsername(cleanUsername) || !isValidPin(pin)) {
    return { ok: false, error: INVALID_CREDENTIALS };
  }
  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({
    email: syntheticEmailFor(cleanUsername),
    password: pin,
  });
  if (signInError) {
    return { ok: false, error: INVALID_CREDENTIALS };
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: INVALID_CREDENTIALS };
  }
  const { data } = await supabase
    .from("participants")
    .select("id, status")
    .eq("id", user.id)
    .maybeSingle();
  const participant = data as { id: string; status: string } | null;
  if (!participant) {
    // Auth user without a participant row: mapping invariant broken.
    await supabase.auth.signOut();
    return { ok: false, error: INCOMPLETE_ACCOUNT };
  }
  if (participant.status !== "active") {
    // Disabled participants are rejected here (per docs/04-auth.md), and RLS
    // would additionally block all of their writes anyway.
    await supabase.auth.signOut();
    return { ok: false, error: DISABLED_ACCOUNT };
  }
  return { ok: true };
}

export async function logout(): Promise<AuthActionResult> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return { ok: true };
}

export interface CreateParticipantInput {
  username: string;
  pin: string;
  /** Display name — Arabic. */
  name: string;
  role: "participant" | "admin";
}

/**
 * Admin-only: creates the Supabase Auth user (synthetic email + PIN) and the
 * matching participants row with id = auth user id, then joins the user to
 * every currently-active round (idempotent). No self-signup path exists.
 */
export async function createParticipant(
  input: CreateParticipantInput,
): Promise<AuthActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  const username = input.username.trim();
  const name = input.name.trim();
  if (!isValidUsername(username)) {
    return { ok: false, error: INVALID_USERNAME };
  }
  if (!isValidPin(input.pin)) {
    return { ok: false, error: INVALID_PIN };
  }
  if (name.length === 0) {
    return { ok: false, error: INVALID_NAME };
  }
  if (input.role !== "participant" && input.role !== "admin") {
    return { ok: false, error: INVALID_ROLE };
  }

  const admin = getSupabaseAdmin();

  const { data: existing } = await admin
    .from("participants")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (existing) {
    return { ok: false, error: USERNAME_TAKEN };
  }

  const { data: created, error: createError } =
    await admin.auth.admin.createUser({
      email: syntheticEmailFor(username),
      password: input.pin,
      email_confirm: true,
      user_metadata: { username },
    });
  if (createError || !created.user) {
    if (
      createError?.message.toLowerCase().includes("already") ||
      createError?.message.toLowerCase().includes("exists")
    ) {
      return { ok: false, error: USERNAME_TAKEN };
    }
    return { ok: false, error: CREATE_FAILED };
  }
  const userId = created.user.id;

  const { error: rowError } = await admin.from("participants").insert({
    id: userId,
    username,
    name,
    pin_hash: PIN_HASH_MANAGED_SENTINEL,
    role: input.role,
    status: "active",
  });
  if (rowError) {
    // Roll back the orphaned Auth user so a retry starts clean.
    await admin.auth.admin.deleteUser(userId);
    if (rowError.code === "23505") {
      return { ok: false, error: USERNAME_TAKEN };
    }
    return { ok: false, error: CREATE_FAILED };
  }

  const { data: activeRounds } = await admin
    .from("rounds")
    .select("id")
    .eq("is_active", true);
  const rounds = (activeRounds as { id: string }[] | null) ?? [];
  for (const round of rounds) {
    await admin.from("participant_rounds").upsert(
      { participant_id: userId, round_id: round.id },
      { onConflict: "participant_id,round_id" },
    );
  }

  return { ok: true, userId };
}

/** Convenience for guards: current participant row or null. */
export async function getCurrentParticipant() {
  const session = await getAuthSession();
  return session?.participant ?? null;
}

/**
 * Admin-only: resets a participant's PIN (Supabase Auth password for the
 * synthetic email). The participants table is untouched — pin_hash stays the
 * managed sentinel, since Auth holds the real hash (docs/04-auth.md).
 */
export async function resetParticipantPin(input: {
  id: string;
  pin: string;
}): Promise<AuthActionResult> {
  if (!(await isCurrentUserAdmin())) {
    return { ok: false, error: UNAUTHORIZED };
  }
  if (!isUuid(input.id)) {
    return { ok: false, error: NOT_FOUND };
  }
  if (!isValidPin(input.pin)) {
    return { ok: false, error: INVALID_PIN };
  }
  const admin = getSupabaseAdmin();
  const { data: target } = await admin
    .from("participants")
    .select("id")
    .eq("id", input.id)
    .maybeSingle();
  if (!target) {
    return { ok: false, error: NOT_FOUND };
  }
  const { error } = await admin.auth.admin.updateUserById(input.id, {
    password: input.pin,
  });
  if (error) {
    return { ok: false, error: RESET_FAILED };
  }
  return { ok: true };
}
