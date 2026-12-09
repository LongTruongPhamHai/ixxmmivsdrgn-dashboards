// Đăng nhập không mật khẩu cho notebook một người dùng.
//  - Passkey (WebAuthn): đăng ký từ thiết bị đã đăng nhập, rồi mở khoá / đăng nhập bằng vân tay, Windows Hello…
//  - Duyệt thiết bị mới: thiết bị mới tạo yêu cầu (mã 3 emoji), thiết bị đang dùng duyệt, thiết bị mới nhận phiên.
// Phiên được cấp bằng magic link tạo phía server (không gửi email): trả token_hash để client gọi verifyOtp.
// Deploy với "Verify JWT" TẮT: hàm tự kiểm tra JWT ở các action cần đăng nhập.
import { createClient } from "npm:@supabase/supabase-js@2";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "npm:@simplewebauthn/server@13";
import { isoBase64URL } from "npm:@simplewebauthn/server@13/helpers";

const ORIGINS = ["https://ixxmmivsdrgn-dashboards.vercel.app", "http://localhost:3000"];
const RP_NAME = "Ixxmmivsdrgn Dashboards";
const EMOJI = [..."🦊🐼🐨🐯🦁🐮🐷🐸🐵🐔🐧🐦🦆🦉🐺🐴🦄🐝🐛🦋🐌🐢🐍🐙🦀🐬🐳🦈🐊🦒🦘🐘🌵🌲🌴🍀🍁🍄🌸🌻🌙⭐🔥🌈⛄🍎🍋🍉🍇🍓🍒🍑🍍🥝🥑🌽🥕🍞🧀🍕🍩🍪🎈🎁"];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Người dùng đang gọi (theo JWT), hoặc lỗi. */
async function caller(req: Request) {
  const jwt = req.headers.get("Authorization")?.replace(/^Bearer /, "") ?? "";
  const { data, error } = await admin.auth.getUser(jwt);
  if (error || !data.user) throw new Error("Not signed in");
  return data.user;
}

/** Chủ notebook: tài khoản duy nhất. */
async function owner() {
  const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 2 });
  if (error || data.users.length !== 1) throw new Error("Expected exactly one account");
  return data.users[0];
}

/** Cấp phiên: magic link tạo phía server, chỉ trả token_hash (không gửi email). */
async function mint(email: string) {
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error) throw error;
  return data.properties.hashed_token;
}

function rpFor(origin: string | null) {
  if (!origin || !ORIGINS.includes(origin)) throw new Error("Origin not allowed");
  return { origin, rpID: new URL(origin).hostname };
}

async function takeChallenge(id: string, kind: string) {
  const { data } = await admin.from("auth_challenges").delete().eq("id", id).eq("kind", kind).select().maybeSingle();
  if (!data || new Date(data.expires_at) < new Date()) throw new Error("Challenge expired, try again");
  return data as { challenge: string; user_id: string | null };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    const action: string = body.action;

    // ---- Passkey: đăng ký (cần đang đăng nhập) ----
    if (action === "register-options") {
      const { rpID } = rpFor(req.headers.get("origin"));
      const user = await caller(req);
      const { data: existing } = await admin.from("passkeys").select("id, transports").eq("user_id", user.id);
      const options = await generateRegistrationOptions({
        rpName: RP_NAME,
        rpID,
        userName: user.email ?? "owner",
        userID: new TextEncoder().encode(user.id),
        attestationType: "none",
        excludeCredentials: (existing ?? []).map((c) => ({ id: c.id, transports: c.transports })),
        authenticatorSelection: { residentKey: "required", userVerification: "required" },
      });
      const { data: ch } = await admin
        .from("auth_challenges")
        .insert({ challenge: options.challenge, kind: "register", user_id: user.id })
        .select("id")
        .single();
      return json({ options, challengeId: ch!.id });
    }

    if (action === "register-verify") {
      const { origin, rpID } = rpFor(req.headers.get("origin"));
      const user = await caller(req);
      const ch = await takeChallenge(body.challengeId, "register");
      if (ch.user_id !== user.id) throw new Error("Challenge mismatch");
      const v = await verifyRegistrationResponse({
        response: body.response,
        expectedChallenge: ch.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
      });
      if (!v.verified || !v.registrationInfo) throw new Error("Passkey not verified");
      const c = v.registrationInfo.credential;
      const { error } = await admin.from("passkeys").insert({
        id: c.id,
        user_id: user.id,
        public_key: isoBase64URL.fromBuffer(c.publicKey),
        counter: c.counter,
        transports: c.transports ?? [],
        label: String(body.label ?? "").slice(0, 80),
      });
      if (error) throw error;
      return json({ ok: true, id: c.id });
    }

    // ---- Passkey: đăng nhập / mở khoá (không cần đăng nhập) ----
    if (action === "login-options") {
      const { rpID } = rpFor(req.headers.get("origin"));
      const options = await generateAuthenticationOptions({ rpID, userVerification: "required", allowCredentials: [] });
      const { data: ch } = await admin
        .from("auth_challenges")
        .insert({ challenge: options.challenge, kind: "login" })
        .select("id")
        .single();
      return json({ options, challengeId: ch!.id });
    }

    if (action === "login-verify") {
      const { origin, rpID } = rpFor(req.headers.get("origin"));
      const ch = await takeChallenge(body.challengeId, "login");
      const { data: pk } = await admin.from("passkeys").select("*").eq("id", body.response?.id).maybeSingle();
      if (!pk) throw new Error("This passkey is not registered");
      const v = await verifyAuthenticationResponse({
        response: body.response,
        expectedChallenge: ch.challenge,
        expectedOrigin: origin,
        expectedRPID: rpID,
        requireUserVerification: true,
        credential: {
          id: pk.id,
          publicKey: isoBase64URL.toBuffer(pk.public_key),
          counter: Number(pk.counter),
          transports: pk.transports,
        },
      });
      if (!v.verified) throw new Error("Passkey not verified");
      await admin
        .from("passkeys")
        .update({ counter: v.authenticationInfo.newCounter, last_used_at: new Date().toISOString() })
        .eq("id", pk.id);
      const { data: u } = await admin.auth.admin.getUserById(pk.user_id);
      return json({ token_hash: await mint(u.user!.email!) });
    }

    // ---- Duyệt thiết bị mới ----
    if (action === "pair-start") {
      const user = await owner();
      // Chống spam: tối đa 5 yêu cầu đang chờ
      const { count } = await admin
        .from("pair_requests")
        .select("id", { count: "exact", head: true })
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString());
      if ((count ?? 0) >= 5) throw new Error("Too many pending requests, wait a minute");
      const secret = crypto.randomUUID() + crypto.randomUUID();
      const pick = () => EMOJI[crypto.getRandomValues(new Uint32Array(1))[0] % EMOJI.length];
      const code = pick() + pick() + pick();
      const { data, error } = await admin
        .from("pair_requests")
        .insert({ user_id: user.id, code, device: String(body.device ?? "").slice(0, 80), secret_hash: await sha256(secret) })
        .select("id, expires_at")
        .single();
      if (error) throw error;
      return json({ id: data.id, secret, code, expires_at: data.expires_at });
    }

    if (action === "pair-poll") {
      const { data: r } = await admin.from("pair_requests").select("*").eq("id", body.id).maybeSingle();
      if (!r || r.secret_hash !== (await sha256(String(body.secret ?? "")))) throw new Error("Unknown request");
      if (r.status === "approved") {
        // Dùng một lần: chuyển sang "used" trước khi cấp phiên
        const { data: took } = await admin
          .from("pair_requests")
          .update({ status: "used" })
          .eq("id", r.id)
          .eq("status", "approved")
          .select("id")
          .maybeSingle();
        if (!took) return json({ status: "used" });
        const { data: u } = await admin.auth.admin.getUserById(r.user_id);
        return json({ status: "approved", token_hash: await mint(u.user!.email!) });
      }
      const expired = r.status === "pending" && new Date(r.expires_at) < new Date();
      return json({ status: expired ? "expired" : r.status });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
});
