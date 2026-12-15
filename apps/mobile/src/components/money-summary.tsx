import { StyleSheet, Text, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { formatVND, getMoneySummary } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import type { Colors } from "@/lib/theme";

/** Tổng thu chi trong khoảng ngày của màn Summary. */
export function MoneySummary({ c, from, to }: { c: Colors; from: string; to: string }) {
  const { data: s, error } = useQuery({ queryKey: ["money", "summary", from, to], queryFn: () => getMoneySummary(supabase, from, to) });
  const top = s?.byCategory.filter((x) => x.total > 0).slice(0, 5) ?? [];
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.row}>
        <Text style={[styles.title, { color: c.subtle, flex: 1 }]}>Money</Text>
        <Pressable onPress={() => router.navigate("/money" as Href) /* route types regenerate on next expo start */} hitSlop={8}>
          <Text style={{ color: c.primary, fontWeight: "600", fontSize: 12 }}>Open →</Text>
        </Pressable>
      </View>
      {!!error && <Text style={{ color: c.danger }}>{error.message}</Text>}
      {s && (
        <>
          <View style={styles.row}>
            <Cell c={c} label="Income" value={formatVND(s.income)} color="#059669" />
            <Cell c={c} label="Spent" value={formatVND(s.expense)} color="#e11d48" />
            <Cell c={c} label="Balance" value={formatVND(s.balance)} color={c.text} />
          </View>
          {top.map(({ category, total }) => (
            <View key={category?.id ?? "none"} style={{ gap: 4 }}>
              <View style={styles.row}>
                <Text style={{ color: c.text, flex: 1 }} numberOfLines={1}>
                  {category?.icon ?? "•"} {category?.name ?? "Uncategorized"}
                </Text>
                <Text style={{ color: c.text }}>{formatVND(total)}</Text>
              </View>
              <View style={[styles.bar, { backgroundColor: c.muted }]}>
                <View style={{ width: `${(total / top[0].total) * 100}%`, height: "100%", backgroundColor: c.primary, borderRadius: 0 }} />
              </View>
            </View>
          ))}
          {s.income === 0 && s.expense === 0 && <Text style={{ color: c.subtle }}>Nothing recorded in this range.</Text>}
        </>
      )}
    </View>
  );
}

function Cell({ c, label, value, color }: { c: Colors; label: string; value: string; color: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: c.subtle, fontSize: 11 }}>{label}</Text>
      <Text style={{ color, fontWeight: "700" }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderTopWidth: 1.5, paddingTop: 12, paddingBottom: 6, gap: 10 },
  title: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  bar: { height: 6, borderRadius: 0, overflow: "hidden" },
});
