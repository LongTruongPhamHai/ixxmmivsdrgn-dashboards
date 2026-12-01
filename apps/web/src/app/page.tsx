"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { todayVN } from "@notebook/shared";
import { useAuth } from "@/lib/auth-context";
import { supabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";

// Khung tạm của Phase 0. Phase 2 thay bằng trang Hôm nay (task, log, review).
export default function HomePage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (loading || !user) return null;

  return (
    <main className="mx-auto max-w-2xl p-6 space-y-4">
      <h1 className="text-2xl font-bold">Hôm nay · {todayVN()}</h1>
      <p className="text-muted-foreground text-sm">
        Notebook đang được dựng lại. Trang Hôm nay sẽ có ở Phase 2.
      </p>
      <Button variant="outline" onClick={() => supabase.auth.signOut()}>
        Đăng xuất
      </Button>
    </main>
  );
}
