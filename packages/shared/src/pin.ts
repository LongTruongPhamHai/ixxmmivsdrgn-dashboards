// Khoá bằng mã PIN 6 số, dùng chung cho web và app.
// - Đăng nhập bằng email + mật khẩu xong thì ghi lại thời điểm (markPasswordLogin).
// - Trong 24 giờ sau đó, mở lại web/app chỉ cần nhập PIN.
// - Quá 24 giờ, hoặc nhập sai PIN quá 5 lần, thì đăng xuất và phải nhập lại mật khẩu.
// PIN chỉ lưu trên máy, dạng băm SHA-256 kèm salt; không gửi lên server.
// Dùng localStorage: trình duyệt có sẵn, app có nhờ "expo-sqlite/localStorage/install".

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

/** Thời điểm hết 24 giờ, hoặc null nếu chưa từng đăng nhập bằng mật khẩu trên máy này. */
export function pinExpiresAt(uid: string): number | null {
  const at = Number(localStorage.getItem(loginKey(uid)));
  return at ? at + PIN_WINDOW_MS : null;
}

export function pinStatus(uid: string, now = Date.now()): PinStatus {
  const pending = Number(localStorage.getItem(PENDING_KEY));
  if (pending) {
    cancelPasswordLogin();
    if (now - pending < 2 * 60 * 1000) markPasswordLogin(uid);
  }
  const expires = pinExpiresAt(uid);
  if (!expires || now >= expires) return "expired";
  return readPin(uid) ? "locked" : "needs-setup";
}

export async function setPin(uid: string, pin: string, hash: HashFn) {
  const salt = Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  const stored: StoredPin = { salt, hash: await hash(salt + pin), tries: 0 };
  localStorage.setItem(pinKey(uid), JSON.stringify(stored));
}

/** "ok" | "wrong" (kèm số lần còn lại) | "too-many" (đã xoá PIN, cần đăng xuất). */
export async function checkPin(
  uid: string,
  pin: string,
  hash: HashFn,
): Promise<{ result: "ok" } | { result: "wrong"; left: number } | { result: "too-many" }> {
  const stored = readPin(uid);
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

/** Xoá PIN và mốc 24 giờ: lần sau phải nhập mật khẩu. Gọi khi đăng xuất. */
export function clearPinLogin(uid: string) {
  localStorage.removeItem(pinKey(uid));
  localStorage.removeItem(loginKey(uid));
}
