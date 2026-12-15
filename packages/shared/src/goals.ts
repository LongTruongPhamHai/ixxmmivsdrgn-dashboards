import type { SupabaseClient } from "@supabase/supabase-js";
import type { DateString } from "./date";

export type GoalStatus = "active" | "done" | "dropped";
export type GoalMetric = "salary" | "savings";

export const GOAL_METRICS: { id: GoalMetric; label: string; hint: string }[] = [
  { id: "salary", label: "Salary", hint: "Type your current monthly salary; update it when you get a raise." },
  { id: "savings", label: "Savings from Expenses", hint: "Counts automatically: all income − all expenses logged in Expenses, plus a starting balance." },
];

export interface Goal {
  id: string;
  category: string;
  title: string;
  notes: string;
  target_date: DateString | null;
  /** Ước tính đạt được trong bao nhiêu năm: 3 hoặc 3–5. */
  years_from: number | null;
  years_to: number | null;
  progress: number;
  /** Có hiện thanh tiến độ không (tuỳ chọn). */
  track_progress: boolean;
  status: GoalStatus;
  /** Mục tiêu đo bằng tiền (nhóm Finance): "salary" = tự nhập mức hiện tại, "savings" = tính từ thu - chi. */
  metric?: GoalMetric | null;
  target_amount?: number | null;
  /** Lương hiện tại (chỉ dùng cho "salary"). */
  current_amount?: number | null;
  /** Số dư có sẵn trước khi ghi chép trong app (cộng thêm cho "savings"). */
  start_amount?: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** Nhóm mục tiêu. Có sẵn 7 nhóm; người dùng đổi tên / emoji, thêm nhóm mới, xoá nhóm tự tạo. */
export interface GoalGroup {
  id: string;
  label: string;
  icon: string;
  sort_order: number;
  hint?: string;
}

/** Nhóm mặc định (dùng khi chưa tải được / lần đầu). */
export const GOAL_CATEGORIES: GoalGroup[] = [
  { id: "vision", label: "Overall vision", icon: "🔭", sort_order: 0 },
  { id: "career", label: "Career & Study", icon: "💼", sort_order: 1 },
  { id: "finance", label: "Finance & Assets", icon: "💰", sort_order: 2 },
  { id: "health", label: "Health & Lifestyle", icon: "💪", sort_order: 3 },
  { id: "relationships", label: "Relationships", icon: "❤️", sort_order: 4 },
  { id: "personal", label: "Personal", icon: "🌱", sort_order: 5 },
  { id: "other", label: "Other", icon: "📌", sort_order: 99 },
];
/** Nhóm có xử lý riêng, không xoá được. */
export const LOCKED_GROUPS = ["vision", "finance", "other"];
export const VISION_HINT = "Who you want to be in 3–5 years. A direction, not tracked.";

const withHint = (g: GoalGroup): GoalGroup => (g.id === "vision" ? { ...g, hint: VISION_HINT } : g);

export async function getGoalGroups(sb: SupabaseClient): Promise<GoalGroup[]> {
  const { data, error } = await sb.from("goal_groups").select("id, label, icon, sort_order").order("sort_order");
  if (error) throw error;
  let rows = (data ?? []) as GoalGroup[];
  if (!rows.length) {
    const ins = await sb.from("goal_groups").insert(GOAL_CATEGORIES.map(({ id, label, icon, sort_order }) => ({ id, label, icon, sort_order }))).select("id, label, icon, sort_order");
    rows = ins.error ? GOAL_CATEGORIES : (ins.data as GoalGroup[]);
  }
  // Nhóm vision luôn đứng đầu, other luôn cuối
  return rows.map(withHint).sort((a, b) => (a.id === "vision" ? -1 : b.id === "vision" ? 1 : a.id === "other" ? 1 : b.id === "other" ? -1 : a.sort_order - b.sort_order));
}

export async function saveGoalGroup(sb: SupabaseClient, g: { id?: string; label: string; icon: string; sort_order?: number }) {
  const id = g.id ?? `g-${Date.now().toString(36)}`;
  const { error } = await sb.from("goal_groups").upsert({ id, label: g.label.trim(), icon: g.icon.trim(), ...(g.sort_order != null && { sort_order: g.sort_order }) }, { onConflict: "user_id,id" });
  if (error) throw error;
  return id;
}

/** Xoá nhóm tự tạo; mục tiêu trong nhóm chuyển sang "Other". */
export async function deleteGoalGroup(sb: SupabaseClient, id: string) {
  if (LOCKED_GROUPS.includes(id)) throw new Error("This group can't be deleted");
  const m = await sb.from("goals").update({ category: "other" }).eq("category", id);
  if (m.error) throw m.error;
  const { error } = await sb.from("goal_groups").delete().eq("id", id);
  if (error) throw error;
}

/** Đổi chỗ 2 nhóm (lên / xuống). */
export async function swapGoalGroups(sb: SupabaseClient, a: GoalGroup, b: GoalGroup) {
  await saveGoalGroup(sb, { ...a, sort_order: b.sort_order === a.sort_order ? a.sort_order + 1 : b.sort_order });
  await saveGoalGroup(sb, { ...b, sort_order: a.sort_order });
}

export const goalCategory = (id: string, groups: GoalGroup[] = GOAL_CATEGORIES) =>
  groups.find((c) => c.id === (id === "learning" ? "career" : id)) ?? groups.find((c) => c.id === "other") ?? GOAL_CATEGORIES[GOAL_CATEGORIES.length - 1];

export type GoalInput = Partial<Pick<Goal, "category" | "title" | "notes" | "target_date" | "years_from" | "years_to" | "progress" | "track_progress" | "status" | "metric" | "target_amount" | "current_amount" | "start_amount">>;

export async function getGoals(sb: SupabaseClient): Promise<Goal[]> {
  const { data, error } = await sb.from("goals").select("*").is("deleted_at", null).order("sort_order").order("created_at");
  if (error) throw error;
  return data as Goal[];
}

export async function saveGoal(sb: SupabaseClient, input: GoalInput, id?: string): Promise<Goal> {
  const q = id ? sb.from("goals").update(input).eq("id", id) : sb.from("goals").insert(input);
  const { data, error } = await q.select().single();
  if (error) throw error;
  return data as Goal;
}

export async function deleteGoal(sb: SupabaseClient, id: string) {
  const { error } = await sb.from("goals").update({ deleted_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

/** Nhóm mục tiêu theo category, đang làm trước, rồi xong, rồi bỏ. */
export function groupGoals(goals: Goal[], groups: GoalGroup[] = GOAL_CATEGORIES) {
  const rank: Record<GoalStatus, number> = { active: 0, done: 1, dropped: 2 };
  return groups.map((c) => ({
    ...c,
    goals: goals.filter((g) => goalCategory(g.category, groups).id === c.id).sort((a, b) => rank[a.status] - rank[b.status]),
  })).filter((g) => g.goals.length);
}

/** "3" → {3, null}; "3-5" → {3, 5}; rỗng → {null, null}; sai → undefined. */
export function parseYears(text: string): { years_from: number | null; years_to: number | null } | undefined {
  const t = text.trim().replace(/\s*(years?|yrs?|năm)$/i, "");
  if (!t) return { years_from: null, years_to: null };
  const m = /^(\d{1,2})(?:\s*[-–~]\s*(\d{1,2}))?$/.exec(t);
  if (!m) return undefined;
  const a = Number(m[1]);
  const b = m[2] ? Number(m[2]) : null;
  if (b !== null && b < a) return undefined;
  return { years_from: a, years_to: b === a ? null : b };
}

/** {3, 5} → "3–5"; {3, null} → "3"; không có → "". */
export const yearsLabel = (g: Pick<Goal, "years_from" | "years_to">) =>
  g.years_from == null ? "" : g.years_to ? `${g.years_from}–${g.years_to}` : String(g.years_from);

/** Task gắn với mục tiêu (bản mới nhất của mỗi chuỗi dời ngày). */
export interface GoalTask {
  id: string;
  goal_id: string | null;
  title: string;
  status: "todo" | "doing" | "done" | "dropped";
  planned_for: DateString;
  original_date: DateString;
}

const TASK_COLS = "id, goal_id, title, status, planned_for, original_date";

export async function getGoalTasks(sb: SupabaseClient): Promise<GoalTask[]> {
  const { data, error } = await sb
    .from("tasks")
    .select(TASK_COLS)
    .not("goal_id", "is", null)
    .is("deleted_at", null)
    .is("carried_to", null)
    .order("planned_for", { ascending: false });
  if (error) throw error;
  return data as GoalTask[];
}

/** Tìm task để gắn (bản mới nhất mỗi chuỗi, mới trước). */
export async function searchTasksToLink(sb: SupabaseClient, q: string): Promise<GoalTask[]> {
  let query = sb.from("tasks").select(TASK_COLS).is("deleted_at", null).is("carried_to", null).order("planned_for", { ascending: false }).limit(30);
  for (const w of q.trim().split(/\s+/).filter(Boolean).slice(0, 8)) query = query.ilike("title", `%${w.replace(/[%_]/g, "\\$&")}%`);
  const { data, error } = await query;
  if (error) throw error;
  return data as GoalTask[];
}

/** Gắn / bỏ gắn: áp cho cả chuỗi bản dời của task (cùng tiêu đề + ngày gốc). */
export async function linkTask(sb: SupabaseClient, t: Pick<GoalTask, "title" | "original_date">, goalId: string | null) {
  const { error } = await sb.from("tasks").update({ goal_id: goalId }).eq("title", t.title).eq("original_date", t.original_date).is("deleted_at", null);
  if (error) throw error;
}

/** Tiến độ theo task đã gắn: xong / tổng (bỏ task đã huỷ). */
export function goalTaskProgress(tasks: GoalTask[]) {
  // Task không hoàn thành (✗) vẫn tính vào tổng: tiến độ = số xong / mọi task đã gắn.
  const done = tasks.filter((t) => t.status === "done").length;
  const missed = tasks.filter((t) => t.status === "dropped").length;
  return { done, missed, total: tasks.length, pct: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
}

/** Tổng tích luỹ từ Expenses: mọi khoản thu − mọi khoản chi (VND, bỏ khoản đã xoá). */
export async function getNetSavings(sb: SupabaseClient): Promise<number> {
  const { data, error } = await sb.from("transactions").select("kind, amount").is("deleted_at", null);
  if (error) throw error;
  return (data ?? []).reduce((s, t: { kind: string; amount: number }) => s + (t.kind === "income" ? t.amount : -t.amount), 0);
}

/** Giá trị hiện tại + % của mục tiêu đo bằng tiền. null nếu không phải loại này. */
export function goalMetricValue(g: Goal, netSavings: number | null): { current: number; target: number; pct: number } | null {
  if (!g.metric || !g.target_amount) return null;
  const current = g.metric === "salary" ? (g.current_amount ?? 0) : (g.start_amount ?? 0) + (netSavings ?? 0);
  const pct = Math.max(0, Math.min(100, Math.round((current / g.target_amount) * 100)));
  return { current, target: g.target_amount, pct };
}

/** Chỉ 100% khi đã tick hoàn thành; chưa tick thì tối đa 99%. */
export const goalPct = (pct: number, done: boolean) => (done ? 100 : Math.min(pct, 99));
