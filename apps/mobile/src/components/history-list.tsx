import { Alert, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { getHistory, timeAgo, undoAction, type HistoryAction, errorMessage } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import type { Colors } from "@/lib/theme";

/** Lịch sử thao tác: hoàn tác / làm lại trong 24 giờ. */
export function HistoryList({ c }: { c: Colors }) {
  const q = useQuery({ queryKey: ["history"], queryFn: () => getHistory(supabase) });
  const run = async (a: HistoryAction) => {
    try {
      await undoAction(supabase, a.grp, a.undone);
      await queryClient.invalidateQueries();
    } catch (e) {
      Alert.alert("Error", errorMessage(e));
    }
  };
  const list = (q.data ?? []).slice(0, 30);
  return (
    <View style={{ gap: 0 }}>
      <Text style={{ color: c.subtle, fontSize: 12, marginBottom: 6 }}>Undo or redo your changes within 24 hours.</Text>
      {q.isLoading && <Text style={{ color: c.subtle }}>Loading…</Text>}
      {!q.isLoading && !list.length && <Text style={{ color: c.subtle }}>No changes yet.</Text>}
      {list.map((a) => (
        <View key={a.grp} style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.border, opacity: a.undone ? 0.55 : 1 }}>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ color: c.text, textDecorationLine: a.undone ? "line-through" : "none" }}>{a.label}</Text>
            <Text style={{ color: c.subtle, fontSize: 11 }}>{timeAgo(a.at)}{a.undone ? " · undone" : ""}</Text>
          </View>
          {a.canUndo && (
            <Pressable onPress={() => void run(a)} style={{ borderWidth: 1, borderColor: c.text, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ color: c.text, fontWeight: "700", fontSize: 12 }}>{a.undone ? "↷ Redo" : "↶ Undo"}</Text>
            </Pressable>
          )}
        </View>
      ))}
    </View>
  );
}
