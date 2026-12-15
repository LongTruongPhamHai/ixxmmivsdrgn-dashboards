import { useState } from "react";
import { errorMessage } from "@notebook/shared";
import { Alert, Text, View, type ViewStyle } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import type { Colors } from "@/lib/theme";

/** Chế độ chọn nhiều để xoá một lượt. */
export function useSelection() {
  const [on, setOn] = useState(false);
  const [ids, setIds] = useState<Set<string>>(new Set());
  const toggle = (id: string) =>
    setIds((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const stop = () => (setOn(false), setIds(new Set()));
  return { on, ids, has: (id: string) => ids.has(id), toggle, start: () => setOn(true), stop, setIds };
}
export type Selection = ReturnType<typeof useSelection>;

const chip = (c: Colors, danger?: boolean): ViewStyle => ({
  borderWidth: 1,
  borderColor: danger ? c.danger : c.border,
  borderRadius: 0,
  paddingHorizontal: 10,
  paddingVertical: 5,
});

/** "Select" khi chưa chọn; khi đang chọn: số đã chọn, All, Delete, ✕. */
export function SelectBar({
  c,
  sel,
  allIds,
  onDelete,
  noun = "item",
}: {
  c: Colors;
  sel: Selection;
  allIds: string[];
  onDelete: (ids: string[]) => Promise<unknown> | void;
  noun?: string;
}) {
  if (!allIds.length && !sel.on) return null;
  if (!sel.on)
    return (
      <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
        <Pressable onPress={sel.start} style={chip(c)}>
          <Text style={{ color: c.text, fontSize: 12, fontWeight: "700" }}>☑ Select</Text>
        </Pressable>
      </View>
    );
  const n = sel.ids.size;
  const all = n === allIds.length && n > 0;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
      <Text style={{ color: c.subtle, fontSize: 12, fontWeight: "700", flex: 1 }}>{n} selected</Text>
      <Pressable onPress={() => sel.setIds(new Set(all ? [] : allIds))} style={chip(c)}>
        <Text style={{ color: c.text, fontSize: 12, fontWeight: "700" }}>{all ? "None" : "All"}</Text>
      </Pressable>
      <Pressable
        disabled={!n}
        onPress={() =>
          Alert.alert(`Delete ${n} ${noun}${n > 1 ? "s" : ""}?`, undefined, [
            { text: "Cancel", style: "cancel" },
            {
              text: "Delete",
              style: "destructive",
              onPress: async () => {
                try {
                  await onDelete([...sel.ids]);
                  sel.stop();
                } catch (e) {
                  Alert.alert("Error", errorMessage(e));
                }
              },
            },
          ])
        }
        style={[chip(c, true), !n && { opacity: 0.4 }]}
      >
        <Text style={{ color: c.danger, fontSize: 12, fontWeight: "700" }}>🗑 Delete {n || ""}</Text>
      </Pressable>
      <Pressable onPress={sel.stop} style={chip(c)} accessibilityLabel="Cancel selection">
        <Text style={{ color: c.text, fontSize: 12, fontWeight: "700" }}>✕</Text>
      </Pressable>
    </View>
  );
}

/** Ô tick của một dòng khi đang chọn. */
export function SelectBox({ c, sel, id }: { c: Colors; sel: Selection; id: string }) {
  if (!sel.on) return null;
  const on = sel.has(id);
  return (
    <Pressable
      onPress={() => sel.toggle(id)}
      hitSlop={8}
      style={{
        width: 22,
        height: 22,
        borderRadius: 0,
        borderWidth: 2,
        borderColor: on ? c.primary : c.subtle,
        backgroundColor: on ? c.primary : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {on && <Text style={{ color: c.onPrimary, fontSize: 13, fontWeight: "800" }}>✓</Text>}
    </Pressable>
  );
}
