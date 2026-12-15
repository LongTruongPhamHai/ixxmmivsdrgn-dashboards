import type { SupabaseClient } from "@supabase/supabase-js";

/** Lỗi dễ hiểu cho người dùng + chi tiết gốc (để xem khi cần). */
export interface FriendlyError {
  message: string;
  detail: string;
  /** Lỗi tạm thời (mạng, server bận): nên thử lại. */
  transient: boolean;
}

const RULES: [RegExp, string, boolean][] = [
  [/failed to fetch|network ?error|network request failed|load failed|fetch failed|ERR_INTERNET|offline/i, "No connection. Check your internet and try again.", true],
  [/timeout|timed out|aborted/i, "The server took too long to answer. Try again.", true],
  [/\b(502|503|504)\b|bad gateway|service unavailable|gateway/i, "The server is busy right now. Try again in a moment.", true],
  [/\b429\b|too many requests|rate limit/i, "Too many requests. Wait a moment and try again.", true],
  [/jwt expired|invalid jwt|refresh token|not authenticated|auth session missing|\b401\b/i, "Your sign-in has expired. Please sign in again.", false],
  [/row-level security|permission denied|\b403\b/i, "You don't have permission to change this.", false],
  [/duplicate key|already exists|unique constraint/i, "This already exists.", false],
  [/violates foreign key/i, "This is linked to something that no longer exists.", false],
  [/violates check constraint|invalid input/i, "Some values are not valid. Check the form and try again.", false],
  [/older than 24 hours/i, "This change is older than 24 hours and can no longer be undone.", false],
  [/is not a function|undefined is not|cannot read propert/i, "Something went wrong in the app. Reload the page and try again.", false],
];

export function errorText(e: unknown): string {
  if (!e) return "Unknown error";
  if (typeof e === "string") return e;
  const o = e as { message?: string; details?: string; hint?: string; code?: string };
  return [o.message, o.details, o.hint, o.code && `code ${o.code}`].filter(Boolean).join(" · ") || String(e);
}

export function friendlyError(e: unknown): FriendlyError {
  const detail = errorText(e);
  for (const [re, message, transient] of RULES) if (re.test(detail)) return { message, detail, transient };
  return { message: detail.length > 140 ? "Something went wrong. Try again." : detail, detail, transient: false };
}

/** Câu ngắn để hiện ngay trên giao diện. */
export const errorMessage = (e: unknown) => friendlyError(e).message;

// ─── Thử lại tự động ───────────────────────────────────────
// Đọc (GET/HEAD): thử lại khi mất mạng / 5xx / 429. Ghi: chỉ thử lại khi chắc chắn server chưa xử lý
// (429, 503), để không tạo trùng dữ liệu.
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function retryFetch(base: typeof fetch = fetch, tries = 3): typeof fetch {
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const read = method === "GET" || method === "HEAD";
    for (let i = 0; ; i++) {
      const last = i >= tries - 1;
      try {
        const res = await base(input, init);
        const retry = read ? res.status >= 500 || res.status === 429 : res.status === 429 || res.status === 503;
        if (!retry || last) return res;
      } catch (e) {
        if (!read || last || (e as Error)?.name === "AbortError") throw e;
      }
      await sleep(400 * 2 ** i);
    }
  };
}

// ─── Ghi nhật ký lỗi ───────────────────────────────────────
let logClient: SupabaseClient | null = null;
let platform = "";
let lastKey = "";

/** Gọi một lần khi khởi động app. */
export function setupErrorLog(sb: SupabaseClient, p: string) {
  logClient = sb;
  platform = p;
}

/** Ghi lỗi lên server (không bao giờ ném lỗi; bỏ lỗi trùng liên tiếp). */
export function logError(e: unknown, context?: string, url?: string) {
  try {
    const detail = errorText(e);
    const key = detail + context;
    if (!logClient || key === lastKey) return;
    lastKey = key;
    const stack = (e as Error)?.stack?.slice(0, 2000);
    void logClient
      .from("error_logs")
      .insert({ platform, message: friendlyError(e).message, detail: stack ? `${detail}\n${stack}` : detail, context: context ?? null, url: url ?? null })
      .then(() => {}, () => {});
  } catch {
    /* bỏ qua */
  }
}

export interface ErrorLog {
  id: number;
  at: string;
  platform: string;
  message: string;
  detail: string | null;
  context: string | null;
  url: string | null;
}

export async function getErrorLogs(sb: SupabaseClient): Promise<ErrorLog[]> {
  const { data, error } = await sb.from("error_logs").select("*").order("at", { ascending: false }).limit(50);
  if (error) throw error;
  return data as ErrorLog[];
}

export async function clearErrorLogs(sb: SupabaseClient) {
  const { error } = await sb.from("error_logs").delete().gte("id", 0);
  if (error) throw error;
}
