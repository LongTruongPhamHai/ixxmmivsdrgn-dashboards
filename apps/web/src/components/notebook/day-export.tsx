"use client";

import { useState } from "react";
import { Check, Copy, FileDown } from "lucide-react";
import { dayParts, dayText, type DayView } from "@notebook/shared";
import { buildDayDocx } from "@/lib/notebook-docx/docx-io";

/** Xuất một ngày: tải .docx hoặc chép dạng chữ thuần. */
export function DayExport({ day }: { day: DayView }) {
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const empty = !day.tasks.length && !day.entries.length && !day.log?.review?.trim();

  const copy = async () => {
    await navigator.clipboard.writeText(dayText(day));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const docx = async () => {
    setBusy(true);
    try {
      const blob = await buildDayDocx(dayParts(day));
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `ixxmmivsdrgn-${day.date}.docx`;
      a.click();
      URL.revokeObjectURL(a.href);
    } finally {
      setBusy(false);
    }
  };

  const btn = "flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted disabled:opacity-50";
  return (
    <div className="flex gap-2">
      <button type="button" onClick={() => void copy()} disabled={empty} className={btn} title="Copy this day as plain text">
        {copied ? <Check className="ui-pop h-3.5 w-3.5 text-primary" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? "Copied" : "Copy as text"}
      </button>
      <button type="button" onClick={() => void docx()} disabled={empty || busy} className={btn} title="Download this day as Word (.docx)">
        <FileDown className="h-3.5 w-3.5" /> {busy ? "…" : ".docx"}
      </button>
    </div>
  );
}
