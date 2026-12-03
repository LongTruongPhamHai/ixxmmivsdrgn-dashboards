// Đăng một bản APK lên Supabase Storage (bucket "releases") để tải từ web.
//
//   $env:SUPABASE_SERVICE_ROLE_KEY = "<service role key>"   # Supabase → Project Settings → API keys
//   npm run publish:apk -- path\to\build.apk "Ghi chú bản này"
//
// Ghi 2 file: notebook-<version>.apk và latest.json (web đọc file này để hiện nút tải,
// app đọc để báo có bản mới). Version lấy từ apps/mobile/app.json.
import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const [apk, notes = ""] = process.argv.slice(2);
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

const env = Object.fromEntries(
  readFileSync(`${root}apps/mobile/.env.local`, "utf8")
    .split(/\r?\n/)
    .filter((l) => /^EXPO_PUBLIC_SUPABASE_URL=/.test(l))
    .map((l) => l.split("=", 2)),
);
const url = process.env.SUPABASE_URL ?? env.EXPO_PUBLIC_SUPABASE_URL;

if (!apk || !key || !url) {
  console.error("Usage: set SUPABASE_SERVICE_ROLE_KEY, then: npm run publish:apk -- <file.apk> [notes]");
  process.exit(1);
}

const app = JSON.parse(readFileSync(`${root}apps/mobile/app.json`, "utf8")).expo;
const shared = readFileSync(`${root}packages/shared/src/version.ts`, "utf8").match(/APP_VERSION = "([^"]+)"/)?.[1];
if (shared !== app.version) {
  console.error(`Version mismatch: app.json has ${app.version}, packages/shared/src/version.ts has ${shared}.`);
  process.exit(1);
}

const name = `notebook-${app.version}.apk`;
async function put(path, body, type) {
  const res = await fetch(`${url}/storage/v1/object/releases/${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": type, "x-upsert": "true", "cache-control": "no-cache" },
    body,
  });
  if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
}

const size = statSync(apk).size;
console.log(`Uploading ${name} (${(size / 1024 / 1024).toFixed(1)} MB)…`);
await put(name, readFileSync(apk), "application/vnd.android.package-archive");
const release = {
  version: app.version,
  url: `${url}/storage/v1/object/public/releases/${name}`,
  size,
  date: new Date().toISOString(),
  notes,
};
await put("latest.json", JSON.stringify(release, null, 2), "application/json");
console.log("Published:", release.url);
