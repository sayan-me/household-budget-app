/**
 * @jest-environment node
 */
import { openRealDb, type RealDb } from './testing/realDb';
import { accounts, transactions } from './schema';
import { addLoan, listLoans } from './loans';
import { importRows } from '../import/persist';

let mockDb: RealDb;
jest.mock('./index', () => ({ getDb: () => mockDb }));
jest.mock('../db', () => ({ getDb: () => mockDb }));

beforeEach(() => {
  mockDb = openRealDb().db;
});

describe('addLoan', () => {
  it('matches an already-imported auto-debit to the new loan by EMI amount', async () => {
    const accountId = mockDb.insert(accounts).values({ owner: 'me', name: 'HDFC savings', bankId: 'hdfc', type: 'bank' }).returning().get().id;
    await importRows(accountId, [{ date: '2026-10-05', description: 'ACH D- BAJAJ FINANCE-P400000000001', amountPaise: 8500_00, direction: 'debit' }]);
    expect(mockDb.select().from(transactions).get()?.kind).toBe('spend');

    const loan = addLoan({ name: 'Bike loan', lender: 'Bajaj Finance', emiAmountPaise: 8500_00, scope: 'mine', endDate: '2028-03' });
    expect(listLoans()).toEqual([loan]);
    expect(mockDb.select().from(transactions).get()).toMatchObject({ kind: 'loan_emi', loanId: loan.id });
  });
});
