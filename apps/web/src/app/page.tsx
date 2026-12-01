"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, LogOut, X } from "lucide-react";
import { addDays, formatDayVN, todayVN, type DateString } from "@notebook/shared";
import { useAuth } from "@/lib/auth-context";
import { useDay } from "@/lib/use-day";
import { supabase } from "@/lib/supabase";
import { useTheme, type Theme } from "@/components/theme-provider";
import { TaskList } from "@/components/notebook/task-list";
import { EntryList } from "@/components/notebook/entry-list";
import { ReviewForm } from "@/components/notebook/review-form";

export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return null;
  return <Notebook />;
}

function Notebook() {
  const today = todayVN();
  const [date, setDate] = useState<DateString>(today);
  const { day, setDay, error, setError, loading } = useDay(date);

  const isToday = date === today;
  const isPast = date < today;

  const tasks = day?.tasks ?? [];
  const active = tasks.filter((t) => t.status !== "dropped");
  const done = active.filter((t) => t.status === "done").length;

  return (
    <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <header className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <NavButton label="Ngày trước" onClick={() => setDate(addDays(date, -1))}>
            <ChevronLeft className="h-4 w-4" />
          </NavButton>
          <NavButton label="Ngày sau" onClick={() => setDate(addDays(date, 1))}>
            <ChevronRight className="h-4 w-4" />
          </NavButton>
        </div>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-bold tracking-tight">{formatDayVN(date)}</h1>
          <p className="text-xs text-muted-foreground">
            {isToday ? "Hôm nay" : isPast ? "Ngày đã qua · chỉ xem" : "Sắp tới · lên kế hoạch task"}
            {active.length > 0 && ` · ${done}/${active.length} task xong`}
          </p>
        </div>

        {!isToday && (
          <button
            type="button"
            onClick={() => setDate(today)}
            className="rounded-lg border border-border px-3 py-1.5 text-xs font-semibold hover:bg-muted"
          >
            Về hôm nay
          </button>
        )}
        <ThemeSelect />
        <NavButton label="Đăng xuất" onClick={() => supabase.auth.signOut()}>
          <LogOut className="h-4 w-4" />
        </NavButton>
      </header>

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
          <button type="button" onClick={() => setError(null)} aria-label="Đóng thông báo lỗi">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {loading && !day ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Đang tải…</p>
      ) : (
        day && (
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Section title="Task">
              <TaskList
                key={date}
                date={date}
                tasks={day.tasks}
                editable={!isPast}
                onTasksChange={(tasks) => setDay((d) => d && { ...d, tasks })}
                onError={setError}
              />
            </Section>

            <div className="space-y-6">
              {!(date > today) && (
                <Section title="Log">
                  <EntryList
                    entries={day.entries}
                    editable={isToday}
                    onEntriesChange={(entries) => setDay((d) => d && { ...d, entries })}
                    onError={setError}
                  />
                </Section>
              )}
              {!(date > today) && (
                <Section title="Review cuối ngày">
                  <ReviewForm
                    key={date}
                    date={date}
                    log={day.log}
                    editable={isToday}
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

const themes: { value: Theme; label: string }[] = [
  { value: "system", label: "Theo hệ thống" },
  { value: "light", label: "Sáng" },
  { value: "dark", label: "Tối" },
  { value: "dark-blue", label: "Tối · xanh dương" },
  { value: "dark-emerald", label: "Tối · ngọc lục" },
  { value: "dark-purple", label: "Tối · tím" },
];

function ThemeSelect() {
  const { theme, setTheme, mounted } = useTheme();
  if (!mounted) return null;
  return (
    <select
      value={theme}
      onChange={(e) => setTheme(e.target.value as Theme)}
      aria-label="Giao diện"
      className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
    >
      {themes.map((t) => (
        <option key={t.value} value={t.value}>
          {t.label}
        </option>
      ))}
    </select>
  );
}
