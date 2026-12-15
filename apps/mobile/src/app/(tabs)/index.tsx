import { useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Share, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Fab, Group, Row, ScreenHeader, Segments, Sheet } from "@/components/ui/layout";
import { Pressable } from "@/components/ui/pressable";
import { usePastEdit } from "@/components/past-edit";
import { NotificationBell } from "@/components/notification-bell";
import { useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { SafeAreaView } from "react-native-safe-area-context";
import { onlineManager, useIsMutating } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { addDays, dayText, formatDayVN, todayVN, type DateString } from "@notebook/shared";
import { useColors, type Colors } from "@/lib/theme";
import { useDayQuery, useNotebook } from "@/lib/use-notebook";
import { TaskSection } from "@/components/tasks";
import { EntrySection } from "@/components/entries";
import { ReviewSection } from "@/components/review";
import { DailyTasks, TaskSearch } from "@/components/daily-tasks";

export default function Today() {
  // Mở từ Tổng kết: ?date=YYYY-MM-DD
  const { date } = useLocalSearchParams<{ date?: string }>();
  return <Notebook key={date ?? "today"} initialDate={date} />;
}

function useOnline() {
  return useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
  );
}

function Notebook({ initialDate }: { initialDate?: string }) {
  const c = useColors();
  const today = todayVN();
  const [date, setDate] = useState<DateString>(
    initialDate && /^\d{4}-\d{2}-\d{2}$/.test(initialDate) ? initialDate : today,
  );
  const { data: day, error, isLoading, isRefetching, refetch } = useDayQuery(date);
  const api = useNotebook(date);
  const online = useOnline();
  const pending = useIsMutating();

  const isToday = date === today;
  const isPast = date < today;
  const pastEdit = usePastEdit();
  const active = day?.tasks.filter((t) => t.status !== "dropped") ?? [];
  const done = active.filter((t) => t.status === "done").length;

  const [sheet, setSheet] = useState<null | "add" | "daily">(null);
  const [mode, setMode] = useState<"task" | "log">("task");
  const [text, setText] = useState("");
  const canTask = !isPast || pastEdit;
  const canLog = date <= today && (isToday || (isPast && pastEdit));
  const submit = () => {
    const t = text.trim();
    if (!t || !day) return;
    if (mode === "task" && canTask) api.addTask(t, day.tasks.length ? Math.max(...day.tasks.map((x) => x.sort_order)) + 1 : 0);
    else if (mode === "log" && canLog) api.addEntry(t);
    else return;
    setText("");
  };
  const exportDay = () => {
    if (!day) return;
    const text = dayText(day);
    Alert.alert("Export this day", formatDayVN(date), [
      { text: "Copy as text", onPress: () => void Clipboard.setStringAsync(text).then(() => Alert.alert("Copied")) },
      { text: "Share…", onPress: () => void Share.share({ message: text, title: formatDayVN(date) }) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScreenHeader
          c={c}
          title={isToday ? "Today" : formatDayVN(date)}
          subtitle={
            (isToday ? formatDayVN(date) : isPast ? (pastEdit ? "Past · editing unlocked" : "Past · read only") : "Upcoming") +
            (active.length > 0 ? ` · ${done}/${active.length} done` : "") +
            (isToday ? "" : " · tap for today")
          }
          onTitlePress={() => setDate(today)}
          right={
            <View style={{ flexDirection: "row", gap: 6 }}>
              <NavButton c={c} label="‹" onPress={() => setDate(addDays(date, -1))} />
              <NavButton c={c} label="›" onPress={() => setDate(addDays(date, 1))} />
              <NotificationBell c={c} onOpenDate={setDate} />
            </View>
          }
        />

        {(!online || pending > 0) && (
          <Text style={[styles.status, { backgroundColor: c.warnBg, color: c.warn }]}>
            {!online ? "Offline · " : ""}
            {pending > 0 ? `${pending} changes waiting to sync` : "changes will sync when online"}
          </Text>
        )}

        {active.length > 0 && (
          <View style={[styles.progress, { backgroundColor: c.muted }]}>
            <View style={{ width: `${(done / active.length) * 100}%`, height: "100%", backgroundColor: c.primary }} />
          </View>
        )}

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
        >
          <TaskSearch c={c} onPick={setDate} />

          {error && !day && <Text style={{ color: c.danger }}>{error.message}</Text>}
          {isLoading && !day && <ActivityIndicator style={{ marginTop: 40 }} />}

          {day && (
            <>
              <Group c={c} title="To do">
                <TaskSection tasks={day.tasks} editable={canTask} api={api} c={c} />
              </Group>
              {date <= today && (
                <Group c={c} title="Log">
                  <EntrySection entries={day.entries} editable={canLog} api={api} c={c} />
                </Group>
              )}
              {date <= today && (
                <Group c={c} title="Review">
                  <ReviewSection key={`${date}:${day.log?.updated_at ?? ""}`} log={day.log} editable={canLog} api={api} c={c} />
                </Group>
              )}
            </>
          )}
        </ScrollView>
        <Fab c={c} label="Add task or log line" onPress={() => setSheet("add")} />
      </KeyboardAvoidingView>

      <Sheet c={c} open={sheet === "add"} title={formatDayVN(date)} onClose={() => setSheet(null)} onReset={text ? () => setText("") : undefined}>
        <Segments
          c={c}
          value={mode}
          onChange={setMode}
          options={[
            { id: "task", label: "Task" },
            ...(date <= today ? [{ id: "log" as const, label: "Log line" }] : []),
          ]}
        />
        {(mode === "task" ? canTask : canLog) ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TextInput
              value={text}
              onChangeText={setText}
              autoFocus
              placeholder={mode === "task" ? "What needs doing?" : "What happened?"}
              placeholderTextColor={c.subtle}
              onSubmitEditing={submit}
              submitBehavior="submit"
              style={[styles.input, { borderColor: c.border, color: c.text }]}
            />
            <Pressable onPress={submit} style={[styles.addBtn, { backgroundColor: c.primary, opacity: text.trim() ? 1 : 0.5 }]}>
              <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Add</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={{ color: c.subtle }}>This day is read only. Unlock past days in Me → Settings.</Text>
        )}
        <View>
          <Row c={c} title="Daily tasks" sub="Tasks added automatically on chosen days" right={<Text style={{ color: c.subtle }}>›</Text>} onPress={() => setSheet("daily")} />
          {day && <Row c={c} title="Export this day" sub="Copy or share as text" right={<Text style={{ color: c.subtle }}>›</Text>} onPress={exportDay} />}
        </View>
      </Sheet>

      <Sheet c={c} open={sheet === "daily"} title="Daily tasks" onClose={() => setSheet(null)}>
        <Text style={{ color: c.subtle, fontSize: 12 }}>Added to To do automatically on the chosen days. Unfinished ones are not carried over.</Text>
        <DailyTasks c={c} />
      </Sheet>
    </SafeAreaView>
  );
}

function NavButton({ c, label, onPress }: { c: Colors; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityLabel={label === "‹" ? "Previous day" : "Next day"}
      style={({ pressed }) => [styles.nav, { borderColor: c.border, backgroundColor: pressed ? c.muted : "transparent" }]}
    >
      <Text style={{ color: c.text, fontSize: 22, lineHeight: 24 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  nav: { width: 36, height: 36, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  status: { textAlign: "center", fontSize: 12, fontWeight: "600", paddingVertical: 6 },
  content: { padding: 20, gap: 22, paddingBottom: 110 },
  progress: { height: 3, overflow: "hidden" },
  input: { flex: 1, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15 },
  addBtn: { paddingHorizontal: 18, justifyContent: "center" },
});
