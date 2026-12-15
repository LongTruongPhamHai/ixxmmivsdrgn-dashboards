import { useEffect } from "react";
import { Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { paydayLabel, getDueIncome } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { supabase } from "@/lib/supabase";
import { syncPayReminders } from "@/lib/reminder";
import { BellRing, ArrowRight } from "lucide-react-native";
import { Icon } from "@/components/ui/icon";

/** Nhắc kê khai thu nhập: tới ngày nhận trong tháng mà chưa ghi. */
export function IncomeReminder({ link = true }: { link?: boolean }) {
  const q = useQuery({ queryKey: ["money", "due-income"], queryFn: () => getDueIncome(supabase) });
  useEffect(() => {
    if (link) void syncPayReminders().catch(() => {});
  }, [link]);
  const due = q.data ?? [];
  if (!due.length) return null;
  return (
    <Pressable
      disabled={!link}
      onPress={() => router.navigate("/money" as Href)}
      style={{ borderWidth: 1, borderColor: "#10b98155", backgroundColor: "#10b9811a", borderRadius: 0, paddingHorizontal: 12, paddingVertical: 10 }}
    >
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        <Icon as={BellRing} color="#059669" size={16} />
        <Text style={{ color: "#059669", fontSize: 14, flex: 1 }}>
          Payday: log your {due.map((c) => `${c.icon} ${c.name} (day ${paydayLabel(c)})`).join(", ")} for this month
        </Text>
        {link && <Icon as={ArrowRight} color="#059669" size={16} />}
      </View>
    </Pressable>
  );
}
