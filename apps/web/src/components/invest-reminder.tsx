"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getInvestments, investMonth, investReviewDue, type Investment } from "@notebook/shared";
import { supabase } from "@/lib/supabase";

const KEY = "invest-reviewed";

/** Nhắc xem lại lãi/lỗ đầu tư mỗi tháng: tới khi cập nhật hết giá hoặc bấm "Reviewed". */
export function InvestReminder({ link = true, list }: { link?: boolean; list?: Investment[] }) {
  const [own, setOwn] = useState<Investment[]>([]);
  const [reviewed, setReviewed] = useState<string | null>(null);
  useEffect(() => {
    setReviewed(localStorage.getItem(KEY));
    if (!list) void getInvestments(supabase).then(setOwn, () => {});
  }, [list]);
  const due = investReviewDue(list ?? own, reviewed);
  if (!due.length) return null;
  const done = () => {
    localStorage.setItem(KEY, investMonth());
    setReviewed(investMonth());
  };
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-violet-500/40 bg-violet-500/10 px-3 py-2 text-sm">
      <span className="min-w-0 flex-1">
        📊 Monthly check: update the prices of {due.length} holding{due.length > 1 ? "s" : ""} ({due.slice(0, 3).map((i) => i.name).join(", ")}
        {due.length > 3 ? "…" : ""}) to see this month&apos;s profit / loss.
      </span>
      {link && (
        <Link href="/invest" className="rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted">
          Open Invest
        </Link>
      )}
      <button type="button" onClick={done} className="rounded-lg px-2.5 py-1 text-xs font-semibold text-muted-foreground hover:bg-muted">
        Reviewed
      </button>
    </div>
  );
}
