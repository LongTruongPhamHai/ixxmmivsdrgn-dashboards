"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Settings2, Trash2, X } from "lucide-react";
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
  type Budget,
  type MoneyCategory,
  type MoneyKind,
  type Transaction, errorMessage } from "@notebook/shared";
import { AppShell } from "@/components/app-shell";
import { SelectBar, SelectBox, useSelection } from "@/components/select-bar";
import { IncomeReminder } from "@/components/income-reminder";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { DateInput } from "@/components/ui/date-input";
import { useScrollIntoView } from "@/lib/use-scroll-into-view";

export default function ExpensesPage() {
  return (
    <AppShell>
      <ExpensesView />
    </AppShell>
  );
}

function ExpensesView() {
  const [month, setMonth] = useState(() => todayVN().slice(0, 7));
  const [txs, setTxs] = useState<Transaction[] | null>(null);
  const [cats, setCats] = useState<MoneyCategory[]>([]);
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [error, setError] = useState("");

  const fail = (e: unknown) => setError(errorMessage(e));

  const loadMeta = useCallback(() => {
    Promise.all([getMoneyCategories(supabase), getBudgets(supabase)]).then(([c, b]) => (setCats(c), setBudgets(b)), fail);
  }, []);
  const loadTxs = useCallback(() => {
    const { from, to } = monthRange(month);
    getTransactions(supabase, from, to).then(setTxs, fail);
  }, [month]);

  useEffect(loadMeta, [loadMeta]);
  useEffect(loadTxs, [loadTxs]);

  const stats = useMemo(() => moneyStats(txs ?? [], cats, budgets), [txs, cats, budgets]);
  const catById = useMemo(() => new Map(cats.map((c) => [c.id, c])), [cats]);

  const byDay = useMemo(() => {
    const m = new Map<string, Transaction[]>();
    for (const t of txs ?? []) m.set(t.spent_on, [...(m.get(t.spent_on) ?? []), t]);
    return [...m];
  }, [txs]);

  const remove = async (t: Transaction) => {
    if (!confirm(`Delete ${formatVND(t.amount)}${t.note ? ` (${t.note})` : ""}?`)) return;
    try {
      await deleteTransaction(supabase, t.id);
      loadTxs();
    } catch (e) {
      fail(e);
    }
  };

  const sel = useSelection();
  const removeMany = async (ids: string[]) => {
    try {
      await Promise.all(ids.map((id) => deleteTransaction(supabase, id)));
    } catch (e) {
      fail(e);
    }
    loadTxs();
  };

  const ts = useMemo(() => typeStats(txs ?? []), [txs]);
  const budgetLeft = stats.totalBudget !== null ? stats.totalBudget - stats.expense : null;

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="flex-1 text-xl font-bold tracking-tight">Expenses</h1>
        <div className="flex items-center gap-1 rounded-lg border border-border p-0.5">
          <button type="button" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))} className="rounded-md p-1 hover:bg-muted">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="w-36 text-center text-sm font-semibold">{monthLabel(month)}</span>
          <button type="button" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))} className="rounded-md p-1 hover:bg-muted">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => setShowSettings(!showSettings)}
          className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1.5 text-xs font-semibold hover:bg-muted"
        >
          <Settings2 className="h-3.5 w-3.5" /> Categories & paydays
        </button>
      </header>

      <IncomeReminder link={false} refreshKey={txs} />

      {error && (
        <p className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-xs font-semibold text-destructive">{error}</p>
      )}

      {showSettings && <Settings cats={cats} budgets={budgets} onChange={loadMeta} onError={fail} />}

      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-3">
        <Stat label="Income" value={formatVND(ts.income)} tone="text-emerald-600 dark:text-emerald-400" />
        <Stat label="Spent" value={formatVND(ts.expense)} tone="text-rose-600 dark:text-rose-400" />
        <Stat label="Left" value={formatVND(ts.balance)} tone={ts.balance < 0 ? "text-rose-600 dark:text-rose-400" : ""} />
      </div>

      <FixedSuggestions
        month={month}
        refreshKey={txs}
        catById={catById}
        day={month === todayVN().slice(0, 7) ? todayVN() : monthRange(month).from}
        onLogged={loadTxs}
        onEdit={(t) => setEditing(t)}
        onError={fail}
      />

      <TxForm
        key={editing ? editing.id || `tpl-${editing.note}-${editing.amount}` : "new"}
        cats={cats}
        editing={editing}
        defaultDay={month === todayVN().slice(0, 7) ? todayVN() : monthRange(month).from}
        onDone={() => {
          setEditing(null);
          loadTxs();
        }}
        onCancel={() => setEditing(null)}
        onError={fail}
      />

      <section className="overflow-x-auto rounded-2xl border border-border bg-card p-4 sm:p-5">
        <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
              <th className="pb-2">{monthLabel(month)}</th>
              <th className="pb-2 text-right">Income</th>
              <th className="pb-2 text-right">Spent</th>
            </tr>
          </thead>
          <tbody>
            {ts.rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="py-2">
                  <span className="font-semibold">{r.label}</span>
                  <span className="ml-2 hidden text-xs text-muted-foreground sm:inline">{r.hint}</span>
                </td>
                <td className="py-2 text-right tabular-nums text-emerald-600 dark:text-emerald-400">{r.income ? formatVND(r.income) : "—"}</td>
                <td className="py-2 text-right tabular-nums text-rose-600 dark:text-rose-400">{r.expense ? formatVND(r.expense) : "—"}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-border font-bold">
              <td className="py-2">Total</td>
              <td className="py-2 text-right tabular-nums">{formatVND(ts.income)}</td>
              <td className="py-2 text-right tabular-nums">{formatVND(ts.expense)}</td>
            </tr>
          </tbody>
        </table></div>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex-1 text-sm font-bold uppercase tracking-wider text-muted-foreground">Transactions</h2>
            <SelectBar sel={sel} allIds={(txs ?? []).map((t) => t.id)} onDelete={removeMany} noun="transaction" />
          </div>
          {txs === null && <p className="text-sm text-muted-foreground">Loading…</p>}
          {txs?.length === 0 && <p className="text-sm text-muted-foreground">Nothing recorded this month.</p>}
          {byDay.map(([day, list]) => {
            const net = list.reduce((s, t) => s + (t.kind === "income" ? t.amount : -t.amount), 0);
            return (
              <div key={day} className="space-y-1">
                <div className="flex text-xs font-semibold text-muted-foreground">
                  <span className="flex-1">{formatDayVN(day)}</span>
                  <span className="tabular-nums">{net > 0 ? "+" : ""}{formatVND(net)}</span>
                </div>
                {list.map((t) => {
                  const c = t.category_id ? catById.get(t.category_id) : undefined;
                  return (
                    <div
                      key={t.id}
                      onClick={() => sel.on && sel.toggle(t.id)}
                      className={cn("group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/40", sel.on && "cursor-pointer", sel.has(t.id) && "bg-primary/5")}
                    >
                      <SelectBox sel={sel} id={t.id} />
                      <span>{c?.icon ?? "•"}</span>
                      <span className="min-w-0 flex-1 truncate">
                        {t.type && t.type !== "daily" && (
                          <span
                            className={cn(
                              "mr-2 rounded px-1.5 py-0.5 text-[10px] font-bold uppercase",
                              t.type === "fixed" ? "bg-sky-500/10 text-sky-600 dark:text-sky-400" : "bg-amber-500/10 text-amber-600 dark:text-amber-400",
                            )}
                          >
                            {t.type === "fixed" ? "Fixed" : "Unexpected"}
                          </span>
                        )}
                        {t.note || c?.name || "—"}
                        {t.note && c && <span className="ml-2 text-xs text-muted-foreground">{c.name}</span>}
                        {t.spent_to && t.spent_to !== t.spent_on && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            {formatShortDate(t.spent_on)} → {formatShortDate(t.spent_to)}
                          </span>
                        )}
                        {t.currency && t.currency !== "VND" && t.foreign_amount != null && (
                          <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground">
                            {formatMoney(Number(t.foreign_amount), t.currency)}
                          </span>
                        )}
                      </span>
                      <span
                        className={cn(
                          "font-semibold tabular-nums",
                          t.kind === "income" ? "text-emerald-600 dark:text-emerald-400" : "",
                        )}
                      >
                        {t.kind === "income" ? "+" : "−"}
                        {formatVND(t.amount)}
                      </span>
                      <button type="button" aria-label="Edit" onClick={() => setEditing(t)} className="rounded p-1 text-muted-foreground opacity-0 hover:bg-muted group-hover:opacity-100">
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button type="button" aria-label="Delete" onClick={() => void remove(t)} className="rounded p-1 text-muted-foreground opacity-0 hover:bg-muted hover:text-destructive group-hover:opacity-100">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </section>
      </div>
    </main>
  );
}

/** Ghi kèm vào log ngày đó (nhớ lựa chọn trên máy này). */
const toLogPref = () => typeof localStorage === "undefined" || localStorage.getItem("tx-to-log") !== "0";

/** Gợi ý các khoản cố định của tháng trước chưa ghi tháng này. Chỉ ghi khi bấm. */
function FixedSuggestions({
  month,
  refreshKey,
  catById,
  day,
  onLogged,
  onEdit,
  onError,
}: {
  month: string;
  refreshKey: unknown;
  catById: Map<string, MoneyCategory>;
  day: string;
  onLogged: () => void;
  onEdit: (t: Transaction) => void;
  onError: (e: unknown) => void;
}) {
  const [items, setItems] = useState<Transaction[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  useEffect(() => {
    getFixedSuggestions(supabase, month).then(setItems, () => setItems([]));
  }, [month, refreshKey]);
  if (!items.length) return null;

  const log = async (t: Transaction) => {
    const typed = amounts[t.id];
    const amount = typed === undefined ? t.amount : parseVND(typed);
    if (!amount) return onError(new Error("Enter a valid amount, e.g. 20tr"));
    const changed = amount !== t.amount;
    setBusy(t.id);
    try {
      const input = {
        kind: t.kind,
        type: "fixed" as const,
        amount,
        category_id: t.category_id,
        spent_on: day,
        note: t.note,
        // đổi số bằng VND thì không còn là số ngoại tệ cũ
        currency: changed ? "VND" : t.currency,
        foreign_amount: changed ? null : t.foreign_amount,
        rate: changed ? null : t.rate,
      };
      await saveTransaction(supabase, input);
      if (toLogPref()) await addTxToLog(supabase, input, t.category_id ? catById.get(t.category_id) : null);
      onLogged();
    } catch (e) {
      onError(e);
    }
    setBusy(null);
  };

  const skip = async (t: Transaction) => {
    setBusy(t.id);
    try {
      await skipFixedSuggestion(supabase, month, t);
      setItems((list) => list.filter((x) => x.id !== t.id));
    } catch (e) {
      onError(e);
    }
    setBusy(null);
  };

  return (
    <section className="ui-fade space-y-2 rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4">
      <h2 className="text-sm font-bold text-sky-700 dark:text-sky-300">Fixed items from last month · not logged yet</h2>
      {items.map((t) => {
        const c = t.category_id ? catById.get(t.category_id) : undefined;
        return (
          <div key={t.id} className="flex items-center gap-2 text-sm">
            <span>{c?.icon ?? "•"}</span>
            <span className="min-w-0 flex-1 truncate">{t.note || c?.name || "—"}</span>
            <span className={cn("text-xs font-semibold", t.kind === "income" ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400")}>
              {t.kind === "income" ? "Income" : "Expense"}
            </span>
            <input
              value={amounts[t.id] ?? groupDigits(String(t.amount))}
              onChange={(e) => setAmounts({ ...amounts, [t.id]: groupDigits(e.target.value) })}
              onKeyDown={(e) => e.key === "Enter" && void log(t)}
              title={`Last month: ${formatVND(t.amount)}. Change it if this month is different.`}
              inputMode="decimal"
              className="w-32 rounded-lg border border-border bg-background px-2 py-1 text-right text-sm tabular-nums"
            />
            <button
              type="button"
              onClick={() => onEdit({ ...t, id: "", spent_on: day })}
              title="Open in the form to change category, date or note"
              className="rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
            >
              More…
            </button>
            <button
              type="button"
              disabled={busy === t.id}
              onClick={() => void log(t)}
              className="rounded-lg bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground disabled:opacity-50"
            >
              Log
            </button>
            <button
              type="button"
              disabled={busy === t.id}
              onClick={() => void skip(t)}
              title="Not this month: hide this suggestion until next month"
              className="rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted disabled:opacity-50"
            >
              Skip
            </button>
          </div>
        );
      })}
    </section>
  );
}

function Stat({ label, value, tone, sub }: { label: string; value: string; tone?: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-lg font-bold tabular-nums", tone)}>{value}</p>
      {sub && <p className="text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

function TxForm({
  cats,
  editing,
  defaultDay,
  onDone,
  onCancel,
  onError,
}: {
  cats: MoneyCategory[];
  editing: Transaction | null;
  defaultDay: string;
  onDone: () => void;
  onCancel: () => void;
  onError: (e: unknown) => void;
}) {
  const formRef = useScrollIntoView<HTMLFormElement>(!!editing);
  const [kind, setKind] = useState<MoneyKind>(editing?.kind ?? "expense");
  const [type, setType] = useState<TxType>(editing?.type ?? "daily");
  const [currency, setCurrency] = useState<string>(
    () => editing?.currency ?? (typeof localStorage !== "undefined" ? localStorage.getItem("tx-currency") : null) ?? "VND",
  );
  const [amount, setAmount] = useState(editing ? (editing.currency && editing.currency !== "VND" ? String(editing.foreign_amount) : groupDigits(String(editing.amount))) : "");
  const [rate, setRate] = useState<number | null>(1);
  const [rateErr, setRateErr] = useState("");
  useEffect(() => {
    localStorage.setItem("tx-currency", currency);
    if (currency === "VND") return setRate(1);
    setRate(null);
    setRateErr("");
    rateToVND(currency).then(setRate, (e: Error) => setRateErr(e.message));
  }, [currency]);
  const [categoryId, setCategoryId] = useState(editing?.category_id ?? "");
  const [day, setDay] = useState(editing?.spent_on ?? defaultDay);
  const [toDay, setToDay] = useState(editing?.spent_to ?? "");
  const [perDay, setPerDay] = useState(false);
  const [note, setNote] = useState(editing?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [toLog, setToLog] = useState(toLogPref);

  const options = cats.filter((c) => c.kind === kind && (!c.deleted_at || c.id === categoryId));
  const foreign = currency === "VND" ? null : parseForeign(amount);
  const parsed = currency === "VND" ? parseVND(amount) : foreign && rate ? Math.round(foreign * rate) : null;
  const cat = options.find((c) => c.id === categoryId) ? categoryId : (options[0]?.id ?? "");
  const ranged = type === "daily" && !!toDay && toDay > day;
  const days = ranged ? daysBetween(day, toDay) + 1 : 1;
  const total = parsed ? (ranged && perDay ? parsed * days : parsed) : null;

  const submit = async () => {
    if (!total) return;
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
      await saveTransaction(supabase, input, editing?.id || undefined);
      if (!editing?.id && toLog) await addTxToLog(supabase, input, options.find((c) => c.id === cat));
      setAmount("");
      setNote("");
      onDone();
    } catch (e) {
      onError(e);
    }
    setBusy(false);
  };

  const hint = currency !== "VND"
    ? rateErr || (rate ? `${parsed ? `≈ ${formatVND(parsed)} · ` : ""}1 ${currency} = ${formatVND(rate)}` : "Getting rate…")
    : parsed && amount.trim() !== groupDigits(String(parsed))
      ? formatVND(parsed)
      : "";

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className={cn("space-y-2 rounded-2xl border bg-card p-3", editing ? "border-primary/40" : "border-border")}
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-lg border border-border p-0.5">
          {(["expense", "income"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setKind(k)}
              className={cn(
                "rounded-md px-3 py-1 text-xs font-semibold",
                kind === k ? (k === "expense" ? "bg-rose-500 text-white" : "bg-emerald-600 text-white") : "text-muted-foreground",
              )}
            >
              {k === "expense" ? "Expense" : "Income"}
            </button>
          ))}
        </div>
        <div className="flex rounded-lg border border-border p-0.5">
          {TX_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              title={t.hint}
              onClick={() => setType(t.id)}
              className={cn("rounded-md px-3 py-1 text-xs font-semibold", type === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
            >
              {t.label}
            </button>
          ))}
        </div>
        {editing && (
          <button type="button" onClick={onCancel} aria-label="Cancel edit" className="ml-auto rounded p-1 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-56 flex-1 overflow-hidden rounded-lg border border-border bg-background focus-within:border-primary">
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            aria-label="Currency"
            className="border-r border-border bg-muted/50 px-2 text-sm font-semibold"
          >
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
          <input
            autoFocus={!!editing}
            value={amount}
            onChange={(e) => setAmount(currency === "VND" ? groupDigits(e.target.value) : e.target.value)}
            placeholder={currency === "VND" ? "Amount (e.g. 45k, 1.2tr)" : `Amount in ${currency}`}
            inputMode="decimal"
            className="min-w-0 flex-1 bg-transparent px-3 py-1.5 text-sm focus:outline-hidden"
          />
        </div>
        <select value={cat} onChange={(e) => setCategoryId(e.target.value)} className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm">
          {options.map((c) => (
            <option key={c.id} value={c.id}>
              {c.icon} {c.name}
            </option>
          ))}
        </select>
        <DateInput  value={day} onChange={(v) => setDay(v)} title={type === "daily" ? "From" : "Date"} className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm" />
        {type === "daily" && (
          <>
            <span className="text-xs text-muted-foreground">to</span>
            <DateInput
              
              value={toDay}
              min={day}
              onChange={(v) => setToDay(v)}
              title="Until (optional): one entry for a range of days"
              className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm" />
            {toDay && (
              <button type="button" onClick={() => setToDay("")} aria-label="Clear end date" className="rounded p-1 text-muted-foreground hover:bg-muted">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </>
        )}
      </div>
      {hint && <p className={cn("px-1 text-xs", rateErr ? "text-rose-500" : "text-muted-foreground")}>{hint}</p>}
      {ranged && (
        <div className="flex flex-wrap items-center gap-2 px-1 text-xs">
          <span className="text-muted-foreground">{days} days ·</span>
          <div className="flex rounded-lg border border-border p-0.5">
            {[false, true].map((v) => (
              <button
                key={String(v)}
                type="button"
                onClick={() => setPerDay(v)}
                className={cn("rounded-md px-2.5 py-0.5 font-semibold", perDay === v ? "bg-primary text-primary-foreground" : "text-muted-foreground")}
              >
                {v ? "Amount is per day" : "Amount is the total"}
              </button>
            ))}
          </div>
          {parsed && <span className="font-semibold">= {formatVND(total!)} total</span>}
        </div>
      )}

      <div className="flex gap-2">
        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Note"
          className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
        />
        {!editing?.id && (
          <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-muted-foreground" title="Also write a line in that day's log">
            <input
              type="checkbox"
              checked={toLog}
              onChange={(e) => (setToLog(e.target.checked), localStorage.setItem("tx-to-log", e.target.checked ? "1" : "0"))}
              className="accent-primary"
            />
            Add to log
          </label>
        )}
        {!editing?.id && (amount || note || toDay || categoryId) && (
          <button
            type="button"
            onClick={() => (setAmount(""), setNote(""), setToDay(""), setCategoryId(""), setDay(defaultDay))}
            title="Clear the form"
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted"
          >
            Reset
          </button>
        )}
        <button type="submit" disabled={!total || busy} className="rounded-lg bg-primary px-5 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {editing?.id ? "Save" : "Add"}
        </button>
      </div>
    </form>
  );
}

function Settings({
  cats,
  budgets,
  onChange,
  onError,
}: {
  cats: MoneyCategory[];
  budgets: Budget[];
  onChange: () => void;
  onError: (e: unknown) => void;
}) {
  const run = (p: Promise<unknown>) => p.then(onChange, onError);
  const selE = useSelection();
  const selI = useSelection();
  const budgetOf = (id: string | null) => budgets.find((b) => b.category_id === id)?.amount;

  return (
    <section className="grid gap-6 rounded-2xl border border-border bg-card p-4 sm:p-5 md:grid-cols-2">
      <div className="space-y-2 md:col-span-2">
        <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Monthly budget (total)</h2>
        <BudgetInput value={budgetOf(null)} onSave={(v) => run(setBudget(supabase, null, v))} />
      </div>
      {(["expense", "income"] as const).map((kind) => (
        <div key={kind} className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex-1 text-sm font-bold uppercase tracking-wider text-muted-foreground">
              {kind === "expense" ? "Expense categories · monthly budget" : "Income categories · payday (day of month)"}
            </h2>
            <SelectBar
              sel={kind === "expense" ? selE : selI}
              allIds={cats.filter((c) => c.kind === kind && !c.deleted_at).map((c) => c.id)}
              onDelete={(ids) => run(Promise.all(ids.map((id) => deleteMoneyCategory(supabase, id))))}
              noun="category"
            />
          </div>
          {cats
            .filter((c) => c.kind === kind && !c.deleted_at)
            .map((c) => (
              <div key={c.id} className="flex items-center gap-2">
                <SelectBox sel={kind === "expense" ? selE : selI} id={c.id} />
                <input
                  defaultValue={c.icon}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== c.icon && run(saveMoneyCategory(supabase, { kind, name: c.name, icon: e.target.value.trim() }, c.id))}
                  className="w-10 rounded-lg border border-border bg-background px-1 py-1 text-center text-sm"
                  aria-label="Icon"
                />
                <input
                  defaultValue={c.name}
                  onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && run(saveMoneyCategory(supabase, { kind, name: e.target.value.trim(), icon: c.icon }, c.id))}
                  className="min-w-0 flex-1 rounded-lg border border-border bg-background px-2 py-1 text-sm"
                  aria-label="Name"
                />
                {kind === "expense" && <BudgetInput value={budgetOf(c.id)} onSave={(v) => run(setBudget(supabase, c.id, v))} small />}
                {kind === "income" && (
                  <input
                    defaultValue={paydayLabel(c)}
                    placeholder="Payday e.g. 10-15"
                    title="Day or range of days you usually get it, e.g. 15 or 10-15. You get a reminder from the first day until it is logged."
                    onBlur={(e) => {
                      const v = parsePayday(e.target.value);
                      if (!v) return onError(new Error("Payday: a day (15) or a range (10-15), 1–31"));
                      if (v.pay_day !== (c.pay_day ?? null) || v.pay_day_to !== (c.pay_day_to ?? null)) run(saveMoneyCategory(supabase, v, c.id));
                    }}
                    className="w-36 rounded-lg border border-border bg-background px-2 py-1 text-sm"
                    aria-label="Payday"
                  />
                )}
                <button
                  type="button"
                  aria-label={`Delete ${c.name}`}
                  onClick={() => confirm(`Delete category "${c.name}"? Past transactions keep it.`) && run(deleteMoneyCategory(supabase, c.id))}
                  className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          <AddCategory onAdd={(name, icon) => run(saveMoneyCategory(supabase, { kind, name, icon, sort_order: 50 }))} />
        </div>
      ))}
    </section>
  );
}

function BudgetInput({ value, onSave, small }: { value?: number; onSave: (v: number | null) => void; small?: boolean }) {
  const [text, setText] = useState(value ? groupDigits(String(value)) : "");
  useEffect(() => setText(value ? groupDigits(String(value)) : ""), [value]);
  const commit = () => {
    const v = text.trim() ? parseVND(text) : null;
    if (text.trim() && !v) return setText(value ? groupDigits(String(value)) : "");
    if ((v ?? undefined) !== value) onSave(v);
  };
  return (
    <input
      value={text}
      onChange={(e) => setText(groupDigits(e.target.value))}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      placeholder={small ? "Budget" : "e.g. 10tr — empty = no budget"}
      title={value ? formatVND(value) : "No budget"}
      className={cn("rounded-lg border border-border bg-background px-2 py-1 text-sm", small ? "w-24" : "w-64")}
    />
  );
}

function AddCategory({ onAdd }: { onAdd: (name: string, icon: string) => void }) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onAdd(name.trim(), icon.trim() || "•");
        setName("");
        setIcon("");
      }}
      className="flex items-center gap-2"
    >
      <input value={icon} onChange={(e) => setIcon(e.target.value)} placeholder="🙂" className="w-10 rounded-lg border border-dashed border-border bg-background px-1 py-1 text-center text-sm" />
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" className="min-w-0 flex-1 rounded-lg border border-dashed border-border bg-background px-2 py-1 text-sm" />
      <button type="submit" className="rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted">
        Add
      </button>
    </form>
  );
}
