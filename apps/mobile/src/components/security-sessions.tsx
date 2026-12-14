import { Alert, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { currentSessionId, describeDevice, formatDayVN, getSessions, revokeSession, timeAgo, type SignInSession } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { supabase } from "@/lib/supabase";
import type { Colors } from "@/lib/theme";

/** Bảo mật: danh sách thiết bị đang đăng nhập, đăng xuất từng thiết bị. */
export function SecuritySessions({ c }: { c: Colors }) {
  const q = useQuery({
    queryKey: ["sessions"],
    queryFn: async () => {
      const [list, mine] = await Promise.all([getSessions(supabase), currentSessionId(supabase)]);
      return { list, mine };
    },
  });

  const revoke = (s: SignInSession) =>
    Alert.alert(`Sign out ${describeDevice(s.user_agent).label}?`, "It stops working within an hour.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Sign out",
        style: "destructive",
        onPress: () => void revokeSession(supabase, s.id).then(() => q.refetch(), (e: Error) => Alert.alert("Error", e.message)),
      },
    ]);

  if (q.error) return <Text style={{ color: c.danger }}>{(q.error as Error).message}</Text>;
  if (!q.data) return <Text style={{ color: c.subtle }}>Loading…</Text>;
  const { list, mine } = q.data;
  const sorted = [...list].sort((a, b) => Number(b.id === mine) - Number(a.id === mine));

  return (
    <View style={{ gap: 10 }}>
      <Text style={{ color: c.subtle, fontSize: 13 }}>
        {list.length} device{list.length === 1 ? "" : "s"} signed in. Don’t recognise one? Sign it out.
      </Text>
      {sorted.map((s) => {
        const d = describeDevice(s.user_agent);
        const me = s.id === mine;
        return (
          <View key={s.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, borderTopWidth: 1, borderTopColor: c.border, paddingTop: 10 }}>
            <Text style={{ fontSize: 22 }}>{d.icon}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ color: c.text, fontWeight: "700" }}>
                {d.label}
                {me ? <Text style={{ color: c.primary, fontSize: 11 }}>  · This device</Text> : null}
              </Text>
              <Text style={{ color: c.subtle, fontSize: 12 }} numberOfLines={2}>
                Active {timeAgo(s.last_active)} · since {formatDayVN(s.created_at.slice(0, 10))}
                {s.ip ? ` · IP ${s.ip}` : ""}
              </Text>
            </View>
            {!me && (
              <Pressable onPress={() => revoke(s)} hitSlop={6} style={{ borderWidth: 1, borderColor: c.danger, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 5 }}>
                <Text style={{ color: c.danger, fontSize: 12, fontWeight: "700" }}>Sign out</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}
