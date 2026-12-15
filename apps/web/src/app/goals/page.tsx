"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import {
  GOAL_CATEGORIES,
  getGoalGroups,
  saveGoalGroup,
  deleteGoalGroup,
  swapGoalGroups,
  LOCKED_GROUPS,
  type GoalGroup,
  deleteGoal,
  daysBetween,
  getGoals,
  goalPct,
  getNetSavings,
  goalMetricValue,
  GOAL_METRICS,
  formatVND,
  parseVND,
  groupDigits,
  type GoalMetric,
  groupGoals,
  saveGoal,
  todayVN,
  formatDate,
  parseYears,
  yearsLabel,
  getGoalTasks,
  goalTaskProgress,
  linkTask,
  searchTasksToLink,
  type GoalTask,
  type Goal,
  type GoalInput, errorMessage } from "@notebook/shared";
import { AppShell } from "@/components/app-shell";
import { SelectBar, SelectBox, useSelection, type Selection } from "@/components/select-bar";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { DateInput } from "@/components/ui/date-input";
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
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<string>("all");
  const [cats, setCats] = useState<GoalGroup[]>(GOAL_CATEGORIES);
  const [managing, setManaging] = useState(false);
  const loadCats = useCallback(() => void getGoalGroups(supabase).then(setCats, () => {}), []);
  useEffect(loadCats, [loadCats]);
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(errorMessage(e));

  const [tasks, setTasks] = useState<GoalTask[]>([]);
  const [net, setNet] = useState<number | null>(null);
  const load = useCallback(() => {
    void getGoals(supabase).then(setGoals, fail);
    void getNetSavings(supabase).then(setNet, () => setNet(null));
    void getGoalTasks(supabase).then(setTasks, fail);
  }, []);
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
  const allGroups = groupGoals(all, cats);
  const groups = filter === "all" ? allGroups : allGroups.filter((g) => g.id === filter);

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Long-term goals</h1>
        <p className="text-xs text-muted-foreground">
          {active.length} active · {all.filter((g) => g.status === "done").length} achieved
        </p>
      </header>

      {error && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-600">{error}</p>}

      {(editing || adding) && (
        <section className="rounded-2xl border border-border bg-card p-4">
          <GoalForm
            key={editing?.id ?? "new"}
            goal={editing}
            groups={cats}
            onSave={(d, id) => (save(d, id), setAdding(false))}
            onCancel={() => (setEditing(null), setAdding(false))}
          />
        </section>
      )}
      {managing && <GroupManager groups={cats} counts={Object.fromEntries(allGroups.map((g) => [g.id, g.goals.length]))} onChange={() => (loadCats(), load())} onClose={() => setManaging(false)} onError={fail} />}

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {!editing && !adding && (
            <button type="button" onClick={() => setAdding(true)} className="bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
              + New goal
            </button>
          )}
          <button type="button" onClick={() => setManaging((m) => !m)} aria-expanded={managing} className="border border-foreground px-3 py-2 text-sm font-semibold hover:bg-muted">
            ⚙ Groups
          </button>
          <SelectBar sel={sel} allIds={groups.flatMap((g) => g.goals.map((x) => x.id))} onDelete={removeMany} noun="goal" className="ml-auto" />
        </div>
        {/* Lọc theo nhóm: tab gạch chân, chỉ hiện nhóm có mục tiêu, kèm số lượng */}
        <nav aria-label="Filter by group" className="-mx-1 flex overflow-x-auto border-b border-border">
          {[{ id: "all", label: "All", icon: "", count: all.length }, ...allGroups.map((g) => ({ id: g.id, label: g.label, icon: g.icon, count: g.goals.length }))].map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilter(c.id)}
              aria-pressed={filter === c.id}
              className={cn(
                "-mb-px shrink-0 whitespace-nowrap border-b-2 px-3 py-2 text-xs font-semibold",
                filter === c.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {c.icon && <span className="mr-1">{c.icon}</span>}
              {c.label}
              <span className="ml-1.5 tabular-nums text-muted-foreground">{c.count}</span>
            </button>
          ))}
        </nav>
      </div>

      {goals === null ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">No goals yet. Add your first one above.</p>
      ) : (
        <div className="space-y-8">
          {[groups.filter((g) => g.id === "vision"), groups.filter((g) => g.id !== "vision")].filter((l) => l.length).map((list, i) => (
        <div key={i} className={list[0].id === "vision" ? "grid gap-4" : "gap-8 md:columns-2 [&>section]:mb-6 [&>section]:break-inside-avoid"}>
          {list[0].id !== "vision" && groups.some((g) => g.id === "vision") && <p className="mb-4 font-heading text-2xl font-black italic [column-span:all]">Goals</p>}
          {list.map((grp) => (
            <section key={grp.id} className={cn("rounded-2xl border border-border bg-card p-4", grp.id === "vision" && "md:col-span-2 bg-muted/40")}>
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-muted-foreground">
                {grp.icon} {grp.label}
              </h2>
              {"hint" in grp && <p className="-mt-2 mb-3 text-xs italic text-muted-foreground">{grp.hint as string}</p>}
              <ul className={grp.id === "vision" ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-3" : "space-y-3"}>
                {grp.goals.map((g) => (
                  <GoalItem key={g.id} net={net} sel={sel} goal={g} tasks={tasks.filter((t) => t.goal_id === g.id)} onLink={(t, id) => void linkTask(supabase, t, id).then(load, fail)} onPatch={(p) => save(p, g.id)} onEdit={() => setEditing(g)} onDelete={() => remove(g)} />
                ))}
              </ul>
            </section>
          ))}
        </div>
          ))}
        </div>
      )}
    </main>
  );
}

function GoalForm({ goal, groups, onSave, onCancel }: { goal: Goal | null; groups: GoalGroup[]; onSave: (d: GoalInput, id?: string) => void; onCancel: () => void }) {
  const formRef = useScrollIntoView<HTMLFormElement>(!!goal);
  const [title, setTitle] = useState(goal?.title ?? "");
  const [category, setCategory] = useState(goal?.category ?? "finance");
  const [target, setTarget] = useState(goal?.target_date ?? "");
  const [years, setYears] = useState(goal ? yearsLabel(goal) : "");
  const [notes, setNotes] = useState(goal?.notes ?? "");
  const [track, setTrack] = useState(goal?.track_progress ?? false);
  const [metric, setMetric] = useState<GoalMetric | "">(goal?.metric ?? "");
  const [targetAmt, setTargetAmt] = useState(goal?.target_amount ? groupDigits(String(goal.target_amount)) : "");
  const [curAmt, setCurAmt] = useState(goal?.current_amount ? groupDigits(String(goal.current_amount)) : "");
  const [startAmt, setStartAmt] = useState(goal?.start_amount ? groupDigits(String(goal.start_amount)) : "");
  const isMoney = category === "finance" && metric !== "";
  const moneyOk = !isMoney || parseVND(targetAmt) !== null;
  const yrs = parseYears(years);

  return (
    <form
      ref={formRef}
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim() || !yrs || !moneyOk) return;
        onSave(
          {
            title: title.trim(), category, target_date: target || null, ...yrs, notes: notes.trim(),
            track_progress: category !== "vision" && (isMoney || track),
            metric: isMoney ? (metric as GoalMetric) : null,
            target_amount: isMoney ? parseVND(targetAmt) : null,
            current_amount: isMoney && metric === "salary" ? (parseVND(curAmt) ?? 0) : null,
            start_amount: isMoney && metric === "savings" ? (parseVND(startAmt) ?? 0) : 0,
          },
          goal?.id,
        );
        if (!goal) (setMetric(""), setTargetAmt(""), setCurAmt(""), setStartAmt(""));
        if (!goal) (setTitle(""), setTarget(""), setYears(""), setNotes(""), setTrack(false));
      }}
    >
      <p className="text-sm font-semibold">{goal ? "Edit goal" : "New goal"}</p>
      <div className="flex flex-wrap gap-2">
        <select value={category} onChange={(e) => setCategory(e.target.value)} className={input}>
          {groups.map((c) => (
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
        <DateInput clearable value={target} onChange={(v) => setTarget(v)} title="Target date (optional)" className={input} />
      </div>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
        placeholder="Why it matters, plan, milestones… (optional)"
        className={cn(input, "w-full")}
      />
      {category === "finance" && (
        <div className="space-y-2 border-l-2 border-primary pl-3">
          <p className="text-xs font-bold uppercase tracking-[0.14em]">Measure in money</p>
          <div role="radiogroup" className="flex flex-wrap border border-foreground text-xs font-semibold">
            {[{ id: "" as const, label: "No" }, ...GOAL_METRICS].map((m) => (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={metric === m.id}
                onClick={() => setMetric(m.id)}
                className={cn("flex-1 whitespace-nowrap px-3 py-2 not-last:border-r not-last:border-foreground", metric === m.id ? "bg-foreground text-background" : "hover:bg-muted")}
              >
                {m.label}
              </button>
            ))}
          </div>
          {isMoney && (
            <>
              <p className="text-xs text-muted-foreground">{GOAL_METRICS.find((m) => m.id === metric)?.hint}</p>
              <div className="flex flex-wrap gap-2">
                <input inputMode="numeric" value={targetAmt} onChange={(e) => setTargetAmt(groupDigits(e.target.value))} placeholder={metric === "salary" ? "Target salary / month" : "Target amount"} className={cn(input, "w-48", !moneyOk && targetAmt && "border-rose-500")} />
                {metric === "salary" ? (
                  <input inputMode="numeric" value={curAmt} onChange={(e) => setCurAmt(groupDigits(e.target.value))} placeholder="Current salary / month" className={cn(input, "w-48")} />
                ) : (
                  <input inputMode="numeric" value={startAmt} onChange={(e) => setStartAmt(groupDigits(e.target.value))} placeholder="Starting balance (optional)" title="Money you already had before logging in this app" className={cn(input, "w-48")} />
                )}
              </div>
            </>
          )}
        </div>
      )}
      {category !== "vision" && !isMoney && <label className="flex items-center gap-2 text-xs">
        <input type="checkbox" checked={track} onChange={(e) => setTrack(e.target.checked)} />
        <span>
          <b>Track progress</b> with a progress bar. Link related tasks to fill it automatically, or move the slider yourself.
        </span>
      </label>}
      <div className="flex gap-2">
        <button type="submit" className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
          {goal ? "Save" : "Add goal"}
        </button>
        {!goal && (
          <button
            type="button"
            onClick={() => (setTitle(""), setTarget(""), setYears(""), setNotes(""), setTrack(false))}
            className="rounded-lg border border-border px-4 py-2 text-sm text-muted-foreground hover:bg-muted"
          >
            Reset
          </button>
        )}
        {(
          <button type="button" onClick={onCancel} className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-muted">
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function GoalItem({
  goal: g,
  net,
  sel,
  tasks,
  onLink,
  onPatch,
  onEdit,
  onDelete,
}: {
  goal: Goal;
  net: number | null;
  sel: Selection;
  tasks: GoalTask[];
  onLink: (t: GoalTask, goalId: string | null) => void;
  onPatch: (p: GoalInput) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [linking, setLinking] = useState(false);
  const [showTasks, setShowTasks] = useState(false);
  const auto = goalTaskProgress(tasks);
  const [progress, setProgress] = useState(g.progress);
  useEffect(() => setProgress(g.progress), [g.progress]);
  const done = g.status === "done";
  const dropped = g.status === "dropped";
  const left = g.target_date ? daysBetween(todayVN(), g.target_date) : null;
  const money = goalMetricValue(g, net);

  return (
    <li className={cn("group space-y-1.5 rounded-xl border border-border/60 p-3", (done || dropped) && "opacity-60")}>
      <div className="flex items-start gap-2">
        <SelectBox sel={sel} id={g.id} />
        {!sel.on && g.category !== "vision" && (
          <input
            type="checkbox"
            checked={done}
            disabled={dropped}
            onChange={() => onPatch(done ? { status: "active" } : { status: "done", progress: 100 })}
            aria-label={done ? "Mark not achieved" : "Mark achieved"}
            title={done ? "Achieved: untick to reopen" : "Tick when the goal is really achieved (100%)"}
            className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
          />
        )}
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
      {money && (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden bg-muted">
              <div className="h-full bg-primary" style={{ width: `${goalPct(money.pct, done)}%` }} />
            </div>
            <span className="text-xs font-semibold tabular-nums">{goalPct(money.pct, done)}%</span>
          </div>
          <p className="text-xs text-muted-foreground tabular-nums">
            {g.metric === "salary" ? "Salary now" : "Saved"} <b className="text-foreground">{formatVND(money.current)}</b> / {formatVND(money.target)}
            {money.current < money.target && <> · {formatVND(money.target - money.current)} to go</>}
            {g.metric === "savings" && <> · from Expenses{g.start_amount ? ` + ${formatVND(g.start_amount)} start` : ""}</>}
          </p>
          {g.metric === "salary" && !done && !dropped && <SalaryEdit value={g.current_amount ?? 0} onSave={(v) => onPatch({ current_amount: v })} />}
        </div>
      )}
      {!money && g.track_progress && g.category !== "vision" && (tasks.length > 0 ? (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${goalPct(auto.pct, done)}%` }} />
            </div>
            <span className="text-right text-xs font-semibold tabular-nums">
              {auto.done}/{auto.total}{auto.missed ? ` · ${auto.missed} not done` : ""} · {goalPct(auto.pct, done)}%
            </span>
          </div>
          <button type="button" onClick={() => setShowTasks((v) => !v)} aria-expanded={showTasks} className="text-xs font-semibold text-muted-foreground hover:text-foreground">
            {showTasks ? "▾ Hide" : "▸ Show"} {tasks.length} linked task{tasks.length > 1 ? "s" : ""}
          </button>
          {showTasks && <ul className="space-y-0.5 text-xs">
            {tasks.map((t) => (
              <li key={t.id} className="group/t flex items-center gap-1.5">
                <span title={t.status === "done" ? "Done" : t.status === "dropped" ? "Not done" : "To do"} className={t.status === "done" ? "text-emerald-500" : t.status === "dropped" ? "text-rose-500" : "text-muted-foreground"}>
                  {t.status === "done" ? "✓" : t.status === "dropped" ? "✗" : "☐"}
                </span>
                <span className={cn("min-w-0 flex-1 truncate", t.status !== "done" && "text-muted-foreground")}>{t.title}</span>
                <span className="text-muted-foreground">{formatDate(t.planned_for)}</span>
                <button type="button" aria-label="Unlink task" onClick={() => onLink(t, null)} className="rounded p-0.5 text-muted-foreground opacity-0 hover:bg-muted group-hover/t:opacity-100">
                  <X className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>}
        </div>
      ) : (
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
          <span className="w-9 text-right text-xs font-semibold tabular-nums">{goalPct(progress, done)}%</span>
        </div>
      ))}
      {!money && g.track_progress && g.category !== "vision" && !done && !dropped && (
        <>
          <button type="button" onClick={() => setLinking((o) => !o)} className="text-xs font-semibold text-primary hover:underline">
            {linking ? "Close" : "🔗 Link tasks"}
          </button>
          {linking && <TaskPicker linked={tasks} onPick={(t) => onLink(t, g.id)} />}
        </>
      )}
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

/** Tìm task (theo tên) để gắn vào mục tiêu. */
function TaskPicker({ linked, onPick }: { linked: GoalTask[]; onPick: (t: GoalTask) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<GoalTask[]>([]);
  useEffect(() => {
    const id = setTimeout(() => void searchTasksToLink(supabase, q).then(setRes, () => setRes([])), 250);
    return () => clearTimeout(id);
  }, [q]);
  const has = new Set(linked.map((t) => `${t.title}|${t.original_date}`));
  const list = res.filter((t) => !has.has(`${t.title}|${t.original_date}`));
  return (
    <div className="space-y-1.5 rounded-lg border border-border p-2">
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your tasks…" className="w-full rounded-md border border-border bg-background px-2 py-1 text-xs" />
      <ul className="max-h-48 space-y-0.5 overflow-y-auto text-xs">
        {list.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => onPick(t)} className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left hover:bg-muted">
              <span className="text-muted-foreground">{t.status === "done" ? "✓" : "☐"}</span>
              <span className="min-w-0 flex-1 truncate">{t.title}</span>
              {t.goal_id && <span className="text-amber-500" title="Linked to another goal (will move here)">↺</span>}
              <span className="text-muted-foreground">{formatDate(t.planned_for)}</span>
            </button>
          </li>
        ))}
        {!list.length && <li className="px-1.5 py-1 text-muted-foreground">No tasks found</li>}
      </ul>
    </div>
  );
}

function SalaryEdit({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(groupDigits(String(value)));
  if (!open)
    return (
      <button type="button" onClick={() => (setV(groupDigits(String(value))), setOpen(true))} className="text-xs font-semibold text-primary hover:underline">
        ✎ Update salary
      </button>
    );
  return (
    <form
      className="flex flex-wrap gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const n = parseVND(v);
        if (n === null) return;
        onSave(n);
        setOpen(false);
      }}
    >
      <input autoFocus inputMode="numeric" value={v} onChange={(e) => setV(groupDigits(e.target.value))} className={cn(input, "w-40")} aria-label="Current salary" />
      <button type="submit" className="bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">Save</button>
      <button type="button" onClick={() => setOpen(false)} className="text-xs text-muted-foreground hover:underline">Cancel</button>
    </form>
  );
}

/** Quản lý nhóm mục tiêu: đổi emoji / tên, sắp xếp, thêm, xoá nhóm tự tạo. */
function GroupManager({
  groups,
  counts,
  onChange,
  onClose,
  onError,
}: {
  groups: GoalGroup[];
  counts: Record<string, number>;
  onChange: () => void;
  onClose: () => void;
  onError: (e: Error) => void;
}) {
  const [icon, setIcon] = useState("");
  const [label, setLabel] = useState("");
  const run = (p: Promise<unknown>) => void p.then(onChange, onError);
  const movable = groups.filter((g) => g.id !== "vision" && g.id !== "other");

  return (
    <section className="space-y-3 border-l-2 border-primary pl-4">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-[0.14em]">Goal groups</p>
        <button type="button" onClick={onClose} className="text-xs font-semibold text-muted-foreground hover:text-foreground hover:underline">
          Done
        </button>
      </div>
      <ul className="divide-y divide-border border-y border-border">
        {groups.map((g) => {
          const i = movable.findIndex((x) => x.id === g.id);
          return (
            <li key={g.id} className="flex items-center gap-2 py-1.5">
              <input
                defaultValue={g.icon}
                onBlur={(e) => e.target.value !== g.icon && run(saveGoalGroup(supabase, { ...g, icon: e.target.value }))}
                aria-label="Emoji"
                className={cn(input, "w-12 text-center")}
              />
              <input
                defaultValue={g.label}
                onBlur={(e) => e.target.value.trim() && e.target.value !== g.label && run(saveGoalGroup(supabase, { ...g, label: e.target.value }))}
                aria-label="Group name"
                className={cn(input, "min-w-0 flex-1")}
              />
              <span className="w-8 text-right text-xs tabular-nums text-muted-foreground" title="Goals in this group">{counts[g.id] ?? 0}</span>
              <button type="button" aria-label="Move up" disabled={i <= 0} onClick={() => run(swapGoalGroups(supabase, g, movable[i - 1]))} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-25">
                ↑
              </button>
              <button type="button" aria-label="Move down" disabled={i < 0 || i >= movable.length - 1} onClick={() => run(swapGoalGroups(supabase, g, movable[i + 1]))} className="p-1 text-muted-foreground hover:text-foreground disabled:opacity-25">
                ↓
              </button>
              {LOCKED_GROUPS.includes(g.id) ? (
                <span className="w-6 text-center text-xs text-muted-foreground" title="Built-in group with special behaviour: can be renamed, not deleted">🔒</span>
              ) : (
                <button
                  type="button"
                  aria-label={`Delete ${g.label}`}
                  onClick={() => confirm(`Delete group "${g.label}"?${counts[g.id] ? ` Its ${counts[g.id]} goal(s) move to Other.` : ""}`) && run(deleteGoalGroup(supabase, g.id))}
                  className="w-6 text-center text-rose-500 hover:text-rose-600"
                >
                  ✕
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!label.trim()) return;
          const order = Math.max(0, ...groups.filter((g) => g.id !== "other").map((g) => g.sort_order)) + 1;
          run(saveGoalGroup(supabase, { label, icon, sort_order: order }));
          setIcon("");
          setLabel("");
        }}
      >
        <input value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="🎯" aria-label="Emoji" className={cn(input, "w-12 text-center")} />
        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="New group, e.g. Travel" className={cn(input, "min-w-0 flex-1")} />
        <button type="submit" disabled={!label.trim()} className="bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          Add
        </button>
      </form>
    </section>
  );
}
