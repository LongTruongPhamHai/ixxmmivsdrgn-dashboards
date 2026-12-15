import { Alert, StyleSheet, Text, TextInput, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { SelectBar, SelectBox, useSelection } from "@/components/ui/select";
import { formatTimeVN, type LogEntry } from "@notebook/shared";
import type { Colors } from "@/lib/theme";
import { Markdown } from "./markdown";
import { MdToolbar, useMdInput } from "./md-toolbar";
import type { useNotebook } from "@/lib/use-notebook";
import { CloudUpload } from "lucide-react-native";
import { Icon } from "@/components/ui/icon";

interface Props {
  entries: LogEntry[];
  editable: boolean;
  api: ReturnType<typeof useNotebook>;
  c: Colors;
}

export function EntrySection({ entries, editable, api, c }: Props) {
  const md = useMdInput();
  const text = md.value;
  const setText = md.setValue;

  const add = () => {
    const t = text.trim();
    if (!t) return;
    setText("");
    api.addEntry(t);
  };

  const confirmDelete = (e: LogEntry) =>
    Alert.alert("Delete log line?", e.text, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => api.deleteEntry(e.id) },
    ]);

  const sel = useSelection();

  return (
    <View style={{ gap: 8 }}>
      {editable && (
        <SelectBar c={c} sel={sel} allIds={entries.map((e) => e.id)} noun="log line" onDelete={(ids) => ids.forEach((id) => api.deleteEntry(id))} />
      )}
      {entries.length === 0 && (
        <Text style={[styles.empty, { color: c.subtle }]}>
          {editable ? "No log lines today yet." : "No log on this day."}
        </Text>
      )}

      {entries.map((e) => (
        <Pressable
          key={e.id}
          onLongPress={() => editable && !sel.on && confirmDelete(e)}
          onPress={sel.on ? () => sel.toggle(e.id) : undefined}
          style={[styles.row, { borderLeftColor: c.primary }]}
        >
          <SelectBox c={c} sel={sel} id={e.id} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
            <Text style={[styles.time, { color: c.subtle }]}>{formatTimeVN(e.logged_at)}</Text>
            {e.id.startsWith("local-") && <Icon as={CloudUpload} color={c.subtle} size={12} />}
          </View>
          <View style={{ flex: 1 }}>
            <Markdown text={e.text} c={c} />
          </View>
        </Pressable>
      ))}

      {editable && (
        <View style={{ gap: 6 }}>
        <MdToolbar onFormat={md.format} c={c} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TextInput
            {...md.inputProps}
            multiline
            placeholder="What are you doing? (Markdown works)"
            placeholderTextColor={c.subtle}
            style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }]}
          />
          <Pressable
            onPress={add}
            style={({ pressed }) => [styles.send, { backgroundColor: c.primary, opacity: pressed ? 0.7 : 1 }]}
          >
            <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Add</Text>
          </Pressable>
        </View>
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
  input: { flex: 1, borderWidth: 1, borderRadius: 0, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, maxHeight: 120 },
  send: { borderRadius: 0, paddingHorizontal: 16, justifyContent: "center" },
});
