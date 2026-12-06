/**
 * @jest-environment node
 */
// M3 merchant memory, the Pre-filled list and "sorted for you", on REAL
// SQLite with the real import path and the synthetic savings fixture.
// Includes AGENTS.md M3 "Done when": in a simulated month 2, ≥ 80% of the
// debits are pre-filled or batched.

import { eq } from 'drizzle-orm';

import { openRealDb, type RealDb } from './testing/realDb';
import { accounts, categories, merchantRules, transactions } from './schema';
import { acceptPrefilled, commitReview, countUnreviewed, listAutoSorted, listUnreviewed, sendToReview, undoReview } from './review';
import { importRows } from '../import/persist';
import { fixtureRows } from '../import/testing/fixtures';
import { splitReviewQueue } from '../domain/review';
import { summariseSorted } from '../domain/sorted';
import type { NormalisedRow } from '../import/types';

let mockDb: RealDb;
jest.mock('./index', () => ({ getDb: () => mockDb }));
jest.mock('../db', () => ({ getDb: () => mockDb }));

let accountId: number;
beforeEach(() => {
  mockDb = openRealDb().db;
  accountId = mockDb
    .insert(accounts)
    .values({ owner: 'me', name: 'HDFC savings', bankId: 'hdfc', type: 'bank' })
    .returning({ id: accounts.id })
    .get().id;
});

const categoryId = (name: string) => mockDb.select().from(categories).where(eq(categories.name, name)).get()!.id;
const upi = (date: string, payee: string, vpa: string, rupees: number, ref: string): NormalisedRow => ({
  date,
  description: `UPI-${payee}-${vpa}-HDFC0000001-${ref}-UPI`,
  amountPaise: rupees * 100,
  direction: 'debit',
});

/** Reviews everything waiting the way a person would: each card once, then the batch. */
function reviewAll() {
  const { prefilled, small, needsYou } = splitReviewQueue(listUnreviewed());
  acceptPrefilled(prefilled.map((r) => ({ id: r.id, scope: r.remembered!.scope, categoryId: r.remembered!.categoryId, flipped: false })));
  for (const row of needsYou) commitReview([row.id], 'ours', categoryId('Groceries'), [], { remember: true });
  commitReview(small.map((r) => r.id), 'ours', categoryId('Daily spends'));
}

describe('merchant memory', () => {
  it('a single-card choice comes back pre-filled for the same VPA next month', async () => {
    await importRows(accountId, [upi('2026-08-03', 'SWIGGY', 'swiggy.payu@hdfcbank', 1074, '111111111111')]);
    const [card] = listUnreviewed();
    commitReview([card.id], 'mine', categoryId('Eating out'), [], { remember: true });

    await importRows(accountId, [upi('2026-09-03', 'SWIGGY LTD', 'swiggy.payu@hdfcbank', 80, '222222222222')]);
    const [next] = listUnreviewed();
    expect(next.remembered).toEqual({ scope: 'mine', categoryId: categoryId('Eating out'), categoryName: 'Eating out', fundKey: null });
    expect(splitReviewQueue([next]).prefilled).toHaveLength(1);
  });

  it('the small-payments batch does NOT create memory (one-off QR payees)', async () => {
    await importRows(accountId, [upi('2026-08-03', 'TEA STALL', 'q118822991@ybl', 20, '111111111111')]);
    commitReview(listUnreviewed().map((r) => r.id), 'ours', categoryId('Daily spends'));
    expect(mockDb.select().from(merchantRules).all()).toEqual([]);
  });

  it('the most recent choice wins when a merchant was Mine once and Ours once', async () => {
    await importRows(accountId, [
      upi('2026-08-03', 'ZEPTO', 'zeptoonline@ybl', 900, '111111111111'),
      upi('2026-08-04', 'ZEPTO', 'zeptoonline@ybl', 950, '222222222222'),
    ]);
    const [a, b] = listUnreviewed();
    commitReview([a.id], 'mine', categoryId('Groceries'), [], { remember: true });
    commitReview([b.id], 'ours', categoryId('Groceries'), [], { remember: true });
    expect(mockDb.select().from(merchantRules).all()).toEqual([
      { merchantKey: 'zeptoonline@ybl', scope: 'ours', categoryId: categoryId('Groceries'), fundId: null, fundKey: null },
    ]);
  });

  it('Undo restores the memory as it was (and the classifier pre-set category)', async () => {
    await importRows(accountId, [upi('2026-08-03', 'ZEPTO', 'zeptoonline@ybl', 900, '111111111111')]);
    const [row] = listUnreviewed();
    const undo = commitReview([row.id], 'mine', categoryId('Groceries'), [], { remember: true });
    undoReview(undo);
    expect(mockDb.select().from(merchantRules).all()).toEqual([]);
    expect(listUnreviewed()).toHaveLength(1);
  });

  it('Accept all keeps each row’s own tags; a flipped pill updates memory', async () => {
    mockDb.insert(merchantRules).values([
      { merchantKey: 'zeptoonline@ybl', scope: 'ours', categoryId: categoryId('Groceries') },
      { merchantKey: 'swiggy.payu@hdfcbank', scope: 'ours', categoryId: categoryId('Eating out') },
    ]).run();
    await importRows(accountId, [
      upi('2026-09-03', 'ZEPTO', 'zeptoonline@ybl', 900, '111111111111'),
      upi('2026-09-04', 'SWIGGY', 'swiggy.payu@hdfcbank', 600, '222222222222'),
    ]);
    const [zepto, swiggy] = listUnreviewed();
    const undo = acceptPrefilled([
      { id: zepto.id, scope: 'ours', categoryId: zepto.remembered!.categoryId, flipped: false },
      { id: swiggy.id, scope: 'mine', categoryId: swiggy.remembered!.categoryId, flipped: true },
    ]);
    const tagged = mockDb.select().from(transactions).all().map((t) => [t.scope, t.categoryId]);
    expect(tagged).toEqual([
      ['ours', categoryId('Groceries')],
      ['mine', categoryId('Eating out')],
    ]);
    expect(mockDb.select().from(merchantRules).where(eq(merchantRules.merchantKey, 'swiggy.payu@hdfcbank')).get()?.scope).toBe('mine');

    undoReview(undo);
    expect(mockDb.select().from(merchantRules).where(eq(merchantRules.merchantKey, 'swiggy.payu@hdfcbank')).get()?.scope).toBe('ours');
  });
});

describe('countUnreviewed', () => {
  // Bug (found in the browser test, 6 Dec 2026): Import's "Next: review N
  // spends" counted every unreviewed debit, including the card bill, own
  // transfer and loan EMI that never reach Review.
  it('counts only rows the Review screen will show', async () => {
    const rows = (await fixtureRows('hdfc_savings_sample.csv')).filter((r) => r.date < '2026-09-01');
    await importRows(accountId, rows);
    const debits = rows.filter((r) => r.direction === 'debit').length;
    expect(countUnreviewed()).toBe(listUnreviewed().length);
    expect(countUnreviewed()).toBe(debits - 3);
  });
});

describe('sorted for you', () => {
  it('lists what the classifier kept out of review, and a row can be sent back', async () => {
    const rows = (await fixtureRows('hdfc_savings_sample.csv')).filter((r) => r.date < '2026-09-01');
    await importRows(accountId, rows);
    const { lines } = summariseSorted(listAutoSorted());
    expect(lines.map((l) => l.text)).toEqual([
      '1 transfer between your own accounts',
      '1 credit card bill payment (not spend)',
      '1 income credit',
      '1 loan EMI',
    ]);

    const before = listUnreviewed().length;
    const ft = lines[0].rows[0];
    sendToReview(ft.id);
    expect(listUnreviewed()).toHaveLength(before + 1);
    expect(listAutoSorted().map((r) => r.id)).not.toContain(ft.id);
  });
});

describe('M3 done-when: simulated month 2 on the savings fixture', () => {
  it('≥ 80% of September debits are pre-filled or in the small batch after reviewing August', async () => {
    const all = await fixtureRows('hdfc_savings_sample.csv');
    await importRows(accountId, all.filter((r) => r.date < '2026-09-01'));
    reviewAll();
    expect(listUnreviewed()).toEqual([]);

    await importRows(accountId, all.filter((r) => r.date >= '2026-09-01' && r.date < '2026-10-01'));
    const septemberDebits = all.filter((r) => r.date.startsWith('2026-09') && r.direction === 'debit').length;
    const { prefilled, small, needsYou } = splitReviewQueue(listUnreviewed());

    // Card bill, own transfer and home-loan EMI never reach review.
    expect(prefilled.length + small.length + needsYou.length).toBe(septemberDebits - 3);
    const share = (prefilled.length + small.length) / septemberDebits;
    expect(share).toBeGreaterThanOrEqual(0.8);
    expect(needsYou.length / septemberDebits).toBeLessThanOrEqual(0.2);
  });
});
