#!/usr/bin/env node
/*
 * One-time FIRST-ADMIN bootstrap for the hosted Supabase project.
 *
 *   npm run bootstrap:admin [-- --username <u> --name <display> --pin <pin>] [--force]
 *
 * What it does (and nothing else):
 *   1. Reads NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SECRET_KEY from the
 *      environment, falling back to .env.local (which is git-ignored).
 *   2. Aborts if a participants row with role='admin' already exists,
 *      unless --force is passed (this script is for the FIRST admin only;
 *      later admins are created via the admin-only createParticipant action).
 *   3. Creates the Supabase Auth user with the synthetic email and
 *      email_confirm:true (so no email confirmation is ever needed).
 *   4. Inserts the participants row with id = Auth user id, role='admin',
 *      status='active'. Rolls the Auth user back if the insert fails.
 *   5. Joins the new admin to every currently-active round (idempotent).
 *   6. Re-reads the row and ASSERTS participants.id === auth user id.
 *
 * Security notes:
 *   - Run locally on a trusted machine only. The secret key is read from
 *     your local env/.env.local and is NEVER printed (not even partially).
 *   - Prefer interactive prompts over --pin on the command line: argv is
 *     visible in shell history and process listings. Prompt input is not
 *     hidden while typing; assume shoulder-surfers are not present.
 *   - The PIN is sent to Supabase over TLS; GoTrue hashes it (bcrypt) —
 *     it is never stored or logged in plaintext anywhere in this project.
 *
 * Validation rules mirror lib/auth/validation.ts (source of truth — if the
 * rules change there, update them here too).
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

// --- Rules (mirror of lib/auth/validation.ts) -------------------------------
const USERNAME_REGEX = /^[a-zA-Z0-9_]+$/;
const PIN_REGEX = /^[0-9]{6}$/;
const SYNTHETIC_EMAIL_DOMAIN = "internal.challenge-tracker";
const PIN_HASH_MANAGED_SENTINEL = "supabase-auth-managed";

function syntheticEmailFor(username) {
  return `${username.toLowerCase()}@${SYNTHETIC_EMAIL_DOMAIN}`;
}

// --- .env.local fallback (git-ignored; env vars take precedence) ------------
function loadLocalEnv() {
  const out = {};
  let text = "";
  try {
    const root = join(dirname(fileURLToPath(import.meta.url)), "..");
    text = readFileSync(join(root, ".env.local"), "utf8");
  } catch {
    return out; // no .env.local — env vars must supply everything
  }
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const idx = trimmed.indexOf("=");
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

// --- CLI args ----------------------------------------------------------------
function parseArgs(argv) {
  const args = { username: null, name: null, pin: null, force: false, help: false, diagnose: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--username" || a === "-u") args.username = argv[++i] ?? null;
    else if (a === "--name" || a === "-n") args.name = argv[++i] ?? null;
    else if (a === "--pin" || a === "-p") args.pin = argv[++i] ?? null;
    else if (a === "--force") args.force = true;
    else if (a === "--diagnose") args.diagnose = true;
    else if (a === "--help" || a === "-h") args.help = true;
    else {
      console.error(`Unknown argument: ${a}`);
      process.exitCode = 2;
      throw new Error("__abort__");
    }
  }
  return args;
}

async function prompt(rl, label) {
  const answer = (await rl.question(`${label}: `)).trim();
  return answer.length > 0 ? answer : null;
}

// NOTE: never call process.exit() directly — on Windows that can abort while
// the readline/stdin handle is still closing (UV_HANDLE_CLOSING assertion).
// Set exitCode and unwind instead; the process exits naturally.
function fail(message) {
  console.error(`ERROR: ${message}`);
  process.exitCode = 1;
  throw new Error("__abort__");
}

function isMissingSchemaCache(error) {
  return error?.code === "PGRST205";
}

const APPLY_MIGRATIONS_HINT =
  "The hosted database does not have the project tables yet. " +
  "Apply everything in supabase/migrations/ (files 01-23, in order) to the " +
  "hosted project first — e.g. via the Dashboard SQL Editor or " +
  "`supabase db push` — then re-run this script.";

function decodeJwtClaims(token) {
  // Local decode only (signature NOT verified). Returns { role, ref } or null.
  try {
    const payload = token.split(".")[1] ?? "";
    const json = Buffer.from(
      payload.replace(/-/g, "+").replace(/_/g, "/"),
      "base64",
    ).toString("utf8");
    const parsed = JSON.parse(json);
    return { role: parsed.role ?? null, ref: parsed.ref ?? null };
  } catch {
    return null;
  }
}

/**
 * Read-only diagnosis: characterizes the configured credentials WITHOUT
 * printing any secret, then runs two live probes. Creates/modifies nothing.
 * Safe to paste the output anywhere.
 */
async function runDiagnose(url, secret, secretSource) {
  console.log("Diagnosis (metadata only — no secrets printed, nothing created):");
  let host = "(unparseable URL)";
  try {
    host = new URL(url).host;
  } catch {
    // keep placeholder
  }
  console.log(`  project host : ${host}`);
  console.log(`  secret source: ${secretSource}`);

  let keyClass = "unknown format";
  if (secret.startsWith("sb_secret_")) {
    keyClass = `new-format secret key (length ${secret.length})`;
  } else if (secret.startsWith("sb_publishable_")) {
    keyClass = "PUBLISHABLE key — wrong key for privileged calls";
  } else if (secret.startsWith("eyJ")) {
    const claims = decodeJwtClaims(secret);
    keyClass = claims
      ? `legacy JWT (role=${claims.role ?? "?"}, project ref=${claims.ref ?? "?"})`
      : "legacy JWT (unparseable payload)";
  }
  console.log(`  secret class : ${keyClass}`);

  const probe = createClient(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { error: adminErr } = await probe.auth.admin.listUsers({ page: 1, perPage: 1 });
  console.log(
    adminErr
      ? `  admin API probe : FAILED [${adminErr.status ?? "?"}] ${adminErr.message} (code ${adminErr.code ?? "n/a"})`
      : "  admin API probe : OK (service_role confirmed by GoTrue)",
  );

  // Plain GET (deliberately NOT head:true — PostgREST HEAD support is
  // unreliable and yields empty error bodies that hide the real cause).
  const getRes = await probe.from("participants").select("id").limit(1);
  if (getRes.error) {
    // Dump the full error object: PostgREST errors carry no secrets, and the
    // code/message distinction (42501 missing grant vs RLS vs JWT) is decisive.
    const e = getRes.error;
    console.log(
      `  table GET probe : FAILED ${JSON.stringify({ message: e.message ?? null, details: e.details ?? null, hint: e.hint ?? null, code: e.code ?? null })}`,
    );
  } else {
    console.log(`  table GET probe : OK (rows visible: ${(getRes.data ?? []).length}, RLS bypass works)`);
  }
  const tableErr = getRes.error;

  if (!adminErr && !tableErr) {
    console.log("Conclusion: credentials are fine — re-run without --diagnose.");
  } else if (adminErr && (adminErr.status === 401 || adminErr.status === 403)) {
    console.log(
      "Conclusion: the key is rejected by THIS project. Most likely causes:\n" +
        `  - the key belongs to a different project (compare with the dashboard project at ${host}),\n` +
        "  - it is the publishable/anon key rather than the secret key,\n" +
        "  - or it was revoked/rotated. Copy the SECRET key (sb_secret_...) from\n" +
        "    Dashboard → Project Settings → API Keys of the project above and retry.",
    );
  } else if (!adminErr && tableErr) {
    console.log(
      "Conclusion: unexpected — Admin API works but table reads are denied. " +
        "Report this output back; the message/code above determines whether it is " +
        "a missing grant (42501), a JWT mapping problem (401), or something else.",
    );
  }
}

// --- Main --------------------------------------------------------------------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log(
      "Usage: npm run bootstrap:admin [-- --username <u> --name <display> --pin <pin>] [--force]\n" +
        "Creates the FIRST admin (Auth user + participants row, role='admin').\n" +
        "Aborts if an admin already exists unless --force is given.\n" +
        "Missing inputs are prompted interactively (preferred over --pin).\n" +
        "Use --diagnose for a read-only credential check (safe to share output).",
    );
    return;
  }

  const localEnv = loadLocalEnv();
  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL || localEnv.NEXT_PUBLIC_SUPABASE_URL;
  const secret =
    process.env.SUPABASE_SECRET_KEY || localEnv.SUPABASE_SECRET_KEY;
  const secretSource = process.env.SUPABASE_SECRET_KEY
    ? "process environment variable (overrides .env.local)"
    : ".env.local";
  if (!url) fail("Missing NEXT_PUBLIC_SUPABASE_URL (env or .env.local).");
  if (!secret) {
    fail(
      "Missing SUPABASE_SECRET_KEY. Set it in your shell environment or in " +
        ".env.local (server-only, git-ignored). I will not ask you to paste it anywhere.",
    );
  }
  if (args.diagnose) {
    await runDiagnose(url, secret, secretSource);
    return;
  }
  if (secret.startsWith("sb_publishable_")) {
    fail(
      "SUPABASE_SECRET_KEY looks like a PUBLISHABLE key, not a secret key. " +
        "Aborting rather than running privileged calls with the wrong key.",
    );
  }
  if (secret.startsWith("eyJ")) {
    // Legacy-format JWT: safe to decode the payload locally (signature is
    // NOT verified here) just to confirm it carries the service_role claim.
    // Only the role name is ever inspected — the key itself is never printed.
    let role = null;
    try {
      const payload = secret.split(".")[1] ?? "";
      const json = Buffer.from(
        payload.replace(/-/g, "+").replace(/_/g, "/"),
        "base64",
      ).toString("utf8");
      role = JSON.parse(json).role ?? null;
    } catch {
      role = null;
    }
    if (role !== "service_role") {
      fail(
        "SUPABASE_SECRET_KEY looks like an ANON key (role claim is " +
          `'${role ?? "unknown"}', not 'service_role'). ` +
          "Copy the project's SECRET key (sb_secret_...) instead. Aborting.",
      );
    }
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const username = (args.username ?? (await prompt(rl, "Username (Latin/numeric/_)")) ?? "").trim();
  const name = (args.name ?? (await prompt(rl, "Display name (Arabic)")) ?? "").trim();
  // NOTE: the PIN is NOT trimmed — it must match ^[0-9]{6,}$ exactly.
  const pin = args.pin ?? (await rl.question("PIN (exactly 6 digits): "));
  rl.close();

  if (!USERNAME_REGEX.test(username)) {
    fail("Invalid username: Latin letters, numbers and underscore only.");
  }
  if (!PIN_REGEX.test(pin)) {
    fail("Invalid PIN: exactly 6 digits, numbers only.");
  }
  if (name.length === 0) {
    fail("Display name is required.");
  }

  const admin = createClient(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Guard: first admin only.
  const { data: existingAdmins, error: adminCheckError } = await admin
    .from("participants")
    .select("id, username")
    .eq("role", "admin")
    .limit(5);
  if (adminCheckError) {
    if (isMissingSchemaCache(adminCheckError)) fail(APPLY_MIGRATIONS_HINT);
    if (adminCheckError.code === "42501") {
      fail(
        "Permission denied: the configured key cannot bypass RLS, so " +
          "SUPABASE_SECRET_KEY is not the project's secret (service_role) key. " +
          "Copy the SECRET key (sb_secret_...) from Dashboard → Project Settings → API Keys " +
          "into .env.local and retry. Nothing was created.",
      );
    }
    fail(`Could not check existing admins: ${adminCheckError.message}`);
  }
  if (existingAdmins && existingAdmins.length > 0 && !args.force) {
    fail(
      `An admin already exists (${existingAdmins.length} found, e.g. '${existingAdmins[0].username}'). ` +
        "Refusing to bootstrap another. Use --force to override (not recommended).",
    );
  }

  const { data: existing } = await admin
    .from("participants")
    .select("id")
    .eq("username", username)
    .maybeSingle();
  if (existing) fail(`Username '${username}' is already taken.`);

  const email = syntheticEmailFor(username);
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password: pin,
    email_confirm: true,
    user_metadata: { username },
  });
  if (createError || !created.user) fail(`Auth user creation failed: ${createError?.message ?? "unknown"}`);
  const userId = created.user.id;

  if (!created.user.email_confirmed_at) {
    await admin.auth.admin.deleteUser(userId);
    fail("Auth user was created UNCONFIRMED — rolled back. Check the Auth configuration before retrying.");
  }

  const { error: rowError } = await admin.from("participants").insert({
    id: userId,
    username,
    name,
    pin_hash: PIN_HASH_MANAGED_SENTINEL,
    role: "admin",
    status: "active",
  });
  if (rowError) {
    await admin.auth.admin.deleteUser(userId);
    fail(`Participant insert failed (${rowError.code ?? "unknown"}) — Auth user rolled back: ${rowError.message}`);
  }

  const { data: activeRounds } = await admin
    .from("rounds")
    .select("id")
    .eq("is_active", true);
  for (const round of activeRounds ?? []) {
    const { error: joinError } = await admin.from("participant_rounds").upsert(
      { participant_id: userId, round_id: round.id },
      { onConflict: "participant_id,round_id" },
    );
    if (joinError) {
      console.warn(`WARNING: round join failed for ${round.id}: ${joinError.message}`);
    }
  }

  // Final guarantee: re-read and assert the mapping invariant.
  const { data: row, error: readError } = await admin
    .from("participants")
    .select("id, username, name, role, status")
    .eq("id", userId)
    .maybeSingle();
  if (readError || !row) fail("Verification read failed — inspect manually before proceeding.");
  if (row.id !== userId || row.role !== "admin" || row.status !== "active") {
    fail("INVARIANT VIOLATION: participant row does not match the Auth user / admin / active state.");
  }

  console.log("First admin bootstrapped and verified:");
  console.log(`  auth.uid() / participants.id : ${row.id}`);
  console.log(`  username                     : ${row.username}`);
  console.log(`  display name                 : ${row.name}`);
  console.log(`  role / status                : ${row.role} / ${row.status}`);
  console.log(`  email confirmed at           : ${created.user.email_confirmed_at}`);
  console.log(`  rounds joined                : ${(activeRounds ?? []).length}`);
  console.log("The user can now log in with username + PIN. Delete nothing; history is intact.");
}

main().catch((err) => {
  if (err?.message === "__abort__") return; // already reported; exitCode set
  console.error(`ERROR: ${err?.message ?? String(err)}`);
  process.exitCode = 1;
});
