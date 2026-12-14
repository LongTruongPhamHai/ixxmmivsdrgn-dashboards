import { useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { applyMdFormat, type MdFormat } from "@notebook/shared";
import type { Colors } from "@/lib/theme";

type Sel = { start: number; end: number };

/** Giữ nội dung + vùng chọn của một TextInput để thanh định dạng sửa được. */
export function useMdInput(initial = "") {
  const [value, setValue] = useState(initial);
  const [selection, setSelection] = useState<Sel>({ start: initial.length, end: initial.length });
  return {
    value,
    setValue,
    selection,
    /** Gắn vào TextInput: <TextInput {...md.inputProps} /> */
    inputProps: {
      value,
      onChangeText: setValue,
      selection,
      onSelectionChange: (e: { nativeEvent: { selection: Sel } }) => setSelection(e.nativeEvent.selection),
    },
    format: (f: MdFormat) => {
      const r = applyMdFormat(value, selection.start, selection.end, f);
      setValue(r.value);
      setSelection({ start: r.start, end: r.end });
    },
  };
}

const BUTTONS: { f: MdFormat; label: string; style?: object; a11y: string }[] = [
  { f: "bold", label: "B", style: { fontWeight: "800" }, a11y: "Bold" },
  { f: "italic", label: "I", style: { fontStyle: "italic" }, a11y: "Italic" },
  { f: "strike", label: "S", style: { textDecorationLine: "line-through" }, a11y: "Strikethrough" },
  { f: "code", label: "</>", a11y: "Code" },
  { f: "link", label: "🔗", a11y: "Link" },
  { f: "heading", label: "H", style: { fontWeight: "800" }, a11y: "Heading" },
  { f: "bullet", label: "•", a11y: "Bulleted list" },
  { f: "number", label: "1.", a11y: "Numbered list" },
  { f: "quote", label: "❝", a11y: "Quote" },
];

export function MdToolbar({ onFormat, c }: { onFormat: (f: MdFormat) => void; c: Colors }) {
  return (
    <ScrollView horizontal keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4 }}>
      {BUTTONS.map((b) => (
        <Pressable
          key={b.f}
          onPress={() => onFormat(b.f)}
          accessibilityRole="button"
          accessibilityLabel={b.a11y}
          style={({ pressed }) => [styles.btn, { borderColor: c.border, backgroundColor: pressed ? c.muted : "transparent" }]}
        >
          <Text style={[{ color: c.text, fontSize: 14 }, b.style]}>{b.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  btn: { minWidth: 34, height: 30, paddingHorizontal: 8, borderWidth: 1, borderRadius: 8, alignItems: "center", justifyContent: "center" },
});
