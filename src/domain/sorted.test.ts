import { sortedBannerTitle, summariseSorted, type AutoSortedRow } from './sorted';

const row = (id: number, kind: AutoSortedRow['kind'], description: string, extra: Partial<AutoSortedRow> = {}): AutoSortedRow => ({
  id,
  date: '2026-09-01',
  amountPaise: 100_00,
  direction: kind === 'income' || kind === 'refund' || kind === 'loan_disbursement' ? 'credit' : 'debit',
  description,
  kind,
  linkedTxnId: null,
  accountName: 'HDFC savings',
  loanName: null,
  ...extra,
});

describe('summariseSorted (screens.md §4 "sorted for you" lines)', () => {
  it('one line per kind, card bills apart from own transfers, in spec order', () => {
    const { total, lines } = summariseSorted([
      row(1, 'income', 'NEFT CR-ACME0000001-ACME SOFTWARE PVT LTD-SALARY SEP'),
      row(2, 'transfer', 'IB BILLPAY DR-HDFCXX-438898XXXXXX0001'),
      row(3, 'transfer', 'FT - DR - 50100000000001 - SELF SAVINGS'),
      row(4, 'transfer', 'FT - DR - 50100000000001 - SELF SAVINGS'),
      row(5, 'loan_emi', 'ACH D- HDFC BANK LTD-HOMELOAN0000123', { loanName: 'Home loan' }),
      row(6, 'refund', 'AMAZON WEB SERVICESMUMBAI', { linkedTxnId: 9 }),
    ]);
    expect(total).toBe(6);
    expect(lines.map((l) => l.text)).toEqual([
      '2 transfers between your own accounts',
      '1 credit card bill payment (not spend)',
      '1 income credit',
      '1 refund, netted against the original purchase',
      '1 loan EMI, matched to “Home loan”',
    ]);
  });

  it('loan EMIs without one shared loan just give the count', () => {
    const { lines } = summariseSorted([row(1, 'loan_emi', 'ACH D- X LOAN'), row(2, 'loan_emi', 'ACH D- Y LOAN')]);
    expect(lines[0].text).toBe('2 loan EMIs');
  });

  it('loan payouts say they are not income', () => {
    expect(summariseSorted([row(1, 'loan_disbursement', 'NEFT CR-LOAN DISB')]).lines[0].text).toBe(
      "1 loan payout (won't count as income)"
    );
  });

  it('banner title', () => {
    expect(sortedBannerTitle(12)).toBe('✓ 12 sorted for you, no action needed');
  });
});
