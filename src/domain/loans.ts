// Loans section helpers (screens.md §9 "Loans"). Pure: no React, no DB.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "42,000" / "₹42000.50" → paise; null if it isn't a positive amount. */
export function parseRupees(input: string): number | null {
  const clean = input.replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  const paise = Math.round(Number(clean) * 100);
  return paise > 0 ? paise : null;
}

/** "03/2031" or "3/2031" → "2031-03"; "" → null (no end date); anything else → undefined (invalid). */
export function parseEndMonth(input: string): string | null | undefined {
  const text = input.trim();
  if (!text) return null;
  const m = text.match(/^(\d{1,2})\s*\/\s*(\d{4})$/);
  if (!m) return undefined;
  const month = Number(m[1]);
  if (month < 1 || month > 12) return undefined;
  return `${m[2]}-${String(month).padStart(2, '0')}`;
}

/** Whole months from `today`'s month to the end month, counting the end month itself. */
export function monthsLeft(endMonth: string, today: Date): number {
  const [y, m] = endMonth.split('-').map(Number);
  const diff = (y - today.getFullYear()) * 12 + (m - 1 - today.getMonth()) + 1;
  return Math.max(0, diff);
}

/** "{Ours|Mine} · ends {Mon YYYY} · {n} months left" (screens.md §9). */
export function loanSubtitle(loan: { scope: 'mine' | 'ours'; endDate: string | null }, today: Date): string {
  const scope = loan.scope === 'ours' ? 'Ours' : 'Mine';
  if (!loan.endDate) return scope;
  const [y, m] = loan.endDate.split('-').map(Number);
  const left = monthsLeft(loan.endDate, today);
  return `${scope} · ends ${MONTHS[m - 1]} ${y} · ${left} ${left === 1 ? 'month' : 'months'} left`;
}
