"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { chartBars, formatDayVN, getSummary, type Summary, formatShortDate, errorMessage } from "@notebook/shared";
import { Markdown } from "@/components/markdown";
import { PeriodNotes } from "@/components/period-notes";
import { MoneySummary } from "@/components/money-summary";
import { AppShell } from "@/components/app-shell";
import { supabase } from "@/lib/supabase";

export default function SummaryPage() {
  return (
    <AppShell>
      <SummaryView />
    </AppShell>
  );
}

const RANGES = [
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "3 months" },
  { days: 180, label: "6 months" },
  { days: 365, label: "1 year" },
] as const;
type Range = (typeof RANGES)[number]["days"];

function SummaryView() {
  const [range, setRange] = useState<Range>(7);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    getSummary(supabase, range)
      .then((s) => alive && (setData(s), setError("")))
      .catch((e: Error) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
    };
  }, [range]);

  const loading = !data || data.days.length !== range;

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h1 className="text-xl font-bold tracking-tight">Summary</h1>
          <p className="text-xs text-muted-foreground">
            {data ? `${formatDayVN(data.from)} → ${formatDayVN(data.to)}` : " "}
          </p>
        </div>
        <div className="flex rounded-lg border border-border p-0.5">
          {RANGES.map(({ days: r, label }) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`rounded-md px-3 py-1 text-xs font-semibold ${
                range === r ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {label}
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
        !error && <p className="py-12 text-center text-sm text-muted-foreground">Loading…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Stat label="Tasks done" value={data.totals.done} />
            <Stat label="Log lines" value={data.totals.entries} />
            <Stat label="Days reviewed" value={`${data.totals.reviewedDays}/${range}`} />
            <Stat label="Streak" value={`${data.totals.streak} days`} />
            <Stat label="Active days" value={`${data.totals.activeDays}/${range}`} />
          </div>

          <Card title={range > 60 ? "Tasks done per week" : "Tasks done per day"}>
            <DoneChart data={data} />
          </Card>

          {data.carried.length > 0 && (
            <Card title="Most carried tasks">
              <ul className="divide-y divide-border">
                {data.carried.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 py-2 text-sm">
                    <span className="flex-1">{t.title}</span>
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                      carried {t.carry_count}×
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card title="Review history">
            {data.reviews.length === 0 ? (
              <p className="text-sm text-muted-foreground">No reviews in this range.</p>
            ) : (
              <div className="space-y-3">
                {data.reviews.map((r) => (
                  <Link
                    key={r.date}
                    href={`/?date=${r.date}`}
                    className="block rounded-xl border border-border p-3 transition-colors hover:bg-muted/50"
                  >
                    <div className="mb-1 text-sm font-bold">{formatDayVN(r.date)}</div>
                    <div className="line-clamp-6 text-sm">
                      <Markdown text={r.review ?? ""} className="space-y-1" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {data && <MoneySummary from={data.from} to={data.to} />}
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
  const bars = chartBars(data.days);
  const max = Math.max(1, ...bars.map((b) => Math.max(b.done, b.planned)));
  const weekly = bars[0] && bars[0].from !== bars[0].to;
  const step = bars.length > 31 ? 8 : bars.length > 10 ? 5 : 1;
  const label = (b: (typeof bars)[number]) => (weekly ? `${shortDay(b.from)} → ${shortDay(b.to)}` : formatDayVN(b.from));
  return (
    <div>
      <div className="flex h-40 items-end gap-1">
        {bars.map((b, i) => {
          // Tooltip bám mép trái/phải ở hai đầu để không bị cắt.
          const edge = i < 2 ? "left-0" : i > bars.length - 3 ? "right-0" : "left-1/2 -translate-x-1/2";
          return (
            <Link
              key={b.from}
              href={`/?date=${b.from}`}
              aria-label={`${label(b)}: ${b.done}/${b.planned} tasks done`}
              className="group relative flex h-full flex-1 items-end"
            >
              <div className="absolute bottom-0 w-full rounded-t bg-muted" style={{ height: `${(b.planned / max) * 100}%` }} />
              <div
                className="relative w-full rounded-t bg-primary transition-opacity group-hover:opacity-80"
                style={{ height: `${(b.done / max) * 100}%` }}
              />
              <div
                role="tooltip"
                className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden whitespace-nowrap rounded-lg border border-border bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md group-hover:block group-focus-visible:block ${edge}`}
              >
                <div className="font-semibold">{label(b)}</div>
                <div>
                  <span className="font-bold tabular-nums">
                    {b.done}/{b.planned}
                  </span>{" "}
                  tasks done
                  {b.planned > 0 && <span className="text-muted-foreground"> · {Math.round((b.done / b.planned) * 100)}%</span>}
                </div>
                <div className="text-muted-foreground">{b.entries} log lines</div>
              </div>
            </Link>
          );
        })}
      </div>
      <div className="mt-1 flex gap-1">
        {bars.map((b, i) => (
          <span key={b.from} className="flex-1 overflow-visible whitespace-nowrap text-center text-[10px] text-muted-foreground tabular-nums">
            {i % step === 0 || i === bars.length - 1 ? (weekly ? shortDay(b.from) : b.from.slice(8)) : ""}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        <span className="mr-1 inline-block h-2 w-2 rounded-sm bg-primary" />
        tasks done
        <span className="ml-3 mr-1 inline-block h-2 w-2 rounded-sm bg-muted" />
        all tasks · hover for details, click to open {weekly ? "the week" : "the day"}
      </p>
    </div>
  );
}

/** "01/12" từ "2026-12-01". */
const shortDay = (d: string) => formatShortDate(d);

/** Tổng kết theo tháng / giai đoạn (nhập từ sổ cũ or viết sau). */
