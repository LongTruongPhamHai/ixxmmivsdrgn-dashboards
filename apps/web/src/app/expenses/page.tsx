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
  parseVND,
  saveMoneyCategory,
  saveTransaction,
  setBudget,
  shiftMonth,
  todayVN,
  type Budget,
  type MoneyCategory,
  type MoneyKind,
  type Transaction,
} from "@notebook/shared";
import { AppShell } from "@/components/app-shell";
import { SelectBar, SelectBox, useSelection } from "@/components/select-bar";
import { IncomeReminder } from "@/components/income-reminder";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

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

  const fail = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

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
          <Settings2 className="h-3.5 w-3.5" /> Categories, budgets & paydays
        </button>
      </header>

      <IncomeReminder link={false} refreshKey={txs} />

      {error && (
        <p className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-xs font-semibold text-destructive">{error}</p>
      )}

      {showSettings && <Settings cats={cats} budgets={budgets} onChange={loadMeta} onError={fail} />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Income" value={formatVND(stats.income)} tone="text-emerald-600 dark:text-emerald-400" />
        <Stat label="Spent" value={formatVND(stats.expense)} tone="text-rose-600 dark:text-rose-400" />
        <Stat label="Balance" value={formatVND(stats.balance)} tone={stats.balance < 0 ? "text-rose-600 dark:text-rose-400" : ""} />
        <Stat
          label="Budget left"
          value={budgetLeft === null ? "—" : formatVND(budgetLeft)}
          tone={budgetLeft !== null && budgetLeft < 0 ? "text-rose-600 dark:text-rose-400" : ""}
          sub={stats.totalBudget ? `of ${formatVND(stats.totalBudget)}` : "Set in Categories & budgets"}
        />
      </div>

      <TxForm
        key={editing?.id ?? "new"}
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

      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">By category</h2>
          {stats.byCategory.length === 0 && <p className="text-sm text-muted-foreground">No spending this month.</p>}
          {stats.byCategory.map(({ category, total, budget }) => {
            const max = budget ?? stats.byCategory[0].total;
            const pct = max ? Math.min(100, (total / max) * 100) : 0;
            const over = budget !== null && total > budget;
            return (
              <div key={category?.id ?? "none"} className="space-y-1">
                <div className="flex items-center gap-2 text-sm">
                  <span>{category?.icon ?? "•"}</span>
                  <span className="flex-1 truncate">{category?.name ?? "Uncategorized"}</span>
                  <span className={cn("font-semibold tabular-nums", over && "text-rose-600 dark:text-rose-400")}>{formatVND(total)}</span>
                  {budget !== null && <span className="text-xs text-muted-foreground">/ {formatVND(budget)}</span>}
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className={cn("h-full rounded-full", over ? "bg-rose-500" : "bg-primary")} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          {stats.incomeByCategory.length > 0 && (
            <>
              <h3 className="pt-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Income</h3>
              {stats.incomeByCategory.map(({ category, total }) => (
                <div key={category?.id ?? "none"} className="flex items-center gap-2 text-sm">
                  <span>{category?.icon ?? "•"}</span>
                  <span className="flex-1 truncate">{category?.name ?? "Uncategorized"}</span>
                  <span className="font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">{formatVND(total)}</span>
                </div>
              ))}
            </>
          )}
        </section>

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
                        {t.note || c?.name || "—"}
                        {t.note && c && <span className="ml-2 text-xs text-muted-foreground">{c.name}</span>}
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
  const [kind, setKind] = useState<MoneyKind>(editing?.kind ?? "expense");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [categoryId, setCategoryId] = useState(editing?.category_id ?? "");
  const [day, setDay] = useState(editing?.spent_on ?? defaultDay);
  const [note, setNote] = useState(editing?.note ?? "");
  const [busy, setBusy] = useState(false);

  const options = cats.filter((c) => c.kind === kind && (!c.deleted_at || c.id === categoryId));
  const parsed = parseVND(amount);
  const cat = options.find((c) => c.id === categoryId) ? categoryId : (options[0]?.id ?? "");

  const submit = async () => {
    if (!parsed) return;
    setBusy(true);
    try {
      await saveTransaction(supabase, { kind, amount: parsed, category_id: cat || null, spent_on: day, note: note.trim() }, editing?.id);
      setAmount("");
      setNote("");
      onDone();
    } catch (e) {
      onError(e);
    }
    setBusy(false);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className={cn("flex flex-wrap items-center gap-2 rounded-2xl border bg-card p-3", editing ? "border-primary/40" : "border-border")}
    >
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
      <div className="relative">
        <input
          autoFocus={!!editing}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount (e.g. 45k, 1.2tr)"
          inputMode="decimal"
          className="w-44 rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
        />
        {parsed && amount.trim() !== String(parsed) && (
          <span className="absolute -bottom-4 left-1 text-[10px] text-muted-foreground">{formatVND(parsed)}</span>
        )}
      </div>
      <select value={cat} onChange={(e) => setCategoryId(e.target.value)} className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm">
        {options.map((c) => (
          <option key={c.id} value={c.id}>
            {c.icon} {c.name}
          </option>
        ))}
      </select>
      <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm" />
      <input
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Note"
        className="min-w-32 flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-sm"
      />
      <button type="submit" disabled={!parsed || busy} className="rounded-lg bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
        {editing ? "Save" : "Add"}
      </button>
      {editing && (
        <button type="button" onClick={onCancel} aria-label="Cancel edit" className="rounded p-1 text-muted-foreground hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      )}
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
                    type="number"
                    min={1}
                    max={31}
                    defaultValue={c.pay_day ?? ""}
                    placeholder="Day"
                    title="Usual payday (day of month): you get a reminder from that day until it is logged"
                    onBlur={(e) => {
                      const v = e.target.value ? Math.min(31, Math.max(1, Math.round(Number(e.target.value)))) : null;
                      if (v !== (c.pay_day ?? null)) run(saveMoneyCategory(supabase, { pay_day: v }, c.id));
                    }}
                    className="w-20 rounded-lg border border-border bg-background px-2 py-1 text-sm"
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
  const [text, setText] = useState(value ? String(value) : "");
  useEffect(() => setText(value ? String(value) : ""), [value]);
  const commit = () => {
    const v = text.trim() ? parseVND(text) : null;
    if (text.trim() && !v) return setText(value ? String(value) : "");
    if ((v ?? undefined) !== value) onSave(v);
  };
  return (
    <input
      value={text}
      onChange={(e) => setText(e.target.value)}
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
