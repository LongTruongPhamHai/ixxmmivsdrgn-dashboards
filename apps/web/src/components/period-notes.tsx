"use client";

import { useEffect, useRef, useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import {
  deletePeriodNote,
  formatDayVN,
  getPeriodNotes,
  periodDraft,
  periodKind,
  savePeriodNote,
  type PeriodKind,
  type PeriodNote,
  type PeriodNoteInput, errorMessage } from "@notebook/shared";
import { Markdown } from "@/components/markdown";
import { MdToolbar, handleMdKeys } from "@/components/md-toolbar";
import { supabase } from "@/lib/supabase";
import { useScrollIntoView } from "@/lib/use-scroll-into-view";
import { SelectBar, SelectBox, useSelection } from "@/components/select-bar";

const KIND_LABEL = { week: "Week", month: "Month", period: "Period" } as const;

/** Tổng kết tuần / tháng tự viết (markdown): xem, viết mới, sửa, xoá. */
export function PeriodNotes() {
  const [notes, setNotes] = useState<PeriodNote[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  // "new" = đang viết bản mới; id = đang sửa bản đó
  const [editing, setEditing] = useState<{ id: string | null; draft: PeriodNoteInput } | null>(null);
  const [error, setError] = useState("");

  const load = () => getPeriodNotes(supabase).then(setNotes, (e: Error) => setError(errorMessage(e)));
  useEffect(() => {
    void load();
  }, []);

  const startNew = (kind: PeriodKind) => setEditing({ id: null, draft: { ...periodDraft(kind), body: "" } });

  const save = async (draft: PeriodNoteInput) => {
    setError("");
    try {
      const saved = await savePeriodNote(supabase, draft, editing?.id ?? undefined);
      setEditing(null);
      setOpen(saved.id);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const remove = async (n: PeriodNote) => {
    if (!confirm(`Delete "${n.title}"? This cannot be undone.`)) return;
    try {
      await deletePeriodNote(supabase, n.id);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const sel = useSelection();
  const removeMany = async (ids: string[]) => {
    try {
      await Promise.all(ids.map((id) => deletePeriodNote(supabase, id)));
    } catch (e) {
      setError(errorMessage(e));
    }
    await load();
  };

  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex-1 text-sm font-bold uppercase tracking-wider text-muted-foreground">Weekly & monthly summaries</h2>
        {!editing && (
          <>
            <button
              type="button"
              onClick={() => startNew("week")}
              className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
            >
              <Plus className="h-3.5 w-3.5" /> Week summary
            </button>
            <button
              type="button"
              onClick={() => startNew("month")}
              className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
            >
              <Plus className="h-3.5 w-3.5" /> Month summary
            </button>
          </>
        )}
        {!editing && <SelectBar sel={sel} allIds={(notes ?? []).map((n) => n.id)} onDelete={removeMany} noun="summary" />}
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {editing && editing.id === null && <NoteEditor initial={editing.draft} onSave={save} onCancel={() => setEditing(null)} />}

      {notes?.length === 0 && !editing && (
        <p className="text-sm text-muted-foreground">No summaries yet. Write one for this week or this month.</p>
      )}

      <div className="divide-y divide-border">
        {notes?.map((n) =>
          editing?.id === n.id ? (
            <div key={n.id} className="py-3">
              <NoteEditor initial={editing.draft} onSave={save} onCancel={() => setEditing(null)} />
            </div>
          ) : (
            <div key={n.id} className="py-2">
              <div className="flex items-center gap-2">
                <SelectBox sel={sel} id={n.id} />
                <button
                  type="button"
                  onClick={() => (sel.on ? sel.toggle(n.id) : setOpen(open === n.id ? null : n.id))}
                  aria-expanded={open === n.id}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                    {KIND_LABEL[periodKind(n)]}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{n.title}</span>
                  <span className="hidden text-xs text-muted-foreground sm:inline">
                    {formatDayVN(n.period_start)} → {formatDayVN(n.period_end)}
                  </span>
                  <span className="text-muted-foreground">{open === n.id ? "−" : "+"}</span>
                </button>
              </div>
              {open === n.id && (
                <div className="space-y-3 pt-3">
                  <Markdown text={n.body || "_Empty_"} />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditing({
                          id: n.id,
                          draft: { title: n.title, period_start: n.period_start, period_end: n.period_end, body: n.body },
                        })
                      }
                      className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold hover:bg-muted"
                    >
                      <Pencil className="h-3.5 w-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(n)}
                      className="flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          ),
        )}
      </div>
    </section>
  );
}

function NoteEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: PeriodNoteInput;
  onSave: (d: PeriodNoteInput) => Promise<void>;
  onCancel: () => void;
}) {
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const setBody = (body: string) => setD((x) => ({ ...x, body }));
  const valid = d.title.trim() && d.period_start && d.period_end && d.period_end >= d.period_start;

  const boxRef = useScrollIntoView<HTMLDivElement>(true);
  return (
    <div ref={boxRef} className="space-y-2 rounded-xl border border-primary/30 p-3">
      <input
        value={d.title}
        onChange={(e) => setD({ ...d, title: e.target.value })}
        placeholder="Title"
        className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-semibold"
      />
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <input
          type="date"
          value={d.period_start}
          onChange={(e) => setD({ ...d, period_start: e.target.value })}
          className="rounded-lg border border-border bg-background px-2 py-1"
        />
        →
        <input
          type="date"
          value={d.period_end}
          onChange={(e) => setD({ ...d, period_end: e.target.value })}
          className="rounded-lg border border-border bg-background px-2 py-1"
        />
      </div>
      <MdToolbar target={area} onChange={setBody} />
      <textarea
        ref={area}
        autoFocus
        value={d.body}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => handleMdKeys(e, area, setBody, true)}
        rows={12}
        placeholder={"## Highlights\n- …\n\n## What went wrong\n- …\n\n## Next\n- …"}
        className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-sm"
      />
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted-foreground hover:bg-muted">
          Cancel
        </button>
        <button
          type="button"
          disabled={!valid || busy}
          onClick={async () => {
            setBusy(true);
            await onSave({ ...d, title: d.title.trim() });
            setBusy(false);
          }}
          className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}
