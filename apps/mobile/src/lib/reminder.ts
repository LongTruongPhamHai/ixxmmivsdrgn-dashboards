import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { supabase } from "./supabase";

const CHANNEL = "review";
const PAY_CHANNEL = "payday";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

/** Đặt (lại) lời nhắc viết review lúc 21:30 mỗi ngày. Gọi mỗi lần mở app, an toàn khi gọi lặp. */
export async function scheduleDailyReview(hour = 21, minute = 30) {
  if (Platform.OS === "web") return;

  // Android: phải có channel trước thì hộp thoại xin quyền mới hiện.
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: "End-of-day review reminder",
    importance: Notifications.AndroidImportance.DEFAULT,
  });

  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return;

  await Notifications.cancelScheduledNotificationAsync("daily-review").catch(() => {});
  await Notifications.scheduleNotificationAsync({
    identifier: "daily-review",
    content: { title: "Write today's review", body: "What got done, what got stuck, what is next?" },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: CHANNEL,
    },
  });
}

/**
 * Nhắc kê khai thu nhập mỗi tháng vào ngày nhận (9:00). Gọi lại sau khi đổi ngày nhận.
 * Tháng ngắn hơn ngày nhận thì Android bỏ qua, nên ngày > 28 được nhắc vào ngày 28.
 */
export async function syncPayReminders() {
  if (Platform.OS === "web") return;
  const { data } = await supabase
    .from("money_categories")
    .select("id, name, icon, pay_day, pay_day_to")
    .eq("kind", "income")
    .is("deleted_at", null)
    .not("pay_day", "is", null);
  const cats = (data ?? []) as { id: string; name: string; icon: string; pay_day: number; pay_day_to: number | null }[];

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled.filter((n) => n.identifier.startsWith("pay-")).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  if (!cats.length) return;

  await Notifications.setNotificationChannelAsync(PAY_CHANNEL, {
    name: "Payday reminder",
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return;

  for (const c of cats) {
    await Notifications.scheduleNotificationAsync({
      identifier: `pay-${c.id}`,
      content: { title: `Payday: ${c.icon} ${c.name}`, body: c.pay_day_to ? `Usually arrives day ${c.pay_day}–${c.pay_day_to}. Log it in Expenses once it is in.` : "Log this month's income in Expenses." },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
        day: Math.min(c.pay_day, 28),
        hour: 9,
        minute: 0,
        channelId: PAY_CHANNEL,
      },
    });
  }
}

/** Nhắc xem lại lãi/lỗ đầu tư: ngày 1 hằng tháng lúc 20:00, chỉ khi có khoản đầu tư đang mở. */
export async function syncInvestReminder(hasHoldings: boolean) {
  if (Platform.OS === "web") return;
  await Notifications.cancelScheduledNotificationAsync("invest-review").catch(() => {});
  if (!hasHoldings) return;
  await Notifications.setNotificationChannelAsync("invest", { name: "Investment check", importance: Notifications.AndroidImportance.DEFAULT });
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return;
  await Notifications.scheduleNotificationAsync({
    identifier: "invest-review",
    content: { title: "📊 Monthly investment check", body: "Update your prices in Invest to see this month's profit / loss." },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.MONTHLY, day: 1, hour: 20, minute: 0, channelId: "invest" },
  });
}
