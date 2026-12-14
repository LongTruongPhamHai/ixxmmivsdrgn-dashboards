import { useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import {
  GOAL_CATEGORIES,
  daysBetween,
  deleteGoal,
  getGoals,
  groupGoals,
  saveGoal,
  todayVN,
  formatDate,
  parseYears,
  yearsLabel,
  parseDateInput,
  datePlaceholder,
  type Goal,
  type GoalInput,
} from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { FadeIn } from "@/components/ui/fade-in";
import { SelectBar, SelectBox, useSelection } from "@/components/ui/select";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { useColors, type Colors } from "@/lib/theme";

const refresh = () => queryClient.invalidateQueries({ queryKey: ["goals"] });

/** Ô ngày gõ tay: rỗng → null; sai → undefined. */
function parseDate(text: string): string | null | undefined {
  if (!text.trim()) return null;
  return parseDateInput(text) ?? undefined;
}

export default function GoalsScreen() {
  const c = useColors();
  const q = useQuery({ queryKey: ["goals"], queryFn: () => getGoals(supabase) });
  const [filter, setFilter] = useState("all");
  const goals = q.data ?? [];
  const groups = groupGoals(filter === "all" ? goals : goals.filter((g) => g.category === filter));

  const sel = useSelection();
  const patch = (g: Goal, p: GoalInput) =>
    saveGoal(supabase, p, g.id).then(refresh, (e) => Alert.alert("Error", String(e?.message ?? e)));

  const menu = (g: Goal) =>
    Alert.alert(g.title, g.notes || undefined, [
      g.status === "done"
        ? { text: "Mark active", onPress: () => patch(g, { status: "active" }) }
        : { text: "🏆 Achieved", onPress: () => patch(g, { status: "done", progress: 100 }) },
      { text: g.status === "dropped" ? "Restore" : "Drop", onPress: () => patch(g, { status: g.status === "dropped" ? "active" : "dropped" }) },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => deleteGoal(supabase, g.id).then(refresh),
      },
    ], { cancelable: true });

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={[styles.header, { borderBottomColor: c.border }]}>
        <Text style={[styles.title, { color: c.text }]}>Goals</Text>
        <Text style={{ color: c.subtle, fontSize: 12 }}>
          {goals.filter((g) => g.status === "active").length} active · {goals.filter((g) => g.status === "done").length} achieved
        </Text>
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
      >
        <NewGoal c={c} />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {[{ id: "all", label: "All", icon: "" }, ...GOAL_CATEGORIES].map((cat) => (
            <Pressable
              key={cat.id}
              onPress={() => setFilter(cat.id)}
              style={[styles.chip, { borderColor: filter === cat.id ? c.primary : c.border, backgroundColor: filter === cat.id ? c.muted : "transparent" }]}
            >
              <Text style={{ color: filter === cat.id ? c.primary : c.text, fontSize: 13 }}>
                {cat.icon} {cat.label}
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
          groups.map((grp) => (
            <FadeIn key={grp.id} style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
              <Text style={[styles.cardTitle, { color: c.subtle }]}>
                {grp.icon} {grp.label}
              </Text>
              {grp.goals.map((g) => {
                const done = g.status === "done";
                const dropped = g.status === "dropped";
                const left = g.target_date ? daysBetween(todayVN(), g.target_date) : null;
                return (
                  <Pressable
                    key={g.id}
                    onLongPress={() => !sel.on && menu(g)}
                    onPress={() => (sel.on ? sel.toggle(g.id) : menu(g))}
                    style={[styles.goal, { borderColor: c.border, opacity: done || dropped ? 0.6 : 1 }]}
                  >
                    <SelectBox c={c} sel={sel} id={g.id} />
                    <Text style={{ color: c.text, fontWeight: "700", textDecorationLine: dropped ? "line-through" : "none" }}>
                      {done ? "🏆 " : ""}
                      {g.title}
                    </Text>
                    {!!g.notes && <Text style={{ color: c.subtle, fontSize: 12 }}>{g.notes}</Text>}
                    <View style={styles.row}>
                      <View style={[styles.bar, { flex: 1, backgroundColor: c.muted }]}>
                        <View style={{ width: `${g.progress}%`, height: "100%", backgroundColor: c.primary }} />
                      </View>
                      <Text style={{ color: c.text, fontSize: 12, fontWeight: "700", width: 38, textAlign: "right" }}>{g.progress}%</Text>
                      {!done && !dropped && (
                        <>
                          <Step c={c} label="−" onPress={() => patch(g, { progress: Math.max(0, g.progress - 10) })} />
                          <Step c={c} label="+" onPress={() => patch(g, { progress: Math.min(100, g.progress + 10) })} />
                        </>
                      )}
                    </View>
                    {g.years_from != null && !done && !dropped && (
                      <Text style={{ color: c.subtle, fontSize: 11, fontWeight: "600" }}>⏳ ~{yearsLabel(g)} years</Text>
                    )}
                    {left !== null && !done && !dropped && (
                      <Text style={{ color: left < 0 ? c.danger : c.subtle, fontSize: 11, fontWeight: "600" }}>
                        🎯 {formatDate(g.target_date!)} · {left < 0 ? `${-left} days overdue` : `${left} days left`}
                      </Text>
                    )}
                  </Pressable>
                );
              })}
            </FadeIn>
          ))
        )}
        {goals.length > 0 && <Text style={{ color: c.subtle, fontSize: 12 }}>Tap a goal to mark achieved, drop or delete.</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

function Step({ c, label, onPress }: { c: Colors; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={6} style={[styles.step, { borderColor: c.border }]}>
      <Text style={{ color: c.text, fontSize: 16, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}

function NewGoal({ c }: { c: Colors }) {
  const [category, setCategory] = useState<string>("finance");
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("");
  const [years, setYears] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");

  const add = async () => {
    if (!title.trim()) return setError("Enter a goal");
    const date = parseDate(target);
    if (date === undefined) return setError(`Target date: ${datePlaceholder()}`);
    const yrs = parseYears(years);
    if (!yrs) return setError("Years: 3 or 3-5");
    try {
      await saveGoal(supabase, { category, title: title.trim(), target_date: date, ...yrs, notes: notes.trim() });
      setTitle("");
      setTarget("");
      setYears("");
      setNotes("");
      setError("");
      refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <View style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
      <Text style={[styles.cardTitle, { color: c.subtle }]}>New goal</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {GOAL_CATEGORIES.map((cat) => (
          <Pressable
            key={cat.id}
            onPress={() => setCategory(cat.id)}
            style={[styles.chip, { borderColor: category === cat.id ? c.primary : c.border, backgroundColor: category === cat.id ? c.muted : "transparent" }]}
          >
            <Text style={{ color: category === cat.id ? c.primary : c.text, fontSize: 13 }}>
              {cat.icon} {cat.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput value={title} onChangeText={setTitle} placeholder="e.g. Save 200 million VND" placeholderTextColor={c.subtle} style={[styles.input, { borderColor: c.border, color: c.text }]} />
      <TextInput value={years} onChangeText={setYears} placeholder="Estimated years, e.g. 3-5 (optional)" placeholderTextColor={c.subtle} keyboardType="numbers-and-punctuation" style={[styles.input, { borderColor: c.border, color: c.text }]} />
      <TextInput value={target} onChangeText={setTarget} placeholder={`Target date ${datePlaceholder()} (optional)`} placeholderTextColor={c.subtle} keyboardType="numbers-and-punctuation" style={[styles.input, { borderColor: c.border, color: c.text }]} />
      <TextInput value={notes} onChangeText={setNotes} placeholder="Why it matters, plan… (optional)" placeholderTextColor={c.subtle} multiline style={[styles.input, { borderColor: c.border, color: c.text, minHeight: 60 }]} />
      {!!error && <Text style={{ color: c.danger, fontSize: 12 }}>{error}</Text>}
      <Pressable onPress={() => void add()} style={[styles.primary, { backgroundColor: c.primary }]}>
        <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Add goal</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 22, fontWeight: "800" },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  goal: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  bar: { height: 6, borderRadius: 3, overflow: "hidden" },
  step: { borderWidth: 1, borderRadius: 8, width: 30, height: 28, alignItems: "center", justifyContent: "center" },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  primary: { borderRadius: 10, paddingVertical: 12, alignItems: "center" },
});
