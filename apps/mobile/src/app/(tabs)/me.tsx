import { useState } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader, Segments } from "@/components/ui/layout";
import { NotificationBell } from "@/components/notification-bell";
import { OverviewStrip } from "@/components/overview-strip";
import { YesterdayCard } from "@/components/yesterday-card";
import { useAuth } from "@/lib/auth";
import { useColors } from "@/lib/theme";
import ProfileScreen from "./profile";
import SummaryScreen from "./summary";

type View_ = "summary" | "profile";

/** Me tab: money overview + yesterday, then Summary and Profile (settings). */
export default function MeScreen() {
  const c = useColors();
  const { session } = useAuth();
  const [view, setView] = useState<View_>("summary");
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader c={c} title="Me" subtitle={session?.user.email ?? ""} right={<NotificationBell c={c} />} />
      <Segments
        c={c}
        value={view}
        onChange={setView}
        options={[
          { id: "summary", label: "Summary" },
          { id: "profile", label: "Settings" },
        ]}
      />
      {view === "summary" ? <SummaryScreen
          embedded
          top={
            <View style={{ gap: 12 }}>
              <OverviewStrip c={c} />
              <YesterdayCard c={c} onOpen={(d) => router.navigate(`/?date=${d}` as Href)} />
            </View>
          }
        /> : <ProfileScreen embedded />}
    </SafeAreaView>
  );
}
