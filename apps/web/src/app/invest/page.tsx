"use client";

import { useCallback, useEffect, useState } from "react";
import { LineChart, Lock, Pencil, RotateCcw, Trash2, X } from "lucide-react";
import {
  INVEST_KINDS,
  deleteInvestment,
  formatDate,
  formatVND,
  getInvestments,
  groupDigits,
  investKind,
  investValue,
  parseVND,
  portfolio,
  saveInvestment,
  todayVN,
  type InvestKind,
  type Investment,
  type InvestmentInput, errorMessage } from "@notebook/shared";
import { AppShell } from "@/components/app-shell";
import { InvestReminder } from "@/components/invest-reminder";
import { PriceHistory } from "@/components/price-history";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { DateInput } from "@/components/ui/date-input";
import { useScrollIntoView } from "@/lib/use-scroll-into-view";

export default function InvestPage() {
  return (
    <AppShell>
      <InvestView />
    </AppShell>
  );
}

const input = "rounded-lg border border-border bg-background px-3 py-2 text-sm";
const pnlColor = (n: number) => (n > 0 ? "text-emerald-600 dark:text-emerald-400" : n < 0 ? "text-rose-500" : "text-muted-foreground");
const signed = (n: number) => (n > 0 ? "+" : n < 0 ? "−" : "") + formatVND(Math.abs(n));
const num = (n: number | null | undefined) => (n == null ? "" : String(n));

function InvestView() {
  const [list, setList] = useState<Investment[] | null>(null);
  const [editing, setEditing] = useState<Investment | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const resetForm = () => (setEditing(null), setFormKey((k) => k + 1));
  const [error, setError] = useState("");
  const fail = (e: unknown) => setError(errorMessage(e));
  const load = useCallback(() => void getInvestments(supabase).then(setList, fail), []);
  useEffect(load, [load]);

  const save = async (d: InvestmentInput, id?: string) => {
    try {
      await saveInvestment(supabase, d, id);
      // Lưu xong khoản mới (hoặc sửa xong) thì form về trống
      if (!id || editing?.id === id) resetForm();
      load();
    } catch (e) {
      fail(e);
    }
  };

  const p = portfolio(list ?? []);
  const closed = (list ?? []).filter((i) => i.closed);

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-xl font-bold tracking-tight">Investments</h1>
        <p className="text-xs text-muted-foreground">Stocks, funds, savings, gold… Prices are updated by hand; savings interest is calculated for you.</p>
      </header>
      {list && <InvestReminder link={false} list={list} />}
      {error && <p className="rounded-lg bg-rose-500/10 px-3 py-2 text-sm text-rose-500">{error}</p>}

      <section className="grid gap-3 sm:grid-cols-3">
        <Stat label="Invested" value={formatVND(p.cost)} />
        <Stat label="Current value" value={formatVND(p.value)} />
        <Stat label="Profit / loss" value={`${signed(p.pnl)} (${p.pct.toFixed(1)}%)`} className={pnlColor(p.pnl)} />
      </section>

      {p.byKind.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-border bg-card p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Allocation</h2>
          <div className="flex h-3 overflow-hidden rounded-full">
            {p.byKind.map((k) => (
              <div key={k.id} style={{ width: `${k.share * 100}%`, background: k.color }} title={`${k.label} ${(k.share * 100).toFixed(1)}%`} />
            ))}
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
            {p.byKind.map((k) => (
              <span key={k.id} className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: k.color }} />
                {k.icon} {k.label} · {(k.share * 100).toFixed(1)}% · {formatVND(k.value)}
              </span>
            ))}
          </div>
        </section>
      )}

      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <InvestForm key={editing?.id ?? `new-${formKey}`} item={editing} onSave={save} onCancel={resetForm} />
      </section>

      {INVEST_KINDS.map((k) => {
        const items = (list ?? []).filter((i) => !i.closed && i.kind === k.id);
        if (!items.length) return null;
        return (
          <section key={k.id} className="space-y-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
              {k.icon} {k.label}
            </h2>
            <ul className="space-y-2">
              {items.map((i) => (
                <Row key={i.id} i={i} onEdit={() => setEditing(i)} onSave={save} onDelete={() => confirm(`Delete “${i.name}”?`) && void deleteInvestment(supabase, i.id).then(load, fail)} />
              ))}
            </ul>
          </section>
        );
      })}

      {list && !list.length && <p className="text-sm text-muted-foreground">Nothing yet. Add your first holding above.</p>}

      {closed.length > 0 && (
        <section className="space-y-2">
          <button type="button" onClick={() => setShowClosed((s) => !s)} className="text-xs font-semibold text-muted-foreground hover:underline">
            {showClosed ? "Hide" : "Show"} closed ({closed.length})
          </button>
          {showClosed && (
            <ul className="space-y-2 opacity-70">
              {closed.map((i) => (
                <Row key={i.id} i={i} onEdit={() => setEditing(i)} onSave={save} onDelete={() => confirm(`Delete “${i.name}”?`) && void deleteInvestment(supabase, i.id).then(load, fail)} />
              ))}
            </ul>
          )}
        </section>
      )}
    </main>
  );
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className={cn("mt-1 text-lg font-bold tabular-nums", className)}>{value}</p>
    </div>
  );
}

function Row({ i, onEdit, onSave, onDelete }: { i: Investment; onEdit: () => void; onSave: (d: InvestmentInput, id?: string) => void; onDelete: () => void }) {
  const v = investValue(i);
  const k = investKind(i.kind);
  const [price, setPrice] = useState(i.price != null ? groupDigits(String(i.price)) : "");
  const savings = i.kind === "savings";
  const [open, setOpen] = useState(false);

  return (
    <li className="group space-y-1.5 rounded-xl border border-border bg-card p-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="min-w-0 flex-1 font-semibold">
          {k.icon} {i.name}
        </span>
        <span className="font-bold tabular-nums">{formatVND(v.value)}</span>
        <span className={cn("text-sm font-semibold tabular-nums", pnlColor(v.pnl))}>
          {signed(v.pnl)} ({v.pct.toFixed(1)}%)
        </span>
        <span className="flex gap-0.5 opacity-60 group-hover:opacity-100">
          {!savings && (
            <button type="button" aria-label="Price history" title="Price history & chart" onClick={() => setOpen((o) => !o)} className={cn("rounded p-1 hover:bg-muted", open && "text-primary")}>
              <LineChart className="h-3.5 w-3.5" />
            </button>
          )}
          <button type="button" aria-label="Edit" onClick={onEdit} className="rounded p-1 hover:bg-muted">
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label={i.closed ? "Reopen" : "Close (sold / withdrawn)"}
            title={i.closed ? "Reopen" : "Close (sold / withdrawn)"}
            onClick={() => onSave({ closed: !i.closed }, i.id)}
            className="rounded p-1 hover:bg-muted"
          >
            {i.closed ? <RotateCcw className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
          </button>
          <button type="button" aria-label="Delete" onClick={onDelete} className="rounded p-1 text-rose-500 hover:bg-muted">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </span>
      </div>
      <p className="text-xs text-muted-foreground">
        Invested {formatVND(i.cost)}
        {savings ? (
          <>
            {i.rate != null && ` · ${i.rate}%/year`}
            {i.term_months ? ` · ${i.term_months} months` : ""}
            {i.start_date && ` · from ${formatDate(i.start_date)}`}
            {v.maturity && ` · matures ${formatDate(v.maturity)}${v.daysLeft! > 0 ? ` (${v.daysLeft} days left)` : " ✓"}`}
            {v.interestAtMaturity != null && ` · interest at maturity ${formatVND(v.interestAtMaturity)}`}
          </>
        ) : (
          <>
            {i.quantity != null && ` · ${i.quantity.toLocaleString("vi-VN")} ${i.unit}`}
            {v.avgCost != null && ` · avg ${formatVND(Math.round(v.avgCost))}/${i.unit || "unit"}`}
            {i.price_at && ` · price as of ${formatDate(i.price_at.slice(0, 10))}`}
          </>
        )}
      </p>
      {!savings && i.quantity != null && !i.closed && (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = parseVND(price);
            if (n != null) onSave({ price: n, price_at: new Date().toISOString() }, i.id);
          }}
        >
          <input
            value={price}
            onChange={(e) => setPrice(groupDigits(e.target.value))}
            placeholder={`Current price / ${i.unit || "unit"}`}
            className="w-44 rounded-lg border border-border bg-background px-2 py-1 text-xs"
          />
          <button type="submit" className="rounded-lg border border-border px-2 py-1 text-xs font-semibold hover:bg-muted">
            Update price
          </button>
        </form>
      )}
      {i.notes && <p className="whitespace-pre-wrap text-xs">{i.notes}</p>}
      {open && (
        <div className="border-t border-border/60 pt-2">
          <PriceHistory item={i} version={`${i.price}-${i.price_at}`} />
        </div>
      )}
    </li>
  );
}

/** Quantity = total invested / price per unit, up to 4 decimals. */
function autoQty(cost: string, price: string): string {
  const c = parseVND(cost), p = parseVND(price);
  if (c == null || p == null || p <= 0) return "";
  return String(Math.round((c / p) * 10000) / 10000);
}

function InvestForm({ item, onSave, onCancel }: { item: Investment | null; onSave: (d: InvestmentInput, id?: string) => void; onCancel: () => void }) {
  const ref = useScrollIntoView<HTMLFormElement>(!!item);
  const [kind, setKind] = useState<InvestKind>(item?.kind ?? "stock");
  const [name, setName] = useState(item?.name ?? "");
  const [cost, setCost] = useState(item ? groupDigits(String(item.cost)) : "");
  const [qty, setQty] = useState(num(item?.quantity));
  const [qtyAuto, setQtyAuto] = useState(item?.quantity == null);
  const setCostAuto = (v: string) => (setCost(groupDigits(v)), qtyAuto && setQty(autoQty(v, price)));
  const setPriceAuto = (v: string) => (setPrice(groupDigits(v)), qtyAuto && setQty(autoQty(cost, v)));
  const editQty = (v: string) => (setQty(v), setQtyAuto(!v.trim()));
  const [unit, setUnit] = useState(item?.unit ?? investKind("stock").unit);
  const [price, setPrice] = useState(item?.price != null ? groupDigits(String(item.price)) : "");
  const [rate, setRate] = useState(num(item?.rate));
  const [start, setStart] = useState(item?.start_date ?? todayVN());
  const [term, setTerm] = useState(num(item?.term_months));
  const [notes, setNotes] = useState(item?.notes ?? "");
  const savings = kind === "savings";
  const costN = parseVND(cost);

  const pickKind = (k: InvestKind) => {
    setKind(k);
    if (!item) setUnit(investKind(k).unit);
  };

  return (
    <form
      ref={ref}
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim() || costN == null) return;
        const q = qty.trim() ? Number(qty.replace(",", ".")) : null;
        const pr = price.trim() ? parseVND(price) : null;
        onSave(
          {
            kind,
            name: name.trim(),
            cost: costN,
            notes: notes.trim(),
            ...(savings
              ? { rate: rate.trim() ? Number(rate.replace(",", ".")) : null, start_date: start || null, term_months: term.trim() ? Number(term) : null, quantity: null, price: null }
              : { quantity: Number.isFinite(q) ? q : null, unit: unit.trim(), price: pr, price_at: pr != null && pr !== item?.price ? new Date().toISOString() : (item?.price_at ?? null) }),
          },
          item?.id,
        );
      }}
    >
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold">{item ? "Edit holding" : "New holding"}</p>
        {item && (
          <button type="button" onClick={onCancel} aria-label="Cancel" className="rounded p-1 text-muted-foreground hover:bg-muted">
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {INVEST_KINDS.map((k) => (
          <button
            key={k.id}
            type="button"
            onClick={() => pickKind(k.id)}
            className={cn("rounded-full border px-3 py-1 text-xs font-semibold", kind === k.id ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted")}
          >
            {k.icon} {k.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={savings ? "e.g. Vietcombank 12-month deposit" : kind === "gold" ? "e.g. SJC gold ring" : kind === "fund" ? "e.g. DCDS" : "e.g. FPT"}
          className={cn(input, "min-w-0 flex-1")}
        />
        <input value={cost} onChange={(e) => setCostAuto(e.target.value)} placeholder="Total invested (VND)" title="Total money put in, fees included" className={cn(input, "w-48")} />
      </div>
      {savings ? (
        <div className="flex flex-wrap items-center gap-2">
          <input value={rate} onChange={(e) => setRate(e.target.value)} placeholder="Rate %/year" className={cn(input, "w-32")} />
          <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Term (months)" className={cn(input, "w-36")} />
          <span className="text-xs text-muted-foreground">from</span>
          <DateInput  value={start} onChange={(v) => setStart(v)} className={input} />
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          <input value={qty} onChange={(e) => editQty(e.target.value)} placeholder="Quantity (auto)" title="Filled from total invested ÷ price; type to override" className={cn(input, "w-32")} />
          <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="Unit" className={cn(input, "w-28")} />
          <input value={price} onChange={(e) => setPriceAuto(e.target.value)} placeholder={`Current price / ${unit || "unit"} (VND)`} className={cn(input, "w-56")} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional): broker, account, strategy…" className={cn(input, "min-w-0 flex-1")} />
        <button type="button" onClick={onCancel} className="rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-muted">
          {item ? "Cancel" : "Reset"}
        </button>
        <button type="submit" disabled={!name.trim() || costN == null} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50">
          {item ? "Save" : "Add"}
        </button>
      </div>
    </form>
  );
}
