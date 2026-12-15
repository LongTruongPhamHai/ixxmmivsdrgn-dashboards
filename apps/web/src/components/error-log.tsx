"use client";

import { useEffect, useState } from "react";
import { clearErrorLogs, getErrorLogs, timeAgo, type ErrorLog } from "@notebook/shared";
import { supabase } from "@/lib/supabase";

/** Profile: các lỗi gần đây (web + Android) để xem lại / gửi khi cần sửa. */
export function ErrorLogList() {
  const [list, setList] = useState<ErrorLog[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const load = () => void getErrorLogs(supabase).then(setList, () => setList([]));
  useEffect(load, []);
  return (
    <div className="space-y-2 text-sm">
      <p className="text-xs text-muted-foreground">Errors from this web app and the Android app, newest first.</p>
      {list === null && <p className="text-muted-foreground">Loading…</p>}
      {list?.length === 0 && <p className="text-muted-foreground">No errors recorded. 🎉</p>}
      <ul className="divide-y divide-border">
        {list?.map((e) => (
          <li key={e.id} className="py-2">
            <button type="button" onClick={() => setOpen(open === e.id ? null : e.id)} className="block w-full text-left">
              <span className="font-semibold">{e.message}</span>
              <span className="block text-[11px] text-muted-foreground">
                {timeAgo(e.at)} · {e.platform}
                {e.context && ` · ${e.context}`}
                {e.url && ` · ${e.url}`}
              </span>
            </button>
            {open === e.id && e.detail && <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap border border-border p-2 text-[11px]">{e.detail}</pre>}
          </li>
        ))}
      </ul>
      {!!list?.length && (
        <button type="button" onClick={() => confirm("Clear all error records?") && void clearErrorLogs(supabase).then(load)} className="text-xs font-semibold text-destructive hover:underline">
          Clear all
        </button>
      )}
    </div>
  );
}
