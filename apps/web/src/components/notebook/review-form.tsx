"use client";

import { useEffect, useState } from "react";
import { saveReview, type DailyLog, type DateString, type Review } from "@notebook/shared";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type TextField = "wins" | "blockers" | "lessons" | "tomorrow";

const fields: { key: TextField; label: string; placeholder: string }[] = [
  { key: "wins", label: "Làm được", placeholder: "Hôm nay làm được gì?" },
  { key: "blockers", label: "Vướng mắc", placeholder: "Điều gì làm chậm lại?" },
  { key: "lessons", label: "Bài học", placeholder: "Rút ra được gì?" },
  { key: "tomorrow", label: "Kế hoạch mai", placeholder: "Ngày mai ưu tiên việc gì?" },
];

interface Props {
  date: DateString;
  log: DailyLog | null;
  editable: boolean;
  onLogChange: (log: DailyLog) => void;
  onError: (message: string) => void;
}

/** Review cuối ngày. Tự lưu khi rời ô nhập (blur) hoặc khi chọn năng lượng. */
export function ReviewForm({ date, log, editable, onLogChange, onError }: Props) {
  const [draft, setDraft] = useState<Record<TextField, string>>(() => fromLog(log));
  const [saving, setSaving] = useState(false);

  // Đổi ngày thì nạp lại nội dung
  useEffect(() => setDraft(fromLog(log)), [log?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (review: Review) => {
    setSaving(true);
    try {
      onLogChange(await saveReview(supabase, date, review));
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const blur = (key: TextField) => {
    if (draft[key] !== (log?.[key] ?? "")) save({ [key]: draft[key] });
  };

  if (!editable && !log) {
    return <p className="py-4 text-center text-sm text-muted-foreground">Ngày này chưa có review.</p>;
  }

  return (
    <div className="space-y-4">
      {fields.map(({ key, label, placeholder }) => (
        <div key={key} className="space-y-1">
          <label htmlFor={`review-${key}`} className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
            {label}
          </label>
          {editable ? (
            <textarea
              id={`review-${key}`}
              rows={2}
              value={draft[key]}
              onChange={(e) => setDraft((d) => ({ ...d, [key]: e.target.value }))}
              onBlur={() => blur(key)}
              placeholder={placeholder}
              className="w-full resize-y rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary"
            />
          ) : (
            <p className="whitespace-pre-wrap text-sm">{log?.[key] || <span className="text-muted-foreground">—</span>}</p>
          )}
        </div>
      ))}

      <div className="space-y-1">
        <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Năng lượng</span>
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Năng lượng 1 đến 5">
          {([1, 2, 3, 4, 5] as const).map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={log?.energy === n}
              disabled={!editable}
              onClick={() => save({ energy: n })}
              className={cn(
                "h-8 w-8 rounded-lg border text-sm font-semibold transition-colors",
                log?.energy === n
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground enabled:hover:border-primary",
              )}
            >
              {n}
            </button>
          ))}
          {saving && <span className="ml-2 text-xs text-muted-foreground">Đang lưu…</span>}
        </div>
      </div>
    </div>
  );
}

function fromLog(log: DailyLog | null): Record<TextField, string> {
  return {
    wins: log?.wins ?? "",
    blockers: log?.blockers ?? "",
    lessons: log?.lessons ?? "",
    tomorrow: log?.tomorrow ?? "",
  };
}
