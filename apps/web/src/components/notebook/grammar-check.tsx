"use client";

import { useEffect, useState } from "react";
import { Check, Loader2, RotateCw, SpellCheck } from "lucide-react";
import {
  diffWords,
  getGrammarCheck,
  noteFor,
  runGrammarCheck,
  saveGrammarItems,
  saveReview,
  updateEntry,
  type DateString,
  type GrammarCheck,
  type GrammarItem,
} from "@notebook/shared";
import { supabase } from "@/lib/supabase";

/** Bản chữa: phần sai gạch đỏ, phần đúng viết ngay sau (xanh). Di chuột vào chỗ sửa để xem giải thích. */
export function Corrected({ item }: { item: GrammarItem }) {
  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed">
      {diffWords(item.original, item.fixed).map((p, i) => {
        if (p.type === "same") return <span key={i}>{p.text}</span>;
        const note = noteFor(p, item.notes);
        return (
          <span key={i} title={note?.why} className={note ? "cursor-help" : undefined}>
            {p.del && <del className="text-red-600 decoration-red-600/70 dark:text-red-400">{p.del}</del>}
            {p.del && p.ins && " "}
            {p.ins && <ins className="font-semibold text-emerald-700 no-underline dark:text-emerald-400">{p.ins}</ins>}
          </span>
        );
      })}
    </p>
  );
}

/** GRAMMAR: AI chữa LOG + REVIEW của ngày đang xem. onApplied: tải lại ngày sau khi áp dụng bản sửa. */
export function GrammarSection({ date, onApplied }: { date: DateString; onApplied: () => void }) {
  const [check, setCheck] = useState<GrammarCheck | null | undefined>(undefined);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setCheck(undefined);
    getGrammarCheck(supabase, date).then(setCheck, (e: Error) => setError(e.message));
  }, [date]);

  const run = async () => {
    setRunning(true);
    setError("");
    try {
      setCheck(await runGrammarCheck(supabase, date));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(false);
    }
  };

  const setStatus = async (ids: string[], status: GrammarItem["status"]) => {
    if (!check) return;
    setError("");
    try {
      if (status === "applied") {
        for (const it of check.items.filter((x) => ids.includes(x.id))) {
          if (it.id === "review") await saveReview(supabase, date, { review: it.fixed });
          else await updateEntry(supabase, it.id.replace(/^entry:/, ""), it.fixed);
        }
      }
      const items = check.items.map((x) => (ids.includes(x.id) ? { ...x, status } : x));
      await saveGrammarItems(supabase, check.id, items);
      setCheck({ ...check, items });
      if (status === "applied") onApplied();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (check === undefined && !error) return <p className="text-sm text-muted-foreground">Loading…</p>;

  const withErrors = check?.items.filter((x) => x.fixed !== x.original) ?? [];
  const open = withErrors.filter((x) => x.status === "open");
  const clean = (check?.items.length ?? 0) - withErrors.length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void run()}
          disabled={running}
          className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted disabled:opacity-60"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : check ? (
            <RotateCw className="h-3.5 w-3.5" />
          ) : (
            <SpellCheck className="h-3.5 w-3.5" />
          )}
          {running ? "Checking…" : check ? "Check again" : "Check grammar"}
        </button>
        {check && (
          <span className="text-xs text-muted-foreground">
            {withErrors.length === 0 ? "No mistakes found 🎉" : `${withErrors.length} with corrections`}
            {clean > 0 && withErrors.length > 0 && ` · ${clean} correct`}
          </span>
        )}
        {open.length > 1 && (
          <button
            type="button"
            onClick={() => void setStatus(open.map((x) => x.id), "applied")}
            className="ml-auto rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground"
          >
            Apply all
          </button>
        )}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}
      {!check && !running && (
        <p className="text-xs text-muted-foreground">AI marks each mistake in your log and review: wrong words struck through, the fix right after.</p>
      )}

      <ul className="space-y-2">
        {withErrors.map((it) => (
          <li key={it.id} className="space-y-2 rounded-xl border border-border p-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span className="flex-1">{it.id === "review" ? "Review" : "Log"}</span>
              {it.status === "applied" && (
                <span className="flex items-center gap-1 normal-case text-emerald-600 dark:text-emerald-400">
                  <Check className="h-3 w-3" /> Applied
                </span>
              )}
              {it.status === "kept" && <span className="normal-case">Kept original</span>}
            </div>
            <Corrected item={it} />
            {it.notes.length > 0 && (
              <ul className="space-y-0.5 text-xs text-muted-foreground">
                {it.notes.map((n, i) => (
                  <li key={i}>
                    <span className="text-red-600 line-through dark:text-red-400">{n.from}</span> →{" "}
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">{n.to}</span>: {n.why}
                  </li>
                ))}
              </ul>
            )}
            {it.status === "open" && (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void setStatus([it.id], "applied")}
                  className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground"
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => void setStatus([it.id], "kept")}
                  className="rounded-lg border border-border px-3 py-1 text-xs font-semibold hover:bg-muted"
                >
                  Keep
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
