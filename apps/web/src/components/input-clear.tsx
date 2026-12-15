"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

type Field = HTMLInputElement | HTMLTextAreaElement;
const TEXT_TYPES = new Set(["text", "search", "number", "email", "url", "tel", ""]);

function clearable(el: EventTarget | null): el is Field {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled && !el.dataset.noclear;
  if (!(el instanceof HTMLInputElement)) return false;
  return TEXT_TYPES.has(el.getAttribute("type") ?? "") && !el.readOnly && !el.disabled && !el.dataset.noclear && el.type !== "password";
}

/** Sets a value so React's onChange fires (React tracks the native value setter). */
function setNativeValue(el: Field, value: string) {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * One × button for every text field in the app: it shows at the right edge of the focused field
 * while it has text, and empties it. Add data-noclear to a field that has its own clear button.
 */
export function InputClear() {
  const [field, setField] = useState<Field | null>(null);
  const [box, setBox] = useState<DOMRect | null>(null);

  useEffect(() => {
    let current: Field | null = null;
    const update = () => {
      if (current && current.value && document.activeElement === current) {
        setField(current);
        setBox(current.getBoundingClientRect());
      } else {
        setField(null);
      }
    };
    const onFocus = (e: FocusEvent) => {
      current = clearable(e.target) ? e.target : null;
      update();
    };
    const onBlur = () => setTimeout(update, 120);
    document.addEventListener("focusin", onFocus);
    document.addEventListener("focusout", onBlur);
    document.addEventListener("input", update, true);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      document.removeEventListener("focusin", onFocus);
      document.removeEventListener("focusout", onBlur);
      document.removeEventListener("input", update, true);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, []);

  if (!field || !box || box.width < 60) return null;
  const top = field instanceof HTMLTextAreaElement ? box.top + 6 : box.top + box.height / 2 - 10;
  return (
    <button
      type="button"
      aria-label="Clear field"
      title="Clear"
      // mousedown giữ focus trong ô, không để blur ẩn nút trước khi bấm
      onMouseDown={(e) => {
        e.preventDefault();
        setNativeValue(field, "");
        field.focus();
      }}
      style={{ position: "fixed", top, left: box.right - 26, zIndex: 60 }}
      className="flex size-5 items-center justify-center rounded-full bg-muted text-muted-foreground hover:bg-foreground hover:text-background"
    >
      <X className="size-3" />
    </button>
  );
}
