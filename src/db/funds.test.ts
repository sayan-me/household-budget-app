/**
 * @jest-environment node
 */
// M5 on real SQLite: contribution inputs for a month (logic §2), fund
// balances (logic §4) incl. the guilt-free privacy rule, and "Paid from a
// fund?" through Review, Undo and merchant memory.

import { eq } from 'drizzle-orm';

import { openRealDb, type RealDb } from './testing/realDb';
import { accounts, categories, loans, sharedCache, transactions } from './schema';
import { commitReview, listUnreviewed, undoReview } from './review';
import { addAllocation, addFund, dropUnsentAllocation, allocationFor, AllocationExistsError, putItem, type TopUpData } from './household';
import { fundViews } from './funds';
import { contributionBreakdown, monthsWithData, spendsFor, totalFor } from './month';
import { importRows } from '../import/persist';
import { contribution } from '../domain/savings';
import { defaultMonth } from '../domain/months';
import { householdMonths } from './savings';
import type { NormalisedRow } from '../import/types';

let mockDb: RealDb;
jest.mock('./index', () => ({ getDb: () => mockDb }));
jest.mock('../db', () => ({ getDb: () => mockDb }));

const R = (r: number) => r * 100;
let accountId: number;
beforeEach(() => {
  mockDb = openRealDb().db;
  accountId = mockDb.insert(accounts).values({ owner: 'me', name: 'HDFC savings', bankId: 'hdfc', type: 'bank' }).returning().get().id;
});
const cat = (name: string) => mockDb.select().from(categories).where(eq(categories.name, name)).get()!.id;
const upi = (date: string, payee: string, vpa: string, rupees: number, ref: string, direction: 'debit' | 'credit' = 'debit'): NormalisedRow => ({
  date,
  description: `UPI-${payee}-${vpa}-HDFC0000001-${ref}-UPI`,
  amountPaise: R(rupees),
  direction,
});

describe('contributionBreakdown (logic §2 inputs)', () => {
  it('November worked example: ₹1,20,000 − ₹14,230 − ₹60,930 − ₹42,000 = ₹2,840', async () => {
    mockDb.insert(loans).values({ name: 'Home loan', emiAmountPaise: R(42000), scope: 'ours' }).run();
    await importRows(accountId, [
      { date: '2026-11-01', description: 'NEFT CR-ACME CORP-SALARY NOV', amountPaise: R(120000), direction: 'credit' },
      { date: '2026-11-05', description: 'ACH D- HDFC HOME LOAN-123456', amountPaise: R(42000), direction: 'debit' },
      upi('2026-11-06', 'MYNTRA', 'myntra@icici', 14230, '100000000001'),
      upi('2026-11-07', 'BIGBASKET', 'bigbasket@hdfc', 60930, '100000000002'),
      { date: '2026-11-08', description: 'IMPS-SELF-TRANSFER TO SBI-SELF', amountPaise: R(50000), direction: 'debit' },
    ]);
    const [myntra, bb] = listUnreviewed();
    commitReview([myntra.id], 'mine', cat('Shopping'));
    commitReview([bb.id], 'ours', cat('Groceries'));
    const b = contributionBreakdown('2026-11');
    expect(b).toMatchObject({ incomePaise: R(120000), incomeCredits: 1, minePaise: R(14230), oursPaidPaise: R(60930), emiPaise: R(42000) });
    expect(b.emis).toEqual([{ name: 'Home loan', paise: R(42000) }]);
    expect(contribution(b)).toBe(R(2840));
    expect(monthsWithData()).toEqual(['2026-11']);
  });

  it('a refund linked to the purchase is netted into it', async () => {
    await importRows(accountId, [
      upi('2026-11-06', 'MYNTRA', 'myntra@icici', 2000, '100000000001'),
      { date: '2026-11-09', description: 'REV-UPI-MYNTRA-myntra@icici-HDFC0000001-100000000001-UPI', amountPaise: R(500), direction: 'credit' },
    ]);
    commitReview([listUnreviewed()[0].id], 'mine', cat('Shopping'));
    expect(spendsFor('2026-11', 'mine')[0].netPaise).toBe(R(1500));
    expect(totalFor('2026-11', 'mine')).toBe(R(1500));
  });
});

describe('fund balances (logic §4)', () => {
  it('opening + allocations − withdrawals; Paid from a fund through Review and Undo', async () => {
    const doctor = addFund({ name: 'Doctor', weight: 2, monthlyTargetPaise: null, openingPaise: R(5000), kind: 'normal', ownerId: null });
    addAllocation({ month: '2026-11', amountPaise: R(2500), shares: [{ fundId: doctor, sharePaise: R(2500) }], createdBy: 'me' });
    await importRows(accountId, [upi('2026-11-10', 'APOLLO PHARMACY', 'apollo@icici', 1220, '100000000003')]);
    const undo = commitReview([listUnreviewed()[0].id], 'ours', cat('Health'), [], { remember: true, fundKey: doctor });
    expect(fundViews('me')[0]).toMatchObject({ balancePaise: R(6280), overdrawn: false });
    expect(fundViews('me')[0].lastWithdrawal).toMatchObject({ payee: 'Apollo Pharmacy', amountPaise: R(1220) });
    undoReview(undo);
    expect(fundViews('me')[0].balancePaise).toBe(R(7500));
    expect(mockDb.select().from(transactions).get()!.fundKey).toBeNull();
  });

  it('remembers the fund for the merchant', async () => {
    const doctor = addFund({ name: 'Doctor', weight: 2, monthlyTargetPaise: null, openingPaise: 0, kind: 'normal', ownerId: null });
    await importRows(accountId, [upi('2026-11-10', 'APOLLO', 'apollo@icici', 100, '100000000003')]);
    commitReview([listUnreviewed()[0].id], 'ours', cat('Health'), [], { remember: true, fundKey: doctor });
    await importRows(accountId, [upi('2026-12-10', 'APOLLO', 'apollo@icici', 200, '100000000004')]);
    expect(listUnreviewed()[0].remembered?.fundKey).toBe(doctor);
  });

  it("partner's Ours withdrawals count; partner's guilt-free fund shows as Private", () => {
    const vacation = addFund({ name: 'Vacation', weight: 3, monthlyTargetPaise: null, openingPaise: R(1000), kind: 'normal', ownerId: null });
    addFund({ name: 'Guilt-free money · Partner', weight: 1, monthlyTargetPaise: null, openingPaise: 0, kind: 'guilt_free', ownerId: 'them' });
    addFund({ name: 'Guilt-free money · You', weight: 1, monthlyTargetPaise: null, openingPaise: R(300), kind: 'guilt_free', ownerId: 'me' });
    mockDb
      .insert(sharedCache)
      .values({
        id: 'them:ours_txn:1',
        type: 'ours_txn',
        authorId: 'them',
        updatedAt: '2026-11-11T00:00:00Z',
        dataJson: JSON.stringify({ date: '2026-11-11', amountPaise: R(1500), direction: 'debit', payee: 'Goibibo', fundKey: vacation }),
      })
      .run();
    const views = Object.fromEntries(fundViews('me').map((v) => [v.fund.data.name, v]));
    expect(views.Vacation).toMatchObject({ balancePaise: R(-500), overdrawn: true });
    expect(views['Guilt-free money · Partner'].balancePaise).toBeNull();
    expect(views['Guilt-free money · You'].balancePaise).toBe(R(300));
  });

  // Graphify review on PR 8: top-ups on a partner's private fund were listed.
  it("hides top-ups on the partner's private fund", () => {
    const gf = addFund({ name: 'Guilt-free money · Partner', weight: 1, monthlyTargetPaise: null, openingPaise: 0, kind: 'guilt_free', ownerId: 'them' });
    putItem<TopUpData>('topup', { fundId: gf, amountPaise: R(700), month: '2026-11', costId: null });
    expect(fundViews('me').find((v) => v.fund.id === gf)!.topUps).toEqual([]);
    expect(fundViews('them').find((v) => v.fund.id === gf)!.topUps).toHaveLength(1);
  });
});

describe('allocations', () => {
  it('one per month: a second one is refused locally', () => {
    addAllocation({ month: '2026-11', amountPaise: 1, shares: [], createdBy: 'me' });
    expect(() => addAllocation({ month: '2026-11', amountPaise: 2, shares: [], createdBy: 'me' })).toThrow(AllocationExistsError);
  });
  it('dropUnsentAllocation removes only this phone\'s unsent one for that month', () => {
    addAllocation({ month: '2026-11', amountPaise: 1, shares: [], createdBy: 'me' });
    addAllocation({ month: '2026-10', amountPaise: 1, shares: [], createdBy: 'me' });
    dropUnsentAllocation('2026-11');
    expect(allocationFor('2026-11')).toBeNull();
    expect(allocationFor('2026-10')).not.toBeNull();
  });
});

describe('householdMonths', () => {
  // Bug (browser test, 6 Dec 2026): a phone with no import of its own opened
  // Savings and Spending on last calendar month instead of the month the
  // partner had imported and split.
  it("includes the partner's months, so a phone without imports opens the right month", () => {
    mockDb
      .insert(sharedCache)
      .values({ id: 'them:contribution:2026-08', type: 'contribution', authorId: 'them', updatedAt: 'x', dataJson: JSON.stringify({ month: '2026-08', contributionPaise: 100 }) })
      .run();
    expect(defaultMonth(householdMonths(), new Date(2026, 11, 6))).toBe('2026-08');
  });
});
