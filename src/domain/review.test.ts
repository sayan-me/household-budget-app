import {
  confirmationText,
  fundFitsScope,
  flipScope,
  formatShortDate,
  hintFor,
  prefilledSubtitle,
  reviewStep,
  shouldWarnNoCategory,
  splitReviewQueue,
  sumPaise,
  type ReviewRow,
} from './review';

const row = (id: number, amountPaise: number): ReviewRow => ({
  id,
  date: '2026-09-03',
  amountPaise,
  description: 'UPI-SHOP-SHOP@YBL-YESB0YBLUPI-123456789012-REMARK',
  accountName: 'HDFC savings',
});

describe('splitReviewQueue', () => {
  it('₹200 or less goes to the batch, above it needs you', () => {
    const { small, needsYou } = splitReviewQueue([row(1, 20000), row(2, 20001), row(3, 3500)]);
    expect(small.map((r) => r.id)).toEqual([1, 3]);
    expect(needsYou.map((r) => r.id)).toEqual([2]);
  });

  it('a row pulled out of the batch becomes a Needs you card', () => {
    const { small, needsYou } = splitReviewQueue([row(1, 9000), row(2, 9000)], new Set([2]));
    expect(small.map((r) => r.id)).toEqual([1]);
    expect(needsYou.map((r) => r.id)).toEqual([2]);
  });
});

describe('formatShortDate', () => {
  it('weekday, day, month', () => {
    expect(formatShortDate('2026-09-03')).toBe('Thu 3 Sep');
    expect(formatShortDate('2026-12-31')).toBe('Thu 31 Dec');
  });
  it('leaves anything unexpected alone', () => {
    expect(formatShortDate('03/09/26')).toBe('03/09/26');
  });
});

it('sumPaise', () => {
  expect(sumPaise([row(1, 100), row(2, 250)])).toBe(350);
});

describe('reviewStep (regression: batch-first hid every payee and date)', () => {
  it('single spends come before the small-payments batch', () => {
    expect(reviewStep(222, 185)).toBe('card');
  });
  it('the batch comes once the single spends are done', () => {
    expect(reviewStep(222, 0)).toBe('batch');
  });
  it('done when nothing is left', () => {
    expect(reviewStep(0, 0)).toBe('done');
  });
});

describe('confirmationText (regression: no feedback after tapping Mine/Ours)', () => {
  it('names the payee, scope and category', () => {
    expect(confirmationText({ payee: 'Green Leaf Cafe' }, 'mine', 'Eating out')).toBe(
      '✓ Green Leaf Cafe → Mine · Eating out'
    );
    expect(confirmationText({ payee: 'Green Leaf Cafe' }, 'ours', null)).toBe('✓ Green Leaf Cafe → Ours · Other');
    expect(confirmationText({ payee: 'Green Leaf Cafe' }, 'ignore', null)).toBe('✓ Green Leaf Cafe ignored');
  });
  it('batch wording', () => {
    expect(confirmationText({ count: 222 }, 'ours', 'Daily spends')).toBe('✓ 222 tagged as Ours · Daily spends');
  });
});

describe('shouldWarnNoCategory (regression: spends saved with no category, silently)', () => {
  it('warns on the first Mine/Ours tap without a category', () => {
    expect(shouldWarnNoCategory('mine', null, null)).toBe(true);
  });
  it('a second tap on the same choice saves (as Other): never blocks', () => {
    expect(shouldWarnNoCategory('mine', null, 'mine')).toBe(false);
  });
  it('switching to the other choice warns again', () => {
    expect(shouldWarnNoCategory('ours', null, 'mine')).toBe(true);
  });
  it('no warning with a category, or for Ignore', () => {
    expect(shouldWarnNoCategory('ours', 'Fuel', null)).toBe(false);
    expect(shouldWarnNoCategory('ignore', null, null)).toBe(false);
  });
});

describe('merchant memory in the queue (M3)', () => {
  const remembered = { scope: 'ours' as const, categoryId: 1, categoryName: 'Groceries' };

  it('a remembered merchant goes to Pre-filled at any amount, even under ₹200', () => {
    const q = splitReviewQueue([{ ...row(1, 5000), remembered }, { ...row(2, 50000), remembered }, row(3, 5000)]);
    expect(q.prefilled.map((r) => r.id)).toEqual([1, 2]);
    expect(q.small.map((r) => r.id)).toEqual([3]);
    expect(q.needsYou).toEqual([]);
  });

  it('cash, refunds and card EMI never go into the small batch', () => {
    const q = splitReviewQueue([
      { ...row(1, 5000), kind: 'cash' },
      { ...row(2, 5000), kind: 'refund', direction: 'credit' },
      { ...row(3, 5000), kind: 'card_emi' },
    ]);
    expect(q.small).toEqual([]);
    expect(q.needsYou.map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it('a small fee the classifier pre-set as Fees is not swept into the batch', () => {
    const q = splitReviewQueue([{ ...row(1, 7421), categoryName: 'Fees' }]);
    expect(q.small).toEqual([]);
    expect(q.needsYou.map((r) => r.id)).toEqual([1]);
  });

  it('Pre-filled comes first: one tap clears most of the month', () => {
    expect(reviewStep(222, 185, 40)).toBe('prefilled');
    expect(reviewStep(222, 185, 0)).toBe('card');
  });

  it('flipScope: Mine ↔ Ours, an ignored merchant flips to Mine', () => {
    expect(flipScope('ours')).toBe('mine');
    expect(flipScope('mine')).toBe('ours');
    expect(flipScope('ignore')).toBe('mine');
  });

  it('prefilledSubtitle shows date and remembered category', () => {
    expect(prefilledSubtitle({ ...row(1, 5000), remembered }, 'ours')).toBe('Thu 3 Sep · Groceries');
    expect(prefilledSubtitle({ ...row(1, 5000), remembered: { ...remembered, scope: 'ignore' } }, 'ignore')).toBe(
      'Thu 3 Sep · Ignored last time'
    );
  });
});

describe('hintFor (screens.md §4 hint box copy)', () => {
  it('remembered merchant, tinted with its scope', () => {
    expect(hintFor({ ...row(1, 5000), remembered: { scope: 'mine', categoryId: 2, categoryName: 'Eating out' } })).toEqual({
      tone: 'mine',
      text: 'Remembered from last time: Mine · Eating out',
    });
  });

  it('new merchant', () => {
    expect(hintFor({ ...row(1, 50000), merchantKey: 'shop@ybl' }).text).toBe(
      'New merchant, nothing remembered yet. Pick once and it sticks.'
    );
  });

  it('UPI to a person (phone-number VPA)', () => {
    expect(hintFor({ ...row(1, 50000), merchantKey: '9800011122@ybl' }).text).toBe(
      'Payment to a person. Could be a vendor or a friend.'
    );
  });

  it('ATM cash', () => {
    expect(hintFor({ ...row(1, 200000), kind: 'cash' }).text).toBe('Cash withdrawal. Pick what the cash was mostly for.');
  });

  it('unmatched refund', () => {
    expect(hintFor({ ...row(1, 50000), kind: 'refund', direction: 'credit' }).text).toBe(
      "Refund we couldn't match to a purchase. Which category should it reduce?"
    );
  });
});

describe('Paid from a fund? (M5)', () => {
  it('shared funds go with Ours, guilt-free with Mine', () => {
    expect(fundFitsScope('normal', 'ours')).toBe(true);
    expect(fundFitsScope('normal', 'mine')).toBe(false);
    expect(fundFitsScope('guilt_free', 'mine')).toBe(true);
    expect(fundFitsScope('guilt_free', 'ours')).toBe(false);
  });
  it('pre-filled sub-line names the fund', () => {
    const row = { id: 1, date: '2026-11-10', amountPaise: 100, description: 'x', accountName: 'a', remembered: { scope: 'ours' as const, categoryId: 1, categoryName: 'Health' } };
    expect(prefilledSubtitle(row, 'ours', 'Doctor')).toBe('Tue 10 Nov · Health · from Doctor');
  });
});
