"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { busyCount, subscribeBusy } from "@notebook/shared";

/** Đang lưu (thêm / sửa / xoá): phủ một lớp mờ + vòng quay, chặn bấm lặp. Chỉ hiện nếu quá 200 ms. */
export function BusyOverlay() {
  const busy = useSyncExternalStore(subscribeBusy, () => busyCount() > 0, () => false);
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!busy) return setShow(false);
    const id = setTimeout(() => setShow(true), 200);
    return () => clearTimeout(id);
  }, [busy]);
  if (!busy) return null;
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className={`fixed inset-0 z-[100] flex cursor-wait items-center justify-center transition-colors ${show ? "bg-background/40" : "bg-transparent"}`}
    >
      {show && (
        <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold shadow-lg">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          Saving…
        </div>
      )}
    </div>
  );
}
