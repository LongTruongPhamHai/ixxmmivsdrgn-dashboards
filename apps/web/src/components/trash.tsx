"use client";

import { useCallback, useEffect, useState } from "react";
import { RotateCcw, Trash2 } from "lucide-react";
import { formatDate, getTrash, purgeItem, restoreItem, type TrashItem, errorMessage } from "@notebook/shared";
import { supabase } from "@/lib/supabase";

/** Profile → Recently deleted: khôi phục hoặc xoá hẳn (30 ngày gần nhất). */
export function Trash() {
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(() => void getTrash(supabase).then(setItems, (e) => setError(errorMessage(e))), []);
  useEffect(load, [load]);
  const act = (p: Promise<unknown>) => void p.then(load, (e) => setError(errorMessage(e)));

  if (error) return <p className="text-xs text-rose-500">{error}</p>;
  if (!items) return <p className="text-xs text-muted-foreground">Loading…</p>;
  if (!items.length) return <p className="text-xs text-muted-foreground">Nothing deleted in the last 30 days.</p>;
  return (
    <ul className="max-h-80 space-y-1 overflow-y-auto">
      {items.map((it) => (
        <li key={`${it.table}-${it.id}`} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/50">
          <span>{it.icon}</span>
          <span className="min-w-0 flex-1 truncate">
            {it.title} <span className="text-xs text-muted-foreground">· {it.label} · deleted {formatDate(it.deleted_at.slice(0, 10))}</span>
          </span>
          <button type="button" onClick={() => act(restoreItem(supabase, it))} className="flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-semibold hover:bg-muted">
            <RotateCcw className="h-3 w-3" /> Restore
          </button>
          <button
            type="button"
            aria-label="Delete forever"
            title="Delete forever"
            onClick={() => confirm(`Delete “${it.title}” forever? This cannot be undone.`) && act(purgeItem(supabase, it))}
            className="rounded-lg p-1.5 text-rose-500 hover:bg-muted"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </li>
      ))}
    </ul>
  );
}
