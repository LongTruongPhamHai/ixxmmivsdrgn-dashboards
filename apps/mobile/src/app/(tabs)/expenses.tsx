import { useMemo, useState } from "react";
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
  parseVND,
  saveMoneyCategory,
  saveTransaction,
  setBudget,
  shiftMonth,
  todayVN,
  type MoneyCategory,
  type MoneyKind,
  type Transaction,
} from "@notebook/shared";
import { queryClient } from "@/lib/query";
import { supabase } from "@/lib/supabase";
import { useColors, type Colors } from "@/lib/theme";

const GREEN = "#059669";
const RED = "#e11d48";

const refreshMoney = () => queryClient.invalidateQueries({ queryKey: ["money"] });

export default function ExpensesScreen() {
  const c = useColors();
  const [month, setMonth] = useState(() => todayVN().slice(0, 7));
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [showSettings, setShowSettings] = useState(false);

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
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={[styles.header, { borderBottomColor: c.border }]}>
        <Text style={[styles.title, { color: c.text, flex: 1 }]}>Expenses</Text>
        <Pressable onPress={() => setMonth(shiftMonth(month, -1))} hitSlop={8}>
          <Text style={[styles.arrow, { color: c.text }]}>‹</Text>
        </Pressable>
        <Text style={{ color: c.text, fontWeight: "600", width: 120, textAlign: "center" }}>{monthLabel(month)}</Text>
        <Pressable onPress={() => setMonth(shiftMonth(month, 1))} hitSlop={8}>
          <Text style={[styles.arrow, { color: c.text }]}>›</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={txq.isRefetching} onRefresh={() => void refreshMoney()} />}
      >
        <IncomeReminder link={false} />
        {!!err && <Text style={{ color: c.danger }}>{(err as Error).message}</Text>}

        <View style={styles.grid}>
          <Stat c={c} label="Income" value={formatVND(stats.income)} color={GREEN} />
          <Stat c={c} label="Spent" value={formatVND(stats.expense)} color={RED} />
          <Stat c={c} label="Balance" value={formatVND(stats.balance)} color={stats.balance < 0 ? RED : c.text} />
          <Stat
            c={c}
            label="Budget left"
            value={budgetLeft === null ? "—" : formatVND(budgetLeft)}
            color={budgetLeft !== null && budgetLeft < 0 ? RED : c.text}
            sub={stats.totalBudget ? `of ${formatVND(stats.totalBudget)}` : "No budget set"}
          />
        </View>

        <TxForm
          key={editing?.id ?? "new"}
          c={c}
          cats={cats}
          editing={editing}
          defaultDay={month === todayVN().slice(0, 7) ? todayVN() : monthRange(month).from}
          onDone={() => {
            setEditing(null);
            void refreshMoney();
          }}
          onCancel={() => setEditing(null)}
        />

        <View style={[styles.card, { backgroundColor: c.card, borderColor: c.border }]}>
          <Text style={[styles.cardTitle, { color: c.subtle }]}>By category</Text>
          {stats.byCategory.length === 0 && <Text style={{ color: c.subtle }}>No spending this month.</Text>}
          {stats.byCategory.map(({ category, total, budget }) => {
            const max = budget ?? stats.byCategory[0].total;
            const pct = max ? Math.min(100, (total / max) * 100) : 0;
            const over = budget !== null && total > budget;
            return (
              <View key={category?.id ?? "none"} style={{ gap: 4 }}>
                <View style={styles.row}>
                  <Text style={{ color: c.text, flex: 1 }} numberOfLines={1}>
                    {category?.icon ?? "•"} {category?.name ?? "Uncategorized"}
                  </Text>
                  <Text style={{ color: over ? RED : c.text, fontWeight: "700" }}>{formatVND(total)}</Text>
                  {budget !== null && <Text style={{ color: c.subtle, fontSize: 11 }}>/ {formatVND(budget)}</Text>}
                </View>
                <View style={[styles.bar, { backgroundColor: c.muted }]}>
                  <View style={{ width: `${pct}%`, height: "100%", borderRadius: 3, backgroundColor: over ? RED : c.primary }} />
                </View>
              </View>
            );
          })}
          {stats.incomeByCategory.map(({ category, total }) => (
            <View key={`in-${category?.id ?? "none"}`} style={styles.row}>
              <Text style={{ color: c.text, flex: 1 }} numberOfLines={1}>
                {category?.icon ?? "•"} {category?.name ?? "Uncategorized"}
              </Text>
              <Text style={{ color: GREEN, fontWeight: "700" }}>+{formatVND(total)}</Text>
            </View>
          ))}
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
                        {t.note || cat?.name || "—"}
                        {!!t.note && !!cat && <Text style={{ color: c.subtle, fontSize: 11 }}>  {cat.name}</Text>}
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
          <Text style={{ color: c.text, fontWeight: "600" }}>{showSettings ? "Hide" : "⚙ Categories & budgets"}</Text>
        </Pressable>
        {showSettings && <Settings c={c} cats={cats} budgets={budgets} />}
      </ScrollView>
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
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [categoryId, setCategoryId] = useState(editing?.category_id ?? "");
  const [day, setDay] = useState(editing?.spent_on ?? defaultDay);
  const [note, setNote] = useState(editing?.note ?? "");
  const [busy, setBusy] = useState(false);

  const options = cats.filter((x) => x.kind === kind && (!x.deleted_at || x.id === categoryId));
  const cat = options.find((x) => x.id === categoryId) ? categoryId : (options[0]?.id ?? "");
  const parsed = parseVND(amount);
  const dayOk = /^\d{4}-\d{2}-\d{2}$/.test(day);

  const submit = async () => {
    if (!parsed || !dayOk || busy) return;
    setBusy(true);
    try {
      await saveTransaction(supabase, { kind, amount: parsed, category_id: cat || null, spent_on: day, note: note.trim() }, editing?.id);
      setAmount("");
      setNote("");
      onDone();
    } catch (e) {
      Alert.alert("Error", (e as Error).message);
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
      <TextInput
        value={amount}
        onChangeText={setAmount}
        placeholder="Amount (e.g. 45k, 1.2tr)"
        placeholderTextColor={c.subtle}
        keyboardType="decimal-pad"
        style={[input, { fontSize: 18, fontWeight: "700" }]}
      />
      {!!parsed && amount.trim() !== String(parsed) && <Text style={{ color: c.subtle, fontSize: 12 }}>{formatVND(parsed)}</Text>}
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
        <TextInput value={day} onChangeText={setDay} placeholder="YYYY-MM-DD" placeholderTextColor={c.subtle} style={[input, { width: 120 }]} />
        <TextInput value={note} onChangeText={setNote} placeholder="Note" placeholderTextColor={c.subtle} style={[input, { flex: 1 }]} onSubmitEditing={() => void submit()} />
      </View>
      <Pressable
        onPress={() => void submit()}
        disabled={!parsed || !dayOk || busy}
        style={[styles.primary, { backgroundColor: c.primary, opacity: !parsed || !dayOk || busy ? 0.5 : 1 }]}
      >
        <Text style={{ color: c.onPrimary, fontWeight: "700" }}>{busy ? "Saving…" : editing ? "Save" : "Add"}</Text>
      </Pressable>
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
                    defaultValue={x.pay_day ? String(x.pay_day) : ""}
                    placeholder="Day"
                    placeholderTextColor={c.subtle}
                    keyboardType="number-pad"
                    maxLength={2}
                    onEndEditing={(e) => {
                      const t = e.nativeEvent.text.trim();
                      const v = t ? Math.min(31, Math.max(1, Number(t) || 1)) : null;
                      if (v !== (x.pay_day ?? null))
                        run(saveMoneyCategory(supabase, { pay_day: v }, x.id).then(() => syncPayReminders().catch(() => {})));
                    }}
                    style={[input, { width: 56, textAlign: "center" }]}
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
                  <Text style={{ color: c.danger, fontSize: 16 }}>✕</Text>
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
      defaultValue={value ? String(value) : ""}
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
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  stat: { flexBasis: "47%", flexGrow: 1, borderWidth: 1, borderRadius: 14, padding: 12, gap: 2 },
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  cardTitle: { fontSize: 12, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  bar: { height: 6, borderRadius: 3, overflow: "hidden" },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14 },
  small: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  primary: { borderRadius: 10, paddingVertical: 12, alignItems: "center" },
});
