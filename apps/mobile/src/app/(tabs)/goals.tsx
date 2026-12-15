import { useEffect, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import {
  GOAL_CATEGORIES,
  getGoalGroups,
  saveGoalGroup,
  deleteGoalGroup,
  LOCKED_GROUPS,
  type GoalGroup,
  daysBetween,
  deleteGoal,
  getGoals,
  groupGoals,
  saveGoal,
  goalPct,
  getNetSavings,
  goalMetricValue,
  GOAL_METRICS,
  formatVND,
  parseVND,
  groupDigits,
  type GoalMetric,
  todayVN,
  formatDate,
  parseYears,
  yearsLabel,
  getGoalTasks,
  goalTaskProgress,
  linkTask,
  searchTasksToLink,
  type GoalTask,
  parseDateInput,
  datePlaceholder,
  type Goal,
  type GoalInput, errorMessage } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { FadeIn } from "@/components/ui/fade-in";
import { SelectBar, SelectBox, useSelection } from "@/components/ui/select";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { Fab, ScreenHeader, Sheet } from "@/components/ui/layout";
import { NotificationBell } from "@/components/notification-bell";
import { useColors, type Colors } from "@/lib/theme";
import { Settings2, Check, Square, Hourglass, Lock, X } from "lucide-react-native";
import { Icon, IconLabel } from "@/components/ui/icon";

const refresh = () => queryClient.invalidateQueries({ queryKey: ["goals"] });
const link = (t: GoalTask, id: string | null) =>
  linkTask(supabase, t, id).then(refresh, (e) => Alert.alert("Error", errorMessage(e)));

/** Ô ngày gõ tay: rỗng → null; sai → undefined. */
function parseDate(text: string): string | null | undefined {
  if (!text.trim()) return null;
  return parseDateInput(text) ?? undefined;
}

export default function GoalsScreen() {
  const c = useColors();
  const q = useQuery({ queryKey: ["goals"], queryFn: () => getGoals(supabase) });
  const tq = useQuery({ queryKey: ["goals", "tasks"], queryFn: () => getGoalTasks(supabase) });
  const [adding, setAdding] = useState(false);
  const gq = useQuery({ queryKey: ["goals", "groups"], queryFn: () => getGoalGroups(supabase) });
  const cats = gq.data ?? GOAL_CATEGORIES;
  const [managing, setManaging] = useState(false);
  const nq = useQuery({ queryKey: ["goals", "net-savings"], queryFn: () => getNetSavings(supabase) });
  const [salaryFor, setSalaryFor] = useState<string | null>(null);
  const [salaryText, setSalaryText] = useState("");
  const [linking, setLinking] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const goals = q.data ?? [];
  const allGroups = groupGoals(goals, cats);
  const groups = filter === "all" ? allGroups : allGroups.filter((g) => g.id === filter);

  const sel = useSelection();
  const patch = (g: Goal, p: GoalInput) =>
    saveGoal(supabase, p, g.id).then(refresh, (e) => Alert.alert("Error", errorMessage(e)));

  // Android chỉ hiện tối đa 3 nút một hộp thoại.
  const menu = (g: Goal) =>
    Alert.alert(g.title, g.notes || undefined, [
      g.status === "done"
        ? { text: "Mark active", onPress: () => patch(g, { status: "active" }) }
        : { text: "🏆 Achieved", onPress: () => patch(g, { status: "done", progress: 100 }) },
      { text: g.status === "dropped" ? "Restore" : "Drop", onPress: () => patch(g, { status: g.status === "dropped" ? "active" : "dropped" }) },
      { text: "More…", onPress: () => more(g) },
    ], { cancelable: true });
  const more = (g: Goal) =>
    Alert.alert(g.title, undefined, [
      ...(g.metric === "salary"
        ? [{ text: "Update salary", onPress: () => (setSalaryText(groupDigits(String(g.current_amount ?? 0))), setSalaryFor(g.id)) }]
        : g.category === "vision" || g.metric ? [] : [g.track_progress
        ? { text: "Stop tracking progress", onPress: () => patch(g, { track_progress: false }) }
        : { text: "Track progress", onPress: () => patch(g, { track_progress: true }) }]),
      { text: "Delete", style: "destructive", onPress: () => void deleteGoal(supabase, g.id).then(refresh) },
      { text: "Cancel", style: "cancel" },
    ], { cancelable: true });

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader
        c={c}
        title="Goals"
        subtitle={`${goals.filter((g) => g.status === "active").length} active · ${goals.filter((g) => g.status === "done").length} achieved`}
        right={
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Pressable
              accessibilityLabel="Manage groups"
              onPress={() => setManaging((m) => !m)}
              style={{ borderWidth: 1, borderColor: managing ? c.primary : c.border, width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
            >
              <Icon as={Settings2} color={managing ? c.primary : c.text} />
            </Pressable>
            <NotificationBell c={c} />
          </View>
        }
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
      >
        {managing && <GroupManager c={c} groups={cats} counts={Object.fromEntries(allGroups.map((g) => [g.id, g.goals.length]))} onClose={() => setManaging(false)} />}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ borderBottomWidth: 1, borderBottomColor: c.border }}>
          {[{ id: "all", label: "All", icon: "", n: goals.length }, ...allGroups.map((g) => ({ id: g.id, label: g.label, icon: g.icon, n: g.goals.length }))].map((cat) => (
            <Pressable
              key={cat.id}
              onPress={() => setFilter(cat.id)}
              style={{ paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 2, borderBottomColor: filter === cat.id ? c.primary : "transparent", marginBottom: -1 }}
            >
              <Text style={{ color: filter === cat.id ? c.text : c.subtle, fontSize: 13, fontWeight: "600" }}>
                {cat.icon ? `${cat.icon} ` : ""}{cat.label} <Text style={{ color: c.subtle }}>{cat.n}</Text>
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <SelectBar
          c={c}
          sel={sel}
          allIds={groups.flatMap((g) => g.goals.map((x) => x.id))}
          noun="goal"
          onDelete={(ids) => Promise.all(ids.map((id) => deleteGoal(supabase, id))).finally(refresh)}
        />
        {q.isLoading ? (
          <Text style={{ color: c.subtle }}>Loading…</Text>
        ) : groups.length === 0 ? (
          <Text style={{ color: c.subtle }}>No goals yet. Add your first one above.</Text>
        ) : (
          groups.map((grp, gi) => (
            <View key={grp.id}>
            {gi > 0 && groups[0].id === "vision" && gi === 1 && <Text style={{ color: c.text, fontSize: 22, fontWeight: "900", fontStyle: "italic", marginTop: 12, marginBottom: 8 }}>Goals</Text>}
            <FadeIn style={[styles.card, { borderColor: grp.id === "vision" ? c.primary : c.border, backgroundColor: grp.id === "vision" ? c.muted : c.card }]}>
              <Text style={[styles.cardTitle, { color: c.subtle }]}>
                {grp.icon} {grp.label}
              </Text>
              {"hint" in grp && <Text style={{ color: c.subtle, fontStyle: "italic", fontSize: 12, marginTop: -4, marginBottom: 6 }}>{grp.hint as string}</Text>}
              <View style={grp.id === "vision" ? { flexDirection: "row", flexWrap: "wrap", gap: 8 } : { gap: 10 }}>
              {grp.goals.map((g) => {
                const money = goalMetricValue(g, nq.data ?? null);
                const done = g.status === "done";
                const dropped = g.status === "dropped";
                const left = g.target_date ? daysBetween(todayVN(), g.target_date) : null;
                return (
                  <Pressable
                    key={g.id}
                    onLongPress={() => !sel.on && menu(g)}
                    onPress={() => (sel.on ? sel.toggle(g.id) : menu(g))}
                    style={[styles.goal, { borderColor: c.border, opacity: done || dropped ? 0.6 : 1 }, grp.id === "vision" && { width: "48.5%" }]}
                  >
                    <SelectBox c={c} sel={sel} id={g.id} />
                    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
                      {!sel.on && grp.id !== "vision" && (
                        <Pressable
                          hitSlop={8}
                          disabled={dropped}
                          accessibilityLabel={done ? "Mark not achieved" : "Mark achieved"}
                          onPress={() => patch(g, done ? { status: "active" } : { status: "done", progress: 100 })}
                          style={{ width: 20, height: 20, borderWidth: 2, borderColor: done ? c.primary : c.subtle, backgroundColor: done ? c.primary : "transparent", alignItems: "center", justifyContent: "center", marginTop: 1 }}
                        >
                          {done && <Icon as={Check} color={c.onPrimary} size={13} strokeWidth={3} />}
                        </Pressable>
                      )}
                      <Text style={{ flex: 1, color: c.text, fontWeight: "700", textDecorationLine: dropped ? "line-through" : "none" }}>
                        {done ? "🏆 " : ""}
                        {g.title}
                      </Text>
                    </View>
                    {!!g.notes && <Text style={{ color: c.subtle, fontSize: 12 }}>{g.notes}</Text>}
                    {money && (
                      <View style={{ gap: 4 }}>
                        <View style={{ height: 5, backgroundColor: c.muted }}>
                          <View style={{ height: 5, width: `${goalPct(money.pct, done)}%`, backgroundColor: c.primary }} />
                        </View>
                        <Text style={{ color: c.subtle, fontSize: 12 }}>
                          {g.metric === "salary" ? "Salary now " : "Saved "}
                          <Text style={{ color: c.text, fontWeight: "700" }}>{formatVND(money.current)}</Text> / {formatVND(money.target)} · {goalPct(money.pct, done)}%
                          {g.metric === "savings" ? " · from Expenses" : ""}
                        </Text>
                        {salaryFor === g.id && (
                          <View style={{ flexDirection: "row", gap: 6 }}>
                            <TextInput autoFocus value={salaryText} onChangeText={(t) => setSalaryText(groupDigits(t))} keyboardType="numeric" style={[styles.input, { flex: 1, borderColor: c.border, color: c.text, paddingVertical: 5 }]} />
                            <Pressable
                              onPress={() => {
                                const n = parseVND(salaryText);
                                if (n !== null) patch(g, { current_amount: n });
                                setSalaryFor(null);
                              }}
                              style={{ backgroundColor: c.primary, paddingHorizontal: 12, justifyContent: "center" }}
                            >
                              <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Save</Text>
                            </Pressable>
                          </View>
                        )}
                      </View>
                    )}
                    {!money && g.track_progress && g.category !== "vision" && (() => {
                      const linked = (tq.data ?? []).filter((t) => t.goal_id === g.id);
                      const auto = goalTaskProgress(linked);
                      const pct = goalPct(linked.length ? auto.pct : g.progress, done);
                      return (
                        <>
                          <View style={styles.row}>
                            <View style={[styles.bar, { flex: 1, backgroundColor: c.muted }]}>
                              <View style={{ width: `${pct}%`, height: "100%", backgroundColor: c.primary }} />
                            </View>
                            <Text style={{ color: c.text, fontSize: 12, fontWeight: "700", textAlign: "right" }}>
                              {linked.length ? `${auto.done}/${auto.total} · ` : ""}
                              {pct}%
                            </Text>
                            {!linked.length && !done && !dropped && (
                              <>
                                <Step c={c} label="−" onPress={() => patch(g, { progress: Math.max(0, g.progress - 10) })} />
                                <Step c={c} label="+" onPress={() => patch(g, { progress: Math.min(100, g.progress + 10) })} />
                              </>
                            )}
                          </View>
                          {linked.map((t) => (
                            <Pressable
                              key={t.id}
                              onLongPress={() => Alert.alert("Unlink task?", t.title, [{ text: "Cancel", style: "cancel" }, { text: "Unlink", onPress: () => void link(t, null) }])}
                              style={styles.row}
                            >
                              <Icon as={t.status === "done" ? Check : t.status === "dropped" ? X : Square} color={t.status === "done" ? "#10b981" : t.status === "dropped" ? c.danger : c.subtle} size={14} strokeWidth={2.25} />
                              <Text style={{ color: c.text, fontSize: 12, flex: 1, opacity: t.status === "done" ? 1 : 0.7 }} numberOfLines={1}>
                                {t.title}
                              </Text>
                              <Text style={{ color: c.subtle, fontSize: 11 }}>{formatDate(t.planned_for)}</Text>
                            </Pressable>
                          ))}
                          {!done && !dropped && (
                            <Pressable hitSlop={6} onPress={() => setLinking(linking === g.id ? null : g.id)}>
                              <Text style={{ color: c.primary, fontSize: 12, fontWeight: "700" }}>{linking === g.id ? "Close" : "🔗 Link tasks"}</Text>
                            </Pressable>
                          )}
                          {linking === g.id && <TaskPicker c={c} linked={linked} onPick={(t) => void link(t, g.id)} />}
                        </>
                      );
                    })()}
                    {g.years_from != null && !done && !dropped && (
                      <IconLabel as={Hourglass} color={c.subtle} size={12} gap={4} style={{ fontSize: 11, fontWeight: "600" }}>~{yearsLabel(g)} years</IconLabel>
                    )}
                    {left !== null && !done && !dropped && (
                      <Text style={{ color: left < 0 ? c.danger : c.subtle, fontSize: 11, fontWeight: "600" }}>
                        🎯 {formatDate(g.target_date!)} · {left < 0 ? `${-left} days overdue` : `${left} days left`}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
              </View>
            </FadeIn>
            </View>
          ))
        )}
        {goals.length > 0 && <Text style={{ color: c.subtle, fontSize: 12 }}>Tap a goal to track progress, mark achieved, drop or delete. Long-press a linked task to unlink it.</Text>}
      </ScrollView>
      <Fab c={c} label="New goal" onPress={() => setAdding(true)} />
      <NewGoal c={c} groups={cats} open={adding} onClose={() => setAdding(false)} />
    </SafeAreaView>
  );
}

function TaskPicker({ c, linked, onPick }: { c: Colors; linked: GoalTask[]; onPick: (t: GoalTask) => void }) {
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQ(text), 300);
    return () => clearTimeout(id);
  }, [text]);
  const r = useQuery({ queryKey: ["goals", "task-search", q], queryFn: () => searchTasksToLink(supabase, q) });
  const has = new Set(linked.map((t) => `${t.title}|${t.original_date}`));
  const list = (r.data ?? []).filter((t) => !has.has(`${t.title}|${t.original_date}`));
  return (
    <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: 0, padding: 8, gap: 4 }}>
      <TextInput value={text} onChangeText={setText} placeholder="Search your tasks…" placeholderTextColor={c.subtle} style={[styles.input, { borderColor: c.border, color: c.text, paddingVertical: 5 }]} />
      {list.slice(0, 12).map((t) => (
        <Pressable key={t.id} onPress={() => onPick(t)} style={[styles.row, { paddingVertical: 5 }]}>
          <Icon as={t.status === "done" ? Check : Square} color={c.subtle} size={14} />
          <Text style={{ color: c.text, fontSize: 13, flex: 1 }} numberOfLines={1}>
            {t.title}
          </Text>
          <Text style={{ color: c.subtle, fontSize: 11 }}>{formatDate(t.planned_for)}</Text>
        </Pressable>
      ))}
      {!list.length && <Text style={{ color: c.subtle, fontSize: 12 }}>No tasks found</Text>}
    </View>
  );
}

function Step({ c, label, onPress }: { c: Colors; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={[styles.step, { borderColor: c.border }]}>
      <Text style={{ color: c.text, fontSize: 16, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

/** Form "New goal" trong bảng trượt, cùng kiểu với form thu/chi. */
function NewGoal({ c, groups, open, onClose }: { c: Colors; groups: GoalGroup[]; open: boolean; onClose: () => void }) {
  const setOpen = (v: boolean) => !v && onClose();
  const [category, setCategory] = useState<string>("finance");
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [years, setYears] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [metric, setMetric] = useState<GoalMetric | "">("");
  const [amt, setAmt] = useState("");
  const [amt2, setAmt2] = useState("");
  const isMoney = category === "finance" && metric !== "";

  const add = async () => {
    if (!title.trim()) return setError("Enter a goal");
    const date = parseDate(target);
    if (date === undefined) return setError(`Target date: ${datePlaceholder()}`);
    const yrs = parseYears(years);
    if (!yrs) return setError("Years: 3 or 3-5");
    const target_amount = isMoney ? parseVND(amt) : null;
    if (isMoney && target_amount === null) return setError("Enter the target amount");
    const second = parseVND(amt2) ?? 0;
    try {
      await saveGoal(supabase, {
        category, title: title.trim(), target_date: date, ...yrs, notes: notes.trim(),
        ...(isMoney && {
          metric: metric as GoalMetric, target_amount, track_progress: true,
          current_amount: metric === "salary" ? second : null,
          start_amount: metric === "savings" ? second : 0,
        }),
      });
      setOpen(false);
      setMetric("");
      setAmt("");
      setAmt2("");
      setTitle("");
      setTarget("");
      setYears("");
      setNotes("");
      setError("");
      refresh();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const reset = () => (setTitle(""), setTarget(""), setYears(""), setNotes(""), setMetric(""), setAmt(""), setAmt2(""), setError(""));
  const field = [styles.input, { borderColor: c.border, color: c.text }];
  return (
    <Sheet c={c} open={open} title="New goal" onClose={() => (onClose(), setError(""))} onReset={reset}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
        {groups.map((cat) => (
          <Pressable
            key={cat.id}
            onPress={() => setCategory(cat.id)}
            style={[styles.chip, { borderColor: category === cat.id ? c.primary : c.border, backgroundColor: category === cat.id ? c.muted : "transparent" }]}
          >
            <Text style={{ color: category === cat.id ? c.primary : c.text, fontSize: 14 }}>
              {cat.icon} {cat.label}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <TextInput value={title} onChangeText={setTitle} placeholder="Goal, e.g. Save 200 million VND" placeholderTextColor={c.subtle} style={field} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput value={years} onChangeText={setYears} placeholder="Years, e.g. 3-5" placeholderTextColor={c.subtle} keyboardType="numbers-and-punctuation" style={[field, { flex: 1 }]} />
        <TextInput value={target} onChangeText={setTarget} placeholder={`Target ${datePlaceholder()}`} placeholderTextColor={c.subtle} keyboardType="numbers-and-punctuation" style={[field, { flex: 1 }]} />
      </View>
      <TextInput value={notes} onChangeText={setNotes} placeholder="Why it matters, plan… (optional)" placeholderTextColor={c.subtle} multiline style={[field, { minHeight: 60 }]} />
      {category === "finance" && (
        <View style={{ gap: 8, borderLeftWidth: 2, borderLeftColor: c.primary, paddingLeft: 10 }}>
          <Text style={{ color: c.text, fontSize: 12, fontWeight: "700" }}>Measure in money</Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {[{ id: "" as const, label: "Not money" }, ...GOAL_METRICS].map((m) => (
              <Pressable key={m.id} onPress={() => setMetric(m.id)} style={[styles.chip, { borderColor: metric === m.id ? c.primary : c.border }]}>
                <Text style={{ color: metric === m.id ? c.primary : c.text, fontSize: 13 }}>{m.label}</Text>
              </Pressable>
            ))}
          </View>
          {isMoney && (
            <>
              <Text style={{ color: c.subtle, fontSize: 12 }}>{GOAL_METRICS.find((m) => m.id === metric)?.hint}</Text>
              <TextInput value={amt} onChangeText={(t) => setAmt(groupDigits(t))} keyboardType="numeric" placeholder={metric === "salary" ? "Target salary / month" : "Target amount"} placeholderTextColor={c.subtle} style={[styles.input, { borderColor: c.border, color: c.text }]} />
              <TextInput value={amt2} onChangeText={(t) => setAmt2(groupDigits(t))} keyboardType="numeric" placeholder={metric === "salary" ? "Current salary / month" : "Starting balance (optional)"} placeholderTextColor={c.subtle} style={[styles.input, { borderColor: c.border, color: c.text }]} />
            </>
          )}
        </View>
      )}
      {!!error && <Text style={{ color: c.danger, fontSize: 12 }}>{error}</Text>}
      <Pressable onPress={() => void add()} style={[styles.primary, { backgroundColor: c.primary, opacity: title.trim() ? 1 : 0.5 }]}>
        <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Add goal</Text>
      </Pressable>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 22, fontWeight: "800" },
  content: { padding: 16, gap: 14, paddingBottom: 100 },
  card: { borderTopWidth: 1.5, paddingTop: 12, paddingBottom: 6, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  goal: { borderWidth: 1, borderRadius: 0, padding: 10, gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  bar: { height: 6, borderRadius: 0, overflow: "hidden" },
  step: { borderWidth: 1, borderRadius: 0, width: 30, height: 28, alignItems: "center", justifyContent: "center" },
  input: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  chip: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 10, paddingVertical: 6 },
  primary: { borderRadius: 0, paddingVertical: 12, alignItems: "center" },
});

function GroupManager({ c, groups, counts, onClose }: { c: Colors; groups: GoalGroup[]; counts: Record<string, number>; onClose: () => void }) {
  const [icon, setIcon] = useState("");
  const [label, setLabel] = useState("");
  const done = () => void queryClient.invalidateQueries({ queryKey: ["goals"] });
  const run = (p: Promise<unknown>) => void p.then(done, (e) => Alert.alert("Error", errorMessage(e)));
  return (
    <View style={[styles.card, { borderColor: c.primary, backgroundColor: c.card }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={[styles.cardTitle, { color: c.text }]}>Goal groups</Text>
        <Pressable hitSlop={8} onPress={onClose}>
          <Text style={{ color: c.subtle, fontWeight: "700" }}>Done</Text>
        </Pressable>
      </View>
      {groups.map((g) => (
        <View key={g.id} style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
          <TextInput defaultValue={g.icon} onEndEditing={(e) => e.nativeEvent.text !== g.icon && run(saveGoalGroup(supabase, { ...g, icon: e.nativeEvent.text }))} style={[styles.input, { width: 44, textAlign: "center", borderColor: c.border, color: c.text, paddingVertical: 5 }]} />
          <TextInput defaultValue={g.label} onEndEditing={(e) => e.nativeEvent.text.trim() && e.nativeEvent.text !== g.label && run(saveGoalGroup(supabase, { ...g, label: e.nativeEvent.text }))} style={[styles.input, { flex: 1, borderColor: c.border, color: c.text, paddingVertical: 5 }]} />
          <Text style={{ color: c.subtle, width: 22, textAlign: "right" }}>{counts[g.id] ?? 0}</Text>
          {LOCKED_GROUPS.includes(g.id) ? (
            <View style={{ width: 24, alignItems: "center" }}><Icon as={Lock} color={c.subtle} size={15} /></View>
          ) : (
            <Pressable
              hitSlop={6}
              onPress={() =>
                Alert.alert(`Delete "${g.label}"?`, counts[g.id] ? `Its ${counts[g.id]} goal(s) move to Other.` : undefined, [
                  { text: "Cancel", style: "cancel" },
                  { text: "Delete", style: "destructive", onPress: () => run(deleteGoalGroup(supabase, g.id)) },
                ])
              }
              style={{ width: 24, alignItems: "center" }}
            >
              <Icon as={X} color={c.danger} />
            </Pressable>
          )}
        </View>
      ))}
      <View style={{ flexDirection: "row", gap: 6 }}>
        <TextInput value={icon} onChangeText={setIcon} placeholder="🎯" placeholderTextColor={c.subtle} style={[styles.input, { width: 44, textAlign: "center", borderColor: c.border, color: c.text }]} />
        <TextInput value={label} onChangeText={setLabel} placeholder="New group, e.g. Travel" placeholderTextColor={c.subtle} style={[styles.input, { flex: 1, borderColor: c.border, color: c.text }]} />
        <Pressable
          disabled={!label.trim()}
          onPress={() => {
            const order = Math.max(0, ...groups.filter((g) => g.id !== "other").map((g) => g.sort_order)) + 1;
            run(saveGoalGroup(supabase, { label, icon, sort_order: order }));
            setIcon("");
            setLabel("");
          }}
          style={{ backgroundColor: c.primary, paddingHorizontal: 12, justifyContent: "center", opacity: label.trim() ? 1 : 0.5 }}
        >
          <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Add</Text>
        </Pressable>
      </View>
    </View>
  );
}
