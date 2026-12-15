import { useState } from "react";
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Share, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Group, Row, ScreenHeader, Sheet } from "@/components/ui/layout";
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
import { ChevronLeft, ChevronRight, ChevronRight as Chevron, Ellipsis } from "lucide-react-native";
import { Icon, type LucideIcon } from "@/components/ui/icon";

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

  // Ô nhập task / log nằm ngay trong từng phần; nút ⋯ chỉ chứa thao tác phụ.
  const [sheet, setSheet] = useState<null | "more" | "daily">(null);
  const canTask = !isPast || pastEdit;
  const canLog = date <= today && (isToday || (isPast && pastEdit));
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
              <NavButton c={c} icon={ChevronLeft} label="Previous day" onPress={() => setDate(addDays(date, -1))} />
              <NavButton c={c} icon={ChevronRight} label="Next day" onPress={() => setDate(addDays(date, 1))} />
              <NotificationBell c={c} onOpenDate={setDate} />
              <NavButton c={c} icon={Ellipsis} label="More" onPress={() => setSheet("more")} />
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
      </KeyboardAvoidingView>

      <Sheet c={c} open={sheet === "more"} title={formatDayVN(date)} onClose={() => setSheet(null)}>
        <View>
          <Row c={c} title="Daily tasks" sub="Tasks added automatically on chosen days" right={<Icon as={Chevron} color={c.subtle} />} onPress={() => setSheet("daily")} />
          {day && <Row c={c} title="Export this day" sub="Copy or share as text" right={<Icon as={Chevron} color={c.subtle} />} onPress={() => (setSheet(null), exportDay())} />}
          {!isToday && <Row c={c} title="Back to today" right={<Icon as={Chevron} color={c.subtle} />} onPress={() => (setSheet(null), setDate(today))} />}
        </View>
      </Sheet>

      <Sheet c={c} open={sheet === "daily"} title="Daily tasks" onClose={() => setSheet(null)}>
        <Text style={{ color: c.subtle, fontSize: 12 }}>Added to To do automatically on the chosen days. Unfinished ones are not carried over.</Text>
        <DailyTasks c={c} />
      </Sheet>
    </SafeAreaView>
  );
}

function NavButton({ c, icon, label, onPress }: { c: Colors; icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.nav, { borderColor: c.border, backgroundColor: pressed ? c.muted : "transparent" }]}
    >
      <Icon as={icon} color={c.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  nav: { width: 36, height: 36, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  status: { textAlign: "center", fontSize: 12, fontWeight: "600", paddingVertical: 6 },
  content: { padding: 20, gap: 22, paddingBottom: 40 },
  progress: { height: 3, overflow: "hidden" },
});
