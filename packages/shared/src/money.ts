import type { SupabaseClient } from "@supabase/supabase-js";
import { formatShortDate, todayVN, type DateString } from "./date";

// Thu chi cá nhân, chỉ VND (số nguyên đồng).

export type MoneyKind = "expense" | "income";

export interface MoneyCategory {
  id: string;
  kind: MoneyKind;
  name: string;
  icon: string;
  /** Thu nhập: ngày thường nhận trong tháng (1–31), để nhắc kê khai. */
  pay_day?: number | null;
  /** Ngày cuối của khoảng nhận (vd 10–15); null = đúng ngày pay_day. */
  pay_day_to?: number | null;
  sort_order: number;
  deleted_at: string | null;
}

/** Loại khoản: cố định hằng tháng (lương, tiền nhà…), hằng ngày, đột xuất. */
export type TxType = "fixed" | "daily" | "unexpected";
export const TX_TYPES: { id: TxType; label: string; hint: string }[] = [
  { id: "fixed", label: "Fixed", hint: "Every month: salary, rent, bills" },
  { id: "daily", label: "Daily", hint: "Food, transport, small things" },
  { id: "unexpected", label: "Unexpected", hint: "One-off, not planned" },
];

export interface Transaction {
  id: string;
  kind: MoneyKind;
  type?: TxType;
  /** Khoản cho cả khoảng ngày: spent_on → spent_to (cùng tính vào tháng của spent_on). */
  spent_to?: DateString | null;
  amount: number;
  category_id: string | null;
  spent_on: DateString;
  note: string;
  /** Tiền gốc khi ghi bằng ngoại tệ (amount luôn là VND đã quy đổi). */
  currency?: string;
  foreign_amount?: number | null;
  rate?: number | null;
  created_at: string;
}

export interface Budget {
  id: string;
  /** null = ngân sách tổng chi của cả tháng. */
  category_id: string | null;
  amount: number;
}

export type TransactionInput = Pick<Transaction, "kind" | "amount" | "category_id" | "spent_on" | "note"> &
  Partial<Pick<Transaction, "currency" | "foreign_amount" | "rate" | "type" | "spent_to">>;

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

const vnd = new Intl.NumberFormat("vi-VN");
/** 120000 -> "120.000 ₫" */
export function formatVND(n: number): string {
  return `${vnd.format(Math.round(n))} ₫`;
}

/** "120k", "1.5tr", "120.000" -> 120000. Trả null nếu không hợp lệ. */
export function parseVND(text: string): number | null {
  const s = text.trim().toLowerCase().replace(/\s|₫|đ|vnd/g, "");
  const m = s.match(/^([\d.,]+)(k|tr|m)?$/);
  if (!m) return null;
  const unit = m[2] === "k" ? 1_000 : m[2] ? 1_000_000 : 1;
  // Có đơn vị: dấu , hoặc . là thập phân. Không có: là dấu ngăn cách hàng nghìn.
  const num = unit === 1 ? Number(m[1].replace(/[.,]/g, "")) : Number(m[1].replace(",", "."));
  const v = Math.round(num * unit);
  return Number.isFinite(v) && v > 0 ? v : null;
}

/** "2026-12" -> ngày đầu và cuối tháng. */
export function monthRange(month: string): { from: DateString; to: DateString } {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: `${month}-01`, to: `${month}-${String(last).padStart(2, "0")}` };
}

/** Cộng/trừ tháng: shiftMonth("2026-12", 1) = "2027-01". */
export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthLabel(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(y, m - 1, 1));
}

// ---- API ----

/** Danh mục (cả đã xoá, để giao dịch cũ vẫn hiện tên). Lần đầu tự tạo danh mục mặc định. */
export async function getMoneyCategories(sb: SupabaseClient): Promise<MoneyCategory[]> {
  unwrap(await sb.rpc("ensure_money_categories"));
  return unwrap(await sb.from("money_categories").select("*").order("sort_order").order("created_at"));
}

export async function saveMoneyCategory(
  sb: SupabaseClient,
  c: Partial<Pick<MoneyCategory, "kind" | "name" | "icon" | "pay_day" | "pay_day_to">> & { sort_order?: number },
  id?: string,
): Promise<MoneyCategory> {
  const q = id ? sb.from("money_categories").update(c).eq("id", id) : sb.from("money_categories").insert(c);
  return unwrap(await q.select().single());
}

export async function deleteMoneyCategory(sb: SupabaseClient, id: string): Promise<void> {
  unwrap(await sb.from("money_categories").update({ deleted_at: new Date().toISOString() }).eq("id", id));
  unwrap(await sb.from("budgets").delete().eq("category_id", id));
}

export async function getTransactions(sb: SupabaseClient, from: DateString, to: DateString): Promise<Transaction[]> {
  return unwrap(
    await sb
      .from("transactions")
      .select("*")
      .is("deleted_at", null)
      .gte("spent_on", from)
      .lte("spent_on", to)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false }),
  );
}

export async function saveTransaction(sb: SupabaseClient, t: TransactionInput, id?: string): Promise<Transaction> {
  const q = id ? sb.from("transactions").update(t).eq("id", id) : sb.from("transactions").insert(t);
  return unwrap(await q.select().single());
}

export async function deleteTransaction(sb: SupabaseClient, id: string): Promise<void> {
  unwrap(await sb.from("transactions").update({ deleted_at: new Date().toISOString() }).eq("id", id));
}

export async function getBudgets(sb: SupabaseClient): Promise<Budget[]> {
  return unwrap(await sb.from("budgets").select("id, category_id, amount"));
}

/** Đặt ngân sách tháng; amount 0/null = bỏ ngân sách đó. */
export async function setBudget(sb: SupabaseClient, categoryId: string | null, amount: number | null): Promise<void> {
  const del = sb.from("budgets").delete();
  unwrap(await (categoryId ? del.eq("category_id", categoryId) : del.is("category_id", null)));
  if (amount && amount > 0) unwrap(await sb.from("budgets").insert({ category_id: categoryId, amount }));
}

// ---- Tổng hợp ----

export interface CategoryTotal {
  category: MoneyCategory | null;
  total: number;
  budget: number | null;
}

export interface MoneyStats {
  income: number;
  expense: number;
  balance: number;
  totalBudget: number | null;
  /** Chi theo danh mục, nhiều nhất trước (gồm cả danh mục có ngân sách mà chưa chi). */
  byCategory: CategoryTotal[];
  incomeByCategory: CategoryTotal[];
}

export function moneyStats(txs: Transaction[], categories: MoneyCategory[], budgets: Budget[] = []): MoneyStats {
  const cat = new Map(categories.map((c) => [c.id, c]));
  const sum = (kind: MoneyKind) => {
    const m = new Map<string | null, number>();
    for (const t of txs) if (t.kind === kind) m.set(t.category_id, (m.get(t.category_id) ?? 0) + t.amount);
    if (kind === "expense") for (const b of budgets) if (b.category_id && !m.has(b.category_id)) m.set(b.category_id, 0);
    return [...m]
      .map(([id, total]) => ({
        category: id ? (cat.get(id) ?? null) : null,
        total,
        budget: id ? (budgets.find((b) => b.category_id === id)?.amount ?? null) : null,
      }))
      .sort((a, b) => b.total - a.total);
  };
  const byCategory = sum("expense");
  const incomeByCategory = sum("income");
  const income = incomeByCategory.reduce((s, x) => s + x.total, 0);
  const expense = byCategory.reduce((s, x) => s + x.total, 0);
  return {
    income,
    expense,
    balance: income - expense,
    totalBudget: budgets.find((b) => b.category_id === null)?.amount ?? null,
    byCategory,
    incomeByCategory,
  };
}

/** Tổng thu chi một khoảng ngày (cho trang Summary). */
export async function getMoneySummary(sb: SupabaseClient, from: DateString, to: DateString): Promise<MoneyStats> {
  const [txs, cats] = await Promise.all([getTransactions(sb, from, to), getMoneyCategories(sb)]);
  return moneyStats(txs, cats);
}

/**
 * Khoản thu nhập đã tới ngày nhận trong tháng này mà chưa ghi giao dịch nào: dùng để nhắc kê khai.
 * Ngày nhận lớn hơn số ngày của tháng thì tính là ngày cuối tháng.
 */
export async function getDueIncome(sb: SupabaseClient): Promise<(MoneyCategory & { pay_day: number })[]> {
  const today = todayVN();
  const { from, to } = monthRange(today.slice(0, 7));
  const lastDay = Number(to.slice(8, 10));
  const day = Number(today.slice(8, 10));
  const cats = unwrap(
    await sb.from("money_categories").select("*").eq("kind", "income").is("deleted_at", null).not("pay_day", "is", null),
  ) as (MoneyCategory & { pay_day: number })[];
  const due = cats.filter((c) => day >= Math.min(c.pay_day, lastDay));
  if (!due.length) return [];
  const got = unwrap(
    await sb.from("transactions").select("category_id").is("deleted_at", null).eq("kind", "income").gte("spent_on", from).lte("spent_on", to),
  ) as { category_id: string | null }[];
  const seen = new Set(got.map((t) => t.category_id));
  return due.filter((c) => !seen.has(c.id));
}

/** Tổng thu, chi theo từng loại (cố định / hằng ngày / đột xuất) trong danh sách. */
export function typeStats(txs: Transaction[]) {
  const rows = TX_TYPES.map((t) => {
    const list = txs.filter((x) => (x.type ?? "daily") === t.id);
    const sum = (k: MoneyKind) => list.filter((x) => x.kind === k).reduce((s, x) => s + x.amount, 0);
    return { ...t, income: sum("income"), expense: sum("expense"), count: list.length };
  });
  const income = rows.reduce((s, r) => s + r.income, 0);
  const expense = rows.reduce((s, r) => s + r.expense, 0);
  return { rows, income, expense, balance: income - expense };
}

const fixedKey = (t: Pick<Transaction, "kind" | "category_id" | "note">) => `${t.kind}|${t.category_id ?? ""}|${t.note.trim().toLowerCase()}`;

/** Bỏ qua một gợi ý khoản cố định trong tháng `month` (yyyy-mm), vd lương tháng trước không cần ghi lại. */
export async function skipFixedSuggestion(sb: SupabaseClient, month: string, t: Pick<Transaction, "kind" | "category_id" | "note">) {
  const { error } = await sb.from("fixed_skips").upsert({ month, key: fixedKey(t) });
  if (error) throw error;
}

/**
 * Gợi ý khoản cố định: các khoản Fixed của tháng trước mà tháng này chưa ghi
 * (so theo thu/chi + danh mục + ghi chú).
 */
export async function getFixedSuggestions(sb: SupabaseClient, month: string): Promise<Transaction[]> {
  const prev = monthRange(shiftMonth(month, -1));
  const cur = monthRange(month);
  const [last, now, skips] = await Promise.all([
    sb.from("transactions").select("*").is("deleted_at", null).eq("type", "fixed").gte("spent_on", prev.from).lte("spent_on", prev.to).order("spent_on"),
    sb.from("transactions").select("*").is("deleted_at", null).eq("type", "fixed").gte("spent_on", cur.from).lte("spent_on", cur.to),
    sb.from("fixed_skips").select("key").eq("month", month),
  ]);
  const key = fixedKey;
  // Bảng fixed_skips chưa có (chưa chạy migration) thì coi như không bỏ qua gì.
  const skipped = skips.error ? [] : (skips.data as { key: string }[]).map((r) => r.key);
  const have = new Set([...(unwrap(now) as Transaction[]).map(key), ...skipped]);
  const seen = new Set<string>();
  return (unwrap(last) as Transaction[]).filter((t) => {
    const k = key(t);
    if (have.has(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Dòng log cho một khoản thu/chi, vd "💸 Spent 45.000 ₫ · 🍜 Food & drink · phở". */
export function txLogText(t: TransactionInput, cat?: Pick<MoneyCategory, "icon" | "name"> | null): string {
  const money =
    t.currency && t.currency !== "VND" && t.foreign_amount
      ? `${formatVND(t.amount)} (${t.foreign_amount} ${t.currency})`
      : formatVND(t.amount);
  const head = t.kind === "income" ? `💰 Received ${money}` : `💸 Spent ${money}`;
  const tag = t.type === "fixed" ? " [fixed]" : t.type === "unexpected" ? " [unexpected]" : "";
  const range = t.spent_to && t.spent_to !== t.spent_on ? `${formatShortDate(t.spent_on)} → ${formatShortDate(t.spent_to)}` : "";
  return [head + tag, range, cat ? `${cat.icon} ${cat.name}` : "", t.note.trim()].filter(Boolean).join(" · ");
}

/** Ghi khoản thu/chi vào log của ngày đó (hôm nay: giờ hiện tại; ngày khác: 12:00). */
export async function addTxToLog(sb: SupabaseClient, t: TransactionInput, cat?: Pick<MoneyCategory, "icon" | "name"> | null) {
  const at = t.spent_on === todayVN() ? new Date() : new Date(`${t.spent_on}T12:00:00+07:00`);
  const { error } = await sb.rpc("add_entry", { p_text: txLogText(t, cat), p_logged_at: at.toISOString() });
  if (error) throw new Error(error.message);
}

/** "15" → {15, null}; "10-15" / "10–15" / "10 đến 15" → {10, 15}; rỗng → {null, null}; sai → undefined. */
export function parsePayday(text: string): { pay_day: number | null; pay_day_to: number | null } | undefined {
  const t = text.trim();
  if (!t) return { pay_day: null, pay_day_to: null };
  const m = /^(\d{1,2})(?:\s*(?:-|–|~|to|đến)\s*(\d{1,2}))?$/i.exec(t);
  if (!m) return undefined;
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : null;
  if (a < 1 || a > 31 || (b !== null && (b < 1 || b > 31 || b < a))) return undefined;
  return { pay_day: a, pay_day_to: b === a ? null : b };
}

/** {10, 15} → "10–15"; {15, null} → "15". */
export const paydayLabel = (c: Pick<MoneyCategory, "pay_day" | "pay_day_to">) =>
  c.pay_day ? (c.pay_day_to ? `${c.pay_day}–${c.pay_day_to}` : String(c.pay_day)) : "";

/**
 * Hiển thị dấu chấm ngăn cách hàng nghìn trong lúc gõ: "1000000" → "1.000.000".
 * Chỉ áp dụng khi chỉ có chữ số (và dấu chấm); gõ kiểu "45k", "1,5tr" thì giữ nguyên.
 */
export function groupDigits(text: string): string {
  if (!/^[\d.]*$/.test(text)) return text;
  const digits = text.replace(/\./g, "").replace(/^0+(?=\d)/, "");
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
