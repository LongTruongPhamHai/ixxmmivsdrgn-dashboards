"use client";

import type { KeyboardEvent, RefObject } from "react";
import { Bold, Code, Heading2, Italic, Link2, List, ListOrdered, Quote, Strikethrough } from "lucide-react";
import { applyMdFormat, continueMdList, type MdEdit, type MdFormat } from "@notebook/shared";

const BUTTONS: { f: MdFormat; label: string; key?: string; Icon: typeof Bold }[] = [
  { f: "bold", label: "Bold (Ctrl+B)", key: "b", Icon: Bold },
  { f: "italic", label: "Italic (Ctrl+I)", key: "i", Icon: Italic },
  { f: "strike", label: "Strikethrough", Icon: Strikethrough },
  { f: "code", label: "Code", Icon: Code },
  { f: "link", label: "Link (Ctrl+K)", key: "k", Icon: Link2 },
  { f: "heading", label: "Heading", Icon: Heading2 },
  { f: "bullet", label: "Bulleted list", Icon: List },
  { f: "number", label: "Numbered list", Icon: ListOrdered },
  { f: "quote", label: "Quote", Icon: Quote },
];

type Area = RefObject<HTMLTextAreaElement | null>;

function commit(ref: Area, onChange: (v: string) => void, e: MdEdit) {
  onChange(e.value);
  // Đặt lại vùng chọn sau khi React vẽ lại ô nhập
  requestAnimationFrame(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(e.start, e.end);
  });
}

function format(ref: Area, onChange: (v: string) => void, f: MdFormat) {
  const el = ref.current;
  if (!el) return;
  commit(ref, onChange, applyMdFormat(el.value, el.selectionStart, el.selectionEnd, f));
}

/** Phím tắt Ctrl+B/I/K, và Enter trong danh sách thì tự thêm mục mới. Trả về true nếu đã xử lý. */
export function handleMdKeys(e: KeyboardEvent<HTMLTextAreaElement>, ref: Area, onChange: (v: string) => void, listOnEnter: boolean) {
  if (e.ctrlKey || e.metaKey) {
    const b = BUTTONS.find((x) => x.key === e.key.toLowerCase());
    if (b) {
      e.preventDefault();
      format(ref, onChange, b.f);
      return true;
    }
  }
  if (listOnEnter && e.key === "Enter" && !e.nativeEvent.isComposing) {
    const el = e.currentTarget;
    if (el.selectionStart !== el.selectionEnd) return false;
    const next = continueMdList(el.value, el.selectionStart);
    if (next) {
      e.preventDefault();
      commit(ref, onChange, next);
      return true;
    }
  }
  return false;
}

/** Thanh nút định dạng markdown nằm trên một ô nhập. */
export function MdToolbar({ target, onChange }: { target: Area; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-0.5" role="toolbar" aria-label="Formatting">
      {BUTTONS.map(({ f, label, Icon }) => (
        <button
          key={f}
          type="button"
          title={label}
          aria-label={label}
          // giữ focus ở ô nhập (không làm ô nhập blur → tự lưu)
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => format(target, onChange, f)}
          className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Icon className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
  );
}
