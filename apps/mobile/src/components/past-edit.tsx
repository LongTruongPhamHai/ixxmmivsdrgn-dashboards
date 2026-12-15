import { useSyncExternalStore } from "react";
import { Alert, Text, View } from "react-native";
import { pastEditUntil, setPastEdit, subscribePastEdit } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { verifyOwner } from "@/components/lock-gate";
import type { Colors } from "@/lib/theme";
import { Lock, LockOpen } from "lucide-react-native";
import { Icon, IconLabel } from "@/components/ui/icon";

export function usePastEdit(): boolean {
  return useSyncExternalStore(subscribePastEdit, () => pastEditUntil() > 0);
}

/** Profile: mở / khoá sửa dữ liệu ngày cũ, mở cần vân tay / khuôn mặt / mã máy. */
export function PastEditToggle({ c }: { c: Colors }) {
  const until = useSyncExternalStore(subscribePastEdit, pastEditUntil);
  const on = until > 0;
  const unlock = async () => {
    const ok = await verifyOwner("Unlock editing of past days");
    if (ok === null) return Alert.alert("No screen lock", "Set a fingerprint, face or PIN on this phone first.");
    if (ok) setPastEdit(true);
  };
  const time = new Date(until).toTimeString().slice(0, 5);
  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: c.subtle }}>Past days are read only. Unlock to fix old tasks, log lines and reviews; it locks itself again after 15 minutes.</Text>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1 }}><IconLabel as={on ? LockOpen : Lock} color={on ? c.primary : c.text} style={{ fontWeight: "700" }}>{on ? `Unlocked until ${time}` : "Locked"}</IconLabel></View>
        <Pressable
          onPress={() => (on ? setPastEdit(false) : void unlock())}
          style={{ backgroundColor: on ? "transparent" : c.primary, borderWidth: 1, borderColor: on ? c.text : c.primary, paddingHorizontal: 12, paddingVertical: 8 }}
        >
          <Text style={{ color: on ? c.text : c.onPrimary, fontWeight: "700" }}>{on ? "Lock now" : "Unlock editing"}</Text>
        </Pressable>
      </View>
    </View>
  );
}
