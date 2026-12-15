import { useState } from "react";
import { Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { getOverview, shortVND } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { supabase } from "@/lib/supabase";
import type { Colors } from "@/lib/theme";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import { Icon } from "@/components/ui/icon";

/** Dải tổng hợp tiền trên Today: tháng này, tiền tích luỹ, đầu tư, tổng tài sản. */
export function OverviewStrip({ c }: { c: Colors }) {
  const q = useQuery({ queryKey: ["overview"], queryFn: () => getOverview(supabase) });
  const [open, setOpen] = useState(() => globalThis.localStorage?.getItem("overview-open") !== "0");
  const toggle = () => setOpen((v) => (globalThis.localStorage?.setItem("overview-open", v ? "0" : "1"), !v));
  const o = q.data;
  const green = "#16a34a";
  const sign = (n: number) => (n >= 0 ? green : c.danger);
  const tiles = o
    ? [
        { href: "/money", label: "INCOME · MONTH", value: shortVND(o.month.income) },
        { href: "/money", label: "SPENT · MONTH", value: shortVND(o.month.expense), color: o.month.budget && o.month.expense > o.month.budget ? c.danger : undefined },
        { href: "/money", label: "LEFT · MONTH", value: shortVND(o.month.balance), color: sign(o.month.balance) },
        { href: "/money", label: "CASH SAVED", value: shortVND(o.cash) },
        {
          href: "/money",
          label: "INVESTMENTS",
          value: shortVND(o.invest.value),
          sub: o.invest.count ? `${o.invest.pnl >= 0 ? "+" : ""}${shortVND(o.invest.pnl)} (${o.invest.pct.toFixed(1)}%)` : "none yet",
          subColor: o.invest.count ? sign(o.invest.pnl) : undefined,
        },
        { href: "/me", label: "TOTAL ASSETS", value: shortVND(o.total), sub: "cash + investments", strong: true },
      ]
    : [];

  return (
    <View style={{ borderTopWidth: 2, borderBottomWidth: 2, borderColor: c.text }}>
      <Pressable onPress={toggle} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8 }}>
        <Text style={{ color: c.text, fontWeight: "800", fontSize: 12, letterSpacing: 1.5 }}>MONEY OVERVIEW</Text>
        <Icon as={open ? ChevronDown : ChevronRight} color={c.subtle} size={16} />
      </Pressable>
      {open && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", borderTopWidth: 1, borderColor: c.border }}>
          {!o && <Text style={{ color: c.subtle, padding: 12 }}>Loading…</Text>}
          {tiles.map((t) => (
            <Pressable
              key={t.label}
              onPress={() => router.navigate(t.href as Href)}
              style={{ width: "50%", padding: 10, borderBottomWidth: 1, borderRightWidth: 1, borderColor: c.border, backgroundColor: t.strong ? c.text : "transparent" }}
            >
              <Text style={{ color: t.strong ? c.bg : c.subtle, fontSize: 10, fontWeight: "800", letterSpacing: 1 }}>{t.label}</Text>
              <Text style={{ color: t.color ?? (t.strong ? c.bg : c.text), fontSize: 20, fontWeight: "900", marginTop: 2 }}>{t.value}</Text>
              {!!t.sub && <Text style={{ color: t.subColor ?? (t.strong ? c.bg : c.subtle), fontSize: 11 }}>{t.sub}</Text>}
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}
