"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { formatVND, getOverview, shortVND, type Overview } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

/** Dải tổng hợp tiền: tháng này (thu / chi / còn lại), tiền tích luỹ, đầu tư, tổng tài sản. */
export function OverviewStrip() {
  const [o, setO] = useState<Overview | null>(null);
  const [open, setOpen] = useState(true);
  useEffect(() => {
    setOpen(localStorage.getItem("overview-open") !== "0");
    void getOverview(supabase).then(setO, () => {});
  }, []);
  const toggle = () => setOpen((v) => (localStorage.setItem("overview-open", v ? "0" : "1"), !v));

  const up = (n: number) => (n >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400");
  const tiles = o && [
    { href: "/expenses", label: "Income · this month", value: shortVND(o.month.income), full: formatVND(o.month.income) },
    {
      href: "/expenses",
      label: "Spent · this month",
      value: shortVND(o.month.expense),
      full: formatVND(o.month.expense),
      sub: o.month.budget ? `${Math.round((o.month.expense / o.month.budget) * 100)}% of budget` : undefined,
      tone: o.month.budget && o.month.expense > o.month.budget ? "text-rose-600 dark:text-rose-400" : undefined,
    },
    { href: "/expenses", label: "Left · this month", value: shortVND(o.month.balance), full: formatVND(o.month.balance), tone: up(o.month.balance) },
    { href: "/expenses", label: "Cash saved", value: shortVND(o.cash), full: formatVND(o.cash), sub: "all income − all spending" },
    {
      href: "/invest",
      label: "Investments",
      value: shortVND(o.invest.value),
      full: formatVND(o.invest.value),
      sub: o.invest.count ? `${o.invest.pnl >= 0 ? "+" : ""}${shortVND(o.invest.pnl)} (${o.invest.pct >= 0 ? "+" : ""}${o.invest.pct.toFixed(1)}%)` : "none yet",
      subTone: o.invest.count ? up(o.invest.pnl) : undefined,
    },
    { href: "/summary", label: "Total assets", value: shortVND(o.total), full: formatVND(o.total), sub: "cash + investments", strong: true },
  ];

  return (
    <section className="border-y-2 border-foreground">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex w-full items-center justify-between py-2 text-xs font-bold uppercase tracking-[0.14em]">
        Money overview
        <ChevronDown className={cn("h-4 w-4 transition-transform", !open && "-rotate-90")} />
      </button>
      {open && (
        <div className="grid grid-cols-2 border-t border-border sm:grid-cols-3 lg:grid-cols-6">
          {tiles
            ? tiles.map((t) => (
                <Link
                  key={t.label}
                  href={t.href}
                  title={t.full}
                  className={cn("min-w-0 border-b border-r border-border px-3 py-3 hover:bg-muted", t.strong && "bg-foreground text-background hover:bg-foreground/90")}
                >
                  <p className={cn("truncate text-[10px] font-bold uppercase tracking-wider", t.strong ? "opacity-70" : "text-muted-foreground")}>{t.label}</p>
                  <p className={cn("mt-1 truncate font-heading text-xl font-black tabular-nums", t.tone)}>{t.value}</p>
                  {t.sub && <p className={cn("truncate text-[11px]", t.subTone ?? (t.strong ? "opacity-70" : "text-muted-foreground"))}>{t.sub}</p>}
                </Link>
              ))
            : <p className="col-span-full py-4 text-center text-sm text-muted-foreground">Loading…</p>}
        </div>
      )}
    </section>
  );
}
