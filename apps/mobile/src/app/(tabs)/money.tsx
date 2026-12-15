import { useState } from "react";
import { SafeAreaView } from "react-native-safe-area-context";
import { ScreenHeader, Segments } from "@/components/ui/layout";
import { NotificationBell } from "@/components/notification-bell";
import { useColors } from "@/lib/theme";
import ExpensesScreen from "./expenses";
import InvestScreen from "./invest";

type View = "expenses" | "invest";

/** Money tab: Expenses and Investments under one title. */
export default function MoneyScreen() {
  const c = useColors();
  const [view, setView] = useState<View>("expenses");
  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScreenHeader
        c={c}
        title="Money"
        subtitle={view === "expenses" ? "Income and spending by month" : "Stocks, funds, savings, gold, crypto"}
        right={<NotificationBell c={c} />}
      />
      <Segments
        c={c}
        value={view}
        onChange={setView}
        options={[
          { id: "expenses", label: "Expenses" },
          { id: "invest", label: "Invest" },
        ]}
      />
      {view === "expenses" ? <ExpensesScreen embedded /> : <InvestScreen embedded />}
    </SafeAreaView>
  );
}
