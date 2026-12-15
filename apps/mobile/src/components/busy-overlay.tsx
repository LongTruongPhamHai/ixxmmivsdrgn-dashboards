import { useEffect, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { busyCount, subscribeBusy } from "@notebook/shared";
import { useColors } from "@/lib/theme";

/** Đang lưu (thêm / sửa / xoá): phủ một lớp mờ + vòng quay, chặn chạm lặp. Chỉ hiện nếu quá 200 ms. */
export function BusyOverlay() {
  const c = useColors();
  const busy = useSyncExternalStore(subscribeBusy, () => busyCount() > 0);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!busy) return setShow(false);
    const id = setTimeout(() => setShow(true), 200);
    return () => clearTimeout(id);
  }, [busy]);
  if (!busy) return null;
  return (
    <View
      style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, zIndex: 100, alignItems: "center", justifyContent: "center", backgroundColor: show ? "#00000033" : "transparent" }}
    >
      {show && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.card, borderColor: c.border, borderWidth: 1, borderRadius: 0, paddingHorizontal: 16, paddingVertical: 10 }}>
          <ActivityIndicator color={c.primary} />
          <Text style={{ color: c.text, fontWeight: "700" }}>Saving…</Text>
        </View>
      )}
    </View>
  );
}
