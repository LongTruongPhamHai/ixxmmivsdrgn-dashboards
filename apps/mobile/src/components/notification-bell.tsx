import { useState } from "react";
import { Modal, ScrollView, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { getNotices, readNoticeIds, saveNoticeIds, type AppNotice } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { supabase } from "@/lib/supabase";
import type { Colors } from "@/lib/theme";
import { Bell } from "lucide-react-native";
import { Icon } from "@/components/ui/icon";

/** Chuông thông báo (đầu màn Today): số chưa đọc + thẻ danh sách. */
export function NotificationBell({ c, onOpenDate }: { c: Colors; onOpenDate?: (d: string) => void }) {
  const q = useQuery({
    queryKey: ["notices"],
    queryFn: () => getNotices(supabase, globalThis.localStorage?.getItem("invest-reviewed") ?? null),
    refetchInterval: 5 * 60_000,
  });
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(() => readNoticeIds(globalThis.localStorage));
  const list = q.data ?? [];
  const unread = list.filter((n) => !read.has(n.id));

  const mark = (ids: string[]) => {
    const r = new Set(read);
    ids.forEach((i) => r.add(i));
    saveNoticeIds(globalThis.localStorage, r);
    setRead(r);
  };
  const go = (n: AppNotice) => {
    mark([n.id]);
    setOpen(false);
    const m = /date=(\d{4}-\d{2}-\d{2})/.exec(n.href);
    if (m && onOpenDate) onOpenDate(m[1]);
    else if (m) router.navigate(`/?date=${m[1]}` as Href);
    // Expenses / Invest giờ nằm trong tab Money
    else if (n.href === "/expenses" || n.href === "/invest") router.navigate("/money" as Href);
    else router.navigate(n.href as Href);
  };
  const tone = (n: AppNotice) => (n.tone === "danger" ? c.danger : n.tone === "warn" ? c.warn : c.text);

  return (
    <>
      <Pressable
        hitSlop={8}
        accessibilityLabel={`Notifications${unread.length ? `, ${unread.length} unread` : ""}`}
        onPress={() => (setOpen(true), void q.refetch())}
        style={{ borderWidth: 1, borderColor: c.border, width: 36, height: 36, alignItems: "center", justifyContent: "center" }}
      >
        <Icon as={Bell} color={c.text} />
        {unread.length > 0 && (
          <View style={{ position: "absolute", top: -4, right: -4, backgroundColor: c.primary, minWidth: 16, height: 16, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 }}>
            <Text style={{ color: c.onPrimary, fontSize: 10, fontWeight: "800" }}>{unread.length}</Text>
          </View>
        )}
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: "#0006", justifyContent: "flex-start", paddingTop: 70, paddingHorizontal: 12 }} onPress={() => setOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: c.bg, borderWidth: 2, borderColor: c.text, maxHeight: "75%" }}>
            <View style={{ flexDirection: "row", alignItems: "center", padding: 12, borderBottomWidth: 1, borderBottomColor: c.border }}>
              <Text style={{ color: c.text, fontWeight: "800", letterSpacing: 1.5, fontSize: 12, flex: 1 }}>NOTIFICATIONS</Text>
              {unread.length > 0 && (
                <Pressable hitSlop={8} onPress={() => mark(unread.map((n) => n.id))}>
                  <Text style={{ color: c.primary, fontWeight: "700", fontSize: 12 }}>Mark all read</Text>
                </Pressable>
              )}
            </View>
            <ScrollView>
              {list.map((n) => {
                const isRead = read.has(n.id);
                return (
                  <Pressable key={n.id} onPress={() => go(n)} style={{ flexDirection: "row", gap: 10, padding: 12, borderBottomWidth: 1, borderBottomColor: c.border, opacity: isRead ? 0.55 : 1 }}>
                    <Text style={{ fontSize: 18 }}>{n.icon}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: tone(n), fontWeight: "700" }}>{n.title}</Text>
                      <Text style={{ color: c.subtle, fontSize: 12 }}>{n.body}</Text>
                    </View>
                    {!isRead && <View style={{ width: 8, height: 8, backgroundColor: c.primary, marginTop: 6 }} />}
                  </Pressable>
                );
              })}
              {!list.length && <Text style={{ color: c.subtle, textAlign: "center", padding: 24 }}>{q.isLoading ? "Loading…" : "You're all caught up."}</Text>}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
