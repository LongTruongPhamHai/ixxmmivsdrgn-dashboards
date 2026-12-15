import { toDateVN, todayVN, type DailyLog, type PeriodNote, type Task } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import type { DocDay, DocTask, Notebook } from "./format";

type Page<T> = (a: number, b: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** Supabase trả tối đa 1000 dòng mỗi lần: đọc hết theo trang. */
async function all<T>(page: Page<T>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await page(i, i + 999);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if ((data ?? []).length < 1000) return out;
  }
}

const STATUS_ORDER = { doing: 0, todo: 1, done: 2, dropped: 3 } as const;

/** Toàn bộ notebook (hoặc một khoảng ngày) ở dạng để ghi ra .docx. */
export async function loadNotebook(from?: string, to?: string): Promise<Notebook> {
  const lo = from || "0001-01-01";
  const hi = to || "9999-12-31";
  const [tasks, logs, entries, notes] = await Promise.all([
    all<Task>((a, b) =>
      supabase.from("tasks").select("*").is("deleted_at", null).gte("planned_for", lo).lte("planned_for", hi).order("id").range(a, b),
    ),
    all<DailyLog>((a, b) => supabase.from("daily_logs").select("*").gte("date", lo).lte("date", hi).order("date").range(a, b)),
    all<{ log_id: string; logged_at: string; text: string }>((a, b) =>
      supabase.from("log_entries").select("log_id, logged_at, text").is("deleted_at", null).order("logged_at").range(a, b),
    ),
    all<PeriodNote>((a, b) =>
      supabase.from("period_notes").select("*").is("deleted_at", null).lte("period_start", hi).gte("period_end", lo).order("period_start").range(a, b),
    ),
  ]);

  const days = new Map<string, DocDay>();
  const day = (date: string) => {
    let d = days.get(date);
    if (!d) days.set(date, (d = { date, tasks: [], entries: [], review: "" }));
    return d;
  };
  const logDate = new Map(logs.map((l) => [l.id, l.date]));
  for (const l of logs) if (l.review?.trim()) day(l.date).review = l.review.trim();

  tasks.sort(
    (x, y) => STATUS_ORDER[x.status] - STATUS_ORDER[y.status] || x.sort_order - y.sort_order || x.created_at.localeCompare(y.created_at),
  );
  for (const t of tasks) {
    day(t.planned_for).tasks.push({
      title: t.title,
      status: t.status,
      priority: t.priority,
      ...(t.carry_count > 0 && t.original_date !== t.planned_for ? { from: t.original_date } : {}),
      ...(t.carried_to ? { movedTo: t.carried_to } : {}),
    });
  }
  for (const e of entries) {
    const date = logDate.get(e.log_id);
    if (!date) continue; // ngoài khoảng ngày đang xuất
    const hhmm = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(e.logged_at));
    day(date).entries.push({ time: hhmm, text: e.text });
  }

  return {
    days: [...days.values()]
      .filter((d) => d.tasks.length || d.entries.length || d.review)
      .sort((a, b) => a.date.localeCompare(b.date)),
    notes: notes.map((n) => ({ title: n.title, start: n.period_start, end: n.period_end, body: n.body })),
  };
}

export interface ImportPlan {
  /** Ngày sẽ được nhập. */
  days: DocDay[];
  /** Ngày bỏ qua vì notebook đã có dữ liệu ngày đó. */
  skipped: string[];
  /** Chế độ ghi đè: ngày đã có dữ liệu, sẽ bị thay bằng dữ liệu trong file. */
  replace: string[];
  /** Tổng kết sẽ nhập (bỏ qua bản trùng tiêu đề + khoảng ngày). */
  notes: Notebook["notes"];
  skippedNotes: number;
}

/** Xem trước: ngày nào đã có dữ liệu thì bỏ qua để không ghi đè hay nhân đôi. */
export async function planImport(nb: Notebook, overwrite = false): Promise<ImportPlan> {
  if (!nb.days.length && !nb.notes.length) return { days: [], skipped: [], replace: [], notes: [], skippedNotes: 0 };
  const dates = nb.days.map((d) => d.date);
  const lo = dates[0] ?? "9999-12-31";
  const hi = dates[dates.length - 1] ?? "0001-01-01";
  const [tasks, logs, notes] = await Promise.all([
    all<{ planned_for: string }>((a, b) =>
      supabase.from("tasks").select("planned_for").is("deleted_at", null).gte("planned_for", lo).lte("planned_for", hi).range(a, b),
    ),
    all<{ id: string; date: string; review: string | null }>((a, b) =>
      supabase.from("daily_logs").select("id, date, review").gte("date", lo).lte("date", hi).range(a, b),
    ),
    all<PeriodNote>((a, b) => supabase.from("period_notes").select("*").is("deleted_at", null).range(a, b)),
  ]);
  const used = new Set(tasks.map((t) => t.planned_for));
  for (const l of logs) if (l.review?.trim()) used.add(l.date);
  const logIds = logs.map((l) => l.id);
  for (let i = 0; i < logIds.length; i += 200) {
    const { data, error } = await supabase
      .from("log_entries")
      .select("log_id")
      .is("deleted_at", null)
      .in("log_id", logIds.slice(i, i + 200));
    if (error) throw new Error(error.message);
    const byId = new Map(logs.map((l) => [l.id, l.date]));
    for (const e of data ?? []) used.add(byId.get(e.log_id)!);
  }
  const key = (n: { title: string; start: string; end: string }) => `${n.title}|${n.start}|${n.end}`;
  const have = new Set(notes.map((n) => key({ title: n.title, start: n.period_start, end: n.period_end })));
  const newNotes = nb.notes.filter((n) => !have.has(key(n)));
  const usedDays = nb.days.filter((d) => used.has(d.date)).map((d) => d.date);
  return {
    days: overwrite ? nb.days : nb.days.filter((d) => !used.has(d.date)),
    skipped: overwrite ? [] : usedDays,
    replace: overwrite ? usedDays : [],
    notes: newNotes,
    skippedNotes: nb.notes.length - newNotes.length,
  };
}

async function insertAll(table: string, rows: object[]) {
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await supabase.from(table).insert(rows.slice(i, i + 500));
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Ghi kế hoạch nhập vào notebook.
 * `dropOldOpen`: task chưa xong ở ngày đã qua mà file không ghi là đã dời → đánh dấu bỏ,
 * để lần dời task kế tiếp không chép hàng loạt task cũ sang hôm nay.
 */
export async function runImport(plan: ImportPlan, userId: string, dropOldOpen: boolean) {
  const today = todayVN();
  const now = new Date().toISOString();

  // Ghi đè: xoá mềm task và dòng log hiện có của các ngày đó (review được thay ở bước upsert).
  for (let i = 0; i < plan.replace.length; i += 100) {
    const dates = plan.replace.slice(i, i + 100);
    const { error: te } = await supabase.from("tasks").update({ deleted_at: now }).in("planned_for", dates).is("deleted_at", null);
    if (te) throw new Error(`tasks: ${te.message}`);
    const { data: logs, error: le } = await supabase.from("daily_logs").select("id").in("date", dates);
    if (le) throw new Error(`daily_logs: ${le.message}`);
    const ids = (logs ?? []).map((l) => l.id);
    if (ids.length) {
      const { error: ee } = await supabase.from("log_entries").update({ deleted_at: now }).in("log_id", ids).is("deleted_at", null);
      if (ee) throw new Error(`log_entries: ${ee.message}`);
    }
  }

  if (plan.days.length) {
    const { data: logRows, error } = await supabase
      .from("daily_logs")
      .upsert(
        plan.days.map((d) => ({
          user_id: userId,
          date: d.date,
          review: d.review || null,
          // ngày đã qua không cần dời task nữa; hôm nay/tương lai để get_today tự xử lý
          ...(d.date < today ? { rolled_over_at: now } : {}),
        })),
        { onConflict: "user_id,date" },
      )
      .select("id, date");
    if (error) throw new Error(`daily_logs: ${error.message}`);
    const logId = new Map((logRows ?? []).map((l) => [l.date, l.id]));

    await insertAll(
      "log_entries",
      plan.days.flatMap((d) =>
        d.entries.map((e) => ({
          log_id: logId.get(d.date),
          user_id: userId,
          logged_at: new Date(`${d.date}T${e.time}:00+07:00`).toISOString(),
          text: e.text,
        })),
      ),
    );

    // Task: sinh id trước để nối bản dời với bản ở ngày sau (carried_from)
    const rows = plan.days.flatMap((d) =>
      d.tasks.map((t: DocTask, i) => {
        const open = t.status === "todo" || t.status === "doing";
        const status = open && !t.movedTo && dropOldOpen && d.date < today ? "dropped" : t.status;
        return {
          id: crypto.randomUUID(),
          user_id: userId,
          title: t.title,
          status,
          priority: t.priority,
          planned_for: d.date,
          original_date: t.from ?? d.date,
          carry_count: t.from ? Math.max(1, Math.round((Date.parse(d.date) - Date.parse(t.from)) / 86_400_000)) : 0,
          carried_to: t.movedTo && open ? t.movedTo : null,
          carried_from: null as string | null,
          completed_at: status === "done" ? new Date(`${d.date}T20:00:00+07:00`).toISOString() : null,
          sort_order: i,
          _key: norm(t.title),
        };
      }),
    );
    for (const r of rows) {
      if (!r.carried_to) continue;
      const next = rows.find((x) => x.planned_for === r.carried_to && x._key === r._key && !x.carried_from);
      if (next) next.carried_from = r.id;
    }
    // Chèn theo thứ tự ngày để carried_from luôn trỏ tới dòng đã có
    rows.sort((a, b) => a.planned_for.localeCompare(b.planned_for));
    const clean = rows.map(({ _key, ...r }) => r); // eslint-disable-line @typescript-eslint/no-unused-vars
    await insertAll("tasks", clean);

    // Trigger đặt original_date = planned_for cho task không có carried_from: sửa lại theo file
    const fix = new Map<string, string[]>();
    for (const r of clean) {
      if (!r.carried_from && r.original_date !== r.planned_for) {
        fix.set(r.original_date, [...(fix.get(r.original_date) ?? []), r.id]);
      }
    }
    for (const [date, ids] of fix) {
      for (let i = 0; i < ids.length; i += 200) {
        const { error: e } = await supabase.from("tasks").update({ original_date: date }).in("id", ids.slice(i, i + 200));
        if (e) throw new Error(`tasks: ${e.message}`);
      }
    }
  }

  if (plan.notes.length) {
    await insertAll(
      "period_notes",
      plan.notes.map((n) => ({ user_id: userId, title: n.title, period_start: n.start, period_end: n.end, body: n.body })),
    );
  }
}

/** Tên file gợi ý, ví dụ "notebook-2026-12-04.docx". */
export const exportFileName = (from?: string, to?: string) =>
  `notebook-${from || to ? `${from || "start"}_to_${to || "now"}` : toDateVN()}.docx`;
