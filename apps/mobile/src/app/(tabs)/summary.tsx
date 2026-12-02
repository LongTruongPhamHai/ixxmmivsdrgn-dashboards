import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { formatDayVN, getSummary, type Summary } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { useColors, type Colors } from "@/lib/theme";

const RANGES = [7, 30] as const;

const openDay = (date: string) => router.navigate({ pathname: "/", params: { date } });

export default function SummaryScreen() {
  const c = useColors();
  const [range, setRange] = useState<(typeof RANGES)[number]>(7);
  const { data, error, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ["summary", range],
    queryFn: () => getSummary(supabase, range),
  });

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={[styles.header, { borderBottomColor: c.border }]}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.title, { color: c.text }]}>Tổng kết</Text>
          {data && (
            <Text style={{ color: c.subtle, fontSize: 12 }}>
              {formatDayVN(data.from)} → {formatDayVN(data.to)}
            </Text>
          )}
        </View>
        <View style={[styles.segment, { borderColor: c.border }]}>
          {RANGES.map((r) => (
            <Pressable
              key={r}
              onPress={() => setRange(r)}
              style={[styles.segBtn, range === r && { backgroundColor: c.primary }]}
            >
              <Text style={{ color: range === r ? c.onPrimary : c.subtle, fontWeight: "600", fontSize: 12 }}>
                {r} ngày
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} />}
      >
        {error && !data && <Text style={{ color: c.danger }}>{error.message}</Text>}
        {isLoading && <ActivityIndicator style={{ marginTop: 40 }} />}
        {data && <Body data={data} range={range} c={c} />}
      </ScrollView>
    </SafeAreaView>
  );
}

function Body({ data, range, c }: { data: Summary; range: number; c: Colors }) {
  const t = data.totals;
  const max = Math.max(1, ...data.days.map((d) => Math.max(d.done, d.planned)));
  const dense = data.days.length > 10;

  return (
    <>
      <View style={styles.stats}>
        <Stat c={c} label="Task xong" value={t.done} />
        <Stat c={c} label="Dòng log" value={t.entries} />
        <Stat c={c} label="Đã review" value={`${t.reviewedDays}/${range}`} />
        <Stat c={c} label="Chuỗi ngày ghi" value={t.streak} />
        <Stat c={c} label="Năng lượng TB" value={t.avgEnergy == null ? "—" : `${t.avgEnergy.toFixed(1)}/5`} />
      </View>

      <Card c={c} title="Task xong mỗi ngày">
        <View style={styles.chart}>
          {data.days.map((d) => (
            <Pressable key={d.date} onPress={() => openDay(d.date)} style={styles.barSlot}>
              <View style={[styles.bar, { height: `${(d.planned / max) * 100}%`, backgroundColor: c.muted }]} />
              <View style={[styles.bar, { height: `${(d.done / max) * 100}%`, backgroundColor: c.primary }]} />
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: "row", gap: 3 }}>
          {data.days.map((d, i) => (
            <Text key={d.date} style={{ flex: 1, textAlign: "center", fontSize: 9, color: c.subtle }}>
              {!dense || i % 5 === 0 || i === data.days.length - 1 ? d.date.slice(8) : ""}
            </Text>
          ))}
        </View>
        <Text style={{ color: c.subtle, fontSize: 11 }}>
          Cột đậm: task xong · cột nhạt: task của ngày đó · chạm để mở ngày
        </Text>
      </Card>

      {data.carried.length > 0 && (
        <Card c={c} title="Task bị dời nhiều nhất">
          {data.carried.map((task) => (
            <View key={task.id} style={styles.row}>
              <Text style={{ flex: 1, color: c.text }}>{task.title}</Text>
              <Text style={[styles.badge, { color: c.warn, backgroundColor: c.warnBg }]}>dời {task.carry_count} lần</Text>
            </View>
          ))}
        </Card>
      )}

      <Card c={c} title="Lịch sử review">
        {data.reviews.length === 0 ? (
          <Text style={{ color: c.subtle }}>Chưa có review nào trong khoảng này.</Text>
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
              <Text style={{ color: c.text, fontWeight: "700" }}>
                {formatDayVN(r.date)}
                {r.energy != null ? (
                  <Text style={{ color: c.subtle, fontWeight: "400" }}> · năng lượng {r.energy}/5</Text>
                ) : null}
              </Text>
              <ReviewLine c={c} label="Làm tốt" text={r.wins} />
              <ReviewLine c={c} label="Vướng" text={r.blockers} />
              <ReviewLine c={c} label="Bài học" text={r.lessons} />
              <ReviewLine c={c} label="Ngày mai" text={r.tomorrow} />
            </Pressable>
          ))
        )}
      </Card>
    </>
  );
}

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
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.cardTitle, { color: c.subtle }]}>{title}</Text>
      {children}
    </View>
  );
}

function ReviewLine({ c, label, text }: { c: Colors; label: string; text: string | null }) {
  if (!text) return null;
  return (
    <Text style={{ color: c.text }}>
      <Text style={{ color: c.subtle, fontWeight: "600" }}>{label}: </Text>
      {text}
    </Text>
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
  segment: { flexDirection: "row", borderWidth: 1, borderRadius: 10, padding: 2 },
  segBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  stats: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  stat: { flexGrow: 1, flexBasis: "30%", borderWidth: 1, borderRadius: 14, padding: 12 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  chart: { height: 140, flexDirection: "row", alignItems: "flex-end", gap: 3 },
  barSlot: { flex: 1, height: "100%", justifyContent: "flex-end" },
  bar: { position: "absolute", bottom: 0, left: 0, right: 0, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  badge: { fontSize: 11, fontWeight: "600", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99, overflow: "hidden" },
  review: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 4 },
});
