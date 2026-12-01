/** Múi giờ duy nhất của notebook. Mọi "hôm nay" đều tính theo giờ VN, không theo giờ máy. */
export const TIME_ZONE = "Asia/Ho_Chi_Minh";

/** Chuỗi ngày dạng YYYY-MM-DD (khớp kiểu `date` của Postgres). */
export type DateString = string;

const ymd = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Ngày theo giờ VN của một thời điểm (mặc định: bây giờ). */
export function toDateVN(at: Date = new Date()): DateString {
  return ymd.format(at);
}

export function todayVN(): DateString {
  return toDateVN();
}

function utcOf(date: DateString): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** Số ngày từ `from` tới `to` (to - from). */
export function daysBetween(from: DateString, to: DateString): number {
  return Math.round((utcOf(to) - utcOf(from)) / 86_400_000);
}

const dayLabel = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "UTC",
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** "Thứ Hai, 01/12/2026" */
export function formatDayVN(date: DateString): string {
  const s = dayLabel.format(utcOf(date));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const timeLabel = new Intl.DateTimeFormat("vi-VN", {
  timeZone: TIME_ZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "08:30" theo giờ VN. */
export function formatTimeVN(at: string | Date): string {
  return timeLabel.format(typeof at === "string" ? new Date(at) : at);
}

/** Cộng/trừ số ngày trên chuỗi YYYY-MM-DD, không bị lệch do múi giờ. */
export function addDays(date: DateString, days: number): DateString {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}
