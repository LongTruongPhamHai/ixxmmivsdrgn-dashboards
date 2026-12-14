"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { searchTasks, type DateString, type Task } from "@notebook/shared";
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
        (e: Error) => setError(e.message),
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
    <div ref={box} className="relative w-full sm:w-72">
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
        <div className="ui-pop absolute right-0 z-30 mt-1 max-h-96 w-full overflow-y-auto rounded-xl border border-border bg-card p-1 shadow-lg sm:w-[28rem]">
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
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
              >
                <span className="w-20 shrink-0 text-xs text-muted-foreground">{t.planned_for.split("-").reverse().join("/")}</span>
                <span className={`min-w-0 flex-1 truncate ${closed ? "text-muted-foreground line-through" : ""}`}>
                  <InlineMarkdown text={t.title} />
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">{STATUS[t.status]}</span>
              </button>
            );
          })}
          {results?.length === 50 && <p className="px-3 py-2 text-xs text-muted-foreground">Showing the 50 most recent matches.</p>}
        </div>
      )}
    </div>
  );
}
