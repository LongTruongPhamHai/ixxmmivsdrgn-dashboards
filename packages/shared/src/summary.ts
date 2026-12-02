import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, toDateVN, todayVN, type DateString } from "./date";
import type { DailyLog } from "./types";

// Tổng kết N ngày gần nhất (tính cả hôm nay), dùng cho trang Tổng kết của web và app.
// Đọc thẳng các bảng (RLS chỉ cho thấy dữ liệu của mình), gom số liệu ở máy.

export interface DayStat {
  date: DateString;
  /** Task xong trong ngày đó (theo giờ VN của completed_at). */
  done: number;
  /** Task đang nằm ở ngày đó, trừ task đã bỏ. Task chưa xong của ngày cũ đã bị dời sang ngày sau. */
  planned: number;
  entries: number;
  energy: number | null;
  reviewed: boolean;
}

export interface CarriedTask {
  id: string;
  title: string;
  carry_count: number;
  planned_for: DateString;
}

export type ReviewDay = Pick<DailyLog, "date" | "wins" | "blockers" | "lessons" | "tomorrow" | "energy">;

export interface Summary {
  from: DateString;
  to: DateString;
  days: DayStat[];
  totals: {
    done: number;
    entries: number;
    reviewedDays: number;
    activeDays: number;
    avgEnergy: number | null;
    /** Số ngày liên tiếp có log hoặc review, tính lùi từ hôm nay (hoặc hôm qua nếu hôm nay chưa ghi). */
    streak: number;
  };
  /** Task chưa xong bị dời nhiều lần nhất. */
  carried: CarriedTask[];
  /** Các ngày có review, mới nhất trước. */
  reviews: ReviewDay[];
}

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

const hasReview = (l: ReviewDay) => !!(l.wins || l.blockers || l.lessons || l.tomorrow || l.energy);

export async function getSummary(sb: SupabaseClient, dayCount: number): Promise<Summary> {
  const to = todayVN();
  const from = addDays(to, -(dayCount - 1));
  // Mốc thời gian bắt đầu ngày `from` theo giờ VN (UTC+7, không đổi giờ mùa hè).
  const fromTs = `${from}T00:00:00+07:00`;

  const [tasks, completed, logs, entries, carried] = await Promise.all([
    sb.from("tasks").select("planned_for, status").is("deleted_at", null).gte("planned_for", from).lte("planned_for", to),
    sb.from("tasks").select("completed_at").is("deleted_at", null).eq("status", "done").gte("completed_at", fromTs),
    sb
      .from("daily_logs")
      .select("date, wins, blockers, lessons, tomorrow, energy")
      .gte("date", from)
      .lte("date", to)
      .order("date", { ascending: false }),
    sb.from("log_entries").select("logged_at").is("deleted_at", null).gte("logged_at", fromTs),
    sb
      .from("tasks")
      .select("id, title, carry_count, planned_for")
      .is("deleted_at", null)
      .in("status", ["todo", "doing"])
      .gt("carry_count", 0)
      .order("carry_count", { ascending: false })
      .limit(5),
  ]);

  const byDate = new Map<DateString, DayStat>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    byDate.set(d, { date: d, done: 0, planned: 0, entries: 0, energy: null, reviewed: false });
  }

  for (const t of unwrap(tasks) as { planned_for: DateString; status: string }[]) {
    const s = byDate.get(t.planned_for);
    if (s && t.status !== "dropped") s.planned++;
  }
  for (const t of unwrap(completed) as { completed_at: string }[]) {
    const s = byDate.get(toDateVN(new Date(t.completed_at)));
    if (s) s.done++;
  }
  for (const e of unwrap(entries) as { logged_at: string }[]) {
    const s = byDate.get(toDateVN(new Date(e.logged_at)));
    if (s) s.entries++;
  }
  const logRows = unwrap(logs) as ReviewDay[];
  for (const l of logRows) {
    const s = byDate.get(l.date);
    if (!s) continue;
    s.energy = l.energy;
    s.reviewed = hasReview(l);
  }

  const days = [...byDate.values()];
  const active = (s: DayStat) => s.entries > 0 || s.reviewed;
  const energies = days.map((d) => d.energy).filter((e): e is NonNullable<typeof e> => e != null);

  let streak = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (active(days[i])) streak++;
    else if (i === days.length - 1) continue; // hôm nay chưa ghi thì chưa tính là đứt chuỗi
    else break;
  }

  return {
    from,
    to,
    days,
    totals: {
      done: days.reduce((n, d) => n + d.done, 0),
      entries: days.reduce((n, d) => n + d.entries, 0),
      reviewedDays: days.filter((d) => d.reviewed).length,
      activeDays: days.filter(active).length,
      avgEnergy: energies.length ? energies.reduce((a, b) => a + b, 0) / energies.length : null,
      streak,
    },
    carried: unwrap(carried) as CarriedTask[],
    reviews: logRows.filter(hasReview),
  };
}
