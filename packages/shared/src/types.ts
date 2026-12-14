import type { DateString } from "./date";

// Kiểu dữ liệu khớp với bảng Supabase. Phase 1 sẽ chốt lại cùng migration.

export type TaskStatus = "todo" | "doing" | "done" | "dropped";
export type TaskPriority = "low" | "normal" | "high";

export interface Task {
  id: string;
  user_id: string;
  title: string;
  notes: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  planned_for: DateString;
  original_date: DateString;
  carry_count: number;
  /** Hạn chót: task hiện ở ngày đang làm, chưa xong thì tự trôi sang ngày sau, không để lại dấu. */
  due_date?: DateString | null;
  /** Bản này đã được chép sang ngày nào (task chưa xong, bị dời). */
  carried_to?: DateString | null;
  /** Bản này được chép từ task nào của ngày trước. */
  carried_from?: string | null;
  /** Bản của một task hằng ngày (recurring_tasks.id). */
  recurring_id?: string | null;
  completed_at: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface DailyLog {
  id: string;
  user_id: string;
  date: DateString;
  wins: string | null;
  blockers: string | null;
  lessons: string | null;
  tomorrow: string | null;
  energy: 1 | 2 | 3 | 4 | 5 | null;
  /** Review cuối ngày: một ô chữ tự do (các cột ở trên là dạng cũ, không còn dùng). */
  review: string | null;
  rolled_over_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LogEntry {
  id: string;
  log_id: string;
  user_id: string;
  logged_at: string;
  text: string;
  created_at: string;
  deleted_at: string | null;
}

/** Tổng kết một tháng / giai đoạn, nội dung dạng markdown. */
export interface PeriodNote {
  id: string;
  user_id: string;
  title: string;
  period_start: DateString;
  period_end: DateString;
  body: string;
  created_at: string;
  updated_at: string;
}

/** Kết quả của RPC get_today() / get_day(date). */
export interface DayView {
  date: DateString;
  log: DailyLog | null;
  tasks: Task[];
  entries: LogEntry[];
}

/** Task hằng ngày: mỗi ngày (theo thứ trong tuần) tự tạo một bản task. */
export interface RecurringTask {
  id: string;
  user_id: string;
  title: string;
  priority: TaskPriority;
  /** ISO: 1 = Monday … 7 = Sunday */
  weekdays: number[];
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}
