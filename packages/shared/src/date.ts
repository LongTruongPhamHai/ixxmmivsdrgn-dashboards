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

/** Cộng/trừ số ngày trên chuỗi YYYY-MM-DD, không bị lệch do múi giờ. */
export function addDays(date: DateString, days: number): DateString {
  const [y, m, d] = date.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}
