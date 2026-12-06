// Pure helpers for the Review screen (screens.md §4). No React, no DB.

export type Scope = 'mine' | 'ours' | 'ignore';

/** What merchant memory says about this row's merchant (merchant_rules). */
export interface Remembered {
  scope: Scope;
  categoryId: number | null;
  categoryName: string | null;
  /** "Paid from a fund?" remembered for this merchant (M5). */
  fundKey?: string | null;
}

export interface ReviewRow {
  id: number;
  date: string; // ISO yyyy-mm-dd
  amountPaise: number;
  description: string;
  accountName: string;
  /** Optional so older callers and fakes keep working; the db layer always fills them. */
  direction?: 'debit' | 'credit';
  kind?: 'spend' | 'card_emi' | 'cash' | 'refund';
  merchantKey?: string | null;
  /** A category the classifier pre-set (Fees, Fuel), shown selected on the card. */
  categoryName?: string | null;
  remembered?: Remembered | null;
}

/** Default small-payment limit: ₹200 (screens.md §4, editable in Settings later). */
export const SMALL_PAYMENT_LIMIT_PAISE = 20000;

/**
 * Splits unreviewed rows three ways (screens.md §4):
 * - prefilled: the merchant is remembered (merchant_rules), any amount;
 * - small: debits up to the limit with NO memory and no pre-set category (the batch);
 * - needsYou: everything else, one card at a time.
 * Rows the person pulled out of the batch go to Needs you.
 */
export function splitReviewQueue(
  rows: ReviewRow[],
  pulledOut: ReadonlySet<number> = new Set(),
  limitPaise: number = SMALL_PAYMENT_LIMIT_PAISE
): { prefilled: ReviewRow[]; small: ReviewRow[]; needsYou: ReviewRow[] } {
  const prefilled: ReviewRow[] = [];
  const small: ReviewRow[] = [];
  const needsYou: ReviewRow[] = [];
  for (const row of rows) {
    if (row.remembered) prefilled.push(row);
    else if (
      row.amountPaise <= limitPaise &&
      row.direction !== 'credit' &&
      (row.kind ?? 'spend') === 'spend' &&
      // A row the classifier pre-set (an IGST fee → Fees) keeps its own
      // category instead of being swept into the batch as "Daily spends".
      !row.categoryName &&
      !pulledOut.has(row.id)
    ) {
      small.push(row);
    } else needsYou.push(row);
  }
  return { prefilled, small, needsYou };
}

export type ReviewStep = 'prefilled' | 'card' | 'batch' | 'done';

/**
 * What the Review screen shows next:
 * 1. Pre-filled from last time: one tap ("Accept all") clears most rows.
 * 2. Single spends: the larger amounts, where the payee, date and note decide
 *    Mine or Ours. Putting the batch first hid all of that (owner feedback,
 *    5 Dec 2026).
 * 3. The small-payments batch, as the quick mop-up.
 */
export function reviewStep(smallCount: number, needsYouCount: number, prefilledCount = 0): ReviewStep {
  if (prefilledCount > 0) return 'prefilled';
  if (needsYouCount > 0) return 'card';
  if (smallCount > 0) return 'batch';
  return 'done';
}

const SCOPE_NAME = { mine: 'Mine', ours: 'Ours', ignore: 'Ignore' } as const;

/** Tapping a pre-filled row's pill flips Mine ↔ Ours; an ignored merchant flips to Mine. */
export function flipScope(scope: Scope): Scope {
  return scope === 'ours' ? 'mine' : scope === 'mine' ? 'ours' : 'mine';
}

/** A 10-digit phone number before the "@" means the VPA is a person, not a shop. */
function isPersonVpa(key: string | null | undefined): boolean {
  return !!key && (/^\d{10}@/.test(key) || key.startsWith('acct ••'));
}

export interface Hint {
  tone: 'mine' | 'ours' | 'neutral';
  text: string;
}

/** The hint box on a Needs-you card (screens.md §4 "Copy (hint box)"). */
export function hintFor(row: ReviewRow): Hint {
  if (row.remembered && row.remembered.scope !== 'ignore') {
    const category = row.remembered.categoryName ? ` · ${row.remembered.categoryName}` : '';
    return {
      tone: row.remembered.scope,
      text: `Remembered from last time: ${SCOPE_NAME[row.remembered.scope]}${category}`,
    };
  }
  if (row.kind === 'refund' || row.direction === 'credit') {
    return { tone: 'neutral', text: "Refund we couldn't match to a purchase. Which category should it reduce?" };
  }
  if (row.kind === 'cash') return { tone: 'neutral', text: 'Cash withdrawal. Pick what the cash was mostly for.' };
  if (isPersonVpa(row.merchantKey)) {
    return { tone: 'neutral', text: 'Payment to a person. Could be a vendor or a friend.' };
  }
  return { tone: 'neutral', text: 'New merchant, nothing remembered yet. Pick once and it sticks.' };
}

/**
 * The "{date} · {category}" sub-line of a pre-filled row. An ignored merchant
 * says so instead of a category.
 */
export function prefilledSubtitle(row: ReviewRow, scope: Scope, fundName?: string | null): string {
  const what = scope === 'ignore' ? 'Ignored last time' : (row.remembered?.categoryName ?? 'Other');
  return `${formatShortDate(row.date)} · ${what}${fundName ? ` · from ${fundName}` : ''}`;
}

/**
 * "Paid from a fund?" (screens.md §4): a shared fund means Ours, a guilt-free
 * fund means Mine. A Mine spend never touches a shared fund, so nothing about
 * it has to leave the phone (AGENTS.md rule 1).
 */
export function fundFitsScope(kind: 'normal' | 'guilt_free', scope: Scope): boolean {
  return kind === 'guilt_free' ? scope === 'mine' : scope === 'ours';
}

export const FUND_NEEDS_MINE = 'Guilt-free money is always Mine. Tap Mine to save.';
export const FUND_NEEDS_OURS = 'Spends from a shared fund are Ours, so Partner sees the fund go down. Tap Ours to save.';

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

const SCOPE_WORD = { mine: 'Mine', ours: 'Ours' } as const;

/**
 * The line shown in the action bar right after a tap, so the person can see
 * what was saved (owner feedback: "no feedback when I click Mine/Ours").
 */
export function confirmationText(
  what: { payee: string } | { count: number },
  scope: 'mine' | 'ours' | 'ignore',
  categoryName: string | null
): string {
  if ('count' in what) {
    return scope === 'ignore'
      ? `✓ ${what.count} ignored`
      : `✓ ${what.count} tagged as ${SCOPE_WORD[scope]} · ${categoryName ?? 'Other'}`;
  }
  if (scope === 'ignore') return `✓ ${what.payee} ignored`;
  return `✓ ${what.payee} → ${SCOPE_WORD[scope]} · ${categoryName ?? 'Other'}`;
}

export const NO_CATEGORY_WARNING = 'No category picked. Pick one, or tap again to save it as Other.';

/**
 * Should this Mine/Ours tap warn instead of saving? Only when no category is
 * picked and the person hasn't already been warned for this same choice:
 * the second tap saves as "Other", so review is never blocked (screens.md §4).
 */
export function shouldWarnNoCategory(
  scope: 'mine' | 'ours' | 'ignore',
  categoryName: string | null,
  alreadyWarnedFor: 'mine' | 'ours' | null
): boolean {
  if (scope === 'ignore' || categoryName) return false;
  return alreadyWarnedFor !== scope;
}
