"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Pause, Play, Plus, Trash2 } from "lucide-react";
import {
  addRecurringTask,
  deleteRecurringTask,
  getRecurringTasks,
  updateRecurringTask,
  type RecurringTask,
  type TaskPriority, errorMessage } from "@notebook/shared";
import { InlineMarkdown } from "@/components/markdown";
import { supabase } from "@/lib/supabase";
import { SelectBar, SelectBox, useSelection, type Selection } from "@/components/select-bar";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ALL = [1, 2, 3, 4, 5, 6, 7];

function scheduleLabel(days: number[]) {
  if (days.length === 7) return "Every day";
  const s = [...days].sort().join();
  if (s === "1,2,3,4,5") return "Weekdays";
  if (s === "6,7") return "Weekends";
  return [...days].sort().map((d) => DAYS[d - 1]).join(", ");
}

function DayChips({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {ALL.map((d) => {
        const on = value.includes(d);
        return (
          <button
            key={d}
            type="button"
            onClick={() => {
              const next = on ? value.filter((x) => x !== d) : [...value, d];
              if (next.length) onChange(next);
            }}
            className={`rounded-lg border px-2 py-1 text-xs font-semibold ${
              on ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-muted"
            }`}
          >
            {DAYS[d - 1]}
          </button>
        );
      })}
    </div>
  );
}

/** Cài đặt task hằng ngày. onChanged: tải lại ngày đang xem (bản hôm nay có thể vừa được tạo). */
export function DailyTasks({ onChanged }: { onChanged?: () => void }) {
  const [items, setItems] = useState<RecurringTask[] | null>(null);
  const [title, setTitle] = useState("");
  const [days, setDays] = useState<number[]>(ALL);
  const [priority, setPriority] = useState<TaskPriority>("normal");
  const [error, setError] = useState("");

  const load = () => getRecurringTasks(supabase).then(setItems, (e: Error) => setError(errorMessage(e)));
  useEffect(() => {
    void load();
  }, []);

  const run = async (fn: () => Promise<unknown>) => {
    setError("");
    try {
      await fn();
      await load();
      onChanged?.();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    void run(async () => {
      await addRecurringTask(supabase, { title: t, weekdays: days, priority });
      setTitle("");
    });
  };

  const sel = useSelection();

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="space-y-2">
        <div className="flex gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. TOEIC: Do daily exercise on the app"
            className="min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-sm"
          />
          <button type="submit" className="flex items-center gap-1 rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <DayChips value={days} onChange={setDays} />
          <select
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
          >
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </div>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <SelectBar
        sel={sel}
        allIds={(items ?? []).map((r) => r.id)}
        onDelete={(ids) => run(() => Promise.all(ids.map((id) => deleteRecurringTask(supabase, id))))}
        noun="daily task"
        className="justify-end"
      />

      {items === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No daily tasks yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((r) => (
            <DailyRow key={r.id} r={r} run={run} sel={sel} />
          ))}
        </ul>
      )}
    </div>
  );
}

function DailyRow({ r, run, sel }: { r: RecurringTask; run: (fn: () => Promise<unknown>) => Promise<void>; sel: Selection }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(r.title);

  const saveTitle = () => {
    setEditing(false);
    const t = title.trim();
    if (t && t !== r.title) void run(() => updateRecurringTask(supabase, r.id, { title: t }));
    else setTitle(r.title);
  };

  return (
    <li className={`space-y-2 py-3 ${r.active ? "" : "opacity-60"}`}>
      <div className="flex items-center gap-2">
        <SelectBox sel={sel} id={r.id} />
        {editing ? (
          <input
            autoFocus
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={saveTitle}
            onKeyDown={(e) => e.key === "Enter" && saveTitle()}
            className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1 text-sm"
          />
        ) : (
          <button type="button" onClick={() => setEditing(true)} className="min-w-0 flex-1 text-left text-sm font-medium">
            {r.priority === "high" && <span className="mr-1 text-destructive">!</span>}
            <InlineMarkdown text={r.title} />
          </button>
        )}
        <span className="shrink-0 text-xs text-muted-foreground">{r.active ? scheduleLabel(r.weekdays) : "Paused"}</span>
        <button
          type="button"
          title={r.active ? "Pause" : "Resume"}
          onClick={() => void run(() => updateRecurringTask(supabase, r.id, { active: !r.active }))}
          className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {r.active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button
          type="button"
          title="Delete"
          onClick={() => {
            if (confirm(`Delete daily task "${r.title}"? Copies on past days stay.`)) void run(() => deleteRecurringTask(supabase, r.id));
          }}
          className="rounded p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
      <DayChips value={r.weekdays} onChange={(weekdays) => void run(() => updateRecurringTask(supabase, r.id, { weekdays }))} />
    </li>
  );
}

