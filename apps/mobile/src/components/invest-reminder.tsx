import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { getInvestments, investMonth, investReviewDue } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { supabase } from "@/lib/supabase";
import { syncInvestReminder } from "@/lib/reminder";

const KEY = "invest-reviewed";

/** Nhắc xem lại lãi/lỗ đầu tư mỗi tháng: tới khi cập nhật hết giá hoặc bấm "Reviewed". */
export function InvestReminder({ link = true }: { link?: boolean }) {
  const q = useQuery({ queryKey: ["investments"], queryFn: () => getInvestments(supabase) });
  const [reviewed, setReviewed] = useState(() => globalThis.localStorage?.getItem(KEY) ?? null);
  const hasOpen = (q.data ?? []).some((i) => !i.closed);
  useEffect(() => {
    if (q.data) void syncInvestReminder(hasOpen).catch(() => {});
  }, [q.data, hasOpen]);
  const due = investReviewDue(q.data ?? [], reviewed);
  if (!due.length) return null;
  return (
    <View style={{ borderWidth: 1, borderColor: "#8b5cf655", backgroundColor: "#8b5cf61a", borderRadius: 0, padding: 10, gap: 8 }}>
      <Text style={{ color: "#7c3aed", fontSize: 14 }}>
        📊 Monthly check: update the prices of {due.length} holding{due.length > 1 ? "s" : ""} to see this month&apos;s profit / loss.
      </Text>
      <View style={{ flexDirection: "row", gap: 14 }}>
        {link && (
          <Pressable hitSlop={6} onPress={() => router.navigate("/invest" as Href)}>
            <Text style={{ color: "#7c3aed", fontWeight: "700" }}>Open Invest →</Text>
          </Pressable>
        )}
        <Pressable
          hitSlop={6}
          onPress={() => {
            globalThis.localStorage?.setItem(KEY, investMonth());
            setReviewed(investMonth());
          }}
        >
          <Text style={{ color: "#7c3aed", fontWeight: "700", opacity: 0.7 }}>Reviewed</Text>
        </Pressable>
      </View>
    </View>
  );
}
