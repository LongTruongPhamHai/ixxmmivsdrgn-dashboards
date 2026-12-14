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

// ---- Định dạng ngày hiển thị: dd/mm/yyyy (mặc định) hoặc yyyy/mm/dd ----
export type DateFormat = "dmy" | "ymd";
let dateFormat: DateFormat = "dmy";
export const setDateFormat = (f: DateFormat) => void (dateFormat = f);
export const getDateFormat = (): DateFormat => dateFormat;

/** "2026-12-01" → "01/12/2026" hoặc "2026/12/01" theo lựa chọn. */
export function formatDate(date: DateString): string {
  const [y, m, d] = date.slice(0, 10).split("-");
  return dateFormat === "ymd" ? `${y}/${m}/${d}` : `${d}/${m}/${y}`;
}

/** Ngày ngắn: "01/12" hoặc "12/01". */
export function formatShortDate(date: DateString): string {
  const [, m, d] = date.slice(0, 10).split("-");
  return dateFormat === "ymd" ? `${m}/${d}` : `${d}/${m}`;
}

/** Placeholder cho ô nhập ngày theo lựa chọn. */
export const datePlaceholder = () => (dateFormat === "ymd" ? "YYYY/MM/DD" : "DD/MM/YYYY");

/** Đọc ngày gõ tay: dd/mm/yyyy, yyyy/mm/dd, yyyy-mm-dd (dấu / . - đều được). Sai → null. */
export function parseDateInput(text: string): DateString | null {
  const t = text.trim();
  let y: string, m: string, d: string;
  const ymdM = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/.exec(t);
  const dmyM = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t);
  if (ymdM) [, y, m, d] = ymdM;
  else if (dmyM) [, d, m, y] = dmyM;
  else return null;
  const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const dt = new Date(utcOf(iso));
  return dt.getUTCMonth() + 1 === Number(m) && dt.getUTCDate() === Number(d) ? iso : null;
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** "Monday, 01/12/2026" (hoặc "Monday, 2026/12/01") */
export function formatDayVN(date: DateString): string {
  return `${WEEKDAYS[new Date(utcOf(date)).getUTCDay()]}, ${formatDate(date)}`;
}

const timeLabel = new Intl.DateTimeFormat("en-GB", {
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
