"use client"; // Lỗi ở layout gốc: phải tự có <html> và <body>

import { useEffect } from "react";
import { friendlyError, logError } from "@notebook/shared";

export default function GlobalError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  useEffect(() => logError(error, "app crash"), [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#141311", color: "#f2efe7", padding: 32 }}>
        <p style={{ color: "#f06a45", fontWeight: 700, letterSpacing: 2, fontSize: 12 }}>SOMETHING WENT WRONG</p>
        <h1 style={{ fontSize: 28 }}>{friendlyError(error).message}</h1>
        <p style={{ opacity: 0.7 }}>Your data is safe.</p>
        <button onClick={() => unstable_retry()} style={{ background: "#f06a45", color: "#141311", border: 0, padding: "10px 16px", fontWeight: 700, marginRight: 8 }}>
          Try again
        </button>
        <button onClick={() => (location.href = "/")} style={{ background: "transparent", color: "#f2efe7", border: "1px solid #f2efe7", padding: "10px 16px", fontWeight: 700 }}>
          Go to Today
        </button>
      </body>
    </html>
  );
}
