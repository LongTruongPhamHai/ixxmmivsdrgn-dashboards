import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Redirect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { onlineManager, useIsMutating } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { addDays, formatDayVN, todayVN, type DateString } from "@notebook/shared";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { queryClient } from "@/lib/query";
import { useColors, type Colors } from "@/lib/theme";
import { useDayQuery, useNotebook } from "@/lib/use-notebook";
import { TaskSection } from "@/components/tasks";
import { EntrySection } from "@/components/entries";
import { ReviewSection } from "@/components/review";

export default function Today() {
  const { session, loading } = useAuth();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;
  return <Notebook />;
}

function useOnline() {
  return useSyncExternalStore(
    (cb) => onlineManager.subscribe(cb),
    () => onlineManager.isOnline(),
  );
}

function Notebook() {
  const c = useColors();
  const today = todayVN();
  const [date, setDate] = useState<DateString>(today);
  const { data: day, error, isLoading, isRefetching, refetch } = useDayQuery(date);
  const api = useNotebook(date);
  const online = useOnline();
  const pending = useIsMutating();

  const isToday = date === today;
  const isPast = date < today;
  const active = day?.tasks.filter((t) => t.status !== "dropped") ?? [];
  const done = active.filter((t) => t.status === "done").length;

  const signOut = async () => {
    await supabase.auth.signOut();
    queryClient.clear();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <NavButton c={c} label="‹" onPress={() => setDate(addDays(date, -1))} />
          <Pressable style={{ flex: 1 }} onPress={() => setDate(today)}>
            <Text style={[styles.date, { color: c.text }]} numberOfLines={1}>
              {formatDayVN(date)}
            </Text>
            <Text style={{ color: c.subtle, fontSize: 12 }}>
              {isToday ? "Hôm nay" : isPast ? "Đã qua · chỉ xem · chạm để về hôm nay" : "Sắp tới · chạm để về hôm nay"}
              {active.length > 0 ? ` · ${done}/${active.length} xong` : ""}
            </Text>
          </Pressable>
          <NavButton c={c} label="›" onPress={() => setDate(addDays(date, 1))} />
        </View>

        {(!online || pending > 0) && (
          <Text style={[styles.status, { backgroundColor: c.warnBg, color: c.warn }]}>
            {!online ? "Đang offline · " : ""}
            {pending > 0 ? `${pending} thao tác chờ đồng bộ` : "thao tác sẽ được gửi khi có mạng"}
          </Text>
        )}

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
        >
          {active.length > 0 && (
            <View style={[styles.progress, { backgroundColor: c.muted }]}>
              <View style={{ width: `${(done / active.length) * 100}%`, height: "100%", backgroundColor: c.primary, borderRadius: 99 }} />
            </View>
          )}

          {error && !day && <Text style={{ color: c.danger }}>{error.message}</Text>}
          {isLoading && !day && <ActivityIndicator style={{ marginTop: 40 }} />}

          {day && (
            <>
              <Section title="Task" c={c}>
                <TaskSection tasks={day.tasks} editable={!isPast} api={api} c={c} />
              </Section>
              {date <= today && (
                <Section title="Log" c={c}>
                  <EntrySection entries={day.entries} editable={isToday} api={api} c={c} />
                </Section>
              )}
              {date <= today && (
                <Section title="Review cuối ngày" c={c}>
                  <ReviewSection key={date} log={day.log} editable={isToday} api={api} c={c} />
                </Section>
              )}
            </>
          )}

          <Pressable onPress={signOut} style={{ alignSelf: "center", padding: 12 }}>
            <Text style={{ color: c.subtle }}>Đăng xuất</Text>
          </Pressable>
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
      accessibilityLabel={label === "‹" ? "Ngày trước" : "Ngày sau"}
      style={({ pressed }) => [styles.nav, { borderColor: c.border, backgroundColor: pressed ? c.muted : "transparent" }]}
    >
      <Text style={{ color: c.text, fontSize: 22, lineHeight: 24 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  date: { fontSize: 18, fontWeight: "700" },
  nav: { width: 38, height: 38, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  status: { textAlign: "center", fontSize: 12, fontWeight: "600", paddingVertical: 6 },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  progress: { height: 6, borderRadius: 99, overflow: "hidden" },
  section: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  sectionTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
});
