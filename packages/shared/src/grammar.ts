import type { SupabaseClient } from "@supabase/supabase-js";
import type { DateString } from "./date";

// Chữa ngữ pháp bằng AI (Edge Function "grammar") + so sánh từng từ để hiện kiểu "gạch đi, viết lại".

export interface GrammarNote {
  from: string;
  to: string;
  why: string;
}

export interface GrammarItem {
  /** "entry:<uuid>" (một dòng LOG) hoặc "review" */
  id: string;
  original: string;
  fixed: string;
  notes: GrammarNote[];
  status: "open" | "applied" | "kept";
}

export interface GrammarCheck {
  id: string;
  date: DateString;
  items: GrammarItem[];
  model: string | null;
  created_at: string;
  updated_at: string;
}

export async function getGrammarCheck(sb: SupabaseClient, date: DateString): Promise<GrammarCheck | null> {
  const { data, error } = await sb.from("grammar_checks").select("*").eq("date", date).maybeSingle();
  if (error) throw new Error(error.message);
  return data as GrammarCheck | null;
}

/** Gọi AI chữa LOG + REVIEW của ngày đó (ghi đè lần chữa trước). */
export async function runGrammarCheck(sb: SupabaseClient, date: DateString): Promise<GrammarCheck> {
  const { data, error } = await sb.functions.invoke("grammar", { body: { date } });
  if (error) {
    // Lỗi từ function có body { error }
    const ctx = (error as { context?: Response }).context;
    const body = ctx ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? error.message);
  }
  return data as GrammarCheck;
}

export async function saveGrammarItems(sb: SupabaseClient, id: string, items: GrammarItem[]): Promise<void> {
  const { error } = await sb.from("grammar_checks").update({ items }).eq("id", id);
  if (error) throw new Error(error.message);
}

export type DiffPart =
  | { type: "same"; text: string }
  /** Một chỗ sửa: phần sai (gạch) + phần đúng (viết lại). Một trong hai có thể rỗng. */
  | { type: "change"; del: string; ins: string };

/** Tách thành từ + khoảng trắng + dấu câu, để so sánh. */
function tokens(s: string): string[] {
  return s.match(/\s+|[\p{L}\p{N}'’_-]+|[^\s\p{L}\p{N}]/gu) ?? [];
}

/**
 * So sánh câu gốc với câu đã sửa theo từng từ (LCS). Các từ sai liền nhau gộp thành một chỗ sửa,
 * khoảng trắng nằm kẹp giữa hai chỗ sửa cũng gộp vào để hiện "~~has finish~~ have finished".
 */
export function diffWords(a: string, b: string): DiffPart[] {
  const x = tokens(a);
  const y = tokens(b);
  const n = x.length;
  const m = y.length;
  // dp[i][j] = độ dài LCS của x[i:], y[j:]
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);

  const raw: { t: "s" | "d" | "i"; v: string }[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && x[i] === y[j]) raw.push({ t: "s", v: x[i++] }), j++;
    else if (j < m && (i >= n || dp[i][j + 1] >= dp[i + 1][j])) raw.push({ t: "i", v: y[j++] });
    else raw.push({ t: "d", v: x[i++] });
  }

  // Khoảng trắng "same" kẹp giữa hai thay đổi → thuộc về thay đổi
  for (let k = 1; k < raw.length - 1; k++) {
    if (raw[k].t === "s" && /^\s+$/.test(raw[k].v) && raw[k - 1].t !== "s" && raw[k + 1].t !== "s") {
      raw.splice(k, 1, { t: "d", v: raw[k].v }, { t: "i", v: raw[k].v });
      k++;
    }
  }

  const out: DiffPart[] = [];
  for (const r of raw) {
    const last = out[out.length - 1];
    if (r.t === "s") {
      if (last?.type === "same") last.text += r.v;
      else out.push({ type: "same", text: r.v });
    } else {
      const cur = last?.type === "change" ? last : (out.push({ type: "change", del: "", ins: "" }), out[out.length - 1] as Extract<DiffPart, { type: "change" }>);
      if (r.t === "d") cur.del += r.v;
      else cur.ins += r.v;
    }
  }
  // Đẩy khoảng trắng đầu/cuối của chỗ sửa ra ngoài cho dễ đọc
  return out.flatMap((p): DiffPart[] => {
    if (p.type !== "change") return [p];
    const lead = (p.del.match(/^\s*/)![0].length && p.ins.match(/^\s*/)![0]) || "";
    const trail = (p.del.match(/\s*$/)![0].length && p.ins.match(/\s*$/)![0]) || "";
    const del = p.del.slice(lead.length, p.del.length - trail.length || undefined);
    const ins = p.ins.slice(lead.length, p.ins.length - trail.length || undefined);
    return [
      ...(lead ? [{ type: "same" as const, text: lead }] : []),
      { type: "change" as const, del, ins },
      ...(trail ? [{ type: "same" as const, text: trail }] : []),
    ];
  });
}

/** Tìm lời giải thích khớp với một chỗ sửa (so phần đúng/sai, không phân biệt hoa thường). */
export function noteFor(part: { del: string; ins: string }, notes: GrammarNote[]): GrammarNote | undefined {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const d = norm(part.del);
  const i = norm(part.ins);
  return (
    notes.find((n) => norm(n.to) === i && norm(n.from) === d) ??
    notes.find((n) => (i && norm(n.to).includes(i)) || (d && norm(n.from).includes(d))) ??
    notes.find((n) => (i && i.includes(norm(n.to)) && norm(n.to)) || (d && d.includes(norm(n.from)) && norm(n.from)))
  );
}
