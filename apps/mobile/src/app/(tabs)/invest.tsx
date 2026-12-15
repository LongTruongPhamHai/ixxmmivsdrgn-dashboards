import { useEffect, useRef, useState } from "react";
import { Alert, RefreshControl, ScrollView, type ScrollViewInstance, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import {
  INVEST_KINDS,
  datePlaceholder,
  deleteInvestment,
  formatDate,
  formatVND,
  getInvestments,
  groupDigits,
  investKind,
  investValue,
  parseDateInput,
  parseVND,
  portfolio,
  saveInvestment,
  todayVN,
  type InvestKind,
  type Investment,
  type InvestmentInput, errorMessage } from "@notebook/shared";
import { Pressable } from "@/components/ui/pressable";
import { InvestReminder } from "@/components/invest-reminder";
import { PriceHistory } from "@/components/price-history";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { useColors, type Colors } from "@/lib/theme";
import { X } from "lucide-react-native";
import { Icon } from "@/components/ui/icon";

const refresh = () => queryClient.invalidateQueries({ queryKey: ["investments"] });
const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + formatVND(Math.abs(n));
const num = (n: number | null | undefined) => (n == null ? "" : String(n));

export default function InvestScreen({ embedded }: { embedded?: boolean }) {
  const c = useColors();
  const q = useQuery({ queryKey: ["investments"], queryFn: () => getInvestments(supabase) });
  const list = q.data ?? [];
  const p = portfolio(list);
  const [editing, setEditing] = useState<Investment | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [historyOf, setHistoryOf] = useState<string | null>(null);
  const pnl = (n: number) => (n > 0 ? "#10b981" : n < 0 ? c.danger : c.subtle);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const formY = useRef(0);
  useEffect(() => {
    if (editing) scrollRef.current?.scrollTo({ y: Math.max(0, formY.current - 12), animated: true });
  }, [editing]);

  const save = (d: InvestmentInput, id?: string) =>
    saveInvestment(supabase, d, id).then(
      () => (setEditing(null), refresh()),
      (e) => Alert.alert("Error", errorMessage(e)),
    );

  // Android chỉ hiện tối đa 3 nút: chạm = xem / sửa, giữ lâu = đóng / xoá.
  const menu = (i: Investment) =>
    Alert.alert(i.name, i.notes || undefined, [
      ...(i.kind !== "savings" ? [{ text: historyOf === i.id ? "Hide price history" : "Price history & chart", onPress: () => setHistoryOf(historyOf === i.id ? null : i.id) }] : []),
      { text: "Edit", onPress: () => setEditing(i) },
      { text: "Cancel", style: "cancel" as const },
    ], { cancelable: true });
  const more = (i: Investment) =>
    Alert.alert(i.name, undefined, [
      { text: i.closed ? "Reopen" : "Close (sold / withdrawn)", onPress: () => void save({ closed: !i.closed }, i.id) },
      { text: "Delete", style: "destructive", onPress: () => void deleteInvestment(supabase, i.id).then(refresh) },
      { text: "Cancel", style: "cancel" },
    ], { cancelable: true });

  const row = (i: Investment) => {
    const v = investValue(i);
    const k = investKind(i.kind);
    return (
      <Pressable key={i.id} onPress={() => menu(i)} onLongPress={() => more(i)} style={[styles.item, { borderColor: c.border, backgroundColor: c.card, opacity: i.closed ? 0.6 : 1 }]}>
        <View style={styles.row}>
          <Text style={{ color: c.text, fontWeight: "700", flex: 1 }} numberOfLines={1}>
            {k.icon} {i.name}
          </Text>
          <Text style={{ color: c.text, fontWeight: "800" }}>{formatVND(v.value)}</Text>
        </View>
        <Text style={{ color: pnl(v.pnl), fontSize: 12, fontWeight: "700" }}>
          {signed(v.pnl)} ({v.pct.toFixed(1)}%)
        </Text>
        <Text style={{ color: c.subtle, fontSize: 12 }}>
          Invested {formatVND(i.cost)}
          {i.kind === "savings"
            ? `${i.rate != null ? ` · ${i.rate}%/yr` : ""}${i.term_months ? ` · ${i.term_months}m` : ""}${v.maturity ? ` · matures ${formatDate(v.maturity)}${v.daysLeft! > 0 ? ` (${v.daysLeft}d)` : " ✓"}` : ""}${v.interestAtMaturity != null ? ` · interest ${formatVND(v.interestAtMaturity)}` : ""}`
            : `${i.quantity != null ? ` · ${i.quantity.toLocaleString("vi-VN")} ${i.unit}` : ""}${v.avgCost != null ? ` · avg ${formatVND(Math.round(v.avgCost))}` : ""}${i.price_at ? ` · price ${formatDate(i.price_at.slice(0, 10))}` : ""}`}
        </Text>
        {i.kind !== "savings" && i.quantity != null && !i.closed && (
          <TextInput
            defaultValue={i.price != null ? groupDigits(String(i.price)) : ""}
            placeholder={`Update price / ${i.unit || "unit"}`}
            placeholderTextColor={c.subtle}
            keyboardType="number-pad"
            onEndEditing={(e) => {
              const n = parseVND(e.nativeEvent.text);
              if (n != null && n !== i.price) void save({ price: n, price_at: new Date().toISOString() }, i.id);
            }}
            style={[styles.input, { borderColor: c.border, color: c.text, paddingVertical: 5, fontSize: 13 }]}
          />
        )}
        {historyOf === i.id && <PriceHistory c={c} item={i} />}
      </Pressable>
    );
  };

  return (
    <SafeAreaView edges={embedded ? [] : ["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      {!embedded && (
        <View style={[styles.header, { borderBottomColor: c.border }]}>
          <Text style={[styles.title, { color: c.text }]}>Investments</Text>
        </View>
      )}
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}>
        <InvestReminder link={false} />
        <View style={[styles.card, { borderColor: c.border, backgroundColor: c.card }]}>
          <View style={styles.row}>
            <Stat c={c} label="INVESTED" value={formatVND(p.cost)} />
            <Stat c={c} label="VALUE" value={formatVND(p.value)} />
          </View>
          <Text style={{ color: pnl(p.pnl), fontWeight: "800" }}>
            {signed(p.pnl)} ({p.pct.toFixed(1)}%)
          </Text>
          {p.byKind.length > 0 && (
            <>
              <View style={{ flexDirection: "row", height: 10, borderRadius: 0, overflow: "hidden" }}>
                {p.byKind.map((k) => (
                  <View key={k.id} style={{ flex: k.share || 0.0001, backgroundColor: k.color }} />
                ))}
              </View>
              {p.byKind.map((k) => (
                <Text key={k.id} style={{ color: c.subtle, fontSize: 12 }}>
                  <Text style={{ color: k.color }}>● </Text>
                  {k.icon} {k.label} · {(k.share * 100).toFixed(1)}% · {formatVND(k.value)}
                </Text>
              ))}
            </>
          )}
        </View>

        <View onLayout={(e) => (formY.current = e.nativeEvent.layout.y)}>
          <InvestForm key={editing?.id ?? "new"} c={c} item={editing} onSave={save} onCancel={() => setEditing(null)} />
        </View>

        {INVEST_KINDS.map((k) => {
          const items = list.filter((i) => !i.closed && i.kind === k.id);
          if (!items.length) return null;
          return (
            <View key={k.id} style={{ gap: 8 }}>
              <Text style={[styles.cardTitle, { color: c.subtle }]}>
                {k.icon} {k.label}
              </Text>
              {items.map(row)}
            </View>
          );
        })}
        {list.some((i) => i.closed) && (
          <Pressable onPress={() => setShowClosed((s) => !s)}>
            <Text style={{ color: c.subtle, fontSize: 12, fontWeight: "700" }}>
              {showClosed ? "Hide" : "Show"} closed ({list.filter((i) => i.closed).length})
            </Text>
          </Pressable>
        )}
        {showClosed && list.filter((i) => i.closed).map(row)}
        <Text style={{ color: c.subtle, fontSize: 11 }}>Tap a holding for price history or edit; long-press to close or delete. Prices are updated by hand.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ c, label, value }: { c: Colors; label: string; value: string }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={{ color: c.subtle, fontSize: 11, fontWeight: "700" }}>{label}</Text>
      <Text style={{ color: c.text, fontSize: 17, fontWeight: "800" }}>{value}</Text>
    </View>
  );
}

/** Quantity = total invested / price per unit, up to 4 decimals. */
function autoQty(cost: string, price: string): string {
  const c = parseVND(cost), p = parseVND(price);
  if (c == null || p == null || p <= 0) return "";
  return String(Math.round((c / p) * 10000) / 10000);
}

function InvestForm({ c, item, onSave, onCancel }: { c: Colors; item: Investment | null; onSave: (d: InvestmentInput, id?: string) => Promise<unknown>; onCancel: () => void }) {
  const [kind, setKind] = useState<InvestKind>(item?.kind ?? "stock");
  const [name, setName] = useState(item?.name ?? "");
  const [cost, setCost] = useState(item ? groupDigits(String(item.cost)) : "");
  const [qty, setQty] = useState(num(item?.quantity));
  const [qtyAuto, setQtyAuto] = useState(item?.quantity == null);
  const setCostAuto = (v: string) => (setCost(groupDigits(v)), qtyAuto && setQty(autoQty(v, price)));
  const setPriceAuto = (v: string) => (setPrice(groupDigits(v)), qtyAuto && setQty(autoQty(cost, v)));
  const editQty = (v: string) => (setQty(v), setQtyAuto(!v.trim()));
  const [unit, setUnit] = useState(item?.unit ?? "shares");
  const [price, setPrice] = useState(item?.price != null ? groupDigits(String(item.price)) : "");
  const [rate, setRate] = useState(num(item?.rate));
  const [start, setStart] = useState(formatDate(item?.start_date ?? todayVN()));
  const [term, setTerm] = useState(num(item?.term_months));
  const [notes, setNotes] = useState(item?.notes ?? "");
  const [error, setError] = useState("");
  const savings = kind === "savings";
  const input = [styles.input, { borderColor: c.border, color: c.text }];

  const submit = () => {
    const costN = parseVND(cost);
    if (!name.trim()) return setError("Enter a name");
    if (costN == null) return setError("Enter the total invested");
    const startD = start.trim() ? parseDateInput(start) : null;
    if (savings && start.trim() && !startD) return setError(`Start date: ${datePlaceholder()}`);
    const q = qty.trim() ? Number(qty.replace(",", ".")) : null;
    const pr = price.trim() ? parseVND(price) : null;
    setError("");
    void onSave(
      {
        kind,
        name: name.trim(),
        cost: costN,
        notes: notes.trim(),
        ...(savings
          ? { rate: rate.trim() ? Number(rate.replace(",", ".")) : null, start_date: startD, term_months: term.trim() ? Number(term) : null, quantity: null, price: null }
          : { quantity: Number.isFinite(q) ? q : null, unit: unit.trim(), price: pr, price_at: pr != null && pr !== item?.price ? new Date().toISOString() : (item?.price_at ?? null) }),
      },
      item?.id,
    ).then(() => {
      if (!item) (setName(""), setCost(""), setQty(""), setQtyAuto(true), setPrice(""), setRate(""), setTerm(""), setNotes(""));
    });
  };

  return (
    <View style={[styles.card, { borderColor: item ? c.primary : c.border, backgroundColor: c.card }]}>
      <View style={styles.row}>
        <Text style={[styles.cardTitle, { color: c.subtle, flex: 1 }]}>{item ? "Edit holding" : "New holding"}</Text>
        {item && (
          <Pressable hitSlop={10} onPress={onCancel}>
            <Icon as={X} color={c.subtle} />
          </Pressable>
        )}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {INVEST_KINDS.map((k) => (
          <Pressable
            key={k.id}
            onPress={() => {
              setKind(k.id);
              if (!item) setUnit(k.unit);
            }}
            style={[styles.chip, { borderColor: kind === k.id ? c.primary : c.border, backgroundColor: kind === k.id ? c.muted : "transparent" }]}
          >
            <Text style={{ color: kind === k.id ? c.primary : c.text, fontSize: 13 }}>
              {k.icon} {k.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput value={name} onChangeText={setName} placeholder={savings ? "e.g. Vietcombank 12-month deposit" : "Name, e.g. FPT / DCDS / SJC ring"} placeholderTextColor={c.subtle} style={input} />
      <TextInput value={cost} onChangeText={setCostAuto} placeholder="Total invested (VND)" placeholderTextColor={c.subtle} keyboardType="number-pad" style={input} />
      {savings ? (
        <View style={[styles.row, { flexWrap: "wrap" }]}>
          <TextInput value={rate} onChangeText={setRate} placeholder="Rate %/yr" placeholderTextColor={c.subtle} keyboardType="decimal-pad" style={[input, { width: 90 }]} />
          <TextInput value={term} onChangeText={setTerm} placeholder="Months" placeholderTextColor={c.subtle} keyboardType="number-pad" style={[input, { width: 80 }]} />
          <TextInput value={start} onChangeText={setStart} placeholder={datePlaceholder()} placeholderTextColor={c.subtle} keyboardType="numbers-and-punctuation" style={[input, { flex: 1, minWidth: 110 }]} />
        </View>
      ) : (
        <View style={[styles.row, { flexWrap: "wrap" }]}>
          <TextInput value={qty} onChangeText={editQty} placeholder="Qty (auto)" placeholderTextColor={c.subtle} keyboardType="decimal-pad" style={[input, { width: 90 }]} />
          <TextInput value={unit} onChangeText={setUnit} placeholder="Unit" placeholderTextColor={c.subtle} style={[input, { width: 80 }]} />
          <TextInput value={price} onChangeText={setPriceAuto} placeholder="Price / unit" placeholderTextColor={c.subtle} keyboardType="number-pad" style={[input, { flex: 1, minWidth: 110 }]} />
        </View>
      )}
      <TextInput value={notes} onChangeText={setNotes} placeholder="Notes (optional)" placeholderTextColor={c.subtle} style={input} />
      {!!error && <Text style={{ color: c.danger, fontSize: 12 }}>{error}</Text>}
      <Pressable
        onPress={() => {
          if (item) return onCancel();
          setName(""), setCost(""), setQty(""), setQtyAuto(true), setPrice(""), setRate(""), setTerm(""), setNotes(""), setError("");
        }}
        style={[styles.primary, { borderWidth: 1, borderColor: c.border, paddingVertical: 9 }]}
      >
        <Text style={{ color: c.text, fontWeight: "700" }}>{item ? "Cancel" : "Reset"}</Text>
      </Pressable>
      <Pressable onPress={submit} style={[styles.primary, { backgroundColor: c.primary }]}>
        <Text style={{ color: "#fff", fontWeight: "700" }}>{item ? "Save" : "Add"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 22, fontWeight: "800" },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  card: { borderTopWidth: 1.5, paddingTop: 12, paddingBottom: 6, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  item: { borderWidth: 1, borderRadius: 0, padding: 10, gap: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  input: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  chip: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 10, paddingVertical: 6 },
  primary: { borderRadius: 0, paddingVertical: 12, alignItems: "center" },
});
