import "expo-sqlite/localStorage/install";
import { AppState } from "react-native";
import { createClient } from "@supabase/supabase-js";
import { busyFetch, retryFetch, setupErrorLog } from "@notebook/shared";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !key) {
  throw new Error(
    "Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/mobile/.env.local",
  );
}

// Phiên đăng nhập lưu trong SQLite của app (theo hướng dẫn Expo + Supabase),
// nên mở lại app không phải đăng nhập lại.
export const supabase = createClient(url, key, {
  auth: {
    storage: localStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  // Request ghi đi qua busyFetch để hiện màn loading (components/busy-overlay.tsx).
  global: { fetch: (...a) => busyFetch(retryFetch())(...a) },
});

// Chỉ làm mới token khi app đang mở.
AppState.addEventListener("change", (state) => {
  if (state === "active") supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
setupErrorLog(supabase, "android");
