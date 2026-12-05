// Pure helpers for the Review screen (screens.md §4). No React, no DB.

export interface ReviewRow {
  id: number;
  date: string; // ISO yyyy-mm-dd
  amountPaise: number;
  description: string;
  accountName: string;
}

/** Default small-payment limit: ₹200 (screens.md §4, editable in Settings later). */
export const SMALL_PAYMENT_LIMIT_PAISE = 20000;

/**
 * Splits unreviewed spends into the small-payments batch and the one-at-a-time
 * "Needs you" cards. Rows the person pulled out of the batch go to Needs you.
 * Merchant memory (pre-filled section) isn't built yet, so nothing is excluded
 * for having a remembered merchant.
 */
export function splitReviewQueue(
  rows: ReviewRow[],
  pulledOut: ReadonlySet<number> = new Set(),
  limitPaise: number = SMALL_PAYMENT_LIMIT_PAISE
): { small: ReviewRow[]; needsYou: ReviewRow[] } {
  const small: ReviewRow[] = [];
  const needsYou: ReviewRow[] = [];
  for (const row of rows) {
    if (row.amountPaise <= limitPaise && !pulledOut.has(row.id)) small.push(row);
    else needsYou.push(row);
  }
  return { small, needsYou };
}

export type ReviewStep = 'card' | 'batch' | 'done';

/**
 * What the Review screen shows next. Single spends come before the
 * small-payments batch: they're the larger amounts, where the payee, date and
 * note decide Mine or Ours, and putting the batch first hid all of that
 * (owner feedback, 5 Dec 2026).
 */
export function reviewStep(smallCount: number, needsYouCount: number): ReviewStep {
  if (needsYouCount > 0) return 'card';
  if (smallCount > 0) return 'batch';
  return 'done';
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-09-03" → "Thu 3 Sep". Computed in UTC so the phone's time zone can't shift the day. */
export function formatShortDate(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const weekday = new Date(Date.UTC(y, mo - 1, d)).getUTCDay();
  return `${DAYS[weekday]} ${d} ${MONTHS[mo - 1]}`;
}

export function sumPaise(rows: { amountPaise: number }[]): number {
  return rows.reduce((total, row) => total + row.amountPaise, 0);
}
