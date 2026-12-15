import { createClient } from "@supabase/supabase-js";
import { busyFetch, retryFetch, setupErrorLog } from "@notebook/shared";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local",
  );
}

// Request ghi đi qua busyFetch để hiện màn loading (components/busy-overlay.tsx).
export const supabase = createClient(supabaseUrl, supabaseKey, { global: { fetch: (...a) => busyFetch(retryFetch())(...a) } });
setupErrorLog(supabase, "web");
