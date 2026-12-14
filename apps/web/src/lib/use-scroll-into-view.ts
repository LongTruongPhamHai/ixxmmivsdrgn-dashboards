import { useEffect, useRef } from "react";

/** Khi `active` (vd bấm Edit), cuộn mượt tới phần tử và focus ô nhập đầu tiên. */
export function useScrollIntoView<T extends HTMLElement>(active: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.querySelector<HTMLElement>("input:not([type=checkbox]), textarea")?.focus({ preventScroll: true });
  }, [active]);
  return ref;
}
