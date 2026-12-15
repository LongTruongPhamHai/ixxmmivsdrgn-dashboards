import { Alert, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { formatDate, getTrash, purgeItem, restoreItem, type TrashItem } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import type { Colors } from "@/lib/theme";
import { RotateCcw } from "lucide-react-native";
import { IconLabel } from "@/components/ui/icon";

/** Profile → Recently deleted: khôi phục hoặc xoá hẳn (30 ngày gần nhất). */
export function Trash({ c }: { c: Colors }) {
  const q = useQuery({ queryKey: ["trash"], queryFn: () => getTrash(supabase) });
  const done = () => void queryClient.invalidateQueries();
  const fail = (e: unknown) => Alert.alert("Error", String((e as Error)?.message ?? e));
  const items = q.data ?? [];
  if (q.isLoading) return <Text style={{ color: c.subtle }}>Loading…</Text>;
  if (!items.length) return <Text style={{ color: c.subtle, fontSize: 13 }}>Nothing deleted in the last 30 days.</Text>;
  const menu = (it: TrashItem) =>
    Alert.alert(it.title, `${it.label} · deleted ${formatDate(it.deleted_at.slice(0, 10))}`, [
      { text: "Restore", onPress: () => void restoreItem(supabase, it).then(done, fail) },
      {
        text: "Delete forever",
        style: "destructive",
        onPress: () =>
          Alert.alert("Delete forever?", "This cannot be undone.", [
            { text: "Cancel", style: "cancel" },
            { text: "Delete", style: "destructive", onPress: () => void purgeItem(supabase, it).then(done, fail) },
          ]),
      },
      { text: "Cancel", style: "cancel" },
    ]);
  return (
    <View style={{ gap: 2 }}>
      {items.slice(0, 50).map((it) => (
        <Pressable key={`${it.table}-${it.id}`} onPress={() => menu(it)} style={{ flexDirection: "row", gap: 8, paddingVertical: 7, alignItems: "center" }}>
          <Text>{it.icon}</Text>
          <Text style={{ color: c.text, flex: 1, fontSize: 13 }} numberOfLines={1}>
            {it.title}
          </Text>
          <IconLabel as={RotateCcw} color={c.primary} size={13} gap={4} style={{ fontSize: 12, fontWeight: "700" }}>Restore</IconLabel>
        </Pressable>
      ))}
    </View>
  );
}
