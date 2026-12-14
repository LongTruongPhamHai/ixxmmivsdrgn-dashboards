import type { SupabaseClient } from "@supabase/supabase-js";

/** Một phiên đăng nhập (một thiết bị / trình duyệt). */
export interface SignInSession {
  id: string;
  created_at: string;
  last_active: string;
  user_agent: string | null;
  ip: string | null;
}

export async function getSessions(sb: SupabaseClient): Promise<SignInSession[]> {
  const { data, error } = await sb.rpc("my_sessions");
  if (error) throw new Error(error.message);
  return data as SignInSession[];
}

/** Đăng xuất một phiên. Thiết bị đó bị đăng xuất khi token hiện tại hết hạn (tối đa ~1 giờ). */
export async function revokeSession(sb: SupabaseClient, id: string): Promise<void> {
  const { error } = await sb.rpc("revoke_my_session", { p_id: id });
  if (error) throw new Error(error.message);
}

/** Id phiên của thiết bị đang dùng (claim session_id trong access token). */
export async function currentSessionId(sb: SupabaseClient): Promise<string | null> {
  const token = (await sb.auth.getSession()).data.session?.access_token;
  if (!token) return null;
  try {
    const b64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = typeof atob === "function" ? atob(b64.padEnd(Math.ceil(b64.length / 4) * 4, "=")) : "";
    return (JSON.parse(json) as { session_id?: string }).session_id ?? null;
  } catch {
    return null;
  }
}

/** "Mozilla/5.0 (Windows NT 10.0…) Chrome/…" → { icon, label: "Chrome · Windows" }. */
export function describeDevice(ua: string | null): { icon: string; label: string } {
  if (!ua) return { icon: "❔", label: "Unknown device" };
  if (/okhttp|Dalvik|ReactNative|Expo/i.test(ua) && !/Mozilla/i.test(ua)) return { icon: "📱", label: "Android app" };
  const os = /Windows/i.test(ua)
    ? "Windows"
    : /Android/i.test(ua)
      ? "Android"
      : /iPhone|iPad/i.test(ua)
        ? "iOS"
        : /Mac OS X|Macintosh/i.test(ua)
          ? "macOS"
          : /Linux/i.test(ua)
            ? "Linux"
            : "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : /curl/i.test(ua)
              ? "curl"
              : "Browser";
  const mobile = /Android|iPhone|iPad|Mobile/i.test(ua);
  return { icon: mobile ? "📱" : "💻", label: [browser, os].filter(Boolean).join(" · ") };
}

/** "5 minutes ago", "3 days ago"… */
export function timeAgo(iso: string): string {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const units: [number, string][] = [
    [60, "minute"],
    [3600, "hour"],
    [86400, "day"],
    [2592000, "month"],
  ];
  let out = "";
  for (const [sec, name] of units) {
    const n = Math.floor(s / sec);
    if (n >= 1) out = `${n} ${name}${n > 1 ? "s" : ""} ago`;
  }
  return out;
}
