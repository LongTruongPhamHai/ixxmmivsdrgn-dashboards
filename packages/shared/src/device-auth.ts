import type { SupabaseClient } from "@supabase/supabase-js";

// Đăng nhập không mật khẩu (xem supabase/functions/auth-device):
// - Passkey: chỉ web (trình duyệt lo phần WebAuthn, ở apps/web).
// - Duyệt thiết bị mới: thiết bị mới tạo yêu cầu, thiết bị đang dùng duyệt.
// Khoá màn hình chỉ là lớp trên máy: phiên Supabase vẫn giữ, rời quá RELOCK_AFTER_MS thì hỏi lại.

/** Rời web/app lâu hơn mức này thì khoá lại. */
export const RELOCK_AFTER_MS = 5 * 60 * 1000;

const FN = "auth-device";

/** Gọi Edge Function; lỗi trả về thành Error có message dễ đọc. */
export async function authDevice<T>(sb: SupabaseClient, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await sb.functions.invoke(FN, { body });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const msg = ctx ? ((await ctx.json().catch(() => null)) as { error?: string } | null)?.error : null;
    throw new Error(msg ?? error.message);
  }
  return data as T;
}

/** Nhận phiên từ token_hash mà Edge Function cấp. */
export async function finishSignIn(sb: SupabaseClient, token_hash: string) {
  const { error } = await sb.auth.verifyOtp({ token_hash, type: "magiclink" });
  if (error) throw new Error(error.message);
  markFreshSignIn();
}

// ---- Vừa đăng nhập: không hỏi khoá ngay ----

const FRESH_KEY = "signed-in-at";
export function markFreshSignIn() {
  localStorage.setItem(FRESH_KEY, String(Date.now()));
}
export function isFreshSignIn(now = Date.now()) {
  return now - Number(localStorage.getItem(FRESH_KEY)) < 2 * 60 * 1000;
}

// ---- Duyệt thiết bị mới ----

export interface PairTicket {
  id: string;
  secret: string;
  code: string;
  expires_at: string;
}

export type PairStatus = "pending" | "approved" | "denied" | "used" | "expired";

export interface PairRequest {
  id: string;
  code: string;
  device: string;
  status: PairStatus;
  created_at: string;
  expires_at: string;
}

/** Thiết bị mới: tạo yêu cầu đăng nhập. */
export function startPairing(sb: SupabaseClient, device: string) {
  return authDevice<PairTicket>(sb, { action: "pair-start", device });
}

/** Thiết bị mới: hỏi đã được duyệt chưa; được duyệt thì đăng nhập luôn. */
export async function pollPairing(sb: SupabaseClient, t: PairTicket): Promise<PairStatus> {
  const r = await authDevice<{ status: PairStatus; token_hash?: string }>(sb, { action: "pair-poll", id: t.id, secret: t.secret });
  if (r.status === "approved" && r.token_hash) await finishSignIn(sb, r.token_hash);
  return r.status;
}

/** Thiết bị đang dùng: các yêu cầu đang chờ duyệt. */
export async function pendingPairings(sb: SupabaseClient): Promise<PairRequest[]> {
  const { data, error } = await sb
    .from("pair_requests")
    .select("id, code, device, status, created_at, expires_at")
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data as PairRequest[];
}

export async function answerPairing(sb: SupabaseClient, id: string, approve: boolean) {
  const { error } = await sb.from("pair_requests").update({ status: approve ? "approved" : "denied" }).eq("id", id);
  if (error) throw new Error(error.message);
}

// ---- Email nhớ cho phần khôi phục bằng mật khẩu ----

const EMAIL_KEY = "last-email";
export const rememberedEmail = () => localStorage.getItem(EMAIL_KEY) ?? "";
export const rememberEmail = (email: string) => localStorage.setItem(EMAIL_KEY, email);
