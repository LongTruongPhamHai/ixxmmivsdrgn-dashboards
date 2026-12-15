import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pressable } from "@/components/ui/pressable";
import type { Colors } from "@/lib/theme";
import { Plus, X } from "lucide-react-native";
import { Icon } from "@/components/ui/icon";

/** Serif display font (Android ships "serif" = Noto Serif). */
export const SERIF = Platform.select({ android: "serif", ios: "Georgia", default: undefined });

/** Page title + one summary line, with optional controls on the right. */
export function ScreenHeader({
  c,
  title,
  subtitle,
  right,
  onTitlePress,
}: {
  c: Colors;
  title: string;
  subtitle?: string;
  right?: ReactNode;
  onTitlePress?: () => void;
}) {
  const head = (
    <>
      <Text style={[ui.title, { color: c.text }]} numberOfLines={1}>
        {title}
      </Text>
      {!!subtitle && (
        <Text style={{ color: c.subtle, fontSize: 13 }} numberOfLines={1}>
          {subtitle}
        </Text>
      )}
    </>
  );
  return (
    <View style={ui.header}>
      {onTitlePress ? (
        <Pressable style={{ flex: 1 }} onPress={onTitlePress}>
          {head}
        </Pressable>
      ) : (
        <View style={{ flex: 1 }}>{head}</View>
      )}
      {right}
    </View>
  );
}

/** Text tabs with a red underline on the active one (Money: Expenses / Invest, Me: Profile / Summary). */
export function Segments<T extends string>({
  c,
  value,
  options,
  onChange,
}: {
  c: Colors;
  value: T;
  options: { id: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <View style={[ui.segments, { borderBottomColor: c.border }]}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable key={o.id} onPress={() => onChange(o.id)} style={[ui.segment, { borderBottomColor: on ? c.primary : "transparent" }]}>
            <Text style={{ color: on ? c.text : c.subtle, fontWeight: on ? "700" : "500", fontSize: 14 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A section: small caps label over a hairline, no box. */
export function Group({ c, title, right, children }: { c: Colors; title?: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      {(!!title || right) && (
        <View style={[ui.groupHead, { borderBottomColor: c.text }]}>
          <Text style={[ui.groupTitle, { color: c.subtle }]}>{title}</Text>
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

/** Large list row separated by a hairline. */
export function Row({
  c,
  title,
  sub,
  left,
  right,
  onPress,
  onLongPress,
}: {
  c: Colors;
  title: ReactNode;
  sub?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
}) {
  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [ui.row, { borderBottomColor: c.border, backgroundColor: pressed && onPress ? c.muted : "transparent" }]}>
      {left}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.text, fontSize: 15 }}>{title}</Text>
        {!!sub && <Text style={{ color: c.subtle, fontSize: 12 }}>{sub}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

/** The red "+" button, bottom right. */
export function Fab({ c, onPress, label = "Add" }: { c: Colors; onPress: () => void; label?: string }) {
  return (
    <Pressable accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [ui.fab, { backgroundColor: c.primary, opacity: pressed ? 0.85 : 1 }]}>
      <Icon as={Plus} color={c.onPrimary} size={26} strokeWidth={2} />
    </Pressable>
  );
}

/** Bottom sheet that slides up over the screen; tap outside or ✕ to close. */
export function Sheet({
  c,
  open,
  title,
  onClose,
  onReset,
  children,
}: {
  c: Colors;
  open: boolean;
  title: string;
  onClose: () => void;
  /** Shows a "Reset" link to clear the form. */
  onReset?: () => void;
  children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable style={ui.backdrop} onPress={onClose} accessibilityLabel="Close" />
        <View style={[ui.sheet, { backgroundColor: c.bg, borderTopColor: c.text, paddingBottom: insets.bottom + 16 }]}>
          <View style={[ui.handle, { backgroundColor: c.border }]} />
          <View style={ui.sheetHead}>
            <Text style={[ui.sheetTitle, { color: c.text }]}>{title}</Text>
            {onReset && (
              <Pressable hitSlop={8} onPress={onReset}>
                <Text style={{ color: c.subtle, fontSize: 13, fontWeight: "600" }}>Reset</Text>
              </Pressable>
            )}
            <Pressable hitSlop={10} onPress={onClose} accessibilityLabel="Close">
              <Icon as={X} color={c.subtle} size={20} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const ui = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 10 },
  title: { fontFamily: SERIF, fontSize: 28, fontWeight: "700", letterSpacing: -0.3 },
  segments: { flexDirection: "row", gap: 20, paddingHorizontal: 20, borderBottomWidth: StyleSheet.hairlineWidth },
  segment: { paddingVertical: 10, borderBottomWidth: 2 },
  groupHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", borderBottomWidth: 1.5, paddingBottom: 6 },
  groupTitle: { fontSize: 11, fontWeight: "800", textTransform: "uppercase", letterSpacing: 1.2 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  fab: {
    position: "absolute",
    right: 20,
    bottom: 20,
    width: 58,
    height: 58,
    alignItems: "center",
    justifyContent: "center",
    elevation: 6,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
  backdrop: { flex: 1, backgroundColor: "#0008" },
  sheet: { maxHeight: "88%", borderTopWidth: 2, paddingHorizontal: 20, paddingTop: 8 },
  handle: { alignSelf: "center", width: 40, height: 4, marginBottom: 8 },
  sheetHead: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 8 },
  sheetTitle: { flex: 1, fontFamily: SERIF, fontSize: 20, fontWeight: "700" },
});
