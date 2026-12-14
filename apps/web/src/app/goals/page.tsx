"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import {
  GOAL_CATEGORIES,
  deleteGoal,
  daysBetween,
  getGoals,
  groupGoals,
  saveGoal,
  todayVN,
  formatDate,
  parseYears,
  yearsLabel,
  type Goal,
  type GoalInput,
} from "@notebook/shared";
import { AppShell } from "@/components/app-shell";
import { SelectBar, SelectBox, useSelection, type Selection } from "@/components/select-bar";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { useScrollIntoView } from "@/lib/use-scroll-into-view";

export default function GoalsPage() {
  return (
    <AppShell>
      <GoalsView />
    </AppShell>
  );
}

const input = "rounded-lg border border-border bg-background px-3 py-2 text-sm";

function GoalsView() {
  const [goals, setGoals] = useState<Goal[] | null>(null);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [filter, setFilter] = useState<string>("all");
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

  const load = useCallback(() => void getGoals(supabase).then(setGoals, fail), []);
  useEffect(load, [load]);

  const save = async (data: GoalInput, id?: string) => {
    try {
      await saveGoal(supabase, data, id);
      setEditing(null);
      load();
    } catch (e) {
      fail(e);
    }
  };

  const remove = async (g: Goal) => {
    if (!confirm(`Delete “${g.title}”?`)) return;
    await deleteGoal(supabase, g.id).catch(fail);
    load();
  };

  const sel = useSelection();
  const removeMany = async (ids: string[]) => {
    await Promise.all(ids.map((id) => deleteGoal(supabase, id))).catch(fail);
    load();
  };

  const all = goals ?? [];
  const active = all.filter((g) => g.status === "active");
  const groups = groupGoals(filter === "all" ? all : all.filter((g) => g.category === filter));

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Long-term goals</h1>
        <p className="text-xs text-muted-foreground">
          {active.length} active · {all.filter((g) => g.status === "done").length} achieved
        </p>
      </header>

      {error && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-600">{error}</p>}

      <section className="rounded-2xl border border-border bg-card p-4">
        <GoalForm key={editing?.id ?? "new"} goal={editing} onSave={save} onCancel={() => setEditing(null)} />
      </section>

      <div className="flex flex-wrap items-center gap-2">
        {[{ id: "all", label: "All", icon: "" }, ...GOAL_CATEGORIES].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setFilter(c.id)}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-semibold",
              filter === c.id ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted",
            )}
          >
            {c.icon} {c.label}
          </button>
        ))}
        <SelectBar sel={sel} allIds={groups.flatMap((g) => g.goals.map((x) => x.id))} onDelete={removeMany} noun="goal" className="ml-auto" />
      </div>

      {goals === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">No goals yet. Add your first one above.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map((grp) => (
            <section key={grp.id} className="rounded-2xl border border-border bg-card p-4">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted-foreground">
                {grp.icon} {grp.label}
              </h2>
              <ul className="space-y-3">
                {grp.goals.map((g) => (
                  <GoalItem key={g.id} sel={sel} goal={g} onPatch={(p) => save(p, g.id)} onEdit={() => setEditing(g)} onDelete={() => remove(g)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </main>
  );
}

function GoalForm({ goal, onSave, onCancel }: { goal: Goal | null; onSave: (d: GoalInput, id?: string) => void; onCancel: () => void }) {
  const formRef = useScrollIntoView<HTMLFormElement>(!!goal);
  const [title, setTitle] = useState(goal?.title ?? "");
  const [category, setCategory] = useState(goal?.category ?? "finance");
  const [target, setTarget] = useState(goal?.target_date ?? "");
  const [years, setYears] = useState(goal ? yearsLabel(goal) : "");
  const [notes, setNotes] = useState(goal?.notes ?? "");
  const yrs = parseYears(years);

  return (
    <form
      ref={formRef}
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim() || !yrs) return;
        onSave({ title: title.trim(), category, target_date: target || null, ...yrs, notes: notes.trim() }, goal?.id);
        if (!goal) (setTitle(""), setTarget(""), setYears(""), setNotes(""));
      }}
    >
      <p className="text-sm font-semibold">{goal ? "Edit goal" : "New goal"}</p>
      <div className="flex flex-wrap gap-2">
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={input}>
          {GOAL_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.label}
            </option>
          ))}
        </select>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Save 200 million VND" className={cn(input, "min-w-0 flex-1")} />
        <input
          value={years}
          onChange={(e) => setYears(e.target.value)}
          placeholder="Years, e.g. 3-5"
          title="Estimated years to reach it (optional): 3 or 3-5"
          className={cn(input, "w-32", !yrs && "border-rose-500")}
        />
        <input type="date" value={target} onChange={(e) => setTarget(e.target.value)} title="Target date (optional)" className={input} />
      </div>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
        placeholder="Why it matters, plan, milestones… (optional)"
        className={cn(input, "w-full")}
      />
      <div className="flex gap-2">
        <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
          {goal ? "Save" : "Add goal"}
        </button>
        {goal && (
          <button type="button" onClick={onCancel} className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-muted">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function GoalItem({ goal: g, sel, onPatch, onEdit, onDelete }: { goal: Goal; sel: Selection; onPatch: (p: GoalInput) => void; onEdit: () => void; onDelete: () => void }) {
  const [progress, setProgress] = useState(g.progress);
  useEffect(() => setProgress(g.progress), [g.progress]);
  const done = g.status === "done";
  const dropped = g.status === "dropped";
  const left = g.target_date ? daysBetween(todayVN(), g.target_date) : null;

  return (
    <li className={cn("group space-y-1.5 rounded-xl border border-border/60 p-3", (done || dropped) && "opacity-60")}>
      <div className="flex items-start gap-2">
        <SelectBox sel={sel} id={g.id} />
        <p className={cn("min-w-0 flex-1 text-sm font-semibold", dropped && "line-through")}>
          {done && "🏆 "}
          {g.title}
        </p>
        <div className="flex shrink-0 opacity-0 transition-opacity group-hover:opacity-100">
          <Icon label={done ? "Mark active" : "Achieved"} onClick={() => onPatch(done ? { status: "active" } : { status: "done", progress: 100 })}>
            {done ? <RotateCcw className="h-3.5 w-3.5" /> : <Check className="h-3.5 w-3.5" />}
          </Icon>
          {!done && (
            <Icon label={dropped ? "Restore" : "Drop"} onClick={() => onPatch({ status: dropped ? "active" : "dropped" })}>
              {dropped ? <RotateCcw className="h-3.5 w-3.5" /> : <X className="h-3.5 w-3.5" />}
            </Icon>
          )}
          <Icon label="Edit" onClick={onEdit}>
            <Pencil className="h-3.5 w-3.5" />
          </Icon>
          <Icon label="Delete" onClick={onDelete}>
            <Trash2 className="h-3.5 w-3.5 text-rose-500" />
          </Icon>
        </div>
      </div>
      {g.notes && <p className="whitespace-pre-wrap text-xs text-muted-foreground">{g.notes}</p>}
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={progress}
          disabled={done || dropped}
          onChange={(e) => setProgress(Number(e.target.value))}
          onPointerUp={() => progress !== g.progress && onPatch({ progress })}
          onKeyUp={() => progress !== g.progress && onPatch({ progress })}
          className="h-1.5 flex-1 accent-primary"
          aria-label="Progress"
        />
        <span className="w-9 text-right text-xs font-semibold tabular-nums">{progress}%</span>
      </div>
      {g.years_from != null && !done && !dropped && (
        <p className="text-[11px] font-semibold text-muted-foreground">⏳ ~{yearsLabel(g)} years</p>
      )}
      {left !== null && !done && !dropped && (
        <p className={cn("text-[11px] font-semibold", left < 0 ? "text-rose-500" : "text-muted-foreground")}>
          🎯 {formatDate(g.target_date!)} · {left < 0 ? `${-left} days overdue` : `${left} days left`}
        </p>
      )}
    </li>
  );
}

function Icon({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} onClick={onClick} className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground">
      {children}
    </button>
  );
}
