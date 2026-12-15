import { Text, type ColorValue } from "react-native";
import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useAuth } from "@/lib/auth";
import { useColors } from "@/lib/theme";

// Menu dưới đáy: Today / Money (Expenses + Invest) / Goals / Me (Profile + Summary). Chưa đăng nhập thì về màn đăng nhập.
export default function TabsLayout() {
  const c = useColors();
  const { session, loading } = useAuth();
  if (loading) return null;
  if (!session) return <Redirect href="/login" />;

  const icon = (glyph: string) =>
    function TabIcon({ color }: { color: ColorValue }) {
      return <Text style={{ color, fontSize: 18 }}>{glyph}</Text>;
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
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: icon("✎") }} />
      <Tabs.Screen name="money" options={{ title: "Money", tabBarIcon: icon("₫") }} />
      <Tabs.Screen name="goals" options={{ title: "Goals", tabBarIcon: icon("◎") }} />
      <Tabs.Screen name="me" options={{ title: "Me", tabBarIcon: icon("◉") }} />
      {/* Vẫn mở được từ thông báo / liên kết, nhưng không có nút riêng dưới đáy */}
      <Tabs.Screen name="expenses" options={{ href: null }} />
      <Tabs.Screen name="invest" options={{ href: null }} />
      <Tabs.Screen name="summary" options={{ href: null }} />
      <Tabs.Screen name="profile" options={{ href: null }} />
    </Tabs>
  );
}
