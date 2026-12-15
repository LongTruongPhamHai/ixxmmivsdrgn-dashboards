"use client";

import { useRef } from "react";
import { CalendarDays, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDate } from "@notebook/shared";

/** Date field that always shows dd/mm/yyyy (native inputs follow the browser locale). Value stays yyyy-mm-dd. */
export function DateInput({
  value,
  onChange,
  min,
  max,
  title,
  className,
  clearable,
  placeholder = "dd/mm/yyyy",
}: {
  value: string;
  onChange: (v: string) => void;
  min?: string;
  max?: string;
  title?: string;
  className?: string;
  clearable?: boolean;
  placeholder?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const open = () => {
    const el = ref.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
    }
  };
  return (
    <span
      title={title}
      className={cn(
        "relative inline-flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-background px-2 py-1.5 text-sm",
        className,
      )}
      onClick={open}
    >
      <span className={cn("tabular-nums", !value && "text-muted-foreground")}>{value ? formatDate(value) : placeholder}</span>
      {clearable && value ? (
        <button
          type="button"
          aria-label="Clear date"
          onClick={(e) => (e.stopPropagation(), onChange(""))}
          className="text-muted-foreground hover:text-foreground"
        >
          <X className="size-3.5" />
        </button>
      ) : (
        <CalendarDays className="size-3.5 text-muted-foreground" />
      )}
      <input
        ref={ref}
        type="date"
        value={value}
        min={min}
        max={max}
        tabIndex={-1}
        aria-hidden
        onChange={(e) => onChange(e.target.value)}
        className="pointer-events-none absolute bottom-0 left-0 h-0 w-0 opacity-0"
      />
    </span>
  );
}
