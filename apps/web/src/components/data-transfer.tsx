"use client";

import { errorMessage } from "@notebook/shared";
import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { buildDocx, readDocxBlocks } from "@/lib/notebook-docx/docx-io";
import { exportFileName, loadNotebook, planImport, runImport, type ImportPlan } from "@/lib/notebook-docx/data";
import { parseBlocks } from "@/lib/notebook-docx/format";

const inputClass =
  "w-full rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20";
const buttonClass =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-bold text-primary-foreground hover:bg-primary/95 disabled:opacity-50";
const ghostClass =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-muted/50 disabled:opacity-50";

/** Xuất / nhập notebook dạng .docx (trang Profile). */
export function DataTransfer({ userId }: { userId: string }) {
  return (
    <div className="space-y-6">
      <ExportForm />
      <div className="border-t border-border" />
      <ImportForm userId={userId} />
    </div>
  );
}

function ExportForm() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});

  const run = async () => {
    if (from && to && from > to) return setMsg({ error: "“From” must be before “to”." });
    setBusy(true);
    setMsg({});
    try {
      const nb = await loadNotebook(from, to);
      if (!nb.days.length && !nb.notes.length) return setMsg({ error: "Nothing to export in this range." });
      const blob = await buildDocx(nb, "Ixxmmivsdrgn Dashboards");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = exportFileName(from, to);
      a.click();
      URL.revokeObjectURL(a.href);
      setMsg({ ok: `Exported ${nb.days.length} days${nb.notes.length ? ` and ${nb.notes.length} summaries` : ""}.` });
    } catch (e) {
      setMsg({ error: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">Export to .docx</h3>
        <p className="text-xs text-muted-foreground">Leave the dates empty to export the whole notebook.</p>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        <label className="space-y-1 text-xs text-muted-foreground">
          From
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          To
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
        </label>
      </div>
      <Message {...msg} />
      <button type="button" onClick={run} disabled={busy} className={buttonClass}>
        <Download className="h-4 w-4" />
        {busy ? "Exporting…" : "Export"}
      </button>
    </div>
  );
}

function ImportForm({ userId }: { userId: string }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [dropOldOpen, setDropOldOpen] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [overwrite, setOverwrite] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ error?: string; ok?: string }>({});

  // Đọc file rồi lập kế hoạch theo khoảng ngày + chế độ ghi đè; chạy lại khi đổi lựa chọn.
  const analyse = async (f: File | null, lo = from, hi = to, ow = overwrite) => {
    setPlan(null);
    setMsg({});
    setWarnings([]);
    if (!f) return;
    if (!/\.docx$/i.test(f.name)) return setMsg({ error: "Please choose a .docx file." });
    if (lo && hi && lo > hi) return setMsg({ error: "“From” must be before “to”." });
    setBusy(true);
    try {
      const parsed = parseBlocks(await readDocxBlocks(f));
      if (!parsed.days.length && !parsed.notes.length) {
        return setMsg({ error: "No days found. Each day must start with a line like “Monday, December 1st 2026”." });
      }
      const inRange = (d: string) => (!lo || d >= lo) && (!hi || d <= hi);
      const picked = {
        days: parsed.days.filter((d) => inRange(d.date)),
        notes: parsed.notes.filter((n) => (!lo || n.end >= lo) && (!hi || n.start <= hi)),
      };
      if (!picked.days.length && !picked.notes.length) return setMsg({ error: "The file has no days in this range." });
      setWarnings(parsed.warnings);
      setPlan(await planImport(picked, ow));
    } catch (e) {
      setMsg({ error: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  const pick = (f: File | undefined) => {
    setFile(f ?? null);
    setFileName(f?.name ?? "");
    void analyse(f ?? null);
  };

  const run = async () => {
    if (!plan) return;
    setBusy(true);
    setMsg({});
    try {
      if (plan.replace.length && !confirm(`Replace the tasks, log and review of ${plan.replace.length} days that already have data with the file's content?`)) return;
      await runImport(plan, userId, dropOldOpen);
      setMsg({
        ok: `Imported ${plan.days.length} days${plan.replace.length ? ` (${plan.replace.length} replaced)` : ""}${plan.notes.length ? ` and ${plan.notes.length} summaries` : ""}.`,
      });
      setPlan(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setMsg({ error: `Import stopped: ${errorMessage(e)}` });
    } finally {
      setBusy(false);
    }
  };

  const count = (k: "tasks" | "entries") => plan?.days.reduce((n, d) => n + d[k].length, 0) ?? 0;
  const oldOpen =
    plan?.days.reduce(
      (n, d) => n + d.tasks.filter((t) => (t.status === "todo" || t.status === "doing") && !t.movedTo && d.date < today()).length,
      0,
    ) ?? 0;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">Import from .docx</h3>
        <p className="text-xs text-muted-foreground">
          Use a file exported from here, or a notebook in the same layout (a day line, then [TODO], [LOG], [REVIEW]). Pick a
          date range to import only part of the file; leave it empty for the whole file.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-3 min-[400px]:grid-cols-2">
        <label className="space-y-1 text-xs text-muted-foreground">
          From
          <input type="date" value={from} onChange={(e) => (setFrom(e.target.value), void analyse(file, e.target.value))} className={inputClass} />
        </label>
        <label className="space-y-1 text-xs text-muted-foreground">
          To
          <input type="date" value={to} onChange={(e) => (setTo(e.target.value), void analyse(file, from, e.target.value))} className={inputClass} />
        </label>
      </div>
      <label className="flex items-start gap-2 text-xs">
        <input type="checkbox" checked={overwrite} onChange={(e) => (setOverwrite(e.target.checked), void analyse(file, from, to, e.target.checked))} className="mt-0.5" />
        <span>
          <b>Overwrite days that already have data.</b> Their tasks, log and review are replaced by the file&apos;s. Untick to skip those days instead.
        </span>
      </label>
      <input
        ref={fileRef}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(e) => void pick(e.target.files?.[0])}
        className="hidden"
      />
      <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className={ghostClass}>
        <Upload className="h-4 w-4" />
        {fileName ? "Choose another file" : "Choose .docx file"}
      </button>
      {fileName && <p className="truncate text-xs text-muted-foreground">{fileName}</p>}

      {plan && (
        <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-3 text-sm">
          {plan.days.length ? (
            <p>
              <b>{plan.days.length}</b> days ({plan.days[0].date} → {plan.days[plan.days.length - 1].date}):{" "}
              <b>{count("tasks")}</b> tasks, <b>{count("entries")}</b> log lines,{" "}
              <b>{plan.days.filter((d) => d.review).length}</b> reviews
              {plan.notes.length > 0 && (
                <>
                  , <b>{plan.notes.length}</b> summaries
                </>
              )}
              .
            </p>
          ) : (
            <p>{plan.notes.length ? `${plan.notes.length} summaries to import.` : "Nothing new to import."}</p>
          )}
          {plan.skipped.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Skipped {plan.skipped.length} days that already have data: {plan.skipped.slice(0, 6).join(", ")}
              {plan.skipped.length > 6 ? "…" : ""}
            </p>
          )}
          {plan.replace.length > 0 && (
            <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">
              Will replace {plan.replace.length} days that already have data: {plan.replace.slice(0, 6).join(", ")}
              {plan.replace.length > 6 ? "…" : ""}
            </p>
          )}
          {plan.skippedNotes > 0 && (
            <p className="text-xs text-muted-foreground">Skipped {plan.skippedNotes} summaries that already exist.</p>
          )}
          {warnings.map((w) => (
            <p key={w} className="text-xs text-amber-600 dark:text-amber-400">
              {w}
            </p>
          ))}
          {oldOpen > 0 && (
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={dropOldOpen} onChange={(e) => setDropOldOpen(e.target.checked)} className="mt-0.5" />
              <span>
                Mark the {oldOpen} unfinished tasks on past days as dropped. Untick to keep them open, and they will all be
                carried to the next day.
              </span>
            </label>
          )}
          {(plan.days.length > 0 || plan.notes.length > 0) && (
            <button type="button" onClick={run} disabled={busy} className={buttonClass}>
              {busy ? "Importing…" : "Import"}
            </button>
          )}
        </div>
      )}
      {busy && !plan && <p className="text-xs text-muted-foreground">Reading file…</p>}
      <Message {...msg} />
    </div>
  );
}

const today = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(),
  );

function Message({ error, ok }: { error?: string; ok?: string }) {
  if (error) return <p className="text-xs font-semibold text-destructive">{error}</p>;
  if (ok) return <p className="text-xs font-semibold text-primary">{ok}</p>;
  return null;
}
