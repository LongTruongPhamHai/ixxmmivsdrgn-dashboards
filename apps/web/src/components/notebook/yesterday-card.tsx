"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { addDays, dayStats, formatDayVN, getDay, getToday, todayVN, type DayView } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { DayExport } from "./day-export";

const KEY = "yesterday-card-seen";

/** Sang ngày mới: hiện lại snapshot ngày hôm qua (task xong/tổng, task chưa xong, log, review). */
export function YesterdayCard({ onOpen }: { onOpen: (date: string) => void }) {
  const yesterday = addDays(todayVN(), -1);
  const [hidden, setHidden] = useState(() => typeof window !== "undefined" && localStorage.getItem(KEY) === yesterday);
  const [day, setDay] = useState<DayView | null>(null);
  useEffect(() => {
    let live = true;
    // Chạy get_today trước (dời task chưa xong sang hôm nay) rồi mới đọc hôm qua,
    // không thì có thể đọc trước khi task được dời và đếm sai.
    getToday(supabase)
      .catch(() => null)
      .then(() => getDay(supabase, yesterday))
      .then((d) => live && setDay(d))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [yesterday]);
  if (hidden || !day) return null;
  const s = dayStats(day);
  if (s.empty) return null;

  const close = () => {
    localStorage.setItem(KEY, yesterday);
    setHidden(true);
  };
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;

  return (
    <section className="ui-pop space-y-3 rounded-2xl border border-sky-500/40 bg-sky-500/5 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400">Yesterday in review</h2>
          <p className="text-xs text-muted-foreground">{formatDayVN(yesterday)}</p>
        </div>
        <DayExport day={day} />
        <button type="button" onClick={close} aria-label="Dismiss" className="rounded p-1 text-muted-foreground hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>

      {s.total > 0 && (
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold">
              {s.done}/{s.total} tasks done
            </span>
            <span className="text-xs text-muted-foreground">{pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-sky-500 transition-all" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Block title={`Not done (${s.unfinished.length})`}>
          {s.unfinished.length ? (
            s.unfinished.map((t, i) => (
              <li key={i} className="flex gap-1.5">
                <span className="text-rose-500">x</span> {t}
              </li>
            ))
          ) : (
            <li className="text-muted-foreground">{s.total ? "All done 🎉" : "No tasks"}</li>
          )}
        </Block>
        <Block title={`Log (${s.entries.length})`}>
          {s.entries.length ? (
            s.entries.map((e, i) => (
              <li key={i} className="flex gap-2">
                <span className="shrink-0 tabular-nums text-muted-foreground">{e.time}</span> <span className="min-w-0 break-words">{e.text}</span>
              </li>
            ))
          ) : (
            <li className="text-muted-foreground">No log</li>
          )}
        </Block>
        <Block title="Review">
          <li className={s.review ? "whitespace-pre-wrap" : "text-muted-foreground"}>{s.review || "No review written"}</li>
        </Block>
      </div>

      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => onOpen(yesterday)} className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted">
          Open yesterday
        </button>
        <button type="button" onClick={close} className="rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground">
          Got it
        </button>
      </div>
    </section>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 space-y-1.5">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</h3>
      <ul className="max-h-48 space-y-1 overflow-y-auto text-sm">{children}</ul>
    </div>
  );
}
