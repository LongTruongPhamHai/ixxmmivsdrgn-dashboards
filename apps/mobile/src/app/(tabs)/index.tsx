import { useState, type ReactNode } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Share, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { IncomeReminder } from "@/components/income-reminder";
import { InvestReminder } from "@/components/invest-reminder";
import { usePastEdit } from "@/components/past-edit";
import { OverviewStrip } from "@/components/overview-strip";
import { NotificationBell } from "@/components/notification-bell";
import { YesterdayCard } from "@/components/yesterday-card";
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
  const [dailyOpen, setDailyOpen] = useState(false);

  const isToday = date === today;
  const isPast = date < today;
  const pastEdit = usePastEdit();
  const active = day?.tasks.filter((t) => t.status !== "dropped") ?? [];
  const done = active.filter((t) => t.status === "done").length;

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <NavButton c={c} label="‹" onPress={() => setDate(addDays(date, -1))} />
          <Pressable style={{ flex: 1 }} onPress={() => setDate(today)}>
            <Text style={[styles.date, { color: c.text }]} numberOfLines={1}>
              {formatDayVN(date)}
            </Text>
            <Text style={{ color: c.subtle, fontSize: 12 }}>
              {isToday ? "Today" : isPast ? (pastEdit ? "Past · editing unlocked · tap for today" : "Past · read only · tap for today") : "Upcoming · tap for today"}
              {active.length > 0 ? ` · ${done}/${active.length} done` : ""}
            </Text>
          </Pressable>
          <NavButton c={c} label="›" onPress={() => setDate(addDays(date, 1))} />
          {day && (
            <Pressable
              onPress={() => {
                const text = dayText(day);
                Alert.alert("Export this day", formatDayVN(date), [
                  { text: "Copy as text", onPress: () => void Clipboard.setStringAsync(text).then(() => Alert.alert("Copied")) },
                  { text: "Share…", onPress: () => void Share.share({ message: text, title: formatDayVN(date) }) },
                  { text: "Cancel", style: "cancel" },
                ]);
              }}
              hitSlop={8}
              accessibilityLabel="Export this day"
              style={[styles.nav, { borderColor: c.border }]}
            >
              <Text style={{ color: c.text, fontSize: 16 }}>⇪</Text>
            </Pressable>
          )}
          <NotificationBell c={c} onOpenDate={setDate} />
          <Pressable
            onPress={() => setDailyOpen((o) => !o)}
            hitSlop={8}
            accessibilityLabel="Daily tasks"
            style={[styles.nav, { borderColor: dailyOpen ? c.primary : c.border, backgroundColor: dailyOpen ? c.muted : "transparent" }]}
          >
            <Text style={{ color: dailyOpen ? c.primary : c.text, fontSize: 18 }}>⟳</Text>
          </Pressable>
        </View>

        {(!online || pending > 0) && (
          <Text style={[styles.status, { backgroundColor: c.warnBg, color: c.warn }]}>
            {!online ? "Offline · " : ""}
            {pending > 0 ? `${pending} changes waiting to sync` : "changes will sync when online"}
          </Text>
        )}

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
        >
          {isToday && <YesterdayCard c={c} onOpen={setDate} />}
          {isToday && <OverviewStrip c={c} />}
          {isToday && <IncomeReminder />}
          {isToday && <InvestReminder />}
          <TaskSearch c={c} onPick={setDate} />

          {dailyOpen && (
            <View style={[styles.section, { backgroundColor: c.card, borderColor: c.primary }]}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Text style={[styles.sectionTitle, { color: c.subtle, flex: 1 }]}>Daily tasks</Text>
                <Pressable hitSlop={10} onPress={() => setDailyOpen(false)}>
                  <Text style={{ color: c.subtle, fontSize: 16 }}>✕</Text>
                </Pressable>
              </View>
              <Text style={{ color: c.subtle, fontSize: 12 }}>
                Added to TODO automatically on the chosen days. Unfinished ones are not carried over.
              </Text>
              <DailyTasks c={c} />
            </View>
          )}

          {active.length > 0 && (
            <View style={[styles.progress, { backgroundColor: c.muted }]}>
              <View style={{ width: `${(done / active.length) * 100}%`, height: "100%", backgroundColor: c.primary, borderRadius: 0 }} />
            </View>
          )}

          {error && !day && <Text style={{ color: c.danger }}>{error.message}</Text>}
          {isLoading && !day && <ActivityIndicator style={{ marginTop: 40 }} />}

          {day && (
            <>
              <Section title="TODO" c={c}>
                <TaskSection tasks={day.tasks} editable={!isPast || pastEdit} api={api} c={c} />
              </Section>
              {date <= today && (
                <Section title="LOG" c={c}>
                  <EntrySection entries={day.entries} editable={isToday || (isPast && pastEdit)} api={api} c={c} />
                </Section>
              )}
              {date <= today && (
                <Section title="REVIEW" c={c}>
                  <ReviewSection key={`${date}:${day.log?.updated_at ?? ""}`} log={day.log} editable={isToday || (isPast && pastEdit)} api={api} c={c} />
                </Section>
              )}
            </>
          )}

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Section({ title, c, children }: { title: string; c: Colors; children: ReactNode }) {
  return (
    <View style={[styles.section, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.sectionTitle, { color: c.subtle }]}>{title}</Text>
      {children}
    </View>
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
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  date: { fontSize: 18, fontWeight: "700" },
  nav: { width: 38, height: 38, borderRadius: 0, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  status: { textAlign: "center", fontSize: 12, fontWeight: "600", paddingVertical: 6 },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  progress: { height: 6, borderRadius: 0, overflow: "hidden" },
  section: { borderWidth: 1, borderRadius: 0, padding: 14, gap: 10 },
  sectionTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
});
