import { useEffect, useMemo, useState } from "react";
import { Alert, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Pressable } from "@/components/ui/pressable";
import { IncomeReminder } from "@/components/income-reminder";
import { SelectBar, SelectBox, useSelection } from "@/components/ui/select";
import { syncPayReminders } from "@/lib/reminder";
import { SafeAreaView } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import {
  deleteMoneyCategory,
  deleteTransaction,
  formatDayVN,
  formatVND,
  getBudgets,
  getMoneyCategories,
  getTransactions,
  monthLabel,
  monthRange,
  moneyStats,
  typeStats,
  getFixedSuggestions,
  skipFixedSuggestion,
  parsePayday,
  groupDigits,
  paydayLabel,
  addTxToLog,
  TX_TYPES,
  type TxType,
  parseVND,
  parseForeign,
  rateToVND,
  formatMoney,
  CURRENCIES,
  saveMoneyCategory,
  saveTransaction,
  setBudget,
  shiftMonth,
  todayVN,
  daysBetween,
  formatShortDate,
  formatDate,
  parseDateInput,
  datePlaceholder,
  type MoneyCategory,
  type MoneyKind,
  type Transaction, errorMessage } from "@notebook/shared";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { useColors, type Colors } from "@/lib/theme";
import { Fab, Sheet } from "@/components/ui/layout";
import { ChevronLeft, ChevronRight, Settings2, SquareCheck, Square, X } from "lucide-react-native";
import { Icon, IconLabel } from "@/components/ui/icon";

const GREEN = "#059669";
const RED = "#e11d48";

const refreshMoney = () => queryClient.invalidateQueries({ queryKey: ["money"] });

/** `embedded`: shown inside the Money tab, which draws the page title. */
export default function ExpensesScreen({ embedded }: { embedded?: boolean }) {
  const c = useColors();
  const [month, setMonth] = useState(() => todayVN().slice(0, 7));
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const closeForm = () => (setFormOpen(false), setEditing(null));

  const meta = useQuery({
    queryKey: ["money", "meta"],
    queryFn: async () => {
      const [cats, budgets] = await Promise.all([getMoneyCategories(supabase), getBudgets(supabase)]);
      return { cats, budgets };
    },
  });
  const txq = useQuery({
    queryKey: ["money", "tx", month],
    queryFn: () => {
      const { from, to } = monthRange(month);
      return getTransactions(supabase, from, to);
    },
  });

  const cats = meta.data?.cats ?? [];
  const budgets = meta.data?.budgets ?? [];
  const txs = txq.data ?? [];
  const stats = useMemo(() => moneyStats(txs, cats, budgets), [txs, cats, budgets]);
  const catById = useMemo(() => new Map(cats.map((x) => [x.id, x])), [cats]);
  const byDay = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of txs) m.set(t.spent_on, [...(m.get(t.spent_on) ?? []), t]);
    return [...m];
  }, [txs]);
  const ts = useMemo(() => typeStats(txs), [txs]);
  const budgetLeft = stats.totalBudget !== null ? stats.totalBudget - stats.expense : null;
  const err = meta.error ?? txq.error;

  const sel = useSelection();
  const remove = (t: Transaction) =>
    Alert.alert("Delete transaction?", `${formatVND(t.amount)}${t.note ? ` · ${t.note}` : ""}`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => void deleteTransaction(supabase, t.id).then(refreshMoney, (e: Error) => Alert.alert("Error", e.message)),
      },
    ]);

  return (
    <SafeAreaView edges={embedded ? [] : ["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={[styles.header, { borderBottomColor: c.border }, embedded && { paddingVertical: 4, justifyContent: "center" }]}>
        {!embedded && <Text style={[styles.title, { color: c.text, flex: 1 }]}>Expenses</Text>}
        <Pressable onPress={() => setMonth(shiftMonth(month, -1))} hitSlop={8}>
          <Icon as={ChevronLeft} color={c.text} size={22} />
        </Pressable>
        <Text style={{ color: c.text, fontWeight: "600", width: 120, textAlign: "center" }}>{monthLabel(month)}</Text>
        <Pressable onPress={() => setMonth(shiftMonth(month, 1))} hitSlop={8}>
          <Icon as={ChevronRight} color={c.text} size={22} />
        </Pressable>
      </View>

      <ScrollView
        
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={txq.isRefetching} onRefresh={() => void refreshMoney()} />}
      >
        <IncomeReminder link={false} />
        {!!err && <Text style={{ color: c.danger }}>{errorMessage(err)}</Text>}

        <View style={styles.grid}>
          <Stat c={c} label="Income" value={formatVND(ts.income)} color={GREEN} />
          <Stat c={c} label="Spent" value={formatVND(ts.expense)} color={RED} />
          <Stat c={c} label="Left" value={formatVND(ts.balance)} color={ts.balance < 0 ? RED : c.text} />
        </View>

        <FixedSuggestions
          c={c}
          month={month}
          catById={catById}
          day={month === todayVN().slice(0, 7) ? todayVN() : monthRange(month).from}
        />

        <Sheet
          c={c}
          open={formOpen || !!editing}
          title={editing?.id ? "Edit transaction" : "New transaction"}
          onClose={closeForm}
          onReset={editing?.id ? undefined : () => setFormKey((k) => k + 1)}
        >
        <TxForm
          key={`${editing?.id ?? "new"}-${formKey}`}
          c={c}
          cats={cats}
          editing={editing}
          defaultDay={month === todayVN().slice(0, 7) ? todayVN() : monthRange(month).from}
          onDone={() => {
            closeForm();
            void refreshMoney();
          }}
          onCancel={closeForm}
        />
        </Sheet>

        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <View style={styles.row}>
            <Text style={[styles.cardTitle, { color: c.subtle, flex: 1 }]}>{monthLabel(month)}</Text>
            <Text style={[styles.cardTitle, { color: c.subtle, width: 100, textAlign: "right" }]}>Income</Text>
            <Text style={[styles.cardTitle, { color: c.subtle, width: 100, textAlign: "right" }]}>Spent</Text>
          </View>
          {ts.rows.map((r) => (
            <View key={r.id} style={[styles.row, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.border, paddingTop: 8 }]}>
              <Text style={{ color: c.text, fontWeight: "700", flex: 1 }}>{r.label}</Text>
              <Text style={{ color: GREEN, width: 100, textAlign: "right" }}>{r.income ? formatVND(r.income) : "—"}</Text>
              <Text style={{ color: RED, width: 100, textAlign: "right" }}>{r.expense ? formatVND(r.expense) : "—"}</Text>
            </View>
          ))}
          <View style={[styles.row, { borderTopWidth: 2, borderTopColor: c.border, paddingTop: 8 }]}>
            <Text style={{ color: c.text, fontWeight: "800", flex: 1 }}>Total</Text>
            <Text style={{ color: c.text, fontWeight: "800", width: 100, textAlign: "right" }}>{formatVND(ts.income)}</Text>
            <Text style={{ color: c.text, fontWeight: "800", width: 100, textAlign: "right" }}>{formatVND(ts.expense)}</Text>
          </View>
        </View>

        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={[styles.cardTitle, { color: c.subtle }]}>Transactions</Text>
          <SelectBar
            c={c}
            sel={sel}
            allIds={txs.map((t) => t.id)}
            noun="transaction"
            onDelete={(ids) => Promise.all(ids.map((id) => deleteTransaction(supabase, id))).finally(refreshMoney)}
          />
          {txq.data?.length === 0 && <Text style={{ color: c.subtle }}>Nothing recorded this month.</Text>}
          {byDay.map(([day, list]) => {
            const net = list.reduce((s, t) => s + (t.kind === "income" ? t.amount : -t.amount), 0);
            return (
              <View key={day} style={{ gap: 2 }}>
                <View style={styles.row}>
                  <Text style={{ color: c.subtle, fontSize: 12, fontWeight: "600", flex: 1 }}>{formatDayVN(day)}</Text>
                  <Text style={{ color: c.subtle, fontSize: 12 }}>
                    {net > 0 ? "+" : ""}
                    {formatVND(net)}
                  </Text>
                </View>
                {list.map((t) => {
                  const cat = t.category_id ? catById.get(t.category_id) : undefined;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => (sel.on ? sel.toggle(t.id) : setEditing(t))}
                      onLongPress={() => !sel.on && remove(t)}
                      style={[styles.row, { paddingVertical: 6 }]}
                    >
                      <SelectBox c={c} sel={sel} id={t.id} />
                      <Text>{cat?.icon ?? "•"}</Text>
                      <Text style={{ color: c.text, flex: 1 }} numberOfLines={1}>
                        {t.type === "fixed" ? <Text style={{ color: "#0284c7", fontSize: 11, fontWeight: "800" }}>FIXED  </Text> : null}
                        {t.type === "unexpected" ? <Text style={{ color: c.warn, fontSize: 11, fontWeight: "800" }}>UNEXPECTED  </Text> : null}
                        {t.note || cat?.name || "—"}
                        {!!t.note && !!cat && <Text style={{ color: c.subtle, fontSize: 11 }}>  {cat.name}</Text>}
                        {!!t.spent_to && t.spent_to !== t.spent_on && (
                          <Text style={{ color: c.subtle, fontSize: 11 }}>  {formatShortDate(t.spent_on)} → {formatShortDate(t.spent_to)}</Text>
                        )}
                        {!!t.currency && t.currency !== "VND" && t.foreign_amount != null && (
                          <Text style={{ color: c.subtle, fontSize: 11 }}>  {formatMoney(Number(t.foreign_amount), t.currency)}</Text>
                        )}
                      </Text>
                      <Text style={{ color: t.kind === "income" ? GREEN : c.text, fontWeight: "700" }}>
                        {t.kind === "income" ? "+" : "−"}
                        {formatVND(t.amount)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
          {byDay.length > 0 && <Text style={{ color: c.subtle, fontSize: 11 }}>Tap to edit · long-press to delete</Text>}
        </View>

        <Pressable onPress={() => setShowSettings(!showSettings)} style={[styles.small, { borderColor: c.border, alignSelf: "flex-start" }]}>
          <IconLabel as={showSettings ? X : Settings2} color={c.text} style={{ fontWeight: "600" }}>{showSettings ? "Hide" : "Categories & paydays"}</IconLabel>
        </Pressable>
        {showSettings && <Settings c={c} cats={cats} budgets={budgets} />}
      </ScrollView>
      <Fab c={c} label="New transaction" onPress={() => setFormOpen(true)} />
    </SafeAreaView>
  );
}

function Stat({ c, label, value, color, sub }: { c: Colors; label: string; value: string; color: string; sub?: string }) {
  return (
    <View style={[styles.stat, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={{ color: c.subtle, fontSize: 11, fontWeight: "700", textTransform: "uppercase" }}>{label}</Text>
      <Text style={{ color, fontSize: 16, fontWeight: "800" }}>{value}</Text>
      {!!sub && <Text style={{ color: c.subtle, fontSize: 10 }}>{sub}</Text>}
    </View>
  );
}

function TxForm({
  c,
  cats,
  editing,
  defaultDay,
  onDone,
  onCancel,
}: {
  c: Colors;
  cats: MoneyCategory[];
  editing: Transaction | null;
  defaultDay: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [kind, setKind] = useState<MoneyKind>(editing?.kind ?? "expense");
  const [type, setType] = useState<TxType>(editing?.type ?? "daily");
  const [currency, setCurrency] = useState<string>(() => editing?.currency ?? globalThis.localStorage?.getItem("tx-currency") ?? "VND");
  const [amount, setAmount] = useState(editing ? (editing.currency && editing.currency !== "VND" ? String(editing.foreign_amount) : groupDigits(String(editing.amount))) : "");
  const [rate, setRate] = useState<number | null>(1);
  const [rateErr, setRateErr] = useState("");
  useEffect(() => {
    globalThis.localStorage?.setItem("tx-currency", currency);
    if (currency === "VND") return setRate(1);
    setRate(null);
    setRateErr("");
    rateToVND(currency).then(setRate, (e: Error) => setRateErr(e.message));
  }, [currency]);
  const [categoryId, setCategoryId] = useState(editing?.category_id ?? "");
  const [dayText, setDayText] = useState(() => formatDate(editing?.spent_on ?? defaultDay));
  const day = parseDateInput(dayText) ?? "";
  const [toText, setToText] = useState(() => (editing?.spent_to ? formatDate(editing.spent_to) : ""));
  const [perDay, setPerDay] = useState(false);
  const toDay = toText.trim() ? parseDateInput(toText) : null;
  const [note, setNote] = useState(editing?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [toLog, setToLog] = useState(toLogPref);

  const options = cats.filter((x) => x.kind === kind && (!x.deleted_at || x.id === categoryId));
  const cat = options.find((x) => x.id === categoryId) ? categoryId : (options[0]?.id ?? "");
  const foreign = currency === "VND" ? null : parseForeign(amount);
  const parsed = currency === "VND" ? parseVND(amount) : foreign && rate ? Math.round(foreign * rate) : null;
  const ranged = type === "daily" && !!toDay && !!day && toDay > day;
  const days = ranged ? daysBetween(day, toDay!) + 1 : 1;
  const total = parsed ? (ranged && perDay ? parsed * days : parsed) : null;
  const dayOk = !!day && (!toText.trim() || type !== "daily" || (!!toDay && toDay >= day));

  const submit = async () => {
    if (!total || !dayOk || busy) return;
    setBusy(true);
    try {
      const input = {
        kind,
        amount: total!,
        category_id: cat || null,
        spent_on: day,
        spent_to: ranged ? toDay : null,
        note: note.trim(),
        type,
        currency,
        foreign_amount: currency === "VND" ? null : foreign,
        rate: currency === "VND" ? null : rate,
      };
      await saveTransaction(supabase, input, editing?.id);
      if (!editing && toLog) await addTxToLog(supabase, input, options.find((x) => x.id === cat));
      setAmount("");
      setNote("");
      onDone();
    } catch (e) {
      Alert.alert("Error", errorMessage(e));
    }
    setBusy(false);
  };

  const input = [styles.input, { borderColor: c.border, color: c.text }];
  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: editing ? c.primary : c.border }]}>
      <View style={[styles.row, { gap: 6 }]}>
        {(["expense", "income"] as const).map((k) => (
          <Pressable
            key={k}
            onPress={() => setKind(k)}
            style={[styles.small, { borderColor: c.border, backgroundColor: kind === k ? (k === "expense" ? RED : GREEN) : "transparent" }]}
          >
            <Text style={{ color: kind === k ? "#fff" : c.subtle, fontWeight: "700" }}>{k === "expense" ? "Expense" : "Income"}</Text>
          </Pressable>
        ))}
        <View style={{ flex: 1 }} />
        {editing && (
          <Pressable onPress={onCancel} hitSlop={8}>
            <Text style={{ color: c.subtle }}>Cancel</Text>
          </Pressable>
        )}
      </View>
      <View style={[styles.row, { gap: 6 }]}>
        {TX_TYPES.map((t) => (
          <Pressable
            key={t.id}
            onPress={() => setType(t.id)}
            style={[styles.small, { flex: 1, alignItems: "center", paddingHorizontal: 4, borderColor: type === t.id ? c.primary : c.border, backgroundColor: type === t.id ? c.primary : "transparent" }]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: type === t.id ? c.onPrimary : c.subtle, fontWeight: "700" }}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
        {CURRENCIES.map((x) => (
          <Pressable
            key={x.code}
            onPress={() => setCurrency(x.code)}
            style={[styles.chip, { borderColor: currency === x.code ? c.primary : c.border, backgroundColor: currency === x.code ? c.muted : "transparent" }]}
          >
            <Text style={{ color: currency === x.code ? c.primary : c.text, fontSize: 12, fontWeight: "700" }}>{x.code}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <TextInput
        value={amount}
        onChangeText={(v) => setAmount(currency === "VND" ? groupDigits(v) : v)}
        placeholder={currency === "VND" ? "Amount (e.g. 45k, 1.2tr)" : `Amount in ${currency}`}
        placeholderTextColor={c.subtle}
        keyboardType="decimal-pad"
        style={[input, { fontSize: 18, fontWeight: "700" }]}
      />
      {currency !== "VND" ? (
        <Text style={{ color: rateErr ? c.danger : c.subtle, fontSize: 12 }}>
          {rateErr || (rate ? `${parsed ? `≈ ${formatVND(parsed)} · ` : ""}1 ${currency} = ${formatVND(rate)}` : "Getting rate…")}
        </Text>
      ) : (
        !!parsed && amount.trim() !== groupDigits(String(parsed)) && <Text style={{ color: c.subtle, fontSize: 12 }}>{formatVND(parsed)}</Text>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} keyboardShouldPersistTaps="handled">
        {options.map((x) => (
          <Pressable
            key={x.id}
            onPress={() => setCategoryId(x.id)}
            style={[styles.chip, { borderColor: cat === x.id ? c.primary : c.border, backgroundColor: cat === x.id ? c.muted : "transparent" }]}
          >
            <Text style={{ color: c.text }}>
              {x.icon} {x.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={[styles.row, { gap: 6 }]}>
        <TextInput value={dayText} onChangeText={setDayText} placeholder={datePlaceholder()} placeholderTextColor={c.subtle} style={[input, { width: 112 }]} />
        {type === "daily" && (
          <TextInput value={toText} onChangeText={setToText} placeholder="to (optional)" placeholderTextColor={c.subtle} style={[input, { width: 112 }]} />
        )}
        <TextInput value={note} onChangeText={setNote} placeholder="Note" placeholderTextColor={c.subtle} style={[input, { flex: 1 }]} onSubmitEditing={() => void submit()} />
      </View>
      {ranged && (
        <View style={[styles.row, { gap: 6, flexWrap: "wrap" }]}>
          <Text style={{ color: c.subtle, fontSize: 12 }}>{days} days ·</Text>
          {[false, true].map((v) => (
            <Pressable
              key={String(v)}
              onPress={() => setPerDay(v)}
              style={[styles.chip, { borderColor: perDay === v ? c.primary : c.border, backgroundColor: perDay === v ? c.muted : "transparent", paddingVertical: 4 }]}
            >
              <Text style={{ color: perDay === v ? c.primary : c.subtle, fontSize: 12, fontWeight: "700" }}>{v ? "Per day" : "Total"}</Text>
            </Pressable>
          ))}
          {!!total && <Text style={{ color: c.text, fontSize: 12, fontWeight: "700" }}>= {formatVND(total)}</Text>}
        </View>
      )}
      {!editing && (
        <Pressable
          onPress={() => {
            globalThis.localStorage?.setItem("tx-to-log", toLog ? "0" : "1");
            setToLog(!toLog);
          }}
          style={[styles.row, { gap: 8 }]}
        >
          <Icon as={toLog ? SquareCheck : Square} color={toLog ? c.primary : c.subtle} size={20} />
          <Text style={{ color: c.subtle }}>Also add to that day's log</Text>
        </Pressable>
      )}
      <Pressable
        onPress={() => void submit()}
        disabled={!total || !dayOk || busy}
        style={[styles.primary, { backgroundColor: c.primary, opacity: !total || !dayOk || busy ? 0.5 : 1 }]}
      >
        <Text style={{ color: c.onPrimary, fontWeight: "700" }}>{busy ? "Saving…" : editing ? "Save" : "Add"}</Text>
      </Pressable>
    </View>
  );
}

/** Ghi kèm vào log ngày đó (nhớ lựa chọn trên máy này). */
const toLogPref = () => globalThis.localStorage?.getItem("tx-to-log") !== "0";

/** Gợi ý các khoản cố định của tháng trước chưa ghi tháng này. Chỉ ghi khi bấm. */
function FixedSuggestions({ c, month, catById, day }: { c: Colors; month: string; catById: Map<string, MoneyCategory>; day: string }) {
  const q = useQuery({ queryKey: ["money", "fixed-suggest", month], queryFn: () => getFixedSuggestions(supabase, month) });
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const items = q.data ?? [];
  if (!items.length) return null;

  const log = async (t: Transaction) => {
    const typed = amounts[t.id];
    const amount = typed === undefined ? t.amount : parseVND(typed);
    if (!amount) return Alert.alert("Enter a valid amount, e.g. 20tr");
    const changed = amount !== t.amount;
    try {
      const input = {
        kind: t.kind,
        type: "fixed" as const,
        amount,
        category_id: t.category_id,
        spent_on: day,
        note: t.note,
        currency: changed ? "VND" : t.currency,
        foreign_amount: changed ? null : t.foreign_amount,
        rate: changed ? null : t.rate,
      };
      await saveTransaction(supabase, input);
      if (toLogPref()) await addTxToLog(supabase, input, t.category_id ? catById.get(t.category_id) : null);
      void refreshMoney();
    } catch (e) {
      Alert.alert("Error", errorMessage(e));
    }
  };

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: "#0ea5e955" }]}>
      <Text style={[styles.cardTitle, { color: "#0284c7" }]}>Fixed from last month · not logged yet</Text>
      {items.map((t) => {
        const cat = t.category_id ? catById.get(t.category_id) : undefined;
        return (
          <View key={t.id} style={[styles.row, { gap: 6 }]}>
            <Text style={{ color: c.text, flex: 1 }} numberOfLines={1}>
              {cat?.icon ?? "•"} {t.note || cat?.name || "—"}
            </Text>
            <Text style={{ color: t.kind === "income" ? GREEN : RED, fontSize: 11, fontWeight: "700" }}>{t.kind === "income" ? "IN" : "OUT"}</Text>
            <TextInput
              value={amounts[t.id] ?? groupDigits(String(t.amount))}
              onChangeText={(v) => setAmounts({ ...amounts, [t.id]: groupDigits(v) })}
              keyboardType="decimal-pad"
              style={[styles.input, { width: 110, textAlign: "right", borderColor: c.border, color: c.text, paddingVertical: 5 }]}
            />
            <Pressable onPress={() => void log(t)} style={[styles.small, { backgroundColor: c.primary, borderColor: c.primary }]}>
              <Text style={{ color: c.onPrimary, fontWeight: "700" }}>Log</Text>
            </Pressable>
            <Pressable
              accessibilityLabel="Skip this month"
              onPress={() => void skipFixedSuggestion(supabase, month, t).then(refreshMoney, (e: unknown) => Alert.alert("Error", errorMessage(e)))}
              style={[styles.small, { borderColor: c.border }]}
            >
              <Text style={{ color: c.subtle, fontWeight: "600" }}>Skip</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

function Settings({ c, cats, budgets }: { c: Colors; cats: MoneyCategory[]; budgets: { category_id: string | null; amount: number }[] }) {
  const run = (p: Promise<unknown>) => void p.then(refreshMoney, (e: Error) => Alert.alert("Error", e.message));
  const selE = useSelection();
  const selI = useSelection();
  const budgetOf = (id: string | null) => budgets.find((b) => b.category_id === id)?.amount;
  const input = [styles.input, { borderColor: c.border, color: c.text }];

  return (
    <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
      <Text style={[styles.cardTitle, { color: c.subtle }]}>Monthly budget (total)</Text>
      <BudgetInput c={c} value={budgetOf(null)} onSave={(v) => run(setBudget(supabase, null, v))} />
      {(["expense", "income"] as const).map((kind) => (
        <View key={kind} style={{ gap: 8 }}>
          <Text style={[styles.cardTitle, { color: c.subtle, marginTop: 8 }]}>
            {kind === "expense" ? "Expense categories · budget" : "Income categories · payday"}
          </Text>
          <SelectBar
            c={c}
            sel={kind === "expense" ? selE : selI}
            allIds={cats.filter((x) => x.kind === kind && !x.deleted_at).map((x) => x.id)}
            noun="category"
            onDelete={(ids) => run(Promise.all(ids.map((id) => deleteMoneyCategory(supabase, id))))}
          />
          {cats
            .filter((x) => x.kind === kind && !x.deleted_at)
            .map((x) => (
              <View key={x.id} style={[styles.row, { gap: 6 }]}>
                <SelectBox c={c} sel={kind === "expense" ? selE : selI} id={x.id} />
                <TextInput
                  defaultValue={x.icon}
                  onEndEditing={(e) => {
                    const v = e.nativeEvent.text.trim();
                    if (v && v !== x.icon) run(saveMoneyCategory(supabase, { kind, name: x.name, icon: v }, x.id));
                  }}
                  style={[input, { width: 44, textAlign: "center" }]}
                />
                <TextInput
                  defaultValue={x.name}
                  onEndEditing={(e) => {
                    const v = e.nativeEvent.text.trim();
                    if (v && v !== x.name) run(saveMoneyCategory(supabase, { kind, name: v, icon: x.icon }, x.id));
                  }}
                  style={[input, { flex: 1 }]}
                />
                {kind === "expense" && <BudgetInput c={c} small value={budgetOf(x.id)} onSave={(v) => run(setBudget(supabase, x.id, v))} />}
                {kind === "income" && (
                  <TextInput
                    defaultValue={paydayLabel(x)}
                    placeholder="10-15"
                    placeholderTextColor={c.subtle}
                    keyboardType="numbers-and-punctuation"
                    maxLength={7}
                    onEndEditing={(e) => {
                      const v = parsePayday(e.nativeEvent.text);
                      if (!v) return Alert.alert("Payday", "A day (15) or a range (10-15), 1–31");
                      if (v.pay_day !== (x.pay_day ?? null) || v.pay_day_to !== (x.pay_day_to ?? null))
                        run(saveMoneyCategory(supabase, v, x.id).then(() => syncPayReminders().catch(() => {})));
                    }}
                    style={[input, { width: 80, textAlign: "center" }]}
                  />
                )}
                <Pressable
                  hitSlop={8}
                  onPress={() =>
                    Alert.alert("Delete category?", `“${x.name}” — past transactions keep it.`, [
                      { text: "Cancel", style: "cancel" },
                      { text: "Delete", style: "destructive", onPress: () => run(deleteMoneyCategory(supabase, x.id)) },
                    ])
                  }
                >
                  <Icon as={X} color={c.danger} />
                </Pressable>
              </View>
            ))}
          <AddCategory c={c} onAdd={(name, icon) => run(saveMoneyCategory(supabase, { kind, name, icon, sort_order: 50 }))} />
        </View>
      ))}
    </View>
  );
}

function BudgetInput({ c, value, onSave, small }: { c: Colors; value?: number; onSave: (v: number | null) => void; small?: boolean }) {
  return (
    <TextInput
      key={value ?? "none"}
      defaultValue={value ? groupDigits(String(value)) : ""}
      placeholder={small ? "Budget" : "e.g. 10tr — empty = none"}
      placeholderTextColor={c.subtle}
      keyboardType="decimal-pad"
      onEndEditing={(e) => {
        const text = e.nativeEvent.text.trim();
        const v = text ? parseVND(text) : null;
        if (text && !v) return;
        if ((v ?? undefined) !== value) onSave(v);
      }}
      style={[styles.input, { borderColor: c.border, color: c.text }, small ? { width: 90 } : null]}
    />
  );
}

function AddCategory({ c, onAdd }: { c: Colors; onAdd: (name: string, icon: string) => void }) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  const input = [styles.input, { borderColor: c.border, color: c.text, borderStyle: "dashed" as const }];
  const add = () => {
    if (!name.trim()) return;
    onAdd(name.trim(), icon.trim() || "•");
    setName("");
    setIcon("");
  };
  return (
    <View style={[styles.row, { gap: 6 }]}>
      <TextInput value={icon} onChangeText={setIcon} placeholder="🙂" placeholderTextColor={c.subtle} style={[input, { width: 44, textAlign: "center" }]} />
      <TextInput value={name} onChangeText={setName} placeholder="New category" placeholderTextColor={c.subtle} onSubmitEditing={add} style={[input, { flex: 1 }]} />
      <Pressable onPress={add} style={[styles.small, { borderColor: c.border }]}>
        <Text style={{ color: c.text, fontWeight: "600" }}>Add</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 22, fontWeight: "800" },
  arrow: { fontSize: 26, paddingHorizontal: 6 },
  content: { padding: 16, gap: 14, paddingBottom: 100 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stat: { flexBasis: "47%", flexGrow: 1, borderTopWidth: 1.5, paddingTop: 10, paddingBottom: 4, gap: 2 },
  card: { borderTopWidth: 1.5, paddingTop: 12, paddingBottom: 6, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  bar: { height: 6, borderRadius: 0, overflow: "hidden" },
  input: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  small: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 10, paddingVertical: 6 },
  chip: { borderWidth: 1, borderRadius: 0, paddingHorizontal: 10, paddingVertical: 6 },
  primary: { borderRadius: 0, paddingVertical: 12, alignItems: "center" },
});
