import type { DayView, TaskStatus } from "./types";
import { orderTasks } from "./api";
import { todayVN } from "./date";

// Một ngày dạng chữ thuần, cùng bố cục với file .docx xuất ra (nhập lại được):
//   Tuesday, December 1st 2026
//   [TODO]  ✓ / ☐ / ▶ / ✗ / → task   (!) [from …] [moved to …]
//   [LOG]   07:30  dòng log
//   [REVIEW] …

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MARK: Record<TaskStatus, string> = { done: "✓", todo: "☐", doing: "▶", dropped: "✗" };

function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
}

/** "2026-12-01" → "Tuesday, December 1st 2026" */
export function dayTitle(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}, ${MONTHS[m - 1]} ${ordinal(d)} ${y}`;
}

const hhmm = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hour12: false });

/** Các phần của một ngày, đã sắp xếp: dùng cho cả chữ thuần và .docx. */
export function dayParts(day: DayView) {
  // Ngày đã qua: chỉ còn "v" (đã xong) hoặc "x" (chưa làm).
  const past = day.date < todayVN();
  const tasks = orderTasks(day.tasks).map((t) => {
    const moved = !!t.carried_to && t.status !== "done" && t.status !== "dropped";
    const tags = [
      t.priority === "high" ? "(!)" : t.priority === "low" ? "(low)" : "",
      t.carry_count > 0 && t.original_date !== t.planned_for ? `[from ${t.original_date}]` : "",
      t.carried_to ? `[moved to ${t.carried_to}]` : "",
    ].filter(Boolean);
    const mark = past ? (t.status === "done" ? "v" : "x") : moved ? "→" : MARK[t.status];
    return [`${mark} ${t.title}`, ...(past ? [] : tags)].join("   ");
  });
  const entries = [...day.entries]
    .filter((e) => !e.deleted_at)
    .sort((a, b) => a.logged_at.localeCompare(b.logged_at))
    .map((e) => `${hhmm.format(new Date(e.logged_at))}  ${e.text}`);
  return { title: dayTitle(day.date), tasks, entries, review: day.log?.review?.trim() ?? "" };
}

export function dayText(day: DayView): string {
  const p = dayParts(day);
  return [p.title, "", "[TODO]", ...p.tasks, "", "[LOG]", ...p.entries, "", "[REVIEW]", p.review].join("\n").trim() + "\n";
}

/** Tổng kết nhanh một ngày: số task xong / tổng (bỏ task đã huỷ), task chưa xong, số log, có review không. */
export function dayStats(day: DayView) {
  const active = day.tasks.filter((t) => t.status !== "dropped");
  const unfinished = orderTasks(active.filter((t) => t.status !== "done")).map((t) => t.title);
  const entries = day.entries.filter((e) => !e.deleted_at);
  const review = day.log?.review?.trim() ?? "";
  return {
    done: active.length - unfinished.length,
    total: active.length,
    unfinished,
    entries: [...entries].sort((a, b) => a.logged_at.localeCompare(b.logged_at)).map((e) => ({ time: hhmm.format(new Date(e.logged_at)), text: e.text })),
    review,
    empty: !active.length && !entries.length && !review,
  };
}
