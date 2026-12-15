import type { SupabaseClient } from "@supabase/supabase-js";

/** Thùng rác: mục đã xoá mềm, khôi phục hoặc xoá hẳn. */
export const TRASH_TABLES = [
  { table: "transactions", label: "Transaction", icon: "💸", title: (r: Record<string, unknown>) => `${r.note || "(no note)"} · ${Number(r.amount).toLocaleString("vi-VN")} ₫ · ${r.spent_on}` },
  { table: "goals", label: "Goal", icon: "🎯", title: (r: Record<string, unknown>) => String(r.title) },
  { table: "investments", label: "Investment", icon: "📈", title: (r: Record<string, unknown>) => String(r.name) },
  { table: "period_notes", label: "Summary", icon: "🗒️", title: (r: Record<string, unknown>) => String(r.title) },
  { table: "tasks", label: "Task", icon: "☑️", title: (r: Record<string, unknown>) => `${r.title} · ${r.planned_for}` },
] as const;

export type TrashTable = (typeof TRASH_TABLES)[number]["table"];
export interface TrashItem {
  table: TrashTable;
  id: string;
  label: string;
  icon: string;
  title: string;
  deleted_at: string;
}

/** Mục đã xoá trong 30 ngày gần nhất, mới xoá trước. */
export async function getTrash(sb: SupabaseClient): Promise<TrashItem[]> {
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const parts = await Promise.all(
    TRASH_TABLES.map(async (t) => {
      const { data, error } = await sb.from(t.table).select("*").not("deleted_at", "is", null).gte("deleted_at", since).order("deleted_at", { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []).map((r) => ({ table: t.table, id: r.id as string, label: t.label, icon: t.icon, title: t.title(r), deleted_at: r.deleted_at as string }));
    }),
  );
  return parts.flat().sort((a, b) => b.deleted_at.localeCompare(a.deleted_at));
}

export async function restoreItem(sb: SupabaseClient, it: Pick<TrashItem, "table" | "id">) {
  const { error } = await sb.from(it.table).update({ deleted_at: null }).eq("id", it.id);
  if (error) throw error;
}

/** Xoá hẳn (không khôi phục được). */
export async function purgeItem(sb: SupabaseClient, it: Pick<TrashItem, "table" | "id">) {
  const { error } = await sb.from(it.table).delete().eq("id", it.id);
  if (error) throw error;
}
