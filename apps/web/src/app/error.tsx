"use client"; // Error boundary phải là Client Component

import { useEffect, useState } from "react";
import Link from "next/link";
import { friendlyError, logError } from "@notebook/shared";

/** Lỗi trong một trang: hiện thông báo dễ hiểu + Thử lại / Về trang chủ, ghi lỗi lên server. */
export default function ErrorPage({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  const f = friendlyError(error);
  const [more, setMore] = useState(false);
  useEffect(() => logError(error, "page crash", typeof location !== "undefined" ? location.pathname : undefined), [error]);

  return (
    <main className="mx-auto max-w-xl space-y-5 p-6 pt-16">
      <p className="text-xs font-bold uppercase tracking-[0.14em] text-primary">Something went wrong</p>
      <h1>{f.message}</h1>
      <p className="text-sm text-muted-foreground">Your data is safe. Try again, or go back to the home page.</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => unstable_retry()} className="bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
          Try again
        </button>
        <Link href="/" className="border border-foreground px-4 py-2 text-sm font-semibold hover:bg-muted">
          Go to Today
        </Link>
        <button type="button" onClick={() => location.reload()} className="px-2 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground">
          Reload page
        </button>
      </div>
      <button type="button" onClick={() => setMore((m) => !m)} className="text-xs font-semibold text-muted-foreground hover:underline">
        {more ? "Hide details" : "Details"}
      </button>
      {more && <pre className="max-h-64 overflow-auto whitespace-pre-wrap border border-border p-3 text-xs">{f.detail}{error.digest ? `\ndigest: ${error.digest}` : ""}</pre>}
    </main>
  );
}
