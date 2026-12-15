"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { History, Redo2, Undo2 } from "lucide-react";
import { getHistory, timeAgo, undoAction, type HistoryAction, errorMessage } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

/** Nút lịch sử trên thanh menu: danh sách thao tác, hoàn tác / làm lại trong 24 giờ. Ctrl+Z / Ctrl+Shift+Z (Ctrl+Y). */
export function HistoryMenu() {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<HistoryAction[] | null>(null);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState("");
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => getHistory(supabase).then(setList, (e: Error) => setErr(e.message)), []);

  const run = useCallback(async (a: HistoryAction, redo: boolean) => {
    setErr("");
    try {
      await undoAction(supabase, a.grp, redo);
      sessionStorage.setItem("history-toast", `${redo ? "Redone" : "Undone"}: ${a.label}`);
      window.location.reload();
    } catch (e) {
      setErr(errorMessage(e));
    }
  }, []);

  // Phím tắt: hoàn tác thao tác mới nhất chưa hoàn tác / làm lại thao tác vừa hoàn tác gần nhất
  useEffect(() => {
    const onKey = async (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || typing(e.target)) return;
      const k = e.key.toLowerCase();
      const redo = (k === "z" && e.shiftKey) || k === "y";
      if (k !== "z" && k !== "y") return;
      e.preventDefault();
      const items = (await getHistory(supabase).catch(() => [])).filter((a) => a.canUndo);
      // Mới nhất trước. Hoàn tác: thao tác mới nhất chưa hoàn tác. Làm lại: thao tác cũ nhất trong dãy vừa hoàn tác liền nhau ở đầu.
      const firstLive = items.findIndex((x) => !x.undone);
      const lead = firstLive === -1 ? items : items.slice(0, firstLive);
      const target = redo ? lead[lead.length - 1] : items.find((x) => !x.undone);
      if (target) void run(target, redo);
      else setToast(redo ? "Nothing to redo" : "Nothing to undo");
    };
    const h = (e: KeyboardEvent) => void onKey(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [run]);

  useEffect(() => {
    const t = sessionStorage.getItem("history-toast");
    if (t) (sessionStorage.removeItem("history-toast"), setToast(t));
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (!open) return;
    void load();
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => (document.removeEventListener("mousedown", close), document.removeEventListener("keydown", esc));
  }, [open, load]);

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-label="History" aria-expanded={open} title="History (Ctrl+Z / Ctrl+Shift+Z)" className="p-2 text-muted-foreground hover:text-foreground">
        <History className="h-5 w-5" />
      </button>
      {open && (
        <div className="ui-pop absolute right-0 z-40 mt-1 w-[min(24rem,calc(100vw-1.5rem))] border-2 border-foreground bg-popover text-popover-foreground">
          <div className="border-b border-border px-3 py-2">
            <p className="text-xs font-bold uppercase tracking-[0.14em]">History</p>
            <p className="text-[11px] text-muted-foreground">Undo or redo within 24 hours · Ctrl+Z / Ctrl+Shift+Z</p>
          </div>
          {err && <p className="border-b border-border px-3 py-2 text-xs font-semibold text-destructive">{err}</p>}
          <ul className="max-h-[60vh] overflow-y-auto">
            {list === null && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Loading…</li>}
            {list?.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No changes yet.</li>}
            {list?.map((a) => (
              <li key={a.grp} className={cn("flex items-center gap-2 border-b border-border px-3 py-2 last:border-0", a.undone && "opacity-55")}>
                <div className="min-w-0 flex-1">
                  <p className={cn("truncate text-sm", a.undone && "line-through")}>{a.label}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {timeAgo(a.at)}
                    {a.undone && " · undone"}
                  </p>
                </div>
                {a.canUndo && (
                  <button
                    type="button"
                    onClick={() => void run(a, a.undone)}
                    className="inline-flex shrink-0 items-center gap-1 border border-foreground px-2 py-1 text-xs font-semibold hover:bg-muted"
                  >
                    {a.undone ? <Redo2 className="h-3.5 w-3.5" /> : <Undo2 className="h-3.5 w-3.5" />}
                    {a.undone ? "Redo" : "Undo"}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {toast && (
        <div role="status" className="ui-pop fixed bottom-20 left-1/2 z-50 -translate-x-1/2 bg-foreground px-4 py-2 text-sm font-semibold text-background sm:bottom-6">
          {toast}
        </div>
      )}
    </div>
  );
}
