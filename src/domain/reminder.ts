// The monthly Money Date reminder (screens.md §9). Pure date maths.

export type ReminderRule = 'first_sunday' | 'last_sunday' | 'first_day';

export interface Reminder {
  rule: ReminderRule;
  hour: number; // 0–23, local time
}

export const DEFAULT_REMINDER: Reminder = { rule: 'first_sunday', hour: 20 };

const RULE_TEXT: Record<ReminderRule, string> = {
  first_sunday: 'First Sunday of the month',
  last_sunday: 'Last Sunday of the month',
  first_day: '1st of the month',
};

export function reminderLabel(r: Reminder): string {
  const h = r.hour % 12 === 0 ? 12 : r.hour % 12;
  return `${RULE_TEXT[r.rule]}, ${h} ${r.hour < 12 ? 'AM' : 'PM'}`;
}

/** The reminder's date in a given month (local time). */
export function reminderIn(year: number, month0: number, r: Reminder): Date {
  if (r.rule === 'first_day') return new Date(year, month0, 1, r.hour, 0, 0, 0);
  if (r.rule === 'first_sunday') {
    const first = new Date(year, month0, 1);
    const day = 1 + ((7 - first.getDay()) % 7);
    return new Date(year, month0, day, r.hour, 0, 0, 0);
  }
  const last = new Date(year, month0 + 1, 0);
  return new Date(year, month0, last.getDate() - last.getDay(), r.hour, 0, 0, 0);
}

/** The next `count` reminder times strictly after `from`. */
export function nextReminders(r: Reminder, from: Date, count: number): Date[] {
  const out: Date[] = [];
  let y = from.getFullYear();
  let m = from.getMonth();
  while (out.length < count) {
    const d = reminderIn(y, m, r);
    if (d > from) out.push(d);
    m++;
    if (m === 12) {
      m = 0;
      y++;
    }
  }
  return out;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Sun, 7 Dec" (logic §1). */
export function reminderDate(d: Date): string {
  return `${DAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
