import type { SupabaseClient } from "@supabase/supabase-js";
import type { DateString } from "./date";

export type GoalStatus = "active" | "done" | "dropped";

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
  status: GoalStatus;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** Các nhóm mục tiêu (cố định), theo thứ tự hiển thị. */
export const GOAL_CATEGORIES = [
  { id: "vision", label: "Overall vision", icon: "🔭" },
  { id: "career", label: "Career & Study", icon: "💼" },
  { id: "finance", label: "Finance & Assets", icon: "💰" },
  { id: "health", label: "Health & Lifestyle", icon: "💪" },
  { id: "relationships", label: "Relationships", icon: "❤️" },
  { id: "personal", label: "Personal", icon: "🌱" },
  { id: "other", label: "Other", icon: "•" },
] as const;

export const goalCategory = (id: string) => GOAL_CATEGORIES.find((c) => c.id === (id === "learning" ? "career" : id)) ?? GOAL_CATEGORIES[GOAL_CATEGORIES.length - 1];

export type GoalInput = Partial<Pick<Goal, "category" | "title" | "notes" | "target_date" | "years_from" | "years_to" | "progress" | "status">>;

export async function getGoals(sb: SupabaseClient): Promise<Goal[]> {
  const { data, error } = await sb.from("goals").select("*").order("sort_order").order("created_at");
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
  const { error } = await sb.from("goals").delete().eq("id", id);
  if (error) throw error;
}

/** Nhóm mục tiêu theo category, đang làm trước, rồi xong, rồi bỏ. */
export function groupGoals(goals: Goal[]) {
  const rank: Record<GoalStatus, number> = { active: 0, done: 1, dropped: 2 };
  return GOAL_CATEGORIES.map((c) => ({
    ...c,
    goals: goals.filter((g) => goalCategory(g.category).id === c.id).sort((a, b) => rank[a.status] - rank[b.status]),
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
