"use client";

import { useEffect, useState } from "react";
import { saveReview, type DailyLog, type DateString } from "@notebook/shared";
import { supabase } from "@/lib/supabase";

interface Props {
  date: DateString;
  log: DailyLog | null;
  editable: boolean;
  onLogChange: (log: DailyLog) => void;
  onError: (message: string) => void;
}

/** REVIEW cuối ngày: một ô chữ tự do, tự lưu khi rời ô nhập. */
export function ReviewForm({ date, log, editable, onLogChange, onError }: Props) {
  const [draft, setDraft] = useState(log?.review ?? "");
  const [saving, setSaving] = useState(false);

  // Đổi ngày thì nạp lại nội dung
  useEffect(() => setDraft(log?.review ?? ""), [log?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    if (draft === (log?.review ?? "")) return;
    setSaving(true);
    try {
      onLogChange(await saveReview(supabase, date, { review: draft }));
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  if (!editable) {
    return log?.review ? (
      <p className="whitespace-pre-wrap text-sm">{log.review}</p>
    ) : (
      <p className="py-4 text-center text-sm text-muted-foreground">Ngày này chưa có review.</p>
    );
  }

  return (
    <div className="space-y-1">
      <textarea
        aria-label="Review cuối ngày"
        rows={6}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        placeholder="Hôm nay thế nào? Làm được gì, vướng gì, rút ra điều gì, mai làm gì…"
        className="w-full resize-y rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20"
      />
      <p className="h-4 text-right text-xs text-muted-foreground">{saving ? "Đang lưu…" : ""}</p>
    </div>
  );
}
