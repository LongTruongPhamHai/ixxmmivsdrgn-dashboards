"use client";

import { SelectBar, SelectBox, useSelection } from "@/components/select-bar";
import { useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { addEntry, deleteEntry, formatTimeVN, updateEntry, type LogEntry } from "@notebook/shared";
import { Markdown } from "@/components/markdown";
import { MdToolbar, handleMdKeys } from "@/components/md-toolbar";
import { supabase } from "@/lib/supabase";

interface Props {
  entries: LogEntry[];
  /** Chỉ hôm nay mới thêm/sửa log. */
  editable: boolean;
  onEntriesChange: (entries: LogEntry[]) => void;
  onError: (message: string) => void;
}

export function EntryList({ entries, editable, onEntriesChange, onError }: Props) {
  const [text, setText] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const newRef = useRef<HTMLTextAreaElement>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);

  const fail = (e: unknown) => onError(e instanceof Error ? e.message : String(e));

  const create = async () => {
    const value = text.trim();
    if (!value) return;
    setText("");
    try {
      const entry = await addEntry(supabase, value);
      onEntriesChange([...entries, entry]);
    } catch (e) {
      setText(value);
      fail(e);
    }
  };

  const save = async (entry: LogEntry) => {
    const value = editText.trim();
    setEditingId(null);
    if (!value || value === entry.text) return;
    try {
      const saved = await updateEntry(supabase, entry.id, value);
      onEntriesChange(entries.map((x) => (x.id === saved.id ? saved : x)));
    } catch (e) {
      fail(e);
    }
  };

  const remove = async (entry: LogEntry) => {
    const before = entries;
    onEntriesChange(entries.filter((x) => x.id !== entry.id));
    try {
      await deleteEntry(supabase, entry.id);
    } catch (e) {
      onEntriesChange(before);
      fail(e);
    }
  };

  const sel = useSelection();
  const removeMany = async (ids: string[]) => {
    const before = entries;
    onEntriesChange(entries.filter((x) => !ids.includes(x.id)));
    try {
      await Promise.all(ids.map((id) => deleteEntry(supabase, id)));
    } catch (e) {
      onEntriesChange(before);
      fail(e);
    }
  };

  return (
    <div className="space-y-3">
      {editable && <SelectBar sel={sel} allIds={entries.map((x) => x.id)} onDelete={removeMany} noun="log line" className="justify-end" />}
      {entries.length === 0 && (
        <p className="py-4 text-center text-sm text-muted-foreground">
          {editable ? "No log lines today yet." : "No log on this day."}
        </p>
      )}

      <ol className="space-y-2 border-l border-border pl-4">
        {entries.map((entry) => (
          <li key={entry.id} className="group relative">
            <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-primary/60" />
            <div className="flex items-start gap-3">
              <SelectBox sel={sel} id={entry.id} />
              <time className="mt-0.5 shrink-0 font-mono text-xs text-muted-foreground">
                {formatTimeVN(entry.logged_at)}
              </time>
              {editingId === entry.id ? (
                <div className="flex-1 space-y-1">
                <MdToolbar target={editRef} onChange={setEditText} />
                <textarea
                  ref={editRef}
                  autoFocus
                  rows={2}
                  value={editText}
                  onChange={(e) => setEditText(e.target.value)}
                  onBlur={() => save(entry)}
                  onKeyDown={(e) => {
                    if (handleMdKeys(e, editRef, setEditText, e.shiftKey)) return;
                    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      save(entry);
                    }
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  className="w-full resize-none rounded border border-primary bg-transparent px-1 text-sm focus:outline-hidden"
                />
                </div>
              ) : (
                <div
                  onClick={() => {
                    if (!editable) return;
                    setEditingId(entry.id);
                    setEditText(entry.text);
                  }}
                  className={`min-w-0 flex-1 ${editable ? "cursor-text" : ""}`}
                >
                  <Markdown text={entry.text} className="space-y-1" />
                </div>
              )}
              {editable && (
                <button
                  type="button"
                  onClick={() => remove(entry)}
                  aria-label="Delete log line"
                  title="Delete"
                  className="shrink-0 rounded p-1 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100 focus:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ol>

      {editable && (
        <div className="space-y-1">
        <MdToolbar target={newRef} onChange={setText} />
        <textarea
          ref={newRef}
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (handleMdKeys(e, newRef, setText, e.shiftKey)) return;
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              create();
            }
          }}
          placeholder="What are you doing? Markdown works. Enter to save, Shift+Enter for a new line"
          aria-label="Add log line"
          className="w-full resize-none rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary"
        />
        </div>
      )}
    </div>
  );
}
