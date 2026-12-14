import { useEffect, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import type { DailyLog } from "@notebook/shared";
import type { Colors } from "@/lib/theme";
import type { useNotebook } from "@/lib/use-notebook";
import { Markdown } from "./markdown";
import { MdToolbar, useMdInput } from "./md-toolbar";

interface Props {
  log: DailyLog | null;
  editable: boolean;
  api: ReturnType<typeof useNotebook>;
  c: Colors;
}

/** REVIEW cuối ngày: một ô chữ markdown, tự lưu khi rời ô nhập. */
export function ReviewSection({ log, editable, api, c }: Props) {
  const md = useMdInput(log?.review ?? "");
  // Có nội dung thì hiện bản đã định dạng; chạm vào để sửa
  const [editing, setEditing] = useState(false);
  // Đổi ngày thì nạp lại nội dung
  useEffect(() => md.setValue(log?.review ?? ""), [log?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!editable) {
    return log?.review ? (
      <Markdown text={log.review} c={c} />
    ) : (
      <Text style={{ color: c.subtle, textAlign: "center" }}>No review for this day.</Text>
    );
  }

  if (!editing && md.value.trim()) {
    return (
      <Pressable onPress={() => setEditing(true)} style={[styles.input, { borderColor: c.border, backgroundColor: c.muted }]}>
        <Markdown text={md.value} c={c} />
      </Pressable>
    );
  }

  return (
    <View style={{ gap: 6 }}>
      <MdToolbar onFormat={md.format} c={c} />
      <TextInput
        {...md.inputProps}
        multiline
        autoFocus={editing}
        onFocus={() => setEditing(true)}
        onBlur={() => {
          setEditing(false);
          if (md.value !== (log?.review ?? "")) api.saveReview({ review: md.value });
        }}
        placeholder="How did today go? What got done, what got stuck, what you learned, what is next…"
        placeholderTextColor={c.subtle}
        style={[styles.input, { borderColor: c.border, color: c.text, backgroundColor: c.muted }]}
      />
    </View>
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
