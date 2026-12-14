import { useEffect } from "react";
import { Text } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { paydayLabel, getDueIncome } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { supabase } from "@/lib/supabase";
import { syncPayReminders } from "@/lib/reminder";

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
      onPress={() => router.navigate("/expenses" as Href)}
      style={{ borderWidth: 1, borderColor: "#10b98155", backgroundColor: "#10b9811a", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10 }}
    >
      <Text style={{ color: "#059669", fontSize: 14 }}>
        🔔 Payday: log your {due.map((c) => `${c.icon} ${c.name} (day ${paydayLabel(c)})`).join(", ")} for this month{link ? " →" : ""}
      </Text>
    </Pressable>
  );
}
