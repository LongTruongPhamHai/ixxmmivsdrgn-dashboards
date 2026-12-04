"use client";

import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";
import { APP_VERSION, getLatestRelease, type Release } from "@notebook/shared";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

/** Nút tải APK bản mới nhất (đọc releases/latest.json). Chưa có bản nào thì không hiện gì. */
export function AndroidDownload({ compact = false }: { compact?: boolean }) {
  const [release, setRelease] = useState<Release | null>(null);
  useEffect(() => {
    void getLatestRelease(SUPABASE_URL).then(setRelease);
  }, []);
  if (!release) return null;

  const size = release.size ? ` · ${(release.size / 1024 / 1024).toFixed(0)} MB` : "";
  return (
    <a
      href={release.url}
      download
      className={
        compact
          ? "inline-flex items-center justify-center gap-2 text-sm font-semibold text-primary hover:underline"
          : "flex w-full items-center justify-center gap-2 rounded-xl border border-border py-2.5 text-sm font-semibold hover:bg-muted/50"
      }
    >
      <Smartphone className="h-4 w-4" />
      Download Android app v{release.version}
      <span className="font-normal text-muted-foreground">{size}</span>
    </a>
  );
}

/** "Web v1.1.0" ở chân trang Profile. */
export function VersionLabel() {
  return <p className="text-center text-xs text-muted-foreground">Ixxmmivsdrgn Dashboards · web v{APP_VERSION}</p>;
}
