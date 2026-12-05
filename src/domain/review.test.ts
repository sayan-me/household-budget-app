import { formatShortDate, reviewStep, splitReviewQueue, sumPaise, type ReviewRow } from './review';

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
