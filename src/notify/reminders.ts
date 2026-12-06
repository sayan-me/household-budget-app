// Local Money Date reminders (expo-notifications, local only). Both phones
// read the same shared reminder setting and schedule their own copies.
import * as Notifications from 'expo-notifications';

import { nextReminders, type Reminder } from '../domain/reminder';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Replaces all scheduled reminders. Returns false if notifications aren't allowed. */
export async function scheduleReminders(reminder: Reminder | null, now = new Date()): Promise<boolean> {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!reminder) return true;
  const perm = await Notifications.getPermissionsAsync();
  const granted = perm.granted || (perm.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
  if (!granted) return false;
  for (const date of nextReminders(reminder, now, 12)) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Money Date tonight', body: '15 minutes together: import, review, split, talk.', data: { url: 'moneydate://' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
    });
  }
  return true;
}
