import type { SupabaseClient } from "@supabase/supabase-js";
import { todayVN, type DateString } from "./date";
import type { DailyLog, DayView, LogEntry, PeriodNote, RecurringTask, Task, TaskPriority, TaskStatus } from "./types";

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
  Pick<Task, "title" | "notes" | "status" | "priority" | "planned_for" | "original_date" | "sort_order" | "due_date">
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

export interface Review {
  review: string;
}

/** Lưu review của một ngày (một ô chữ). Chuỗi rỗng = xoá. */
export async function saveReview(sb: SupabaseClient, date: DateString, { review }: Review): Promise<DailyLog> {
  return unwrap(await sb.rpc("save_day_review", { p_date: date, p_review: review }));
}

export type PeriodNoteInput = Pick<PeriodNote, "title" | "period_start" | "period_end" | "body">;

/** Tạo (không có id) hoặc sửa một bản tổng kết tuần / tháng. */
export async function savePeriodNote(sb: SupabaseClient, note: PeriodNoteInput, id?: string): Promise<PeriodNote> {
  const q = id ? sb.from("period_notes").update(note).eq("id", id) : sb.from("period_notes").insert(note);
  return unwrap(await q.select().single());
}

/** Xoá hẳn (bảng này không có xoá mềm). */
export async function deletePeriodNote(sb: SupabaseClient, id: string): Promise<void> {
  unwrap(await sb.from("period_notes").update({ deleted_at: new Date().toISOString() }).eq("id", id));
}

/** Các bản tổng kết tháng / giai đoạn, mới nhất trước. */
export async function getPeriodNotes(sb: SupabaseClient): Promise<PeriodNote[]> {
  return unwrap(await sb.from("period_notes").select("*").is("deleted_at", null).order("period_end", { ascending: false }).order("period_start"));
}

// ---- Task hằng ngày ----

export async function getRecurringTasks(sb: SupabaseClient): Promise<RecurringTask[]> {
  return unwrap(
    await sb.from("recurring_tasks").select("*").is("deleted_at", null).order("sort_order").order("created_at"),
  );
}

/** Tạo bản của hôm nay ngay (không phải chờ mở lại trang Today). */
async function ensureToday(sb: SupabaseClient) {
  unwrap(await sb.rpc("ensure_recurring_tasks", { p_date: todayVN() }));
}

export async function addRecurringTask(
  sb: SupabaseClient,
  t: { title: string; weekdays: number[]; priority?: TaskPriority },
): Promise<RecurringTask> {
  const row = unwrap<RecurringTask>(await sb.from("recurring_tasks").insert({ ...t, sort_order: Date.now() / 1000 }).select().single());
  await ensureToday(sb);
  return row;
}

export type RecurringPatch = Partial<Pick<RecurringTask, "title" | "weekdays" | "priority" | "active">>;

export async function updateRecurringTask(sb: SupabaseClient, id: string, patch: RecurringPatch): Promise<RecurringTask> {
  const row = unwrap<RecurringTask>(await sb.from("recurring_tasks").update(patch).eq("id", id).select().single());
  if (patch.active || patch.weekdays) await ensureToday(sb);
  return row;
}

/** Xoá mềm: các bản đã tạo ở các ngày trước vẫn giữ nguyên. */
export async function deleteRecurringTask(sb: SupabaseClient, id: string): Promise<void> {
  unwrap(await sb.from("recurring_tasks").update({ deleted_at: new Date().toISOString(), active: false }).eq("id", id));
}

// ---- Tìm task ----

/** Tìm task theo tên (mới nhất trước). Bỏ các bản đã dời sang ngày khác để mỗi task chỉ hiện một lần. */
export async function searchTasks(sb: SupabaseClient, query: string, limit = 50): Promise<Task[]> {
  // Mỗi từ chỉ cần có trong tên, không cần đúng thứ tự ("web deploy" khớp "deploy the web").
  const words = query.trim().replace(/[%_\\,()]/g, " ").split(/\s+/).filter(Boolean).slice(0, 8);
  if (!words.length) return [];
  let q = sb.from("tasks").select("*").is("deleted_at", null).is("carried_to", null);
  for (const w of words) q = q.ilike("title", `%${w}%`);
  return unwrap(await q.order("planned_for", { ascending: false }).limit(limit));
}

/** Thứ tự hiển thị TODO: task hằng ngày lên đầu, còn lại theo sort_order (kéo thả). */
export function orderTasks(tasks: Task[]): Task[] {
  return [...tasks].sort(
    (a, b) => Number(!a.recurring_id) - Number(!b.recurring_id) || a.sort_order - b.sort_order,
  );
}

/**
 * Gợi ý tên task khi đang gõ: các task cũ có tên chứa đoạn đã gõ (không phân biệt hoa thường),
 * mới nhất trước, bỏ trùng tên. Ưu tiên tên bắt đầu bằng đoạn đã gõ.
 */
export async function suggestTaskTitles(sb: SupabaseClient, typed: string, limit = 6): Promise<string[]> {
  const q = typed.trim().replace(/[%_\,()]/g, " ");
  if (q.length < 2) return [];
  const rows = unwrap<{ title: string }[]>(
    await sb
      .from("tasks")
      .select("title")
      .is("deleted_at", null)
      .ilike("title", `%${q}%`)
      .order("created_at", { ascending: false })
      .limit(200),
  );
  const seen = new Set<string>();
  const out: string[] = [];
  for (const { title } of rows) {
    const key = title.trim().toLowerCase();
    if (seen.has(key) || key === q.toLowerCase()) continue;
    seen.add(key);
    out.push(title.trim());
  }
  const lq = q.toLowerCase();
  return out
    .map((t, i) => ({ t, i, starts: t.toLowerCase().startsWith(lq) ? 0 : 1 }))
    .sort((a, b) => a.starts - b.starts || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.t);
}
