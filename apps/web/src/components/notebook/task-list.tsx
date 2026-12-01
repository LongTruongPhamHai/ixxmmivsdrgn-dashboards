"use client";

import { useState, type KeyboardEvent } from "react";
import { Ban, Check, Flag, GripVertical, Play, RotateCcw, Trash2 } from "lucide-react";
import {
  addTask,
  daysBetween,
  deleteTask,
  updateTask,
  type DateString,
  type Task,
  type TaskPatch,
  type TaskPriority,
} from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

interface Props {
  date: DateString;
  tasks: Task[];
  /** false = ngày đã qua, chỉ xem. */
  editable: boolean;
  onTasksChange: (tasks: Task[]) => void;
  onError: (message: string) => void;
}

const nextPriority: Record<TaskPriority, TaskPriority> = { low: "normal", normal: "high", high: "low" };
const priorityLabel: Record<TaskPriority, string> = { low: "Thấp", normal: "Thường", high: "Cao" };

export function TaskList({ date, tasks, editable, onTasksChange, onError }: Props) {
  const [newTitle, setNewTitle] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [dragId, setDragId] = useState<string | null>(null);

  const fail = (e: unknown) => onError(e instanceof Error ? e.message : String(e));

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

  const create = async () => {
    const title = newTitle.trim();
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

  const saveTitle = (task: Task) => {
    const title = editTitle.trim();
    setEditingId(null);
    if (title && title !== task.title) patch(task, { title });
  };

  const onEditKey = (e: KeyboardEvent<HTMLInputElement>, task: Task) => {
    if (e.key === "Enter") saveTitle(task);
    if (e.key === "Escape") setEditingId(null);
  };

  // Thả task vào vị trí của `target`: sort_order mới nằm giữa hai task kề nhau.
  const drop = (target: Task) => {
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
        <input
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && create()}
          placeholder="Thêm task, Enter để lưu"
          aria-label="Thêm task"
          className="w-full rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary"
        />
      )}

      {tasks.length === 0 && (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {editable ? "Chưa có task nào." : "Ngày này không có task."}
        </p>
      )}

      <ul className="space-y-1">
        {tasks.map((task) => {
          const done = task.status === "done";
          const dropped = task.status === "dropped";
          const carried = task.carry_count > 0 ? daysBetween(task.original_date, task.planned_for) : 0;

          return (
            <li
              key={task.id}
              draggable={editable && editingId !== task.id}
              onDragStart={() => setDragId(task.id)}
              onDragOver={(e) => editable && e.preventDefault()}
              onDrop={() => drop(task)}
              onDragEnd={() => setDragId(null)}
              className={cn(
                "group flex items-center gap-2 rounded-lg border border-transparent px-2 py-1.5 hover:bg-muted/40",
                dragId === task.id && "opacity-40",
              )}
            >
              {editable && (
                <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-muted-foreground/40 opacity-0 group-hover:opacity-100" />
              )}

              <button
                type="button"
                disabled={!editable || dropped}
                onClick={() => patch(task, { status: done ? "todo" : "done" })}
                aria-label={done ? "Bỏ đánh dấu xong" : "Đánh dấu xong"}
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                  done ? "border-primary bg-primary text-primary-foreground" : "border-border hover:border-primary",
                  task.status === "doing" && "border-primary ring-2 ring-primary/20",
                )}
              >
                {done && <Check className="h-3.5 w-3.5" />}
              </button>

              <div className="min-w-0 flex-1">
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
                      "block truncate text-sm transition-colors",
                      editable && "cursor-text",
                      (done || dropped) && "text-muted-foreground line-through",
                    )}
                  >
                    {task.title}
                  </span>
                )}
              </div>

              {carried > 0 && !done && (
                <span
                  title={`Dự định ban đầu: ${task.original_date}`}
                  className="shrink-0 rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400"
                >
                  ↻ dời {carried} ngày
                </span>
              )}
              {task.status === "doing" && (
                <span className="shrink-0 text-[11px] font-semibold text-primary">Đang làm</span>
              )}

              <button
                type="button"
                disabled={!editable}
                onClick={() => patch(task, { priority: nextPriority[task.priority] })}
                title={`Ưu tiên: ${priorityLabel[task.priority]}`}
                aria-label={`Ưu tiên ${priorityLabel[task.priority]}, bấm để đổi`}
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
                      label={task.status === "doing" ? "Thôi làm" : "Đang làm"}
                      onClick={() => patch(task, { status: task.status === "doing" ? "todo" : "doing" })}
                    >
                      <Play className="h-3.5 w-3.5" />
                    </IconButton>
                  )}
                  <IconButton
                    label={dropped ? "Khôi phục" : "Bỏ task"}
                    onClick={() => patch(task, { status: dropped ? "todo" : "dropped" })}
                  >
                    {dropped ? <RotateCcw className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
                  </IconButton>
                  <IconButton label="Xoá" onClick={() => remove(task)} danger>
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
