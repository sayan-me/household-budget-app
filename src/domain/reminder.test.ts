import { nextReminders, reminderDate, reminderIn, reminderLabel } from './reminder';

it('first Sunday, last Sunday, 1st of the month', () => {
  expect(reminderIn(2026, 11, { rule: 'first_sunday', hour: 20 })).toEqual(new Date(2026, 11, 6, 20));
  expect(reminderIn(2027, 0, { rule: 'first_sunday', hour: 20 })).toEqual(new Date(2027, 0, 3, 20));
  expect(reminderIn(2026, 10, { rule: 'first_sunday', hour: 20 })).toEqual(new Date(2026, 10, 1, 20)); // Nov 1 is a Sunday
  expect(reminderIn(2026, 11, { rule: 'last_sunday', hour: 20 })).toEqual(new Date(2026, 11, 27, 20));
  expect(reminderIn(2026, 11, { rule: 'first_day', hour: 9 })).toEqual(new Date(2026, 11, 1, 9));
});

it('next reminders skip one already past today', () => {
  const r = { rule: 'first_sunday' as const, hour: 20 };
  expect(nextReminders(r, new Date(2026, 11, 6, 21), 2)).toEqual([new Date(2027, 0, 3, 20), new Date(2027, 1, 7, 20)]);
  expect(nextReminders(r, new Date(2026, 11, 6, 19), 1)).toEqual([new Date(2026, 11, 6, 20)]);
});

it('copy', () => {
  expect(reminderLabel({ rule: 'first_sunday', hour: 20 })).toBe('First Sunday of the month, 8 PM');
  expect(reminderDate(new Date(2026, 11, 6))).toBe('Sun, 6 Dec');
});
