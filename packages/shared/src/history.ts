import type { SupabaseClient } from "@supabase/supabase-js";

/** Một thao tác (nhóm thay đổi trong cùng một lần lưu), mới nhất trước. */
export interface HistoryAction {
  grp: number;
  at: string;
  undone: boolean;
  /** Còn hoàn tác / làm lại được (trong 24 giờ). */
  canUndo: boolean;
  label: string;
  count: number;
}

interface Row {
  grp: number;
  table_name: string;
  op: "INSERT" | "UPDATE" | "DELETE";
  old: Record<string, unknown> | null;
  new: Record<string, unknown> | null;
  at: string;
  undone: boolean;
}

const NOUN: Record<string, string> = {
  tasks: "task",
  log_entries: "log line",
  daily_logs: "review",
  transactions: "transaction",
  money_categories: "category",
  budgets: "budget",
  goals: "goal",
  investments: "investment",
  period_notes: "note",
  recurring_tasks: "daily task",
};

const WINDOW_MS = 24 * 3600_000;

function rowName(r: Row): string {
  const d = (r.new ?? r.old ?? {}) as Record<string, unknown>;
  const s = (d.title ?? d.name ?? d.note ?? d.content ?? d.date ?? "") as string;
  const amount = typeof d.amount === "number" ? ` ${d.amount.toLocaleString("vi-VN")} ₫` : "";
  const t = String(s).replace(/\s+/g, " ").trim();
  return (t.length > 50 ? t.slice(0, 50) + "…" : t) + amount;
}

function verb(r: Row): string {
  if (r.op === "INSERT") return "Added";
  if (r.op === "DELETE") return "Deleted for good";
  const o = r.old ?? {};
  const n = r.new ?? {};
  if (!o.deleted_at && n.deleted_at) return "Deleted";
  if (o.deleted_at && !n.deleted_at) return "Restored";
  if (r.table_name === "tasks" && o.status !== n.status) return n.status === "done" ? "Done" : n.status === "dropped" ? "Dropped" : "Reopened";
  return "Edited";
}

function describe(rows: Row[]): string {
  const main = rows.find((r) => NOUN[r.table_name]) ?? rows[0];
  const noun = NOUN[main.table_name] ?? main.table_name;
  const same = rows.filter((r) => r.table_name === main.table_name);
  if (same.length > 1) return `${verb(main)} ${same.length} ${noun}s`;
  const name = rowName(main);
  return `${verb(main)} ${noun}${name ? `: ${name}` : ""}`;
}

/** Thao tác trong 7 ngày qua (100 nhóm mới nhất). */
export async function getHistory(sb: SupabaseClient): Promise<HistoryAction[]> {
  const { data, error } = await sb
    .from("history")
    .select("grp, table_name, op, old, new, at, undone")
    .order("id", { ascending: false })
    .limit(400);
  if (error) throw error;
  const groups = new Map<number, Row[]>();
  for (const r of (data ?? []) as Row[]) (groups.get(r.grp) ?? groups.set(r.grp, []).get(r.grp)!).push(r);
  const now = Date.now();
  return [...groups.values()].slice(0, 100).map((rows) => ({
    grp: rows[0].grp,
    at: rows[0].at,
    undone: rows.every((r) => r.undone),
    canUndo: now - new Date(rows[rows.length - 1].at).getTime() < WINDOW_MS,
    label: describe(rows),
    count: rows.length,
  }));
}

/** Hoàn tác (redo = false) hoặc làm lại (redo = true). */
export async function undoAction(sb: SupabaseClient, grp: number, redo = false): Promise<void> {
  const { error } = await sb.rpc("history_undo", { p_grp: grp, p_redo: redo });
  if (error) throw error;
}

