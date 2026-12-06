import { contributionItem, householdItem, MineDataError, oursLoanItem, oursTxnItem, type TxnForSync } from './payload';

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
  fundKey: null,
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

describe('household items (M5)', () => {
  it('a guilt-free fund never carries its balance', () => {
    const item = householdItem({
      id: 'f1',
      type: 'fund',
      updatedAt: '2026-09-04T10:00:00.000Z',
      deleted: false,
      dataJson: JSON.stringify({ name: 'Guilt-free money · You', kind: 'guilt_free', openingPaise: 5000_00 }),
    });
    expect((item.data as { openingPaise: number }).openingPaise).toBe(0);
  });
  it('refuses anything that is not a household type', () => {
    expect(() => householdItem({ id: 'x', type: 'mine_txn', updatedAt: '', deleted: false, dataJson: '{}' })).toThrow(MineDataError);
  });
  it('a contribution is one total and the month, nothing else', () => {
    const item = contributionItem('phone', '2026-11', 2840_00, '2026-12-01T00:00:00.000Z');
    expect(item.data).toEqual({ month: '2026-11', contributionPaise: 2840_00 });
  });
});
