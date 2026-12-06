// Month keys are 'YYYY-MM'. Names in English, day-month order (logic §1).

const NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function monthKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function monthName(key: string): string {
  return NAMES[Number(key.slice(5, 7)) - 1] ?? key;
}

export function shortMonthName(key: string): string {
  return monthName(key).slice(0, 3);
}

export function addMonths(key: string, n: number): string {
  const y = Number(key.slice(0, 4));
  const m = Number(key.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, '0')}`;
}

/** The last n months, newest first, ending at `latest`. */
export function lastMonths(latest: string, n: number): string[] {
  return Array.from({ length: n }, (_, i) => addMonths(latest, -i));
}

/** Money Date looks at the month whose statements are in: the newest with data, else last month. */
export function defaultMonth(monthsWithData: string[], today: Date): string {
  const sorted = [...monthsWithData].sort().reverse();
  return sorted[0] ?? addMonths(monthKey(today), -1);
}
