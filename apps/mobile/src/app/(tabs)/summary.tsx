import { useState, type ReactNode } from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { FadeIn } from "@/components/ui/fade-in";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { chartBars, formatDayVN, getSummary, type Summary, formatShortDate } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { useColors, type Colors } from "@/lib/theme";
import { Markdown } from "@/components/markdown";
import { PeriodNotes } from "@/components/period-notes";
import { MoneySummary } from "@/components/money-summary";
import { ChevronRight } from "lucide-react-native";
import { IconLabel } from "@/components/ui/icon";

const RANGES = [
  { days: 7, label: "7d" },
  { days: 30, label: "30d" },
  { days: 90, label: "3m" },
  { days: 180, label: "6m" },
  { days: 365, label: "1y" },
] as const;
type Range = (typeof RANGES)[number]["days"];

const openDay = (date: string) => router.navigate({ pathname: "/", params: { date } });

export default function SummaryScreen({ embedded, top }: { embedded?: boolean; top?: ReactNode }) {
  const c = useColors();
  const [range, setRange] = useState<Range>(7);
  const { data, error, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["summary", range],
    queryFn: () => getSummary(supabase, range),
  });

  return (
    <SafeAreaView edges={embedded ? [] : ["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={[styles.header, { borderBottomColor: c.border }]}>
        <View style={{ flex: 1 }}>
          {!embedded && <Text style={[styles.title, { color: c.text }]}>Summary</Text>}
          {data && (
            <Text style={{ color: c.subtle, fontSize: 12 }}>
              {formatDayVN(data.from)} → {formatDayVN(data.to)}
            </Text>
          )}
        </View>
        <View style={[styles.segment, { borderColor: c.border }]}>
          {RANGES.map(({ days: r, label }) => (
            <Pressable
              key={r}
              onPress={() => setRange(r)}
              style={[styles.segBtn, range === r && { backgroundColor: c.primary }]}
            >
              <Text style={{ color: range === r ? c.onPrimary : c.subtle, fontWeight: "600", fontSize: 12 }}>
                {label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      >
        {top}
        {error && !data && <Text style={{ color: c.danger }}>{error.message}</Text>}
        {isLoading && <ActivityIndicator style={{ marginTop: 40 }} />}
        {data && <Body key={range} data={data} range={range} c={c} />}
        {data && <MoneySummary c={c} from={data.from} to={data.to} />}
        <PeriodNotes c={c} />
      </ScrollView>
    </SafeAreaView>
  );
}

function Body({ data, range, c }: { data: Summary; range: number; c: Colors }) {
  const t = data.totals;
  const bars = chartBars(data.days);
  const max = Math.max(1, ...bars.map((b) => Math.max(b.done, b.planned)));
  const weekly = bars[0] && bars[0].from !== bars[0].to;
  const step = bars.length > 10 ? 5 : 1;
  const [selected, setSelected] = useState<string | null>(null);
  const sel = bars.find((b) => b.from === selected) ?? null;
  const label = (b: (typeof bars)[number]) => (weekly ? `${shortDay(b.from)} → ${shortDay(b.to)}` : formatDayVN(b.from));

  return (
    <>
      <View style={styles.stats}>
        <Stat c={c} label="Tasks done" value={t.done} />
        <Stat c={c} label="Log lines" value={t.entries} />
        <Stat c={c} label="Reviewed" value={`${t.reviewedDays}/${range}`} />
        <Stat c={c} label="Streak" value={t.streak} />
        <Stat c={c} label="Active days" value={`${t.activeDays}/${range}`} />
      </View>

      <Card c={c} title={weekly ? "Tasks done per week" : "Tasks done per day"}>
        {/* Điện thoại không có hover: chạm một cột để xem số liệu, chạm lại để mở ngày. */}
        <View style={styles.row}>
          <Text style={{ flex: 1, color: c.text, fontSize: 12 }}>
            {sel ? (
              <>
                <Text style={{ fontWeight: "700" }}>{label(sel)}</Text>
                {`  ${sel.done}/${sel.planned} tasks done · ${sel.entries} log lines`}
              </>
            ) : (
              <Text style={{ color: c.subtle }}>Tap a bar to see tasks done</Text>
            )}
          </Text>
          {sel && (
            <Pressable onPress={() => openDay(sel.from)} hitSlop={8}>
              <IconLabel as={ChevronRight} color={c.primary} size={13} gap={2} style={{ fontWeight: "600", fontSize: 12 }}>Open</IconLabel>
            </Pressable>
          )}
        </View>
        <View style={styles.chart}>
          {bars.map((b) => (
            <Pressable
              key={b.from}
              onPress={() => (sel?.from === b.from ? openDay(b.from) : setSelected(b.from))}
              style={styles.barSlot}
            >
              <View style={[styles.bar, { height: `${(b.planned / max) * 100}%`, backgroundColor: c.muted }]} />
              <View
                style={[
                  styles.bar,
                  {
                    height: `${(b.done / max) * 100}%`,
                    backgroundColor: c.primary,
                    opacity: sel && sel.from !== b.from ? 0.45 : 1,
                  },
                ]}
              />
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 3 }}>
          {bars.map((b, i) => (
            <Text key={b.from} numberOfLines={1} style={{ flex: 1, textAlign: "center", fontSize: 9, color: c.subtle }}>
              {i % step === 0 || i === bars.length - 1 ? (weekly ? "" : b.from.slice(8)) : ""}
            </Text>
          ))}
        </View>
        <Text style={{ color: c.subtle, fontSize: 11 }}>
          Dark bar: tasks done · light bar: all tasks{weekly ? ` · ${shortDay(bars[0].from)} → ${shortDay(data.to)}` : ""}
        </Text>
      </Card>

      {data.carried.length > 0 && (
        <Card c={c} title="Most carried tasks">
          {data.carried.map((task) => (
            <View key={task.id} style={styles.row}>
              <Text style={{ flex: 1, color: c.text }}>{task.title}</Text>
              <Text style={[styles.badge, { color: c.warn, backgroundColor: c.warnBg }]}>carried {task.carry_count}×</Text>
            </View>
          ))}
        </Card>
      )}

      <Card c={c} title="Review history">
        {data.reviews.length === 0 ? (
          <Text style={{ color: c.subtle }}>No reviews in this range.</Text>
        ) : (
          data.reviews.map((r) => (
            <Pressable
              key={r.date}
              onPress={() => openDay(r.date)}
              style={({ pressed }) => [
                styles.review,
                { borderColor: c.border, backgroundColor: pressed ? c.muted : "transparent" },
              ]}
            >
              <Text style={{ color: c.text, fontWeight: "700" }}>{formatDayVN(r.date)}</Text>
              <View style={{ maxHeight: 140, overflow: "hidden" }}>
                <Markdown text={r.review ?? ""} c={c} style={{ fontSize: 14 }} />
              </View>
            </Pressable>
          ))
        )}
      </Card>
    </>
  );
}

/** "01/12" từ "2026-12-01". */
const shortDay = (d: string) => formatShortDate(d);

function Stat({ c, label, value }: { c: Colors; label: string; value: ReactNode }) {
  return (
    <View style={[styles.stat, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ color: c.text, fontSize: 20, fontWeight: "700" }}>{value}</Text>
      <Text style={{ color: c.subtle, fontSize: 11 }}>{label}</Text>
    </View>
  );
}

function Card({ c, title, children }: { c: Colors; title: string; children: ReactNode }) {
  return (
    <FadeIn style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.cardTitle, { color: c.subtle }]}>{title}</Text>
      {children}
    </FadeIn>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontSize: 18, fontWeight: "700" },
  segment: { flexDirection: "row", borderWidth: 1, borderRadius: 0, padding: 2 },
  segBtn: { paddingHorizontal: 8, paddingVertical: 5, borderRadius: 0 },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { flexGrow: 1, flexBasis: "30%", borderTopWidth: 1.5, paddingTop: 10, paddingBottom: 4 },
  card: { borderTopWidth: 1.5, paddingTop: 12, paddingBottom: 6, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  chart: { height: 140, flexDirection: "row", alignItems: "flex-end", gap: 3 },
  barSlot: { flex: 1, height: "100%", justifyContent: "flex-end" },
  bar: { position: "absolute", bottom: 0, left: 0, right: 0, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { fontSize: 11, fontWeight: "600", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 0, overflow: "hidden" },
  review: { borderWidth: 1, borderRadius: 0, padding: 10, gap: 4 },
});
