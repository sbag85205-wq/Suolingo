// Edge Function "gate" — the only place that knows the anniversary answer.
//
//   POST { action: "join", nickname, avatarId, answer: "YYYY-MM-DD" }
//   POST { action: "recover", code: "XXXX-XXXX-XXXX-XXXX" }
//   POST { action: "rotate" }
//
// Every request must carry the caller's (anonymous) Supabase session JWT.
// Secrets (set with `supabase secrets set`, never in the repo):
//   COUPLE_ANNIVERSARY   e.g. 2024-05-01
// Provided automatically by Supabase: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
import { createClient } from "npm:@supabase/supabase-js@2";

const AVATARS = ["green", "pink", "sky", "yellow", "lavender", "lime"];
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const fail = (status: number, error: string) => json(status, { error });

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Compare two strings without leaking where they differ.
async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function newRecoveryCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16)); // 16 × 5 bits = 80 bits
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b & 31]).join("");
  return chars.match(/.{4}/g)!.join("-");
}
const normalizeCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
const hashCode = (code: string) => sha256("suolingo-recovery:" + normalizeCode(code));

// Map known database errors (raised in the migration) to short codes.
function dbError(message: string | undefined): string {
  for (const code of ["locked", "couple_full", "already_member", "invalid_code", "not_member"]) {
    if (message?.includes(code)) return code;
  }
  console.error("gate db error:", message);
  return "server_error";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return fail(405, "method_not_allowed");

  const anniversary = Deno.env.get("COUPLE_ANNIVERSARY")?.trim();
  if (!anniversary || !/^\d{4}-\d{2}-\d{2}$/.test(anniversary)) {
    console.error("COUPLE_ANNIVERSARY secret is missing or not YYYY-MM-DD");
    return fail(500, "not_configured");
  }

  // Who is calling? (verifies the JWT signature with Supabase Auth)
  const jwt = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!jwt) return fail(401, "no_session");
  const { data: userData, error: userErr } = await admin.auth.getUser(jwt);
  if (userErr || !userData.user) return fail(401, "no_session");
  const userId = userData.user.id;

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() ||
    req.headers.get("cf-connecting-ip") || "unknown";
  const ipHash = await sha256("suolingo-ip:" + ip);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail(400, "bad_request");
  }

  // ---------------------------------------------------------------- join
  if (body.action === "join") {
    const nickname = String(body.nickname ?? "").trim();
    const avatarId = String(body.avatarId ?? "");
    const answer = String(body.answer ?? "").trim();
    if (nickname.length < 1 || [...nickname].length > 12) return fail(400, "bad_nickname");
    if (!AVATARS.includes(avatarId)) return fail(400, "bad_avatar");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(answer)) return fail(400, "bad_answer_format");

    const { data: status } = await admin.rpc("gate_status", { p_user: userId });
    if (status?.member) return fail(409, "already_member");
    if ((status?.profiles ?? 0) >= 2) return fail(409, "couple_full");

    const { data: attemptId, error: limitErr } = await admin.rpc("gate_begin_attempt", {
      p_kind: "join", p_ip_hash: ipHash, p_user: userId,
    });
    if (limitErr) return fail(429, dbError(limitErr.message));

    if (!(await safeEqual(answer, anniversary))) return fail(403, "wrong_answer");

    const code = newRecoveryCode();
    const { data, error } = await admin.rpc("gate_join", {
      p_user: userId, p_nickname: nickname, p_avatar: avatarId, p_code_hash: await hashCode(code),
    });
    if (error) return fail(409, dbError(error.message));
    await admin.rpc("gate_finish_attempt", { p_attempt: attemptId });
    return json(200, { ok: true, slot: data.slot, recoveryCode: code });
  }

  // ------------------------------------------------------------- recover
  if (body.action === "recover") {
    const code = normalizeCode(String(body.code ?? ""));
    if (code.length !== 16) return fail(400, "invalid_code");

    const { data: attemptId, error: limitErr } = await admin.rpc("gate_begin_attempt", {
      p_kind: "recover", p_ip_hash: ipHash, p_user: userId,
    });
    if (limitErr) return fail(429, dbError(limitErr.message));

    const newCode = newRecoveryCode();
    const { error } = await admin.rpc("gate_recover", {
      p_user: userId, p_code_hash: await hashCode(code), p_new_hash: await hashCode(newCode),
    });
    if (error) return fail(403, dbError(error.message));
    await admin.rpc("gate_finish_attempt", { p_attempt: attemptId });
    return json(200, { ok: true, recoveryCode: newCode });
  }

  // -------------------------------------------------------------- rotate
  if (body.action === "rotate") {
    const newCode = newRecoveryCode();
    const { error } = await admin.rpc("gate_rotate", { p_user: userId, p_new_hash: await hashCode(newCode) });
    if (error) return fail(403, dbError(error.message));
    return json(200, { ok: true, recoveryCode: newCode });
  }

  return fail(400, "bad_request");
});
