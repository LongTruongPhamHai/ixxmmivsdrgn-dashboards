import type { SupabaseClient } from "@supabase/supabase-js";
import { todayVN } from "./date";
import { getMoneySummary, monthRange } from "./money";
import { getInvestments, portfolio } from "./invest";
import { getNetSavings } from "./goals";

export interface Overview {
  month: { income: number; expense: number; balance: number; budget: number | null };
  /** Tiền mặt tích luỹ: mọi khoản thu − mọi khoản chi đã ghi. */
  cash: number;
  invest: { value: number; cost: number; pnl: number; pct: number; count: number };
  /** Tổng tài sản = tiền mặt + giá trị đầu tư hiện tại. */
  total: number;
}

/** Tổng hợp thu chi tháng này + tiền tích luỹ + danh mục đầu tư, cho dải tổng hợp trên trang Today. */
export async function getOverview(sb: SupabaseClient): Promise<Overview> {
  const { from, to } = monthRange(todayVN().slice(0, 7));
  const [m, cash, inv] = await Promise.all([getMoneySummary(sb, from, to), getNetSavings(sb), getInvestments(sb)]);
  const p = portfolio(inv);
  return {
    month: { income: m.income, expense: m.expense, balance: m.balance, budget: m.totalBudget },
    cash,
    invest: { value: p.value, cost: p.cost, pnl: p.pnl, pct: p.pct, count: inv.filter((i) => !i.closed).length },
    total: cash + p.value,
  };
}

/** 12.345.678 -> "12.3M"; dùng cho ô nhỏ (đơn vị tiếng Anh: K, M, B). */
export function shortVND(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  const f = (v: number, d: number) => v.toLocaleString("en-US", { maximumFractionDigits: d });
  if (a >= 1e9) return `${sign}${f(a / 1e9, 2)}B`;
  if (a >= 1e6) return `${sign}${f(a / 1e6, 1)}M`;
  if (a >= 1e3) return `${sign}${Math.round(a / 1e3)}K`;
  return `${sign}${Math.round(a)} ₫`;
}
