import { Alert, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { deletePricePoint, formatDate, formatShortDate, formatVND, getPriceHistory, investValue, type Investment } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import type { Colors } from "@/lib/theme";

/** Chi tiết một khoản: biểu đồ cột giá + lịch sử cập nhật giá. */
export function PriceHistory({ c, item }: { c: Colors; item: Investment }) {
  const key = ["investments", "prices", item.id, item.price];
  const q = useQuery({ queryKey: key, queryFn: () => getPriceHistory(supabase, item.id) });
  const points = q.data ?? [];
  if (q.isLoading) return <Text style={{ color: c.subtle, fontSize: 12 }}>Loading…</Text>;
  if (!points.length) return <Text style={{ color: c.subtle, fontSize: 12 }}>No price updates yet.</Text>;

  const avg = investValue(item).avgCost;
  const shown = points.slice(-24);
  const vals = shown.map((p) => p.price).concat(avg != null ? [avg] : []);
  const lo = Math.min(...vals) * 0.98;
  const hi = Math.max(...vals);
  const h = (v: number) => 8 + ((v - lo) / (hi - lo || 1)) * 92;
  const up = points[points.length - 1].price >= points[0].price;

  return (
    <View style={{ gap: 6, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8 }}>
      <View style={{ height: 110, flexDirection: "row", alignItems: "flex-end", gap: 3 }}>
        {avg != null && <View style={{ position: "absolute", left: 0, right: 0, bottom: h(avg), borderTopWidth: 1, borderStyle: "dashed", borderColor: c.subtle }} />}
        {shown.map((p) => (
          <View key={p.id} style={{ flex: 1, height: h(p.price), backgroundColor: up ? "#10b981" : "#f43f5e", borderRadius: 0, opacity: 0.85 }} />
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: c.subtle, fontSize: 10 }}>{formatShortDate(shown[0].at.slice(0, 10))}</Text>
        {avg != null && <Text style={{ color: c.subtle, fontSize: 10 }}>- - avg cost {formatVND(Math.round(avg))}</Text>}
        <Text style={{ color: c.subtle, fontSize: 10 }}>{formatShortDate(shown[shown.length - 1].at.slice(0, 10))}</Text>
      </View>
      {[...points].reverse().map((p, i, arr) => {
        const prev = arr[i + 1];
        const ch = prev ? ((p.price - prev.price) / (prev.price || 1)) * 100 : null;
        return (
          <Pressable
            key={p.id}
            onLongPress={() =>
              Alert.alert("Delete this price?", `${formatDate(p.at.slice(0, 10))}: ${formatVND(p.price)}`, [
                { text: "Cancel", style: "cancel" },
                { text: "Delete", style: "destructive", onPress: () => void deletePricePoint(supabase, p.id).then(() => queryClient.invalidateQueries({ queryKey: key })) },
              ])
            }
            style={{ flexDirection: "row", gap: 8 }}
          >
            <Text style={{ color: c.subtle, fontSize: 12, width: 84 }}>{formatDate(p.at.slice(0, 10))}</Text>
            <Text style={{ color: c.text, fontSize: 12, flex: 1, textAlign: "right" }}>{formatVND(p.price)}</Text>
            <Text style={{ fontSize: 12, width: 64, textAlign: "right", color: ch == null ? c.subtle : ch > 0 ? "#10b981" : ch < 0 ? c.danger : c.subtle }}>
              {ch == null ? "—" : `${ch > 0 ? "+" : ""}${ch.toFixed(1)}%`}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
