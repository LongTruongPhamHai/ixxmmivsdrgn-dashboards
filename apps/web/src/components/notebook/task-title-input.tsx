"use client";

import { useEffect, useState } from "react";
import { History } from "lucide-react";
import { suggestTaskTitles } from "@notebook/shared";
import { InlineMarkdown } from "@/components/markdown";
import { supabase } from "@/lib/supabase";

/**
 * Ô thêm task có gợi ý từ các task cũ có tên giống.
 * ↑/↓ chọn gợi ý, Enter thêm (gợi ý đang chọn hoặc chữ đã gõ), Tab điền gợi ý để sửa tiếp, Esc ẩn.
 */
export function TaskTitleInput({
  value,
  onChange,
  onSubmit,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: (title?: string) => void;
}) {
  const [items, setItems] = useState<string[]>([]);
  const [active, setActive] = useState(-1);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (value.trim().length < 2) {
      setItems([]);
      return;
    }
    let alive = true;
    const t = setTimeout(() => {
      suggestTaskTitles(supabase, value).then(
        (r) => {
          if (!alive) return;
          setItems(r);
          setActive(-1);
        },
        () => alive && setItems([]),
      );
    }, 200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [value]);

  const show = !hidden && items.length > 0;
  const pick = (title: string) => {
    setItems([]);
    onSubmit(title);
  };

  return (
    <div className="relative">
      <input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setHidden(false);
        }}
        onBlur={() => setHidden(true)}
        onFocus={() => setHidden(false)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (show && e.key === "ArrowDown") {
            e.preventDefault();
            setActive((i) => (i + 1) % items.length);
          } else if (show && e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => (i <= 0 ? items.length - 1 : i - 1));
          } else if (show && e.key === "Tab" && active >= 0) {
            e.preventDefault();
            onChange(items[active]);
            setHidden(true);
          } else if (e.key === "Escape") {
            setHidden(true);
          } else if (e.key === "Enter") {
            if (show && active >= 0) pick(items[active]);
            else {
              setItems([]);
              onSubmit();
            }
          }
        }}
        placeholder="Add a task, Enter to save"
        aria-label="Add task"
        aria-autocomplete="list"
        aria-expanded={show}
        className="w-full rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm placeholder:text-muted-foreground/60 focus:outline-hidden focus:ring-2 focus:ring-primary/20 focus:border-primary"
      />
      {show && (
        <ul role="listbox" className="absolute inset-x-0 z-30 mt-1 overflow-hidden rounded-xl border border-border bg-card p-1 shadow-lg">
          <li className="px-2.5 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Similar tasks · ↑↓ then Enter
          </li>
          {items.map((t, i) => (
            <li key={t} role="option" aria-selected={i === active}>
              <button
                type="button"
                // giữ focus ở ô nhập
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(t)}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-sm ${i === active ? "bg-muted" : ""}`}
              >
                <History className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1 truncate">
                  <InlineMarkdown text={t} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
