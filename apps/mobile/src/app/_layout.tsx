import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { LockGate } from "@/components/lock-gate";
import { AuthProvider } from "@/lib/auth";
import { persister, queryClient } from "@/lib/query";
import { scheduleDailyReview } from "@/lib/reminder";
import { useColors } from "@/lib/theme";

export default function RootLayout() {
  useEffect(() => {
    scheduleDailyReview().catch(() => {});
  }, []);

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{ persister, maxAge: 1000 * 60 * 60 * 24 * 7 }}
      // Khôi phục cache xong thì gửi các thao tác đã xếp hàng từ lần mở trước.
      onSuccess={() => queryClient.resumePausedMutations()}
    >
      <AuthProvider>
        <ThemedStatusBar />
        <LockGate>
          <Stack screenOptions={{ headerShown: false }} />
        </LockGate>
      </AuthProvider>
    </PersistQueryClientProvider>
  );
}

// Thanh trạng thái theo giao diện đã chọn trong Hồ sơ (không chỉ theo hệ thống).
function ThemedStatusBar() {
  const c = useColors();
  return <StatusBar style={c.scheme === "dark" ? "light" : "dark"} />;
}
