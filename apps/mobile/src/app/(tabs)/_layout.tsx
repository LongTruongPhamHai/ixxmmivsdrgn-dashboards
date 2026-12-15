import { Text, type ColorValue } from "react-native";
import { Redirect } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useAuth } from "@/lib/auth";
import { useColors } from "@/lib/theme";

// Menu dưới đáy: Hôm nay / Chi tiêu / Tổng kết / Hồ sơ. Chưa đăng nhập thì về màn đăng nhập.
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
        tabBarStyle: { backgroundColor: c.card, borderTopColor: c.border },
        sceneStyle: { backgroundColor: c.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Today", tabBarIcon: icon("✎") }} />
      <Tabs.Screen name="expenses" options={{ title: "Expenses", tabBarIcon: icon("₫") }} />
      <Tabs.Screen name="invest" options={{ title: "Invest", tabBarIcon: icon("↗") }} />
      <Tabs.Screen name="goals" options={{ title: "Goals", tabBarIcon: icon("◎") }} />
      <Tabs.Screen name="summary" options={{ title: "Summary", tabBarIcon: icon("▤") }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: icon("◉") }} />
    </Tabs>
  );
}
