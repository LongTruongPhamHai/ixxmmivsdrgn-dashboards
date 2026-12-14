import type { SupabaseClient } from "@supabase/supabase-js";
import type { DateString } from "./date";

export type GoalStatus = "active" | "done" | "dropped";

export interface Goal {
  id: string;
  category: string;
  title: string;
  notes: string;
  target_date: DateString | null;
  progress: number;
  status: GoalStatus;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

/** Các nhóm mục tiêu (cố định), theo thứ tự hiển thị. */
export const GOAL_CATEGORIES = [
  { id: "finance", label: "Finance", icon: "💰" },
  { id: "health", label: "Health", icon: "💪" },
  { id: "learning", label: "Learning", icon: "📚" },
  { id: "career", label: "Career", icon: "💼" },
  { id: "relationships", label: "Relationships", icon: "❤️" },
  { id: "personal", label: "Personal", icon: "🌱" },
  { id: "other", label: "Other", icon: "•" },
] as const;

export const goalCategory = (id: string) => GOAL_CATEGORIES.find((c) => c.id === id) ?? GOAL_CATEGORIES[GOAL_CATEGORIES.length - 1];

export type GoalInput = Partial<Pick<Goal, "category" | "title" | "notes" | "target_date" | "progress" | "status">>;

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
