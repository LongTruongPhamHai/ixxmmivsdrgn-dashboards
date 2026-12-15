import { useEffect, useState, type ReactNode } from "react";
import { Modal, StyleSheet, Text, TextInput, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { PopIn } from "@/components/ui/fade-in";
import { SelectBar, SelectBox, useSelection } from "@/components/ui/select";
import { addDays, daysBetween, orderTasks, suggestTaskTitles, todayVN, type Task, type TaskPriority, formatShortDate } from "@notebook/shared";
import type { Colors } from "@/lib/theme";
import { inlineMarkdown } from "./markdown";
import type { useNotebook } from "@/lib/use-notebook";
import { supabase } from "@/lib/supabase";
import { Check, RotateCcw, ArrowRight, Hourglass, History } from "lucide-react-native";
import { Icon, type LucideIcon } from "@/components/ui/icon";

interface Props {
  tasks: Task[];
  editable: boolean;
  api: ReturnType<typeof useNotebook>;
  c: Colors;
}

const nextPriority: Record<TaskPriority, TaskPriority> = { low: "normal", normal: "high", high: "low" };
/** "01/12" từ "2026-12-01". */
const shortDay = (d: string) => formatShortDate(d);

/** "05/12" hoặc "05/12/2027" → "2026-12-05" (năm mặc định: năm nay, hoặc năm sau nếu ngày đã qua). */
function parseDay(text: string): string | null {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?\s*$/.exec(text);
  if (!m) return null;
  const today = todayVN();
  const pad = (n: string) => n.padStart(2, "0");
  let iso = `${m[3] ?? today.slice(0, 4)}-${pad(m[2])}-${pad(m[1])}`;
  if (!m[3] && iso < today) iso = `${Number(today.slice(0, 4)) + 1}-${pad(m[2])}-${pad(m[1])}`;
  const [y, mo, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d ? iso : null;
}

const priorityLabel: Record<TaskPriority, string> = { low: "low", normal: "normal", high: "high" };

export function TaskSection({ tasks, editable, api, c }: Props) {
  const [title, setTitle] = useState("");
  const [menuFor, setMenuFor] = useState<Task | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; title: string } | null>(null);
  const [moving, setMoving] = useState<{ task: Task; text: string; error: string; due?: boolean } | null>(null);

  /** Dời task sang ngày khác. Task chưa từng bị dời thì đổi luôn ngày dự định ban đầu. */
  const moveTo = (task: Task, day: string) =>
    api.updateTask(task.id, { planned_for: day, ...(task.carry_count === 0 ? { original_date: day } : {}) });

  const submitMove = () => {
    if (!moving) return;
    const day = parseDay(moving.text);
    if (!day) return setMoving({ ...moving, error: "Use DD/MM or DD/MM/YYYY" });
    if (day < todayVN()) return setMoving({ ...moving, error: "Pick today or a later day" });
    if (moving.due) api.updateTask(moving.task.id, { due_date: day });
    else moveTo(moving.task, day);
    setMoving(null);
  };

  const suggestions = useTitleSuggestions(editable ? title : "");

  const add = (picked?: string) => {
    const t = (picked ?? title).trim();
    if (!t) return;
    setTitle("");
    api.addTask(t, tasks.length ? Math.max(...tasks.map((x) => x.sort_order)) + 1 : 0);
  };

  const sorted = orderTasks(tasks);
  const sel = useSelection();

  return (
    <View style={{ gap: 6 }}>
      {editable && (
        <SelectBar c={c} sel={sel} allIds={tasks.map((t) => t.id)} noun="task" onDelete={(ids) => ids.forEach((id) => api.deleteTask(id))} />
      )}
      {editable && (
        <TextInput
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={() => add()}
          submitBehavior="submit"
          returnKeyType="done"
          placeholder="Add a task…"
          placeholderTextColor={c.subtle}
          style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }]}
        />
      )}
      {editable && suggestions.length > 0 && (
        <View style={[styles.suggest, { borderColor: c.border, backgroundColor: c.card }]}>
          <Text style={{ color: c.subtle, fontSize: 10, fontWeight: "700", letterSpacing: 0.6 }}>SIMILAR TASKS · TAP TO ADD</Text>
          {suggestions.map((s) => (
            <Pressable
              key={s}
              onPress={() => add(s)}
              style={({ pressed }) => [styles.suggestRow, pressed && { backgroundColor: c.muted }]}
            >
              <Icon as={RotateCcw} color={c.subtle} size={15} />
              <Text style={{ flex: 1, color: c.text }} numberOfLines={1}>
                {inlineMarkdown(s, c)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {sorted.length === 0 && (
        <Text style={[styles.empty, { color: c.subtle }]}>
          {editable ? "No tasks yet." : "No tasks on this day."}
        </Text>
      )}

      {sorted.map((task) => {
        const done = task.status === "done";
        const dropped = task.status === "dropped";
        const carried = task.carry_count > 0 ? daysBetween(task.original_date, task.planned_for) : 0;
        const moved = !!task.carried_to && !done && !dropped;

        if (moving?.task.id === task.id) {
          return (
            <View key={task.id} style={{ gap: 4 }}>
              <Text style={{ color: c.subtle, fontSize: 12 }} numberOfLines={1}>
                {moving.due ? "Deadline for" : "Move"} “{task.title}”{moving.due ? "" : " to"}:
              </Text>
              <TextInput
                autoFocus
                value={moving.text}
                placeholder="DD/MM, e.g. 05/12"
                placeholderTextColor={c.subtle}
                keyboardType="numbers-and-punctuation"
                onChangeText={(t) => setMoving({ ...moving, text: t, error: "" })}
                onSubmitEditing={submitMove}
                onBlur={() => setMoving(null)}
                style={[styles.input, { borderColor: moving.error ? c.danger : c.primary, color: c.text }]}
              />
              {!!moving.error && <Text style={{ color: c.danger, fontSize: 12 }}>{moving.error}</Text>}
            </View>
          );
        }

        if (renaming?.id === task.id) {
          const save = () => {
            const t = renaming.title.trim();
            if (t && t !== task.title) api.updateTask(task.id, { title: t });
            setRenaming(null);
          };
          return (
            <TextInput
              key={task.id}
              autoFocus
              value={renaming.title}
              onChangeText={(t) => setRenaming({ id: task.id, title: t })}
              onSubmitEditing={save}
              onBlur={save}
              style={[styles.input, { borderColor: c.primary, color: c.text }]}
            />
          );
        }

        return (
          <Pressable
            key={task.id}
            onLongPress={() => editable && !sel.on && setMenuFor(task)}
            onPress={sel.on ? () => sel.toggle(task.id) : undefined}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.muted }]}
          >
            <SelectBox c={c} sel={sel} id={task.id} />
            {!sel.on && <Pressable
              hitSlop={10}
              disabled={!editable || dropped || moved}
              onPress={() => api.updateTask(task.id, { status: done ? "todo" : "done" })}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: done }}
              style={[
                styles.check,
                { borderColor: done || task.status === "doing" ? c.primary : c.border },
                done && { backgroundColor: c.primary },
              ]}
            >
              {done && <PopIn><Icon as={Check} color={c.onPrimary} size={14} strokeWidth={3} /></PopIn>}
            </Pressable>}

            <Text
              numberOfLines={2}
              style={[
                styles.title,
                { color: done || dropped || moved ? c.subtle : c.text },
                (done || dropped) && styles.strike,
              ]}
            >
              {task.priority === "high" && <Text style={{ color: c.danger }}>! </Text>}
              {inlineMarkdown(task.title, c)}
            </Text>

            {task.status === "doing" && <Text style={[styles.badge, { color: c.primary }]}>Doing</Text>}
            {moved && (
              <Badge icon={ArrowRight} color={c.subtle} bg={c.muted}>{shortDay(task.carried_to!)}</Badge>
            )}
            {task.due_date && !done && !dropped && (() => {
              const left = daysBetween(todayVN(), task.due_date);
              return (
                <Badge icon={Hourglass} color={left <= 0 ? c.danger : c.primary} bg={c.muted}>
                  {left < 0 ? `-${-left}d` : left === 0 ? "today" : `${shortDay(task.due_date)} · ${left}d`}
                </Badge>
              );
            })()}
            {carried > 0 && (
              <Badge icon={History} color={c.warn} bg={c.warnBg}>
                {shortDay(task.original_date)} · {carried}d late
              </Badge>
            )}
          </Pressable>
        );
      })}

      {editable && sorted.length > 0 && (
        <Text style={[styles.hint, { color: c.subtle }]}>Long-press a task to edit, change status or delete.</Text>
      )}

      <Modal visible={!!menuFor} transparent animationType="fade" onRequestClose={() => setMenuFor(null)}>
        <Pressable style={styles.backdrop} onPress={() => setMenuFor(null)}>
          {menuFor && (
            <View style={[styles.sheet, { backgroundColor: c.card }]}>
              <Text numberOfLines={2} style={[styles.sheetTitle, { color: c.text }]}>
                {menuFor.title}
              </Text>
              {[
                { label: "Rename", on: () => setRenaming({ id: menuFor.id, title: menuFor.title }) },
                menuFor.status !== "done" && menuFor.status !== "dropped"
                  ? {
                      label: menuFor.status === "doing" ? "Stop doing" : "Doing",
                      on: () => api.updateTask(menuFor.id, { status: menuFor.status === "doing" ? "todo" : "doing" }),
                    }
                  : null,
                menuFor.status !== "done" && menuFor.status !== "dropped"
                  ? { label: "Move to tomorrow", on: () => moveTo(menuFor, addDays(todayVN(), 1)) }
                  : null,
                menuFor.status !== "done" && menuFor.status !== "dropped"
                  ? menuFor.due_date
                    ? { label: `Remove deadline (${shortDay(menuFor.due_date)})`, on: () => api.updateTask(menuFor.id, { due_date: null }) }
                    : { label: "Set deadline…", on: () => setMoving({ task: menuFor, text: "", error: "", due: true }) }
                  : null,
                menuFor.status !== "done" && menuFor.status !== "dropped"
                  ? { label: "Move to date…", on: () => setMoving({ task: menuFor, text: "", error: "" }) }
                  : null,
                {
                  label: `Priority: ${priorityLabel[menuFor.priority]} → ${priorityLabel[nextPriority[menuFor.priority]]}`,
                  on: () => api.updateTask(menuFor.id, { priority: nextPriority[menuFor.priority] }),
                },
                {
                  label: menuFor.status === "dropped" ? "Restore" : "Drop task",
                  on: () => api.updateTask(menuFor.id, { status: menuFor.status === "dropped" ? "todo" : "dropped" }),
                },
                { label: "Delete", on: () => api.deleteTask(menuFor.id), danger: true },
              ]
                .filter((x): x is { label: string; on: () => void; danger?: boolean } => !!x)
                .map((item) => (
                  <Pressable
                    key={item.label}
                    onPress={() => {
                      setMenuFor(null);
                      item.on();
                    }}
                    style={({ pressed }) => [styles.sheetItem, pressed && { backgroundColor: c.muted }]}
                  >
                    <Text style={{ fontSize: 16, color: item.danger ? c.danger : c.text }}>{item.label}</Text>
                  </Pressable>
                ))}
            </View>
          )}
        </Pressable>
      </Modal>
    </View>
  );
}

/** Gợi ý tên task cũ giống với chữ đang gõ (chờ 250ms sau lần gõ cuối). */
function useTitleSuggestions(typed: string) {
  const [items, setItems] = useState<string[]>([]);
  useEffect(() => {
    if (typed.trim().length < 2) {
      setItems([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      suggestTaskTitles(supabase, typed).then(
        (r) => alive && setItems(r),
        () => alive && setItems([]),
      );
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [typed]);
  return items;
}

/** Small tag next to a task: icon + short text, only as wide as its content. */
function Badge({ icon, color, bg, children }: { icon: LucideIcon; color: string; bg: string; children: ReactNode }) {
  return (
    <View style={[styles.badgeBox, { backgroundColor: bg }]}>
      <Icon as={icon} color={color} size={11} strokeWidth={2.25} />
      <Text style={[styles.badge, { color }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badgeBox: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingHorizontal: 6, paddingVertical: 2 },
  suggest: { borderWidth: 1, borderRadius: 0, padding: 6, gap: 2 },
  suggestRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 6, paddingVertical: 7, borderRadius: 0 },
  input: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  empty: { textAlign: "center", paddingVertical: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 4, borderRadius: 0 },
  check: { width: 22, height: 22, borderRadius: 0, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 15 },
  strike: { textDecorationLine: "line-through" },
  badge: { fontSize: 11, fontWeight: "700", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 0, overflow: "hidden" },
  hint: { fontSize: 11, textAlign: "center", marginTop: 4 },
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  sheet: { borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 12, paddingBottom: 28 },
  sheetTitle: { fontWeight: "700", fontSize: 15, padding: 12 },
  sheetItem: { paddingVertical: 14, paddingHorizontal: 12, borderRadius: 0 },
});
