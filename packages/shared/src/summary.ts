import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, daysBetween, toDateVN, todayVN, type DateString } from "./date";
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
  reviewed: boolean;
}

export interface CarriedTask {
  id: string;
  title: string;
  carry_count: number;
  planned_for: DateString;
}

export type ReviewDay = Pick<DailyLog, "date" | "review">;

export interface Summary {
  from: DateString;
  to: DateString;
  days: DayStat[];
  totals: {
    done: number;
    entries: number;
    reviewedDays: number;
    activeDays: number;
    /** Số ngày liên tiếp có log or review, tính lùi từ hôm nay (hoặc hôm qua nếu hôm nay chưa ghi). */
    streak: number;
  };
  /** Task chưa xong bị dời nhiều lần nhất. */
  carried: CarriedTask[];
  /** Các ngày có review, mới nhất trước. */
  reviews: ReviewDay[];
}

/** Supabase trả tối đa 1000 dòng mỗi lần, nên khoảng dài (1 năm) phải đọc theo trang. */
async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<{ data: T[]; error: null }> {
  const size = 1000;
  const out: T[] = [];
  for (let i = 0; ; i += size) {
    const rows = unwrap(await page(i, i + size - 1));
    out.push(...rows);
    if (rows.length < size) return { data: out, error: null };
  }
}

function unwrap<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

const hasReview = (l: ReviewDay) => !!l.review?.trim();

export async function getSummary(sb: SupabaseClient, dayCount: number): Promise<Summary> {
  const to = todayVN();
  const from = addDays(to, -(dayCount - 1));
  // Mốc thời gian bắt đầu ngày `from` theo giờ VN (UTC+7, không đổi giờ mùa hè).
  const fromTs = `${from}T00:00:00+07:00`;

  const [tasks, completed, logs, entries, carried] = await Promise.all([
    fetchAll((a, b) =>
      sb.from("tasks").select("planned_for, status").is("deleted_at", null).gte("planned_for", from).lte("planned_for", to).order("id").range(a, b),
    ),
    fetchAll((a, b) =>
      sb.from("tasks").select("completed_at").is("deleted_at", null).eq("status", "done").gte("completed_at", fromTs).order("id").range(a, b),
    ),
    fetchAll((a, b) =>
      sb
        .from("daily_logs")
        .select("date, review")
        .gte("date", from)
        .lte("date", to)
        .order("date", { ascending: false })
        .range(a, b),
    ),
    fetchAll((a, b) => sb.from("log_entries").select("logged_at").is("deleted_at", null).gte("logged_at", fromTs).order("id").range(a, b)),
    sb
      .from("tasks")
      .select("id, title, carry_count, planned_for")
      .is("deleted_at", null)
      .in("status", ["todo", "doing"])
      .is("carried_to", null)
      .gt("carry_count", 0)
      .order("carry_count", { ascending: false })
      .limit(5),
  ]);

  const byDate = new Map<DateString, DayStat>();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    byDate.set(d, { date: d, done: 0, planned: 0, entries: 0, reviewed: false });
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
    s.reviewed = hasReview(l);
  }

  const days = [...byDate.values()];
  const active = (s: DayStat) => s.entries > 0 || s.reviewed;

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
      streak,
    },
    carried: unwrap(carried) as CarriedTask[],
    reviews: logRows.filter(hasReview),
  };
}

/** Một cột trên biểu đồ: một ngày, hoặc một tuần khi khoảng dài. */
export interface ChartBar {
  from: DateString;
  to: DateString;
  done: number;
  planned: number;
  entries: number;
}

/** Khoảng tới 60 ngày: mỗi cột một ngày. Dài hơn: gộp 7 ngày một cột (tuần cuối có thể ngắn hơn). */
export function chartBars(days: DayStat[]): ChartBar[] {
  const size = days.length > 60 ? 7 : 1;
  const bars: ChartBar[] = [];
  // Gộp lùi từ hôm nay để cột cuối luôn kết thúc ở hôm nay.
  for (let end = days.length; end > 0; end -= size) {
    const chunk = days.slice(Math.max(0, end - size), end);
    bars.unshift({
      from: chunk[0].date,
      to: chunk[chunk.length - 1].date,
      done: chunk.reduce((n, d) => n + d.done, 0),
      planned: chunk.reduce((n, d) => n + d.planned, 0),
      entries: chunk.reduce((n, d) => n + d.entries, 0),
    });
  }
  return bars;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const dm = (d: DateString) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/** Thứ Hai của tuần chứa ngày d (theo lịch, không phụ thuộc múi giờ máy). */
function weekStart(d: DateString): DateString {
  const dow = new Date(`${d}T00:00:00Z`).getUTCDay(); // 0 = CN
  return addDays(d, -((dow + 6) % 7));
}

/** Số tuần ISO của ngày thứ Hai `monday`. */
function isoWeek(monday: DateString): number {
  const thu = new Date(`${addDays(monday, 3)}T00:00:00Z`);
  const jan1 = Date.UTC(thu.getUTCFullYear(), 0, 1);
  return Math.floor((thu.getTime() - jan1) / 86400000 / 7) + 1;
}

export type PeriodKind = "week" | "month";

/** Khung cho một bản tổng kết mới: tuần (thứ Hai → CN) hoặc tháng chứa ngày `date`. */
export function periodDraft(kind: PeriodKind, date: DateString = todayVN()) {
  if (kind === "week") {
    const from = weekStart(date);
    const to = addDays(from, 6);
    return { title: `Week ${isoWeek(from)} Summary (${dm(from)} – ${dm(to)})`, period_start: from, period_end: to };
  }
  const from = `${date.slice(0, 7)}-01`;
  const to = addDays(`${addDays(`${date.slice(0, 7)}-28`, 4).slice(0, 7)}-01`, -1);
  return { title: `${MONTHS[Number(date.slice(5, 7)) - 1]} Summary`, period_start: from, period_end: to };
}

/** Tuần hay tháng, đoán theo độ dài kỳ (để gắn nhãn). */
export function periodKind(n: { period_start: DateString; period_end: DateString }): PeriodKind | "period" {
  const len = daysBetween(n.period_start, n.period_end) + 1;
  return len <= 7 ? "week" : len <= 31 ? "month" : "period";
}
