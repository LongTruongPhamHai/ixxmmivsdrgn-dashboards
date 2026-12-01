import type { SupabaseClient } from "@supabase/supabase-js";
import type { DateString } from "./date";
import type { DailyLog, DayView, LogEntry, Task, TaskPriority, TaskStatus } from "./types";

// Mọi thao tác dữ liệu của notebook. Web và app Android gọi đúng các hàm này,
// truyền vào supabase client của mình. Logic nghiệp vụ nằm ở SQL (RPC + trigger).

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

/** Hôm nay: tự dời task chưa xong (một lần mỗi ngày) rồi trả task, log, entries. */
export async function getToday(sb: SupabaseClient): Promise<DayView> {
  return unwrap(await sb.rpc("get_today"));
}

/** Xem một ngày bất kỳ, chỉ đọc, không dời task. */
export async function getDay(sb: SupabaseClient, date: DateString): Promise<DayView> {
  return unwrap(await sb.rpc("get_day", { p_date: date }));
}

export interface NewTask {
  /** Tuỳ chọn: app tự sinh id để tạo task khi offline rồi sửa tiếp trước khi đồng bộ. */
  id?: string;
  title: string;
  planned_for?: DateString;
  priority?: TaskPriority;
  notes?: string | null;
  sort_order?: number;
}

export async function addTask(sb: SupabaseClient, task: NewTask): Promise<Task> {
  return unwrap(await sb.from("tasks").insert(task).select().single());
}

export type TaskPatch = Partial<
  Pick<Task, "title" | "notes" | "status" | "priority" | "planned_for" | "sort_order">
>;

export async function updateTask(sb: SupabaseClient, id: string, patch: TaskPatch): Promise<Task> {
  return unwrap(await sb.from("tasks").update(patch).eq("id", id).select().single());
}

export function setTaskStatus(sb: SupabaseClient, id: string, status: TaskStatus) {
  return updateTask(sb, id, { status });
}

/** Xoá mềm. */
export async function deleteTask(sb: SupabaseClient, id: string): Promise<void> {
  unwrap(await sb.from("tasks").update({ deleted_at: new Date().toISOString() }).eq("id", id));
}

/** Thêm một dòng log. loggedAt mặc định là bây giờ; app offline truyền giờ ghi thật. */
export async function addEntry(sb: SupabaseClient, text: string, loggedAt?: Date): Promise<LogEntry> {
  return unwrap(
    await sb.rpc("add_entry", {
      p_text: text,
      ...(loggedAt ? { p_logged_at: loggedAt.toISOString() } : {}),
    }),
  );
}

export async function updateEntry(sb: SupabaseClient, id: string, text: string): Promise<LogEntry> {
  return unwrap(await sb.from("log_entries").update({ text }).eq("id", id).select().single());
}

export async function deleteEntry(sb: SupabaseClient, id: string): Promise<void> {
  unwrap(await sb.from("log_entries").update({ deleted_at: new Date().toISOString() }).eq("id", id));
}

export type Review = Partial<Pick<DailyLog, "wins" | "blockers" | "lessons" | "tomorrow" | "energy">>;

/** Lưu review. Trường không truyền thì giữ nguyên; muốn xoá nội dung thì truyền chuỗi rỗng. */
export async function saveReview(sb: SupabaseClient, date: DateString, review: Review): Promise<DailyLog> {
  return unwrap(
    await sb.rpc("save_review", {
      p_date: date,
      p_wins: review.wins ?? null,
      p_blockers: review.blockers ?? null,
      p_lessons: review.lessons ?? null,
      p_tomorrow: review.tomorrow ?? null,
      p_energy: review.energy ?? null,
    }),
  );
}
