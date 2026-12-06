// The web test build has no local notifications; settings still save.
import type { Reminder } from '../domain/reminder';

export async function scheduleReminders(_reminder: Reminder | null): Promise<boolean> {
  return true;
}
