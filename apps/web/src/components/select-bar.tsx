"use client";

import { useState } from "react";
import { CheckSquare, Square, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Chế độ chọn nhiều để xoá một lượt. */
export function useSelection() {
  const [on, setOn] = useState(false);
  const [ids, setIds] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setIds((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const stop = () => (setOn(false), setIds(new Set()));
  return { on, ids, has: (id: string) => ids.has(id), toggle, start: () => setOn(true), stop, setIds };
}
export type Selection = ReturnType<typeof useSelection>;

/** Nút "Select" khi chưa chọn; khi đang chọn: số đã chọn, chọn tất cả, xoá, huỷ. */
export function SelectBar({
  sel,
  allIds,
  onDelete,
  noun = "item",
  className,
}: {
  sel: Selection;
  allIds: string[];
  onDelete: (ids: string[]) => Promise<unknown> | void;
  noun?: string;
  className?: string;
}) {
  const [busy, setBusy] = useState(false);
  if (!allIds.length && !sel.on) return null;
  const btn = "flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted disabled:opacity-50";

  if (!sel.on)
    return (
      <button type="button" onClick={sel.start} className={cn(btn, className)} title={`Select ${noun}s to delete`}>
        <CheckSquare className="h-3.5 w-3.5" /> Select
      </button>
    );

  const n = sel.ids.size;
  const all = n === allIds.length && n > 0;
  return (
    <div className={cn("ui-fade flex flex-wrap items-center gap-1.5", className)}>
      <span className="text-xs font-semibold text-muted-foreground">{n} selected</span>
      <button type="button" className={btn} onClick={() => sel.setIds(new Set(all ? [] : allIds))}>
        {all ? "None" : "All"}
      </button>
      <button
        type="button"
        disabled={!n || busy}
        className={cn(btn, "border-rose-500/40 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400")}
        onClick={async () => {
          if (!confirm(`Delete ${n} ${noun}${n > 1 ? "s" : ""}?`)) return;
          setBusy(true);
          try {
            await onDelete([...sel.ids]);
            sel.stop();
          } finally {
            setBusy(false);
          }
        }}
      >
        <Trash2 className="h-3.5 w-3.5" /> Delete {n || ""}
      </button>
      <button type="button" className={btn} onClick={sel.stop} aria-label="Cancel selection">
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/** Ô tick của một dòng khi đang chọn. */
export function SelectBox({ sel, id }: { sel: Selection; id: string }) {
  if (!sel.on) return null;
  const on = sel.has(id);
  return (
    <button
      type="button"
      onClick={(e) => (e.stopPropagation(), sel.toggle(id))}
      aria-label={on ? "Unselect" : "Select"}
      className={cn("ui-pop shrink-0", on ? "text-primary" : "text-muted-foreground")}
    >
      {on ? <CheckSquare className="h-4 w-4" /> : <Square className="h-4 w-4" />}
    </button>
  );
}
