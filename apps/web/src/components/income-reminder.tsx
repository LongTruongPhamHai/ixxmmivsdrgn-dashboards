"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BellRing } from "lucide-react";
import { paydayLabel, getDueIncome, type MoneyCategory } from "@notebook/shared";
import { supabase } from "@/lib/supabase";

/** Nhắc kê khai thu nhập: tới ngày nhận trong tháng mà chưa ghi khoản nào. */
export function IncomeReminder({ link = true, refreshKey }: { link?: boolean; refreshKey?: unknown }) {
  const [due, setDue] = useState<MoneyCategory[]>([]);
  useEffect(() => {
    getDueIncome(supabase).then(setDue, () => setDue([]));
  }, [refreshKey]);
  if (!due.length) return null;

  const text = (
    <>
      <BellRing className="h-4 w-4 shrink-0" />
      <span className="flex-1">
        Payday: log your {due.map((c) => `${c.icon} ${c.name} (day ${paydayLabel(c)})`).join(", ")} for this month
        {link && <span className="font-semibold underline-offset-2 group-hover:underline"> → Expenses</span>}
      </span>
    </>
  );
  const cls = "ui-fade group flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300";
  return link ? (
    <Link href="/expenses" className={cls}>
      {text}
    </Link>
  ) : (
    <div className={cls}>{text}</div>
  );
}
