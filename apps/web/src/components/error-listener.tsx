"use client";

import { useEffect } from "react";
import { logError } from "@notebook/shared";

/** Ghi lại lỗi chưa được bắt (lỗi JS, promise bị từ chối) lên server. */
export function ErrorListener() {
  useEffect(() => {
    const onErr = (e: ErrorEvent) => logError(e.error ?? e.message, "window.onerror", location.pathname);
    const onRej = (e: PromiseRejectionEvent) => logError(e.reason, "unhandled promise", location.pathname);
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    return () => (window.removeEventListener("error", onErr), window.removeEventListener("unhandledrejection", onRej));
  }, []);
  return null;
}
