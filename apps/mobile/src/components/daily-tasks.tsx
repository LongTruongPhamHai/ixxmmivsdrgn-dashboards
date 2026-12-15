import { useEffect, useState } from "react";
import { Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { SelectBar, SelectBox, useSelection, type Selection } from "@/components/ui/select";
import { useQuery } from "@tanstack/react-query";
import {
  addRecurringTask,
  deleteRecurringTask,
  formatDayVN,
  getRecurringTasks,
  searchTasks,
  updateRecurringTask,
  type RecurringTask,
  type Task,
  type TaskPriority, errorMessage } from "@notebook/shared";
import { inlineMarkdown } from "@/components/markdown";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { useColors, type Colors } from "@/lib/theme";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ALL = [1, 2, 3, 4, 5, 6, 7];
const PRIORITIES: TaskPriority[] = ["high", "normal", "low"];

function scheduleLabel(days: number[]) {
  if (days.length === 7) return "Every day";
  const s = [...days].sort().join();
  if (s === "1,2,3,4,5") return "Weekdays";
  if (s === "6,7") return "Weekends";
  return [...days].sort().map((d) => DAYS[d - 1]).join(", ");
}

function Chip({ c, on, label, onPress }: { c: Colors; on: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.muted : "transparent" }]}>
      <Text style={{ color: on ? c.primary : c.subtle, fontSize: 12, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

function DayChips({ c, value, onChange }: { c: Colors; value: number[]; onChange: (v: number[]) => void }) {
  return (
    <View style={styles.chips}>
      {ALL.map((d) => {
        const on = value.includes(d);
        return (
          <Chip
            key={d}
            c={c}
            on={on}
            label={DAYS[d - 1]}
            onPress={() => {
              const next = on ? value.filter((x) => x !== d) : [...value, d];
              if (next.length) onChange(next);
            }}
          />
        );
      })}
    </View>
  );
}

export function DailyTasks({ c }: { c: Colors }) {
  const { data, error } = useQuery({ queryKey: ["recurring"], queryFn: () => getRecurringTasks(supabase) });
  const [title, setTitle] = useState("");
  const [days, setDays] = useState<number[]>(ALL);
  const [priority, setPriority] = useState<TaskPriority>("normal");
  const [err, setErr] = useState("");

  const run = async (fn: () => Promise<unknown>) => {
    setErr("");
    try {
      await fn();
    } catch (e) {
      setErr(errorMessage(e));
    }
    await queryClient.invalidateQueries({ queryKey: ["recurring"] });
    // Bản của hôm nay có thể vừa được tạo
    await queryClient.invalidateQueries({ queryKey: ["day"] });
  };

  const add = () => {
    const t = title.trim();
    if (!t) return;
    void run(async () => {
      await addRecurringTask(supabase, { title: t, weekdays: days, priority });
      setTitle("");
    });
  };

  const sel = useSelection();
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput
          value={title}
          onChangeText={setTitle}
          onSubmitEditing={add}
          placeholder="e.g. TOEIC: Do daily exercise"
          placeholderTextColor={c.subtle}
          style={[styles.input, { flex: 1, borderColor: c.border, color: c.text }]}
        />
        <Pressable onPress={add} style={[styles.addBtn, { backgroundColor: c.primary }]}>
          <Text style={{ color: "#fff", fontWeight: "700" }}>Add</Text>
        </Pressable>
      </View>
      <DayChips c={c} value={days} onChange={setDays} />
      <View style={styles.chips}>
        {PRIORITIES.map((p) => (
          <Chip key={p} c={c} on={priority === p} label={p[0].toUpperCase() + p.slice(1)} onPress={() => setPriority(p)} />
        ))}
      </View>
      {!!(err || error) && <Text style={{ color: c.danger }}>{err || (error as Error).message}</Text>}

      {data?.length === 0 && <Text style={{ color: c.subtle }}>No daily tasks yet.</Text>}
      <SelectBar
        c={c}
        sel={sel}
        allIds={(data ?? []).map((r) => r.id)}
        noun="daily task"
        onDelete={(ids) => run(() => Promise.all(ids.map((id) => deleteRecurringTask(supabase, id))))}
      />
      {data?.map((r) => (
        <DailyRow key={r.id} c={c} r={r} run={run} sel={sel} />
      ))}
    </View>
  );
}

function DailyRow({ c, r, run, sel }: { c: Colors; r: RecurringTask; run: (fn: () => Promise<unknown>) => Promise<void>; sel: Selection }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(r.title);

  const save = () => {
    setEditing(false);
    const t = title.trim();
    if (t && t !== r.title) void run(() => updateRecurringTask(supabase, r.id, { title: t }));
    else setTitle(r.title);
  };

  const remove = () =>
    Alert.alert("Delete daily task?", `“${r.title}” will stop being added. Copies on past days stay.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void run(() => deleteRecurringTask(supabase, r.id)) },
    ]);

  return (
    <View style={[styles.row, { borderTopColor: c.border, opacity: r.active ? 1 : 0.6 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <SelectBox c={c} sel={sel} id={r.id} />
        {editing ? (
          <TextInput
            autoFocus
            value={title}
            onChangeText={setTitle}
            onSubmitEditing={save}
            onBlur={save}
            style={[styles.input, { flex: 1, borderColor: c.primary, color: c.text }]}
          />
        ) : (
          <Pressable style={{ flex: 1 }} onPress={() => setEditing(true)}>
            <Text style={{ color: c.text, fontSize: 15 }}>
              {r.priority === "high" && <Text style={{ color: c.danger }}>! </Text>}
              {inlineMarkdown(r.title, c)}
            </Text>
            <Text style={{ color: c.subtle, fontSize: 12 }}>{r.active ? scheduleLabel(r.weekdays) : "Paused"}</Text>
          </Pressable>
        )}
        <Pressable hitSlop={8} onPress={() => void run(() => updateRecurringTask(supabase, r.id, { active: !r.active }))}>
          <Text style={{ color: c.primary, fontWeight: "600" }}>{r.active ? "Pause" : "Resume"}</Text>
        </Pressable>
        <Pressable hitSlop={8} onPress={remove}>
          <Text style={{ color: c.danger, fontWeight: "600" }}>Delete</Text>
        </Pressable>
      </View>
      <DayChips c={c} value={r.weekdays} onChange={(weekdays) => void run(() => updateRecurringTask(supabase, r.id, { weekdays }))} />
    </View>
  );
}

const STATUS: Record<Task["status"], string> = { todo: "To do", doing: "Doing", done: "Done", dropped: "Dropped" };

export function TaskSearch({ c, onPick }: { c: Colors; onPick: (date: string) => void }) {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const { data, error, isFetching } = useQuery({
    queryKey: ["search", term],
    queryFn: () => searchTasks(supabase, term),
    enabled: !!term,
  });

  return (
    <View style={{ gap: 8 }}>
      <TextInput
        value={q}
        onChangeText={setQ}
        placeholder="Search tasks…"
        placeholderTextColor={c.subtle}
        autoCorrect={false}
        style={[styles.input, { borderColor: c.border, color: c.text }]}
      />
      {!!error && <Text style={{ color: c.danger }}>{(error as Error).message}</Text>}
      {!!term && data?.length === 0 && !isFetching && <Text style={{ color: c.subtle }}>No tasks found.</Text>}
      {!!term &&
        data?.map((t) => {
          const closed = t.status === "done" || t.status === "dropped";
          return (
            <Pressable
              key={t.id}
              onPress={() => {
                setQ("");
                setTerm("");
                onPick(t.planned_for);
              }}
              style={({ pressed }) => [styles.result, { borderTopColor: c.border }, pressed && { backgroundColor: c.muted }]}
            >
              <Text style={{ color: c.subtle, fontSize: 12 }}>
                {formatDayVN(t.planned_for)} · {STATUS[t.status]}
              </Text>
              <Text style={{ color: closed ? c.subtle : c.text, textDecorationLine: closed ? "line-through" : "none" }}>
                {inlineMarkdown(t.title, c)}
              </Text>
            </Pressable>
          );
        })}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: "700" },
  card: { borderTopWidth: 1.5, paddingTop: 12, paddingBottom: 6, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  input: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 12, paddingVertical: 8, fontSize: 15 },
  addBtn: { borderRadius: 0, paddingHorizontal: 16, justifyContent: "center" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 8, paddingVertical: 4 },
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10, gap: 8 },
  result: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 8, gap: 2 },
});
