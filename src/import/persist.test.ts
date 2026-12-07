/**
 * @jest-environment node
 */
// importRows on a REAL SQLite database: dedupe, and the M3 classifier running
// on the synthetic fixtures (AGENTS.md M2/M3 "Done when").

import { eq } from 'drizzle-orm';

import { openRealDb, type RealDb } from '../db/testing/realDb';
import { accounts, categories, loans, transactions } from '../db/schema';
import { importRows, reclassifyUnreviewed } from './persist';
import { fixtureRows } from './testing/fixtures';
import type { NormalisedRow } from './types';

let mockDb: RealDb;
jest.mock('../db', () => ({ getDb: () => mockDb }));
// eslint-disable-next-line @typescript-eslint/no-require-imports
jest.mock('./pdfExtract', () => require('./testing/nodePdfExtract').nodePdfExtract);

beforeEach(() => {
  mockDb = openRealDb().db;
});

function addAccount(type: 'bank' | 'card', isEmiAccount = false): number {
  return mockDb
    .insert(accounts)
    .values({ owner: 'me', name: type === 'card' ? 'HDFC card' : 'HDFC savings', bankId: 'hdfc', type, isEmiAccount })
    .returning({ id: accounts.id })
    .get().id;
}

const rowsOf = (accountId: number) => mockDb.select().from(transactions).where(eq(transactions.accountId, accountId)).all();

const ROWS: NormalisedRow[] = [
  { date: '2026-08-01', description: 'NEFT CR SALARY', amountPaise: 12000000, direction: 'credit' },
  { date: '2026-08-02', description: 'UPI-SHOP-shop@ybl-HDFC0000001-123456789012-UPI', amountPaise: 24000, direction: 'debit' },
];

describe('importRows (real SQLite)', () => {
  it('a second import of the same rows adds 0', async () => {
    const id = addAccount('bank');
    expect(await importRows(id, ROWS)).toEqual({ added: 2, skipped: 0 });
    expect(await importRows(id, ROWS)).toEqual({ added: 0, skipped: 2 });
    expect(rowsOf(id)).toHaveLength(2);
  });

  it('classifies the savings fixture: only real spends are left for review', async () => {
    const id = addAccount('bank');
    await importRows(id, await fixtureRows('hdfc_savings_sample.csv'));
    const kinds: Record<string, number> = {};
    for (const r of rowsOf(id)) kinds[r.kind] = (kinds[r.kind] ?? 0) + 1;
    // 3 months: salary ×3, home loan ACH ×3, card bill ×3, FT to SELF ×3, 383 UPI spends.
    expect(kinds).toEqual({ income: 3, loan_emi: 3, transfer: 6, spend: 383 });
    const upi = rowsOf(id).find((r) => r.description.includes('SHARMA VEGETABLES'));
    expect(upi?.merchantKey).toBe('paytmqr2810049@paytm');
  });

  it('classifies the card PDF: payment is a transfer, refunds link to their purchases, IGST is Fees', async () => {
    const id = addAccount('card');
    await importRows(id, await fixtureRows('hdfc_card_sample.pdf'));
    const all = rowsOf(id);
    const find = (text: string, direction: 'debit' | 'credit' = 'debit') =>
      all.find((r) => r.description.startsWith(text) && r.direction === direction)!;
    const categoryName = (categoryId: number | null) =>
      mockDb.select().from(categories).all().find((c) => c.id === categoryId)?.name ?? null;

    expect(find('CREDIT CARD PAYMENT', 'credit').kind).toBe('transfer');

    const aws = find('AMAZON WEB SERVICES');
    const awsRefund = find('AMAZON WEB SERVICES', 'credit');
    expect(awsRefund).toMatchObject({ kind: 'refund', linkedTxnId: aws.id });

    const fuel = find('M S SHREE MURARI PETRO');
    const waiver = find('PETRO SURCHARGE WAIVER', 'credit');
    expect(waiver).toMatchObject({ kind: 'refund', linkedTxnId: fuel.id });
    expect(categoryName(waiver.categoryId)).toBe('Fuel');

    expect(find('IGST').kind).toBe('spend');
    expect(categoryName(find('IGST').categoryId)).toBe('Fees');

    // "EMI" prefix alone is not card EMI.
    expect(find('EMI RAZ*SWIGGY').kind).toBe('spend');
    expect(find('EMI ADARSH').kind).toBe('spend');

    expect(all.filter((r) => r.kind === 'spend')).toHaveLength(10);
  });

  it('a refund with no matching purchase stays unlinked (it goes to review)', async () => {
    const id = addAccount('card');
    await importRows(id, [{ date: '2026-10-11', description: 'FLIPKART INTERNETBENGALURU', amountPaise: 500_00, direction: 'credit' }]);
    expect(rowsOf(id)[0]).toMatchObject({ kind: 'refund', linkedTxnId: null });
  });

  // Graphify review on PR 3: a refund imported before its purchase stayed
  // unlinked (and in Review) after the purchase came in a later statement.
  it('links an earlier refund once its purchase is imported later', async () => {
    const id = addAccount('card');
    await importRows(id, [{ date: '2026-10-11', description: 'FLIPKART INTERNETBENGALURU', amountPaise: 500_00, direction: 'credit' }]);
    await importRows(id, [{ date: '2026-10-09', description: 'FLIPKART INTERNETBENGALURU', amountPaise: 500_00, direction: 'debit' }]);
    const purchase = rowsOf(id).find((r) => r.direction === 'debit')!;
    expect(rowsOf(id).find((r) => r.direction === 'credit')).toMatchObject({ kind: 'refund', linkedTxnId: purchase.id });
  });

  it('a debit on an EMI account is a loan EMI, matched to the loan by amount', async () => {
    const loanId = mockDb.insert(loans).values({ name: 'Car loan', emiAmountPaise: 9500_00, scope: 'ours' }).returning({ id: loans.id }).get().id;
    const id = addAccount('bank', true);
    await importRows(id, [{ date: '2026-10-05', description: 'UPI-SELF-x@ybl-HDFC0000001-123456789012-EMI', amountPaise: 9500_00, direction: 'debit' }]);
    expect(rowsOf(id)[0]).toMatchObject({ kind: 'loan_emi', loanId });
  });
});

describe('reclassifyUnreviewed', () => {
  it('re-sorts unreviewed rows after the EMI-account switch is turned on, and leaves reviewed rows alone', async () => {
    const id = addAccount('bank');
    await importRows(id, [
      { date: '2026-10-05', description: 'UPI-A-a@ybl-HDFC0000001-111111111111-UPI', amountPaise: 9500_00, direction: 'debit' },
      { date: '2026-10-06', description: 'UPI-B-b@ybl-HDFC0000001-222222222222-UPI', amountPaise: 9500_00, direction: 'debit' },
    ]);
    const [first] = rowsOf(id);
    mockDb.update(transactions).set({ scope: 'ours', reviewedAt: '2026-10-07' }).where(eq(transactions.id, first.id)).run();
    mockDb.update(accounts).set({ isEmiAccount: true }).where(eq(accounts.id, id)).run();

    expect(reclassifyUnreviewed(id)).toBe(1);
    const [a, b] = rowsOf(id);
    expect(a.kind).toBe('spend');
    expect(b.kind).toBe('loan_emi');
  });

  // Graphify review on PR 3: re-sorting a Fees row into a loan EMI kept "Fees".
  it('clears a category the new kind no longer has', async () => {
    const id = addAccount('bank');
    await importRows(id, [{ date: '2026-10-05', description: 'IGST ON ANNUAL FEE', amountPaise: 9500_00, direction: 'debit' }]);
    expect(rowsOf(id)[0].categoryId).not.toBeNull();
    mockDb.update(accounts).set({ isEmiAccount: true }).where(eq(accounts.id, id)).run();
    reclassifyUnreviewed(id);
    expect(rowsOf(id)[0]).toMatchObject({ kind: 'loan_emi', categoryId: null });
  });
});
