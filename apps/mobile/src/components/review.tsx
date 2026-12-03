import { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput } from "react-native";
import type { DailyLog } from "@notebook/shared";
import type { Colors } from "@/lib/theme";
import type { useNotebook } from "@/lib/use-notebook";

interface Props {
  log: DailyLog | null;
  editable: boolean;
  api: ReturnType<typeof useNotebook>;
  c: Colors;
}

/** REVIEW cuối ngày: một ô chữ tự do, tự lưu khi rời ô nhập. */
export function ReviewSection({ log, editable, api, c }: Props) {
  const [draft, setDraft] = useState(log?.review ?? "");
  // Đổi ngày thì nạp lại nội dung
  useEffect(() => setDraft(log?.review ?? ""), [log?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!editable) {
    return log?.review ? (
      <Text style={{ color: c.text }}>{log.review}</Text>
    ) : (
      <Text style={{ color: c.subtle, textAlign: "center" }}>Ngày này chưa có review.</Text>
    );
  }

  return (
    <TextInput
      multiline
      value={draft}
      onChangeText={setDraft}
      onBlur={() => draft !== (log?.review ?? "") && api.saveReview({ review: draft })}
      placeholder="Hôm nay thế nào? Làm được gì, vướng gì, rút ra điều gì, mai làm gì…"
      placeholderTextColor={c.subtle}
      style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }]}
    />
  );
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    minHeight: 120,
    textAlignVertical: "top",
  },
});
