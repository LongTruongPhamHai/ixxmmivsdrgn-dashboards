import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, daysBetween, todayVN, type DateString } from "./date";

export type InvestKind = "stock" | "fund" | "savings" | "gold" | "crypto" | "other";

export interface Investment {
  id: string;
  kind: InvestKind;
  name: string;
  quantity: number | null;
  unit: string;
  /** Tổng vốn đã bỏ vào (VND). */
  cost: number;
  /** Giá hiện tại của 1 đơn vị (VND), cập nhật tay. */
  price: number | null;
  price_at: string | null;
  /** Tiết kiệm: lãi suất %/năm, ngày gửi, kỳ hạn (tháng). */
  rate: number | null;
  start_date: DateString | null;
  term_months: number | null;
  notes: string;
  closed: boolean;
  created_at: string;
}

export type InvestmentInput = Partial<Omit<Investment, "id" | "created_at">>;

export const INVEST_KINDS: { id: InvestKind; label: string; icon: string; unit: string; color: string }[] = [
  { id: "stock", label: "Stocks", icon: "📈", unit: "shares", color: "#3b82f6" },
  { id: "fund", label: "Funds", icon: "🧺", unit: "units", color: "#8b5cf6" },
  { id: "savings", label: "Savings", icon: "🏦", unit: "", color: "#10b981" },
  { id: "gold", label: "Gold", icon: "🪙", unit: "chỉ", color: "#f59e0b" },
  { id: "crypto", label: "Crypto", icon: "₿", unit: "coin", color: "#f97316" },
  { id: "other", label: "Other", icon: "•", unit: "", color: "#64748b" },
];
export const investKind = (k: string) => INVEST_KINDS.find((x) => x.id === k) ?? INVEST_KINDS[INVEST_KINDS.length - 1];

export async function getInvestments(sb: SupabaseClient): Promise<Investment[]> {
  const { data, error } = await sb.from("investments").select("*").is("deleted_at", null).order("created_at");
  if (error) throw error;
  return (data ?? []).map((r) => ({
    ...r,
    quantity: r.quantity == null ? null : Number(r.quantity),
    cost: Number(r.cost),
    price: r.price == null ? null : Number(r.price),
    rate: r.rate == null ? null : Number(r.rate),
  })) as Investment[];
}

export async function saveInvestment(sb: SupabaseClient, input: InvestmentInput, id?: string) {
  const q = id ? sb.from("investments").update(input).eq("id", id) : sb.from("investments").insert(input);
  const { error } = await q;
  if (error) throw error;
}

export async function deleteInvestment(sb: SupabaseClient, id: string) {
  const { error } = await sb.from("investments").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

/** Ngày đáo hạn của khoản tiết kiệm. */
export function maturityDate(i: Pick<Investment, "start_date" | "term_months">): DateString | null {
  if (!i.start_date || !i.term_months) return null;
  const [y, m, d] = i.start_date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + i.term_months, 1));
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate();
  return addDays(`${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-01`, Math.min(d, last) - 1);
}

/** Giá trị hiện tại, lãi/lỗ và thông tin phụ của một khoản. */
export function investValue(i: Investment, today: DateString = todayVN()) {
  let value = i.cost;
  let interestAtMaturity: number | null = null;
  const maturity = i.kind === "savings" ? maturityDate(i) : null;
  if (i.kind === "savings") {
    if (i.rate && i.start_date) {
      // Lãi đơn theo ngày, tính tới hôm nay (tối đa tới ngày đáo hạn).
      const end = maturity && maturity < today ? maturity : today;
      const days = Math.max(0, daysBetween(i.start_date, end));
      value = i.cost * (1 + (i.rate / 100) * (days / 365));
      if (maturity) interestAtMaturity = i.cost * (i.rate / 100) * (daysBetween(i.start_date, maturity) / 365);
    }
  } else if (i.quantity != null && i.price != null) {
    value = i.quantity * i.price;
  }
  value = Math.round(value);
  const pnl = value - i.cost;
  return {
    value,
    pnl,
    pct: i.cost ? (pnl / i.cost) * 100 : 0,
    avgCost: i.quantity ? i.cost / i.quantity : null,
    maturity,
    daysLeft: maturity ? daysBetween(today, maturity) : null,
    interestAtMaturity: interestAtMaturity == null ? null : Math.round(interestAtMaturity),
  };
}

/** Tổng danh mục (bỏ khoản đã đóng) và phân bổ theo loại. */
export function portfolio(list: Investment[]) {
  const open = list.filter((i) => !i.closed);
  const rows = open.map((i) => ({ i, ...investValue(i) }));
  const cost = rows.reduce((s, r) => s + r.i.cost, 0);
  const value = rows.reduce((s, r) => s + r.value, 0);
  const byKind = INVEST_KINDS.map((k) => {
    const rs = rows.filter((r) => r.i.kind === k.id);
    const v = rs.reduce((s, r) => s + r.value, 0);
    return { ...k, value: v, cost: rs.reduce((s, r) => s + r.i.cost, 0), share: value ? v / value : 0, count: rs.length };
  }).filter((k) => k.count);
  return { cost, value, pnl: value - cost, pct: cost ? ((value - cost) / cost) * 100 : 0, byKind };
}

/** Tháng hiện tại "YYYY-MM" (giờ VN). */
export const investMonth = () => todayVN().slice(0, 7);

/**
 * Cần xem lại lãi/lỗ tháng này không: còn khoản đang mở, chưa bấm "Reviewed" tháng này,
 * và còn khoản có giá (không phải tiết kiệm) chưa cập nhật giá từ đầu tháng.
 */
export function investReviewDue(list: Investment[], reviewedMonth: string | null): Investment[] {
  const month = investMonth();
  if (reviewedMonth === month) return [];
  return list.filter((i) => !i.closed && i.kind !== "savings" && i.quantity != null && (!i.price_at || i.price_at.slice(0, 7) < month));
}

export interface PricePoint {
  id: string;
  price: number;
  at: string;
}

/** Lịch sử giá của một khoản, cũ trước. */
export async function getPriceHistory(sb: SupabaseClient, investmentId: string): Promise<PricePoint[]> {
  const { data, error } = await sb.from("investment_prices").select("id, price, at").eq("investment_id", investmentId).order("at");
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, price: Number(r.price), at: r.at }));
}

export async function deletePricePoint(sb: SupabaseClient, id: string) {
  const { error } = await sb.from("investment_prices").delete().eq("id", id);
  if (error) throw error;
}
