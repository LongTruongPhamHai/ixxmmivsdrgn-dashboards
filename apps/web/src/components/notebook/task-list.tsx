"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { Ban, CalendarClock, Hourglass, Check, Flag, GripVertical, Play, RotateCcw, Trash2 } from "lucide-react";
import {
  addTask,
  todayVN,
  daysBetween,
  deleteTask,
  updateTask,
  type DateString,
  type Task,
  type TaskPatch,
  type TaskPriority,
  orderTasks,
  formatShortDate, errorMessage } from "@notebook/shared";
import { TaskTitleInput } from "./task-title-input";
import { InlineMarkdown } from "@/components/markdown";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { SelectBar, SelectBox, useSelection } from "@/components/select-bar";

interface Props {
  date: DateString;
  tasks: Task[];
  /** false = ngày đã qua, chỉ xem. */
  editable: boolean;
  onTasksChange: (tasks: Task[]) => void;
  onError: (message: string) => void;
}

const nextPriority: Record<TaskPriority, TaskPriority> = { low: "normal", normal: "high", high: "low" };
/** "01/12" từ "2026-12-01". */
const shortDay = (d: string) => formatShortDate(d);

const priorityLabel: Record<TaskPriority, string> = { low: "Low", normal: "Normal", high: "High" };

export function TaskList({ date, tasks, editable, onTasksChange, onError }: Props) {
  const [newTitle, setNewTitle] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);

  const fail = (e: unknown) => onError(errorMessage(e));

  // Cập nhật lạc quan: đổi giao diện ngay, gọi API sau, lỗi thì trả lại như cũ.
  const patch = async (task: Task, changes: TaskPatch) => {
    const before = tasks;
    onTasksChange(tasks.map((t) => (t.id === task.id ? { ...t, ...changes } : t)));
    try {
      const saved = await updateTask(supabase, task.id, changes);
      onTasksChange(before.map((t) => (t.id === saved.id ? saved : t)));
    } catch (e) {
      onTasksChange(before);
      fail(e);
    }
  };

  /** Dời task sang ngày khác (thường là ngày tương lai). Task chưa từng bị dời thì đổi luôn ngày dự định. */
  const moveTo = async (task: Task, day: DateString) => {
    if (!day || day === task.planned_for) return;
    const before = tasks;
    onTasksChange(tasks.filter((t) => t.id !== task.id));
    try {
      await updateTask(supabase, task.id, { planned_for: day, ...(task.carry_count === 0 ? { original_date: day } : {}) });
    } catch (e) {
      onTasksChange(before);
      fail(e);
    }
  };

  const create = async (picked?: string) => {
    const title = (picked ?? newTitle).trim();
    if (!title) return;
    setNewTitle("");
    try {
      const sort_order = tasks.length ? Math.max(...tasks.map((t) => t.sort_order)) + 1 : 0;
      const created = await addTask(supabase, { title, planned_for: date, sort_order });
      onTasksChange([...tasks, created]);
    } catch (e) {
      setNewTitle(title);
      fail(e);
    }
  };

  const remove = async (task: Task) => {
    const before = tasks;
    onTasksChange(tasks.filter((t) => t.id !== task.id));
    try {
      await deleteTask(supabase, task.id);
    } catch (e) {
      onTasksChange(before);
      fail(e);
    }
  };

  const sel = useSelection();
  const removeMany = async (ids: string[]) => {
    const before = tasks;
    onTasksChange(tasks.filter((t) => !ids.includes(t.id)));
    try {
      await Promise.all(ids.map((id) => deleteTask(supabase, id)));
    } catch (e) {
      onTasksChange(before);
      fail(e);
    }
  };

  const saveTitle = (task: Task) => {
    const title = editTitle.trim();
    setEditingId(null);
    if (title && title !== task.title) patch(task, { title });
  };

  const onEditKey = (e: KeyboardEvent<HTMLInputElement>, task: Task) => {
    if (e.key === "Enter") saveTitle(task);
    if (e.key === "Escape") setEditingId(null);
  };

  const ordered = orderTasks(tasks);

  // Thả task vào vị trí của `target`: sort_order mới nằm giữa hai task kề nhau.
  const drop = (target: Task) => {
    const tasks = ordered;
    const dragged = tasks.find((t) => t.id === dragId);
    setDragId(null);
    if (!dragged || dragged.id === target.id) return;

    const rest = tasks.filter((t) => t.id !== dragged.id);
    const to = rest.findIndex((t) => t.id === target.id);
    const movingDown = tasks.indexOf(dragged) < tasks.indexOf(target);
    const insertAt = movingDown ? to + 1 : to;
    const prev = rest[insertAt - 1]?.sort_order;
    const next = rest[insertAt]?.sort_order;
    const sort_order =
      prev === undefined ? next! - 1 : next === undefined ? prev + 1 : (prev + next) / 2;

    const reordered = [...rest];
    reordered.splice(insertAt, 0, { ...dragged, sort_order });
    onTasksChange(reordered);
    updateTask(supabase, dragged.id, { sort_order }).catch((e) => {
      onTasksChange(tasks);
      fail(e);
    });
  };

  return (
    <div className="space-y-2">
      {editable && (
        <TaskTitleInput value={newTitle} onChange={setNewTitle} onSubmit={(t) => void create(t)} />
      )}
      {editable && <SelectBar sel={sel} allIds={tasks.map((t) => t.id)} onDelete={removeMany} noun="task" className="justify-end" />}

      {tasks.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {editable ? "No tasks yet." : "No tasks on this day."}
        </p>
      )}

      <ul className="space-y-1">
        {ordered.map((task) => {
          const done = task.status === "done";
          const dropped = task.status === "dropped";
          const carried = task.carry_count > 0 ? daysBetween(task.original_date, task.planned_for) : 0;
          const moved = !!task.carried_to && !done && !dropped;

          return (
            <li
              key={task.id}
              draggable={editable && editingId !== task.id}
              onDragStart={() => setDragId(task.id)}
              onDragOver={(e) => editable && e.preventDefault()}
              onDrop={() => drop(task)}
              onDragEnd={() => setDragId(null)}
              className={cn(
                "group flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-transparent px-2 py-1.5 hover:bg-muted/40",
                dragId === task.id && "opacity-40",
              )}
            >
              <SelectBox sel={sel} id={task.id} />
              {editable && !sel.on && (
                <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground/40 opacity-0 group-hover:opacity-100" />
              )}

              <button
                type="button"
                disabled={!editable || dropped || moved}
                onClick={() => patch(task, { status: done ? "todo" : "done" })}
                aria-label={done ? "Mark as not done" : "Mark as done"}
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                  done ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary",
                  task.status === "doing" && "border-primary ring-2 ring-primary/20",
                )}
              >
                {done && <Check className="ui-pop h-3.5 w-3.5" />}
              </button>

              <div className="flex min-w-[min(12rem,100%)] flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                {editingId === task.id ? (
                  <input
                    autoFocus
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onBlur={() => saveTitle(task)}
                    onKeyDown={(e) => onEditKey(e, task)}
                    className="w-full rounded border border-primary bg-transparent px-1 text-sm focus:outline-hidden"
                  />
                ) : (
                  <span
                    onClick={() => {
                      if (!editable) return;
                      setEditingId(task.id);
                      setEditTitle(task.title);
                    }}
                    className={cn(
                      "min-w-0 truncate text-sm transition-colors",
                      editable && "cursor-text",
                      (done || dropped) && "text-muted-foreground line-through",
                      moved && "text-muted-foreground",
                    )}
                  >
                    <InlineMarkdown text={task.title} />
                  </span>
                )}
                {moved && (
                  <span
                    title={`Not done here, carried to ${shortDay(task.carried_to!)}`}
                    className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground"
                  >
                    → moved to {shortDay(task.carried_to!)}
                  </span>
                )}
                {carried > 0 && (
                  <span
                    title={`First planned on ${shortDay(task.original_date)}, ${carried} days late`}
                    className="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400"
                  >
                    ↻ from {shortDay(task.original_date)} · {carried}d late
                  </span>
                )}
                {task.due_date && !done && !dropped && <DueBadge due={task.due_date} />}
                {task.recurring_id && (
                  <span title="Daily task" className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                    daily
                  </span>
                )}
                {task.status === "doing" && (
                  <span className="shrink-0 text-[11px] font-semibold text-primary">Doing</span>
                )}
              </div>

              <button
                type="button"
                disabled={!editable}
                onClick={() => patch(task, { priority: nextPriority[task.priority] })}
                title={`Priority: ${priorityLabel[task.priority]}`}
                aria-label={`Priority ${priorityLabel[task.priority]}, click to change`}
                className={cn(
                  "shrink-0 rounded p-1",
                  task.priority === "high" && "text-rose-500",
                  task.priority === "normal" && "text-muted-foreground/40 opacity-0 group-hover:opacity-100",
                  task.priority === "low" && "text-sky-500/70",
                )}
              >
                <Flag className="h-3.5 w-3.5" />
              </button>

              {editable && (
                <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  {!done && !dropped && (
                    <IconButton
                      label={task.status === "doing" ? "Stop doing" : "Doing"}
                      onClick={() => patch(task, { status: task.status === "doing" ? "todo" : "doing" })}
                    >
                      <Play className="h-3.5 w-3.5" />
                    </IconButton>
                  )}
                  <IconButton
                    label={dropped ? "Restore" : "Drop task"}
                    onClick={() => patch(task, { status: dropped ? "todo" : "dropped" })}
                  >
                    {dropped ? <RotateCcw className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                  </IconButton>
                  {!done && !dropped && <MoveButton onPick={(d) => moveTo(task, d)} />}
                  {!done && !dropped && (
                    <MoveButton
                      due
                      onPick={(d) => patch(task, { due_date: d })}
                      onClear={task.due_date ? () => patch(task, { due_date: null }) : undefined}
                    />
                  )}
                  <IconButton label="Delete" onClick={() => remove(task)} danger>
                    <Trash2 className="h-3.5 w-3.5" />
                  </IconButton>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Nút lịch: mở bộ chọn ngày, chọn xong thì dời task sang ngày đó. */
function DueBadge({ due }: { due: DateString }) {
  const left = daysBetween(todayVN(), due);
  const text = left < 0 ? `overdue ${-left}d` : left === 0 ? "due today" : `due ${shortDay(due)} · ${left}d`;
  return (
    <span
      title={`Deadline ${shortDay(due)}: stays on today until done`}
      className={cn(
        "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold",
        left <= 0 ? "bg-rose-500/10 text-rose-600 dark:text-rose-400" : "bg-violet-500/10 text-violet-600 dark:text-violet-400",
      )}
    >
      ⏳ {text}
    </span>
  );
}

function MoveButton({ onPick, due, onClear }: { onPick: (date: DateString) => void; due?: boolean; onClear?: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <span className="relative">
      <IconButton
        label={onClear ? "Remove deadline" : due ? "Set a deadline (stays on today until done)" : "Move to another day"}
        onClick={() => {
          if (onClear) return onClear();
          const el = ref.current;
          if (!el) return;
          el.value = "";
          if (typeof el.showPicker === "function") el.showPicker();
          else el.click();
        }}
      >
        {due ? <Hourglass className={cn("h-3.5 w-3.5", onClear && "text-violet-500")} /> : <CalendarClock className="h-3.5 w-3.5" />}
      </IconButton>
      <input
        ref={ref}
        type="date"
        min={todayVN()}
        tabIndex={-1}
        aria-hidden
        onChange={(e) => e.target.value && onPick(e.target.value)}
        className="pointer-events-none absolute bottom-0 right-0 h-0 w-0 opacity-0"
      />
    </span>
  );
}

function IconButton({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        "rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground",
        danger && "hover:text-destructive",
      )}
    >
      {children}
    </button>
  );
}
