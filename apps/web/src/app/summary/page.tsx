"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { formatDayVN, getPeriodNotes, getSummary, type PeriodNote, type Summary } from "@notebook/shared";
import { Markdown } from "@/components/markdown";
import { AppShell } from "@/components/app-shell";
import { supabase } from "@/lib/supabase";

export default function SummaryPage() {
  return (
    <AppShell>
      <SummaryView />
    </AppShell>
  );
}

const RANGES = [7, 30] as const;

function SummaryView() {
  const [range, setRange] = useState<(typeof RANGES)[number]>(7);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    getSummary(supabase, range)
      .then((s) => alive && (setData(s), setError("")))
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
    };
  }, [range]);

  const loading = !data || data.days.length !== range;

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-xl font-bold tracking-tight">Tổng kết</h1>
          <p className="text-xs text-muted-foreground">
            {data ? `${formatDayVN(data.from)} → ${formatDayVN(data.to)}` : " "}
          </p>
        </div>
        <div className="flex rounded-lg border border-border p-0.5">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                range === r ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {r} ngày
            </button>
          ))}
        </div>
      </header>

      {error && (
        <p className="rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-xs font-semibold text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        !error && <p className="py-12 text-center text-sm text-muted-foreground">Đang tải…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Stat label="Task xong" value={data.totals.done} />
            <Stat label="Dòng log" value={data.totals.entries} />
            <Stat label="Ngày đã review" value={`${data.totals.reviewedDays}/${range}`} />
            <Stat label="Chuỗi ngày ghi" value={`${data.totals.streak} ngày`} />
            <Stat label="Ngày có ghi" value={`${data.totals.activeDays}/${range}`} />
          </div>

          <Card title="Task xong mỗi ngày">
            <DoneChart data={data} />
          </Card>

          {data.carried.length > 0 && (
            <Card title="Task bị dời nhiều nhất">
              <ul className="divide-y divide-border">
                {data.carried.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="flex-1">{t.title}</span>
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      dời {t.carry_count} lần
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Lịch sử review">
            {data.reviews.length === 0 ? (
              <p className="text-sm text-muted-foreground">Chưa có review nào trong khoảng này.</p>
            ) : (
              <div className="space-y-3">
                {data.reviews.map((r) => (
                  <Link
                    key={r.date}
                    href={`/?date=${r.date}`}
                    className="block rounded-xl border border-border p-3 transition-colors hover:bg-muted/50"
                  >
                    <div className="mb-1 text-sm font-bold">{formatDayVN(r.date)}</div>
                    <p className="line-clamp-6 whitespace-pre-wrap text-sm">{r.review}</p>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      <PeriodNotes />
    </main>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function DoneChart({ data }: { data: Summary }) {
  const max = Math.max(1, ...data.days.map((d) => Math.max(d.done, d.planned)));
  const dense = data.days.length > 10;
  return (
    <div>
      <div className="flex h-40 items-end gap-1">
        {data.days.map((d) => (
          <Link
            key={d.date}
            href={`/?date=${d.date}`}
            title={`${formatDayVN(d.date)}: ${d.done} xong · ${d.planned} task · ${d.entries} log`}
            className="group relative flex h-full flex-1 items-end"
          >
            <div
              className="absolute bottom-0 w-full rounded-t bg-muted"
              style={{ height: `${(d.planned / max) * 100}%` }}
            />
            <div
              className="relative w-full rounded-t bg-primary transition-opacity group-hover:opacity-80"
              style={{ height: `${(d.done / max) * 100}%` }}
            />
          </Link>
        ))}
      </div>
      <div className="mt-1 flex gap-1">
        {data.days.map((d, i) => (
          <span key={d.date} className="flex-1 text-center text-[10px] text-muted-foreground tabular-nums">
            {!dense || i % 5 === 0 || i === data.days.length - 1 ? d.date.slice(8) : ""}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-primary" />
        task xong
        <span className="ml-3 mr-1 inline-block h-2 w-2 rounded-sm bg-muted" />
        task đang nằm ở ngày đó · bấm cột để mở ngày
      </p>
    </div>
  );
}

/** Tổng kết theo tháng / giai đoạn (nhập từ sổ cũ hoặc viết sau). */
function PeriodNotes() {
  const [notes, setNotes] = useState<PeriodNote[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    getPeriodNotes(supabase)
      .then(setNotes)
      .catch(() => setNotes([]));
  }, []);

  if (!notes?.length) return null;
  return (
    <Card title="Tổng kết tháng">
      <div className="divide-y divide-border">
        {notes.map((n) => (
          <div key={n.id} className="py-2">
            <button
              type="button"
              onClick={() => setOpen(open === n.id ? null : n.id)}
              aria-expanded={open === n.id}
              className="flex w-full items-center gap-2 text-left"
            >
              <span className="flex-1 font-semibold">{n.title}</span>
              <span className="text-xs text-muted-foreground">
                {formatDayVN(n.period_start)} → {formatDayVN(n.period_end)}
              </span>
              <span className="text-muted-foreground">{open === n.id ? "−" : "+"}</span>
            </button>
            {open === n.id && (
              <div className="pt-3">
                <Markdown text={n.body} />
              </div>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
