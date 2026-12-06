import { addMonths, defaultMonth, lastMonths, monthName, shortMonthName } from './months';

it('names months', () => {
  expect(monthName('2026-11')).toBe('November');
  expect(shortMonthName('2026-03')).toBe('Mar');
});
it('adds months across years', () => {
  expect(addMonths('2026-12', 3)).toBe('2027-03');
  expect(addMonths('2026-01', -1)).toBe('2025-12');
  expect(lastMonths('2026-02', 3)).toEqual(['2026-02', '2026-01', '2025-12']);
});
it('defaults to the newest month with data, else last month', () => {
  expect(defaultMonth(['2026-10', '2026-11'], new Date(2026, 11, 6))).toBe('2026-11');
  expect(defaultMonth([], new Date(2026, 11, 6))).toBe('2026-11');
});
