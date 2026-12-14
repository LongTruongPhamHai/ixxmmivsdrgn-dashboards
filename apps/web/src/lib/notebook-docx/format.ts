// Định dạng .docx của notebook, dùng chung cho xuất và nhập (xuất ra file nào thì nhập lại được file đó).
//
//   Monday, December 1st 2026          ← tiêu đề ngày (Heading 1)
//   [TODO]
//   ✓ Task đã xong
//   ☐ Task chưa xong   [from 2026-11-02]
//   ▶ Task đang làm
//   ✗ Task đã bỏ
//   → Task chưa xong, đã dời   [moved to 2026-12-02]
//   [LOG]
//   07:30  Một dòng log (giờ VN)
//   [REVIEW]
//   Review tự do, nhiều đoạn.
//   MONTHLY SUMMARIES                  ← Heading 1, sau mọi ngày
//   October 2026                       ← Heading 2
//   Period: 2026-10-01 → 2026-10-31
//   Nội dung (markdown đơn giản)…
//
// Khi nhập cũng chấp nhận kiểu sổ cũ: v/✔ = xong, X/x/! = chưa xong, [TO-DO], dòng log không có giờ.

import type { TaskPriority, TaskStatus } from "@notebook/shared";

export interface DocTask {
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** Ngày dự định ban đầu, nếu task này là bản dời từ ngày trước. */
  from?: string;
  /** Task chưa xong đã được dời sang ngày này. */
  movedTo?: string;
}

export interface DocEntry {
  /** "HH:MM" giờ VN. */
  time: string;
  text: string;
}

export interface DocDay {
  date: string;
  tasks: DocTask[];
  entries: DocEntry[];
  review: string;
}

export interface DocNote {
  title: string;
  start: string;
  end: string;
  body: string;
}

export interface Notebook {
  days: DocDay[];
  notes: DocNote[];
}

/** Một đoạn văn đọc ra từ .docx: kiểu (Heading1…) và chữ (có thể nhiều dòng). */
export interface Block {
  style: string;
  text: string;
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function ordinal(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
}

/** "2026-12-01" → "Tuesday, December 1st 2026" */
export function dayHeading(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${wd}, ${MONTHS[m - 1]} ${ordinal(d)} ${y}`;
}

export const MARK: Record<TaskStatus, string> = { done: "✓", todo: "☐", doing: "▶", dropped: "✗" };
export const MOVED_MARK = "→";
export const PRIORITY_TAG: Partial<Record<TaskPriority, string>> = { high: "(!)", low: "(low)" };

export function taskLine(t: DocTask, past = false): string {
  // Ngày đã qua: chỉ "v" (đã xong) hoặc "x" (chưa làm).
  const mark = past ? (t.status === "done" ? "v" : "x") : t.movedTo && t.status !== "done" && t.status !== "dropped" ? MOVED_MARK : MARK[t.status];
  const tags = [
    PRIORITY_TAG[t.priority],
    t.from ? `[from ${t.from}]` : "",
    t.movedTo ? `[moved to ${t.movedTo}]` : "",
  ].filter(Boolean);
  return [`${mark} ${t.title}`, ...(past ? [] : tags)].join("   ");
}

// ── đọc ngược lại ─────────────────────────────────────────────────────

const DAY_RE =
  /^(?:mon|tues|wednes|thurs|fri|satur|sartu|sun)day,?\s+([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\s*(.*)$/i;
const ISO = String.raw`(\d{4}-\d{2}-\d{2})`;

function dateOf(line: string): { date: string; rest: string } | null {
  const m = DAY_RE.exec(line.trim());
  if (!m) return null;
  const month = MONTHS.findIndex((x) => x.slice(0, 3).toLowerCase() === m[1].slice(0, 3).toLowerCase());
  if (month < 0) return null;
  const date = `${m[3]}-${String(month + 1).padStart(2, "0")}-${m[2].padStart(2, "0")}`;
  return { date, rest: m[4].trim() };
}

function parseTask(raw: string): DocTask | null {
  let line = raw.replace(/~~.*?~~/g, "").trim(); // chữ đã gạch trong sổ cũ
  let status: TaskStatus = "todo";
  let moved = false;
  const m = /^(✓|✔|☑|☐|▶|✗|✘|→|v|X|x|!)\s*(?=\S)(.*)$/u.exec(line);
  // "v" chỉ là dấu xong khi theo sau là chữ hoa (tránh nuốt chữ "v" đầu câu)
  if (m && !(m[1] === "v" && !/^[A-Z]/.test(m[2]) && !/^v\s/.test(line))) {
    line = m[2];
    if ("✓✔☑v".includes(m[1])) status = "done";
    else if (m[1] === "▶") status = "doing";
    else if ("✗✘".includes(m[1])) status = "dropped";
    else if (m[1] === "→") moved = true;
  }
  line = line.replace(/^\s*[-*•]\s+/, "");
  const from = new RegExp(String.raw`\[from ${ISO}\]`, "i").exec(line)?.[1];
  const movedTo = new RegExp(String.raw`\[moved to ${ISO}\]`, "i").exec(line)?.[1];
  let priority: TaskPriority = "normal";
  if (/\(!\)/.test(line)) priority = "high";
  else if (/\(low\)/i.test(line)) priority = "low";
  const title = line
    .replace(/\[(?:from|moved to) [^\]]*\]|\(!\)|\(low\)/gi, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "");
  if (!title) return null;
  return { title, status, priority, ...(from ? { from } : {}), ...(movedTo || moved ? { movedTo: movedTo ?? "" } : {}) };
}

type Section = "intro" | "todo" | "log" | "review" | null;

export interface ParseResult extends Notebook {
  warnings: string[];
}

export function parseBlocks(blocks: Block[]): ParseResult {
  const days: DocDay[] = [];
  const notes: DocNote[] = [];
  const warnings: string[] = [];
  let cur: (DocDay & { reviewParts: string[] }) | null = null;
  let section: Section = null;
  let note: (DocNote & { parts: string[] }) | null = null;
  let inSummaries = false;

  const finishDay = () => {
    if (cur) cur.review = cur.reviewParts.join("\n").trim();
  };
  const finishNote = () => {
    if (note) {
      note.body = note.parts.join("\n").trim();
      const { parts: _parts, ...rest } = note; // eslint-disable-line @typescript-eslint/no-unused-vars
      if (note.start && note.end) notes.push(rest);
      else warnings.push(`Summary "${note.title}" has no "Period:" line and was skipped.`);
    }
    note = null;
  };

  for (const b of blocks) {
    const text = b.text.replace(/\r/g, "");
    const first = text.trim();
    if (!first) continue;

    if (/^heading ?1$/i.test(b.style) && /SUMMAR/i.test(first) && !dateOf(first)) {
      finishDay();
      cur = null;
      inSummaries = true;
      continue;
    }

    if (inSummaries) {
      if (/^heading ?2$/i.test(b.style)) {
        finishNote();
        note = { title: first, start: "", end: "", body: "", parts: [] };
        continue;
      }
      if (!note) continue;
      const p = new RegExp(String.raw`^Period:\s*${ISO}\s*(?:→|->|-|to)\s*${ISO}`, "i").exec(first);
      if (p && !note.start) {
        note.start = p[1];
        note.end = p[2];
      } else note.parts.push(text);
      continue;
    }

    const day = dateOf(first.split("\n")[0]);
    if (day) {
      finishDay();
      const existing = days.find((d) => d.date === day.date);
      if (existing) warnings.push(`${day.date} appears more than once; the parts were merged.`);
      cur = existing
        ? Object.assign(existing, { reviewParts: [existing.review] })
        : { date: day.date, tasks: [], entries: [], review: "", reviewParts: [] };
      if (!existing) days.push(cur);
      section = "intro";
      if (day.rest) cur.entries.push({ time: "07:00", text: day.rest });
      continue;
    }
    if (!cur) continue;
    // Mỗi đoạn review là một khối riêng: cách nhau một dòng trống
    if (section === "review" && cur.reviewParts.length) cur.reviewParts.push("");

    for (const rawLine of text.split("\n")) {
      let s = rawLine.trim();
      const u = s.toUpperCase().replace(/\s/g, "");
      if (u.startsWith("[TODO]") || u.startsWith("[TO-DO]")) {
        section = "todo";
        s = s.replace(/^\[\s*TO-?DO\s*\]/i, "").trim();
      } else if (u.startsWith("[LOG")) {
        section = "log";
        s = s.replace(/^\[[^\]]*\]/, "").trim();
      } else if (u.startsWith("[REVIEW]")) {
        section = "review";
        s = s.replace(/^\[[^\]]*\]/, "").trim();
      } else if (/^\[(SAVED|TOMORROW)/.test(u)) {
        section = u.startsWith("[TOMORROW") ? "review" : null;
        if (section === "review") cur.reviewParts.push("Tomorrow:");
        s = s.replace(/^\[[^\]]*\]/, "").trim();
      }
      if (!s || section === null) continue;

      if (section === "todo") {
        const t = parseTask(s);
        if (t) cur.tasks.push(t);
      } else if (section === "log" || section === "intro") {
        const m = /^(\d{1,2})[:h](\d{2})\s+(.+)$/.exec(s);
        if (m) cur.entries.push({ time: `${m[1].padStart(2, "0")}:${m[2]}`, text: m[3].trim() });
        else if (section === "intro") cur.entries.push({ time: "07:00", text: s });
        else {
          // Dòng không có giờ: dòng tiếp theo của log trước, hoặc log mới lúc 21:00 (kiểu sổ cũ)
          const last = cur.entries[cur.entries.length - 1];
          if (last && rawLine !== text.split("\n")[0]) last.text += `\n${s}`;
          else cur.entries.push({ time: `21:${String(Math.min(59, cur.entries.length)).padStart(2, "0")}`, text: s });
        }
      } else cur.reviewParts.push(s);
    }
  }
  finishDay();
  finishNote();

  for (const d of days) {
    // "→" không ghi ngày dời: coi là dời sang ngày kế tiếp trong file
    for (const t of d.tasks) {
      if (t.movedTo === "") {
        const next = days.find((x) => x.date > d.date)?.date;
        if (next) t.movedTo = next;
        else delete t.movedTo;
      }
    }
    delete (d as DocDay & { reviewParts?: string[] }).reviewParts;
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  return { days, notes, warnings };
}
