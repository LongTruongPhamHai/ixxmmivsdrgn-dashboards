"use client";

import { useEffect, useRef, useState } from "react";
import { saveReview, type DailyLog, type DateString } from "@notebook/shared";
import { Markdown } from "@/components/markdown";
import { MdToolbar, handleMdKeys } from "@/components/md-toolbar";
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
  // Có nội dung thì hiện bản đã định dạng; bấm vào để sửa markdown
  const [editing, setEditing] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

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
      <Markdown text={log.review} />
    ) : (
      <p className="py-4 text-center text-sm text-muted-foreground">No review for this day.</p>
    );
  }

  if (!editing && draft.trim()) {
    return (
      <div className="space-y-1">
        <div
          role="button"
          tabIndex={0}
          onClick={() => setEditing(true)}
          onKeyDown={(e) => e.key === "Enter" && setEditing(true)}
          title="Click to edit"
          className="cursor-text rounded-lg border border-transparent px-3 py-2 hover:border-border hover:bg-muted/20"
        >
          <Markdown text={draft} />
        </div>
        <p className="h-4 text-right text-xs text-muted-foreground">{saving ? "Saving…" : ""}</p>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <MdToolbar target={area} onChange={setDraft} />
      <textarea
        ref={area}
        onKeyDown={(e) => handleMdKeys(e, area, setDraft, true)}
        autoFocus={editing}
        aria-label="End-of-day review"
        rows={6}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setEditing(false);
          void save();
        }}
        placeholder="How did today go? What got done, what got stuck, what you learned, what is next… (Markdown: **bold**, - lists, ## headings)"
        className="w-full resize-y rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus:border-primary focus:outline-hidden focus:ring-2 focus:ring-primary/20"
      />
      <p className="h-4 text-right text-xs text-muted-foreground">{saving ? "Saving…" : ""}</p>
    </div>
  );
}
