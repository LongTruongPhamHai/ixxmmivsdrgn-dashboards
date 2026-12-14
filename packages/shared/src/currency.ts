// Ngoại tệ: quy đổi sang VND theo tỷ giá hiện tại (open.er-api.com, miễn phí, không cần key).

export const CURRENCIES = [
  { code: "VND", symbol: "₫" },
  { code: "USD", symbol: "$" },
  { code: "EUR", symbol: "€" },
  { code: "JPY", symbol: "¥" },
  { code: "KRW", symbol: "₩" },
  { code: "CNY", symbol: "CN¥" },
  { code: "THB", symbol: "฿" },
  { code: "SGD", symbol: "S$" },
  { code: "GBP", symbol: "£" },
  { code: "AUD", symbol: "A$" },
] as const;
export type Currency = (typeof CURRENCIES)[number]["code"];

const cache = new Map<string, { rate: number; at: number }>();

/** Tỷ giá 1 đơn vị `code` = ? VND. Nhớ 6 giờ. */
export async function rateToVND(code: string): Promise<number> {
  if (code === "VND") return 1;
  const hit = cache.get(code);
  if (hit && Date.now() - hit.at < 6 * 3600_000) return hit.rate;
  const res = await fetch(`https://open.er-api.com/v6/latest/${code}`);
  const json = (await res.json()) as { result?: string; rates?: Record<string, number> };
  const rate = json.rates?.VND;
  if (json.result !== "success" || !rate) throw new Error(`Could not get the ${code} → VND rate`);
  cache.set(code, { rate, at: Date.now() });
  return rate;
}

/** "12.5", "12,5", "1,200.50", "3k" → số. Trả null nếu sai. */
export function parseForeign(text: string): number | null {
  let s = text.trim().toLowerCase().replace(/[^\d.,k]/g, "");
  const k = s.endsWith("k");
  if (k) s = s.slice(0, -1);
  // dấu cuối cùng (. hoặc ,) là thập phân nếu sau nó có 1–2 chữ số; còn lại là ngăn cách nghìn
  const m = /^(.*)[.,](\d{1,2})$/.exec(s);
  const num = m ? Number(`${m[1].replace(/[.,]/g, "")}.${m[2]}`) : Number(s.replace(/[.,]/g, ""));
  const v = k ? num * 1000 : num;
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function formatMoney(amount: number, code: string): string {
  const sym = CURRENCIES.find((c) => c.code === code)?.symbol ?? code;
  const n = new Intl.NumberFormat("en-US", { maximumFractionDigits: code === "JPY" || code === "KRW" ? 0 : 2 }).format(amount);
  return `${sym}${n}`;
}
