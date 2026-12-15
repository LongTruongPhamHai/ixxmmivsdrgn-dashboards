import type { ColorValue } from "react-native";
import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useAuth } from "@/lib/auth";
import { useColors } from "@/lib/theme";
import { NotebookPen, Wallet, Target, UserRound } from "lucide-react-native";
import { Icon, type LucideIcon } from "@/components/ui/icon";

// Menu dưới đáy: Today / Money (Expenses + Invest) / Goals / Me (Profile + Summary). Chưa đăng nhập thì về màn đăng nhập.
export default function TabsLayout() {
  const c = useColors();
  const { session, loading } = useAuth();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;

  const icon = (I: LucideIcon) =>
    function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
      return <Icon as={I} color={color} size={22} strokeWidth={focused ? 2.25 : 1.75} />;
    };

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: "shift", // chuyển tab: trượt + mờ dần
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.subtle,
        tabBarStyle: { backgroundColor: c.bg, borderTopColor: c.border},
        tabBarLabelStyle: { fontSize: 11, fontWeight: "600" },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: icon(NotebookPen) }} />
      <Tabs.Screen name="money" options={{ title: "Money", tabBarIcon: icon(Wallet) }} />
      <Tabs.Screen name="goals" options={{ title: "Goals", tabBarIcon: icon(Target) }} />
      <Tabs.Screen name="me" options={{ title: "Me", tabBarIcon: icon(UserRound) }} />
      {/* Vẫn mở được từ thông báo / liên kết, nhưng không có nút riêng dưới đáy */}
      <Tabs.Screen name="expenses" options={{ href: null }} />
      <Tabs.Screen name="invest" options={{ href: null }} />
      <Tabs.Screen name="summary" options={{ href: null }} />
      <Tabs.Screen name="profile" options={{ href: null }} />
    </Tabs>
  );
}
