"use client";

import { OverviewStrip } from "@/components/overview-strip";
import { usePastEdit } from "@/components/past-edit";
import { Suspense, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Repeat, X } from "lucide-react";
import { addDays, formatDayVN, todayVN, type DateString } from "@notebook/shared";
import { useDay } from "@/lib/use-day";
import { AppShell } from "@/components/app-shell";
import { TaskList } from "@/components/notebook/task-list";
import { EntryList } from "@/components/notebook/entry-list";
import { ReviewForm } from "@/components/notebook/review-form";
import { DailyTasks } from "@/components/notebook/daily-tasks";
import { TaskSearch } from "@/components/notebook/task-search";
import { DayExport } from "@/components/notebook/day-export";
import { IncomeReminder } from "@/components/income-reminder";
import { InvestReminder } from "@/components/invest-reminder";
import { YesterdayCard } from "@/components/notebook/yesterday-card";

export default function HomePage() {
  return (
    <AppShell>
      {/* useSearchParams cần Suspense khi trang được dựng tĩnh */}
      <Suspense>
        <Notebook />
      </Suspense>
    </AppShell>
  );
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function Notebook() {
  const today = todayVN();
  // ?date=YYYY-MM-DD: mở thẳng một ngày (từ trang Tổng kết)
  const param = useSearchParams().get("date");
  const [date, setDate] = useState<DateString>(param && DATE_RE.test(param) ? param : today);
  const { day, setDay, error, setError, loading, reload } = useDay(date);
  const [dailyOpen, setDailyOpen] = useState(false);

  const isToday = date === today;
  const isPast = date < today;
  const pastEdit = usePastEdit();
  const canEditPast = isToday || (isPast && pastEdit);

  const tasks = day?.tasks ?? [];
  const active = tasks.filter((t) => t.status !== "dropped");
  const done = active.filter((t) => t.status === "done").length;

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="relative z-30 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <NavButton label="Previous day" onClick={() => setDate(addDays(date, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </NavButton>
          <NavButton label="Next day" onClick={() => setDate(addDays(date, 1))}>
            <ChevronRight className="h-4 w-4" />
          </NavButton>
        </div>

        <div className="min-w-[13rem] flex-1">
          <h1 className="text-xl font-bold tracking-tight">{formatDayVN(date)}</h1>
          <p className="text-xs text-muted-foreground">
            {isToday ? "Today" : isPast ? (pastEdit ? "Past day · editing unlocked" : "Past day · read only") : "Upcoming · plan tasks"}
            {active.length > 0 && ` · ${done}/${active.length} tasks done`}
          </p>
        </div>

        {day && <DayExport day={day} />}

        {!isToday && (
          <button
            type="button"
            onClick={() => setDate(today)}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
          >
            Back to today
          </button>
        )}

        <div className="ml-auto flex w-full items-center justify-end gap-2 sm:w-auto">
          <TaskSearch onPick={setDate} />
          <button
            type="button"
            onClick={() => setDailyOpen((o) => !o)}
            aria-expanded={dailyOpen}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
              dailyOpen ? "border-primary bg-primary/10 text-primary" : "border-border hover:bg-muted"
            }`}
          >
            <Repeat className="h-3.5 w-3.5" />
            Daily tasks
          </button>
        </div>
      </header>

      {isToday && <YesterdayCard onOpen={setDate} />}
      {isToday && <OverviewStrip />}
      {isToday && <IncomeReminder />}
      {isToday && <InvestReminder />}

      {dailyOpen && (
        <section className="space-y-3 rounded-2xl border border-primary/30 bg-card p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">Daily tasks</h2>
              <p className="text-xs text-muted-foreground">Added to the TODO list automatically on the chosen days. Unfinished ones are not carried over.</p>
            </div>
            <button type="button" onClick={() => setDailyOpen(false)} aria-label="Close daily tasks" className="rounded p-1.5 text-muted-foreground hover:bg-muted">
              <X className="h-4 w-4" />
            </button>
          </div>
          <DailyTasks onChanged={() => isToday && void reload()} />
        </section>
      )}

      {active.length > 0 && (
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-primary transition-all"
            style={{ width: `${(done / active.length) * 100}%` }}
          />
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/20 bg-destructive/10 px-4 py-3 text-xs font-semibold text-destructive">
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loading && !day ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading…</p>
      ) : (
        day && (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Section title="TODO">
              <TaskList
                key={date}
                date={date}
                tasks={day.tasks}
                editable={!isPast || pastEdit}
                onTasksChange={(tasks) => setDay((d) => d && { ...d, tasks })}
                onError={setError}
              />
            </Section>

            <div className="space-y-6">
              {!(date > today) && (
                <Section title="LOG">
                  <EntryList
                    entries={day.entries}
                    editable={canEditPast}
                    onEntriesChange={(entries) => setDay((d) => d && { ...d, entries })}
                    onError={setError}
                  />
                </Section>
              )}
              {!(date > today) && (
                <Section title="REVIEW">
                  <ReviewForm
                    key={`${date}:${day.log?.updated_at ?? ""}`}
                    date={date}
                    log={day.log}
                    editable={canEditPast}
                    onLogChange={(log) => setDay((d) => d && { ...d, log })}
                    onError={setError}
                  />
                </Section>
              )}
            </div>
          </div>
        )
      )}
    </main>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function NavButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      {children}
    </button>
  );
}
