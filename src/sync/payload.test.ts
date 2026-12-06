import { MineDataError, oursLoanItem, oursTxnItem, type TxnForSync } from './payload';

// AGENTS.md hard rule 1 / M4: "Sync filter test: Mine rows can't be
// serialised for sync." Keep this test.

const row = (scope: TxnForSync['scope']): TxnForSync => ({
  id: 7,
  date: '2026-09-03',
  amountPaise: 1074_29,
  direction: 'debit',
  kind: 'spend',
  description: 'UPI-SWIGGY-swiggy.payu@hdfcbank-HDFC0000001-277660601409-TEAM LUNCH',
  scope,
  updatedAt: '2026-09-04T10:00:00.000Z',
  categoryName: 'Eating out',
  labels: ['Goa trip'],
  accountName: 'HDFC savings',
});

describe('sync filter: Mine never leaves the phone', () => {
  it.each(['mine', 'ignore', null] as const)('refuses a %s transaction', (scope) => {
    expect(() => oursTxnItem(row(scope), 'dev-a')).toThrow(MineDataError);
  });

  it('refuses a Mine loan', () => {
    expect(() =>
      oursLoanItem({ id: 1, name: 'Bike', lender: null, emiAmountPaise: 1, scope: 'mine', endDate: null, updatedAt: null }, 'dev-a')
    ).toThrow(MineDataError);
  });

  it('an Ours row carries payee and note, never the raw bank text', () => {
    const item = oursTxnItem(row('ours'), 'dev-a');
    expect(item).toMatchObject({ id: 'dev-a:ours_txn:7', type: 'ours_txn', deleted: false });
    expect(item.data).toMatchObject({ payee: 'Swiggy', note: 'Team lunch', category: 'Eating out', labels: ['Goa trip'] });
    expect(JSON.stringify(item)).not.toContain('277660601409');
    expect(JSON.stringify(item)).not.toContain('HDFC0000001');
  });
});
