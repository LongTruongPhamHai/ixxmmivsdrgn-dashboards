import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { formatTimeVN, type LogEntry } from "@notebook/shared";
import type { Colors } from "@/lib/theme";
import type { useNotebook } from "@/lib/use-notebook";

interface Props {
  entries: LogEntry[];
  editable: boolean;
  api: ReturnType<typeof useNotebook>;
  c: Colors;
}

export function EntrySection({ entries, editable, api, c }: Props) {
  const [text, setText] = useState("");

  const add = () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    api.addEntry(t);
  };

  const confirmDelete = (e: LogEntry) =>
    Alert.alert("Xoá dòng log?", e.text, [
      { text: "Huỷ", style: "cancel" },
      { text: "Xoá", style: "destructive", onPress: () => api.deleteEntry(e.id) },
    ]);

  return (
    <View style={{ gap: 8 }}>
      {entries.length === 0 && (
        <Text style={[styles.empty, { color: c.subtle }]}>
          {editable ? "Chưa có dòng log nào hôm nay." : "Ngày này không có log."}
        </Text>
      )}

      {entries.map((e) => (
        <Pressable
          key={e.id}
          onLongPress={() => editable && confirmDelete(e)}
          style={[styles.row, { borderLeftColor: c.primary }]}
        >
          <Text style={[styles.time, { color: c.subtle }]}>
            {formatTimeVN(e.logged_at)}
            {e.id.startsWith("local-") ? " ⏳" : ""}
          </Text>
          <Text style={[styles.text, { color: c.text }]}>{e.text}</Text>
        </Pressable>
      ))}

      {editable && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder="Đang làm gì?"
            placeholderTextColor={c.subtle}
            style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }]}
          />
          <Pressable
            onPress={add}
            style={({ pressed }) => [styles.send, { backgroundColor: c.primary, opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Ghi</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  empty: { textAlign: "center", paddingVertical: 12 },
  row: { flexDirection: "row", gap: 10, borderLeftWidth: 2, paddingLeft: 10, paddingVertical: 4 },
  time: { fontVariant: ["tabular-nums"], fontSize: 12, marginTop: 2 },
  text: { flex: 1, fontSize: 15 },
  input: { flex: 1, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, maxHeight: 120 },
  send: { borderRadius: 10, paddingHorizontal: 16, justifyContent: "center" },
});
