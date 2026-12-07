// Khoá bằng mã PIN 6 số, dùng chung cho web và app.
// - Đăng nhập bằng email + mật khẩu xong thì ghi lại thời điểm (markPasswordLogin).
// - Trong 24 giờ sau đó, mở lại web/app chỉ cần nhập PIN.
// - Quá 24 giờ, or nhập sai PIN quá 5 lần, thì đăng xuất và phải nhập lại mật khẩu.
// PIN gắn với tài khoản: bản băm SHA-256 + salt lưu ở bảng user_pins, mỗi máy giữ thêm một bản sao
// trong localStorage (dùng được khi offline). Tạo một lần, trình duyệt / máy mới không phải tạo lại.
// Dùng localStorage: trình duyệt có sẵn, app có nhờ "expo-sqlite/localStorage/install".

import type { SupabaseClient } from "@supabase/supabase-js";

export const PIN_LENGTH = 6;
export const PIN_WINDOW_MS = 24 * 60 * 60 * 1000;
export const PIN_MAX_TRIES = 5;

/** Hàm băm chuỗi ra hex: web dùng crypto.subtle, app dùng expo-crypto. */
export type HashFn = (text: string) => Promise<string>;

export type PinStatus = "expired" | "needs-setup" | "locked";

interface StoredPin {
  salt: string;
  hash: string;
  tries: number;
}

const loginKey = (uid: string) => `pin-login-at:${uid}`;
const PENDING_KEY = "pin-login-pending";
const pinKey = (uid: string) => `pin:${uid}`;

function readPin(uid: string): StoredPin | null {
  try {
    const raw = localStorage.getItem(pinKey(uid));
    return raw ? (JSON.parse(raw) as StoredPin) : null;
  } catch {
    return null;
  }
}

/**
 * Bản trên máy, không có thì lấy từ tài khoản rồi lưu lại.
 * Lỗi (mạng, phiên chưa sẵn sàng) thì thử lại vài lần rồi báo lỗi — KHÔNG coi là chưa có PIN,
 * nếu không sẽ bắt tạo PIN mới và ghi đè PIN cũ.
 */
async function loadPin(sb: SupabaseClient, uid: string): Promise<StoredPin | null> {
  const local = readPin(uid);
  if (local) return local;
  let data: { salt: string; hash: string } | null = null;
  for (let i = 0; ; i++) {
    const r = await sb.from("user_pins").select("salt, hash").eq("user_id", uid).maybeSingle();
    if (!r.error) {
      data = r.data;
      break;
    }
    if (i >= 2) throw new Error(`Could not load your PIN: ${r.error.message}`);
    await new Promise((ok) => setTimeout(ok, 800 * (i + 1)));
  }
  if (!data) return null;
  const stored: StoredPin = { salt: data.salt, hash: data.hash, tries: 0 };
  localStorage.setItem(pinKey(uid), JSON.stringify(stored));
  return stored;
}

export function isValidPin(pin: string) {
  return new RegExp(`^\\d{${PIN_LENGTH}}$`).test(pin);
}

/**
 * Gọi ngay TRƯỚC signInWithPassword. Supabase báo đăng nhập (SIGNED_IN) trước khi hàm trả về,
 * nên khoá PIN dùng dấu này để biết đó là lần đăng nhập bằng mật khẩu vừa xong.
 * Đăng nhập lỗi thì gọi cancelPasswordLogin().
 */
export function beginPasswordLogin() {
  localStorage.setItem(PENDING_KEY, String(Date.now()));
}

export function cancelPasswordLogin() {
  localStorage.removeItem(PENDING_KEY);
}

/** Gọi sau khi đăng nhập (hoặc đặt lại mật khẩu) thành công, khi đã biết uid. */
export function markPasswordLogin(uid: string) {
  localStorage.setItem(loginKey(uid), String(Date.now()));
}

/** Thời điểm hết 24 giờ, or null nếu chưa từng đăng nhập bằng mật khẩu trên máy này. */
export function pinExpiresAt(uid: string): number | null {
  const at = Number(localStorage.getItem(loginKey(uid)));
  return at ? at + PIN_WINDOW_MS : null;
}

export async function pinStatus(sb: SupabaseClient, uid: string, now = Date.now()): Promise<PinStatus> {
  const pending = Number(localStorage.getItem(PENDING_KEY));
  if (pending) {
    cancelPasswordLogin();
    if (now - pending < 2 * 60 * 1000) markPasswordLogin(uid);
  }
  const expires = pinExpiresAt(uid);
  if (!expires || now >= expires) return "expired";
  return (await loadPin(sb, uid)) ? "locked" : "needs-setup";
}

/** Đặt / đổi PIN cho tài khoản (lưu lên server và trên máy này). */
export async function setPin(sb: SupabaseClient, uid: string, pin: string, hash: HashFn) {
  const salt = Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  const stored: StoredPin = { salt, hash: await hash(salt + pin), tries: 0 };
  const { error } = await sb
    .from("user_pins")
    .upsert({ user_id: uid, salt, hash: stored.hash, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  localStorage.setItem(pinKey(uid), JSON.stringify(stored));
}

/** "ok" | "wrong" (kèm số lần còn lại) | "too-many" (cần đăng xuất, nhập lại mật khẩu). */
export async function checkPin(
  sb: SupabaseClient,
  uid: string,
  pin: string,
  hash: HashFn,
): Promise<{ result: "ok" } | { result: "wrong"; left: number } | { result: "too-many" }> {
  const stored = await loadPin(sb, uid);
  if (!stored) return { result: "too-many" };
  if ((await hash(stored.salt + pin)) === stored.hash) {
    localStorage.setItem(pinKey(uid), JSON.stringify({ ...stored, tries: 0 }));
    return { result: "ok" };
  }
  const tries = stored.tries + 1;
  if (tries >= PIN_MAX_TRIES) {
    clearPinLogin(uid);
    return { result: "too-many" };
  }
  localStorage.setItem(pinKey(uid), JSON.stringify({ ...stored, tries }));
  return { result: "wrong", left: PIN_MAX_TRIES - tries };
}

/**
 * Xoá mốc 24 giờ và bản PIN trên máy này: lần sau phải nhập mật khẩu. Gọi khi đăng xuất.
 * PIN trên tài khoản vẫn giữ, đăng nhập lại thì chỉ cần nhập PIN cũ, không phải tạo lại.
 */
export function clearPinLogin(uid: string) {
  localStorage.removeItem(pinKey(uid));
  localStorage.removeItem(loginKey(uid));
}
