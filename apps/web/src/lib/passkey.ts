import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import { authDevice, finishSignIn } from "@notebook/shared";
import { supabase } from "./supabase";

// Passkey trên web (vân tay, Windows Hello, khoá màn hình điện thoại…). Server: Edge Function auth-device.

const HERE_KEY = "passkey-here";
export const passkeySupported = () => typeof window !== "undefined" && browserSupportsWebAuthn();
/** Trình duyệt này đã từng dùng passkey thành công. */
export const hasPasskeyHere = () => typeof window !== "undefined" && localStorage.getItem(HERE_KEY) === "1";

/** Tên gợi nhớ cho thiết bị, ví dụ "Chrome on Windows". */
export function deviceLabel() {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Browser";
  const os = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${browser} on ${os}` : browser;
}

/** Tạo passkey cho tài khoản (phải đang đăng nhập). */
export async function registerPasskey() {
  const { options, challengeId } = await authDevice<{ options: never; challengeId: string }>(supabase, { action: "register-options" });
  const response = await startRegistration({ optionsJSON: options });
  await authDevice(supabase, { action: "register-verify", challengeId, response, label: deviceLabel() });
  localStorage.setItem(HERE_KEY, "1");
}

/** Đăng nhập / mở khoá bằng passkey: máy hỏi vân tay, server kiểm tra rồi cấp phiên. */
export async function passkeySignIn() {
  const { options, challengeId } = await authDevice<{ options: never; challengeId: string }>(supabase, { action: "login-options" });
  const response = await startAuthentication({ optionsJSON: options });
  const { token_hash } = await authDevice<{ token_hash: string }>(supabase, { action: "login-verify", challengeId, response });
  await finishSignIn(supabase, token_hash);
  localStorage.setItem(HERE_KEY, "1");
}

/** Lỗi người dùng tự huỷ hộp thoại vân tay: không cần báo. */
export const isCancelled = (e: unknown) => e instanceof Error && /NotAllowedError|cancel|timed out|not allowed/i.test(e.name + e.message);
