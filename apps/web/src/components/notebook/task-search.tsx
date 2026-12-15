"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { searchTasks, type DateString, type Task, errorMessage } from "@notebook/shared";
import { InlineMarkdown } from "@/components/markdown";
import { supabase } from "@/lib/supabase";

const STATUS: Record<Task["status"], string> = { todo: "To do", doing: "Doing", done: "Done", dropped: "Dropped" };

/** Ô tìm task ở đầu trang Today; kết quả hiện dạng danh sách thả xuống, chọn một task thì mở ngày của nó. */
export function TaskSearch({ onPick }: { onPick: (date: DateString) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Task[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!q.trim()) {
      setResults(null);
      return;
    }
    const t = setTimeout(() => {
      searchTasks(supabase, q).then(
        (r) => {
          setResults(r);
          setError("");
        },
        (e: Error) => setError(errorMessage(e)),
      );
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  // Bấm ra ngoài thì đóng
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const showPanel = open && !!q.trim() && (results !== null || !!error);

  return (
    <div ref={box} className="relative min-w-0 flex-1 sm:w-80 sm:flex-none">
      <label className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-1.5 focus-within:border-primary">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          data-noclear="1"
          placeholder="Search tasks…"
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
        {q && (
          <button type="button" aria-label="Clear search" onClick={() => setQ("")} className="text-muted-foreground hover:text-foreground">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </label>

      {showPanel && (
        <div className="ui-pop absolute inset-x-0 z-30 mt-1 max-h-96 min-w-0 overflow-y-auto overflow-x-hidden border-2 border-foreground bg-popover">
          {error && <p className="p-3 text-sm text-destructive">{error}</p>}
          {results?.length === 0 && <p className="p-3 text-sm text-muted-foreground">No tasks found.</p>}
          {results?.map((t) => {
            const closed = t.status === "done" || t.status === "dropped";
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  onPick(t.planned_for);
                  setOpen(false);
                }}
                className="block w-full min-w-0 border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-muted"
              >
                <span className={`block truncate ${closed ? "text-muted-foreground" : ""}`}>
                  <InlineMarkdown text={t.title} />
                </span>
                <span className="mt-0.5 flex gap-2 text-[11px] text-muted-foreground tabular-nums">
                  <span>{t.planned_for.split("-").reverse().join("/")}</span>
                  <span className={t.status === "done" ? "text-emerald-500" : t.status === "dropped" ? "text-rose-500" : ""}>· {STATUS[t.status]}</span>
                </span>
              </button>
            );
          })}
          {results?.length === 50 && <p className="px-3 py-2 text-xs text-muted-foreground">Showing the 50 most recent matches.</p>}
        </div>
      )}
    </div>
  );
}
