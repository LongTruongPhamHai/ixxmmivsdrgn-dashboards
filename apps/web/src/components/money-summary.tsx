"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { formatVND, getMoneySummary, type MoneyStats, errorMessage } from "@notebook/shared";
import { supabase } from "@/lib/supabase";

/** Tổng thu chi trong khoảng ngày của trang Summary. */
export function MoneySummary({ from, to }: { from: string; to: string }) {
  const [s, setS] = useState<MoneyStats | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    getMoneySummary(supabase, from, to).then(setS, (e: Error) => setError(errorMessage(e)));
  }, [from, to]);

  const top = s?.byCategory.filter((x) => x.total > 0).slice(0, 5) ?? [];
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex items-center">
        <h2 className="flex-1 text-sm font-bold uppercase tracking-wider text-muted-foreground">Money</h2>
        <Link href="/expenses" className="text-xs font-semibold text-primary hover:underline">Open Expenses →</Link>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {s && (
        <>
          <div className="grid grid-cols-1 gap-3 text-sm min-[400px]:grid-cols-3">
            <div><p className="text-xs text-muted-foreground">Income</p><p className="font-bold tabular-nums text-emerald-600 dark:text-emerald-400">{formatVND(s.income)}</p></div>
            <div><p className="text-xs text-muted-foreground">Spent</p><p className="font-bold tabular-nums text-rose-600 dark:text-rose-400">{formatVND(s.expense)}</p></div>
            <div><p className="text-xs text-muted-foreground">Balance</p><p className="font-bold tabular-nums">{formatVND(s.balance)}</p></div>
          </div>
          {top.map(({ category, total }) => (
            <div key={category?.id ?? "none"} className="space-y-1">
              <div className="flex text-sm">
                <span className="flex-1 truncate">{category?.icon ?? "•"} {category?.name ?? "Uncategorized"}</span>
                <span className="tabular-nums">{formatVND(total)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${(total / top[0].total) * 100}%` }} />
              </div>
            </div>
          ))}
          {s.expense === 0 && s.income === 0 && <p className="text-sm text-muted-foreground">Nothing recorded in this range.</p>}
        </>
      )}
    </section>
  );
}
