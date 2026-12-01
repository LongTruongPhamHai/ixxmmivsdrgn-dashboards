import { Platform } from "react-native";
import * as Notifications from "expo-notifications";

const CHANNEL = "review";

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
    name: "Nhắc review cuối ngày",
    importance: Notifications.AndroidImportance.DEFAULT,
  });

  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== "granted") return;

  await Notifications.cancelAllScheduledNotificationsAsync();
  await Notifications.scheduleNotificationAsync({
    content: { title: "Viết review hôm nay", body: "Làm được gì, vướng gì, mai làm gì?" },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DAILY,
      hour,
      minute,
      channelId: CHANNEL,
    },
  });
}
