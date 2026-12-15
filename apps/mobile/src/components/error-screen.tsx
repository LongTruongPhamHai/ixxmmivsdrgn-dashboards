import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { router } from "expo-router";
import { friendlyError, logError } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { useColors } from "@/lib/theme";

/** Màn lỗi khi một màn hình bị văng: thông báo dễ hiểu, Thử lại / Về Today, ghi lỗi lên server. */
export function ErrorScreen({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const c = useColors();
  const f = friendlyError(error);
  const [more, setMore] = useState(false);
  useEffect(() => logError(error, "screen crash"), [error]);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: c.bg }} contentContainerStyle={{ padding: 24, paddingTop: 80, gap: 14 }}>
      <Text style={{ color: c.primary, fontWeight: "800", letterSpacing: 1.5, fontSize: 12 }}>SOMETHING WENT WRONG</Text>
      <Text style={{ color: c.text, fontSize: 24, fontWeight: "900" }}>{f.message}</Text>
      <Text style={{ color: c.subtle }}>Your data is safe. Try again, or go back to Today.</Text>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Pressable onPress={() => void retry()} style={{ backgroundColor: c.primary, paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Try again</Text>
        </Pressable>
        <Pressable onPress={() => router.replace("/")} style={{ borderWidth: 1, borderColor: c.text, paddingHorizontal: 16, paddingVertical: 10 }}>
          <Text style={{ color: c.text, fontWeight: "700" }}>Go to Today</Text>
        </Pressable>
      </View>
      <Pressable onPress={() => setMore((m) => !m)}>
        <Text style={{ color: c.subtle, fontSize: 12, fontWeight: "700" }}>{more ? "Hide details" : "Details"}</Text>
      </Pressable>
      {more && <Text style={{ color: c.subtle, fontSize: 11, fontFamily: "monospace" }}>{f.detail}</Text>}
    </ScrollView>
  );
}
