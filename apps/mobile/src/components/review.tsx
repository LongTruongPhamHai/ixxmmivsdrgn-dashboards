import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import type { DailyLog } from "@notebook/shared";
import type { Colors } from "@/lib/theme";
import type { useNotebook } from "@/lib/use-notebook";

type Field = "wins" | "blockers" | "lessons" | "tomorrow";

const fields: { key: Field; label: string; placeholder: string }[] = [
  { key: "wins", label: "Làm được", placeholder: "Hôm nay làm được gì?" },
  { key: "blockers", label: "Vướng mắc", placeholder: "Điều gì làm chậm lại?" },
  { key: "lessons", label: "Bài học", placeholder: "Rút ra được gì?" },
  { key: "tomorrow", label: "Kế hoạch mai", placeholder: "Ngày mai ưu tiên việc gì?" },
];

interface Props {
  log: DailyLog | null;
  editable: boolean;
  api: ReturnType<typeof useNotebook>;
  c: Colors;
}

/** Tự lưu khi rời ô nhập; năng lượng lưu ngay khi chọn. */
export function ReviewSection({ log, editable, api, c }: Props) {
  const [draft, setDraft] = useState(() => fromLog(log));
  // Đổi ngày thì nạp lại nội dung
  useEffect(() => setDraft(fromLog(log)), [log?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!editable && !log) return <Text style={{ color: c.subtle, textAlign: "center" }}>Ngày này chưa có review.</Text>;

  return (
    <View style={{ gap: 12 }}>
      {fields.map(({ key, label, placeholder }) => (
        <View key={key} style={{ gap: 4 }}>
          <Text style={[styles.label, { color: c.subtle }]}>{label}</Text>
          {editable ? (
            <TextInput
              multiline
              value={draft[key]}
              onChangeText={(t) => setDraft((d) => ({ ...d, [key]: t }))}
              onBlur={() => draft[key] !== (log?.[key] ?? "") && api.saveReview({ [key]: draft[key] })}
              placeholder={placeholder}
              placeholderTextColor={c.subtle}
              style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }]}
            />
          ) : (
            <Text style={{ color: c.text }}>{log?.[key] || "—"}</Text>
          )}
        </View>
      ))}

      <View style={{ gap: 4 }}>
        <Text style={[styles.label, { color: c.subtle }]}>Năng lượng</Text>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {([1, 2, 3, 4, 5] as const).map((n) => {
            const on = log?.energy === n;
            return (
              <Pressable
                key={n}
                disabled={!editable}
                onPress={() => api.saveReview({ energy: n })}
                style={[styles.energy, { borderColor: on ? c.primary : c.border }, on && { backgroundColor: c.primary }]}
              >
                <Text style={{ color: on ? c.onPrimary : c.subtle, fontWeight: "700" }}>{n}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

function fromLog(log: DailyLog | null): Record<Field, string> {
  return { wins: log?.wins ?? "", blockers: log?.blockers ?? "", lessons: log?.lessons ?? "", tomorrow: log?.tomorrow ?? "" };
}

const styles = StyleSheet.create({
  label: { fontSize: 11, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 15, minHeight: 56, textAlignVertical: "top" },
  energy: { width: 40, height: 40, borderRadius: 10, borderWidth: 1, alignItems: "center", justifyContent: "center" },
});
