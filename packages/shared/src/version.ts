// Version chung của web và app Android. Tăng số này (và "version" + "versionCode" trong
// apps/mobile/app.json) mỗi lần phát hành.
export const APP_VERSION = "1.1.0";

/** Nội dung releases/latest.json trên Supabase Storage. */
export interface Release {
  version: string;
  /** Link tải APK. */
  url: string;
  size?: number;
  date?: string;
  notes?: string;
}

/** So sánh "1.2.10" với "1.2.9": >0 nếu a mới hơn. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Bản APK mới nhất đã đăng, hoặc null nếu chưa có. `supabaseUrl` = URL project Supabase. */
export async function getLatestRelease(supabaseUrl: string): Promise<Release | null> {
  try {
    const res = await fetch(`${supabaseUrl}/storage/v1/object/public/releases/latest.json?t=${Date.now()}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    const r = (await res.json()) as Release;
    return r?.version && r?.url ? r : null;
  } catch {
    return null;
  }
}
