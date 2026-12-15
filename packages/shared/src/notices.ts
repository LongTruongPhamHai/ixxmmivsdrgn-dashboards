import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, daysBetween, formatShortDate, todayVN } from "./date";
import { getDueIncome, paydayLabel } from "./money";
import { getInvestments, investMonth, investReviewDue } from "./invest";
import { getDay } from "./api";
import { dayStats } from "./day-text";

/** Một thông báo trong app (tính từ dữ liệu, không lưu trên server). */
export interface AppNotice {
  /** Id gồm cả kỳ (tháng / ngày) để kỳ sau thành thông báo mới. */
  id: string;
  icon: string;
  title: string;
  body: string;
  /** Trang mở khi bấm: "/", "/expenses", "/invest", "/?date=…" */
  href: string;
  tone: "info" | "warn" | "danger";
}

/**
 * Danh sách thông báo hiện tại: task tới hạn / quá hạn, ngày nhận lương, kiểm tra đầu tư hằng tháng,
 * và review ngày hôm qua. `investReviewed`: tháng đã bấm "Reviewed" (lưu trên máy).
 */
export async function getNotices(sb: SupabaseClient, investReviewed: string | null): Promise<AppNotice[]> {
  const today = todayVN();
  const yesterday = addDays(today, -1);
  const settle = <T>(p: Promise<T>, fallback: T) => p.catch(() => fallback);

  const [due, pay, inv, yday] = await Promise.all([
    settle(
      (async () => {
        const { data, error } = await sb
          .from("tasks")
          .select("id, title, due_date")
          .not("due_date", "is", null)
          .in("status", ["todo", "doing"])
          .is("deleted_at", null)
          .is("carried_to", null)
          .lte("due_date", addDays(today, 2))
          .order("due_date");
        if (error) throw error;
        return (data ?? []) as { id: string; title: string; due_date: string }[];
      })(),
      [],
    ),
    settle(getDueIncome(sb), []),
    settle(getInvestments(sb), []),
    settle(getDay(sb, yesterday), null),
  ]);

  const out: AppNotice[] = [];
  for (const t of due) {
    const left = daysBetween(today, t.due_date);
    out.push({
      id: `due-${t.id}-${today}`,
      icon: left < 0 ? "⏰" : "📌",
      title: left < 0 ? `Overdue: ${t.title}` : left === 0 ? `Due today: ${t.title}` : `Due ${formatShortDate(t.due_date)}: ${t.title}`,
      body: left < 0 ? `${-left} day${left === -1 ? "" : "s"} late` : left === 0 ? "Deadline is today" : `${left} day${left === 1 ? "" : "s"} left`,
      href: "/",
      tone: left < 0 ? "danger" : left === 0 ? "warn" : "info",
    });
  }
  for (const c of pay) {
    out.push({
      id: `pay-${c.id}-${today.slice(0, 7)}`,
      icon: "💰",
      title: `Payday: ${c.icon} ${c.name}`,
      body: `Usually day ${paydayLabel(c)}. Log it once it is in.`,
      href: "/expenses",
      tone: "info",
    });
  }
  const stale = investReviewDue(inv, investReviewed);
  if (stale.length) {
    out.push({
      id: `invest-${investMonth()}`,
      icon: "📊",
      title: "Monthly investment check",
      body: `Update the prices of ${stale.length} holding${stale.length > 1 ? "s" : ""} to see this month's profit / loss.`,
      href: "/invest",
      tone: "info",
    });
  }
  if (yday) {
    const s = dayStats(yday);
    if (!s.empty) {
      out.push({
        id: `yday-${yesterday}`,
        icon: "🗓️",
        title: "Yesterday in review",
        body: `${s.done}/${s.total} tasks done${s.unfinished.length ? ` · ${s.unfinished.length} not done` : ""}${s.review ? "" : " · no review written"}`,
        href: `/?date=${yesterday}`,
        tone: "info",
      });
    }
  }
  return out;
}

/** Id đã đọc (lưu trên máy), chỉ giữ 200 cái gần nhất. */
export function readNoticeIds(store: { getItem(k: string): string | null } | undefined): Set<string> {
  try {
    return new Set(JSON.parse(store?.getItem("notices-read") ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
export function saveNoticeIds(store: { setItem(k: string, v: string): void } | undefined, ids: Set<string>) {
  store?.setItem("notices-read", JSON.stringify([...ids].slice(-200)));
}
