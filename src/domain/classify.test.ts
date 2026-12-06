import { classify, matchRefund, type ClassifyAccount, type MatchCandidate } from './classify';

// One test per rule (AGENTS.md M3). Narrations are SYNTHETIC, shaped like the
// fixtures in fixtures/statements (HDFC savings + HDFC card PDF).

const BANK: ClassifyAccount = { type: 'bank', isEmiAccount: false };
const CARD: ClassifyAccount = { type: 'card', isEmiAccount: false };
const EMI_ACCOUNT: ClassifyAccount = { type: 'bank', isEmiAccount: true };

const debit = (description: string, amountPaise = 100_00) => ({ description, amountPaise, direction: 'debit' as const });
const credit = (description: string, amountPaise = 100_00) => ({ description, amountPaise, direction: 'credit' as const });

describe('classify: transfers', () => {
  it('card bill paid from the bank (IB BILLPAY) is a transfer, not spend', () => {
    expect(classify(debit('IB BILLPAY DR-HDFCXX-438898XXXXXX0001', 38250_50), BANK)).toMatchObject({
      kind: 'transfer',
      rule: 'card_bill',
    });
  });

  it('the matching payment credit on the card (glued "PAYMENTNet") is a transfer', () => {
    expect(
      classify(credit('CREDIT CARD PAYMENTNet Banking (Ref# 00000000000000000000001)', 38250_50), CARD)
    ).toMatchObject({ kind: 'transfer', rule: 'card_bill' });
  });

  it('FUND TRF CC is a card bill too', () => {
    expect(classify(debit('FUND TRF CC-438898XXXXXX0001'), BANK).rule).toBe('card_bill');
  });

  it('own-account FT marked SELF is a transfer', () => {
    expect(classify(debit('FT - DR - 50100000000001 - SELF SAVINGS', 15000_00), BANK)).toMatchObject({
      kind: 'transfer',
      rule: 'own_transfer',
    });
  });

  it('FT to someone else is NOT a transfer: it goes to review as a spend', () => {
    expect(classify(debit('FT - DR - 50100000000999 - ASHA LANDLORD'), BANK).kind).toBe('spend');
  });

  it('RD instalment is a transfer to your own deposit', () => {
    expect(classify(debit('50300000000001- RD INSTALLMENT-SEP 2026', 5000_00), BANK)).toMatchObject({
      kind: 'transfer',
      rule: 'deposit',
    });
  });
});

describe('classify: income', () => {
  it('salary over NEFT CR is income', () => {
    expect(classify(credit('NEFT CR-ACME0000001-ACME SOFTWARE PVT LTD-SALARY AUG', 120000_00), BANK)).toMatchObject({
      kind: 'income',
      rule: 'income',
    });
  });
});

describe('classify: loans', () => {
  it('any debit from the EMI account is a loan EMI, matched to a loan by amount', () => {
    expect(classify(debit('UPI-SOMEONE-x@ybl-HDFC0000001-123456789012-UPI', 42000_00), EMI_ACCOUNT, [{ id: 7, emiAmountPaise: 42000_00 }])).toMatchObject({
      kind: 'loan_emi',
      rule: 'emi_account',
      loanId: 7,
    });
  });

  it('ACH auto-debit with a loan word is a loan EMI even before a loan is added', () => {
    expect(classify(debit('ACH D- HDFC BANK LTD-HOMELOAN0000123', 42000_00), BANK)).toMatchObject({
      kind: 'loan_emi',
      rule: 'loan_auto_debit',
      loanId: null,
    });
  });

  it('ACH auto-debit matching a loan EMI amount is linked to that loan', () => {
    expect(classify(debit('ACH D- BAJAJ FINANCE-P400000000001', 8500_00), BANK, [{ id: 3, emiAmountPaise: 8500_00 }])).toMatchObject({
      kind: 'loan_emi',
      loanId: 3,
    });
  });

  it('an ACH SIP or insurance debit (no loan word, no loan amount) stays a spend', () => {
    expect(classify(debit('ACH D- ZERODHA BROKING-SIP0000001', 5000_00), BANK).kind).toBe('spend');
  });

  it('a big credit with LOAN/DISB words is a loan payout, never income', () => {
    expect(classify(credit('NEFT CR-HDFC0000001-HDFC BANK LOAN DISB-PL000123', 300000_00), BANK)).toMatchObject({
      kind: 'loan_disbursement',
      rule: 'loan_disbursement',
    });
  });

  it('a small credit mentioning a loan is not treated as a payout', () => {
    expect(classify(credit('IMPS-123456789012-RAVI-LOAN RETURN', 500_00), BANK).kind).toBe('income');
  });
});

describe('classify: card EMI', () => {
  it('"EMI" prefix alone is NOT card EMI (HDFC prefixes ordinary purchases)', () => {
    expect(classify(debit('EMI RAZ*SWIGGYBengaluru', 1499_00), CARD)).toMatchObject({ kind: 'spend', rule: 'spend' });
    expect(classify(debit('EMI ADARSH AUTOMOBILES PR13PUNE', 4200_00), CARD).kind).toBe('spend');
  });

  it('EMI with an instalment pattern (n/N) on a card is card EMI', () => {
    expect(classify(debit('EMI CROMA RETAIL 3/12', 4200_00), CARD)).toMatchObject({ kind: 'card_emi', rule: 'card_emi' });
  });
});

describe('classify: refunds', () => {
  it('REFUND / REVERSAL words make a credit a refund', () => {
    expect(classify(credit('REFUND-FLIPKART-ORDER123'), BANK)).toMatchObject({ kind: 'refund', rule: 'refund_keyword' });
    expect(classify(credit('REV-UPI-SWIGGY-swiggy.payu@hdfcbank-HDFC0000001-277660601409-UPI'), BANK).rule).toBe(
      'refund_keyword'
    );
  });

  it('any other credit on a card is a refund (cards have no income)', () => {
    expect(classify(credit('AMAZON WEB SERVICESMUMBAI', 412_30), CARD)).toMatchObject({ kind: 'refund', rule: 'card_credit' });
  });

  it('fuel surcharge waiver is a refund netted into Fuel', () => {
    expect(classify(credit('PETRO SURCHARGE WAIVER', 25_00), CARD)).toMatchObject({
      kind: 'refund',
      rule: 'surcharge_waiver',
      category: 'Fuel',
    });
  });
});

describe('classify: cash, fees, spends', () => {
  it('ATM / CASH WDL debits are cash', () => {
    expect(classify(debit('ATM WDL-ATM CASH 1234 MG ROAD', 2000_00), BANK)).toMatchObject({ kind: 'cash', rule: 'cash' });
    expect(classify(debit('CASH WDL-SELF', 5000_00), BANK).kind).toBe('cash');
    expect(classify(debit('NWD-123456-S1AW1234-MUMBAI', 2000_00), BANK).kind).toBe('cash');
  });

  it('IGST and DCC rows are spends pre-set to Fees', () => {
    expect(classify(debit('IGST-VPS0000000001-RATE 18.0 -27 (Ref# ST000000000000000000001)', 74_21), CARD)).toMatchObject({
      kind: 'spend',
      rule: 'fee',
      category: 'Fees',
    });
    expect(classify(debit('1% on all DCC Transaction', 17_00), CARD).category).toBe('Fees');
  });

  it('everything else that goes out is a spend', () => {
    expect(classify(debit('UPI-SWIGGY-swiggy.payu@hdfcbank-HDFC0000001-277660601409-UPI'), BANK)).toMatchObject({
      kind: 'spend',
      rule: 'spend',
      loanId: null,
      category: null,
    });
  });
});

describe('matchRefund', () => {
  const purchase = (id: number, date: string, amountPaise: number, merchantKey: string, description = merchantKey): MatchCandidate => ({
    id,
    date,
    amountPaise,
    merchantKey,
    description,
  });

  it('matches the same merchant, amount ≤ original, within 60 days', () => {
    const debits = [purchase(1, '2026-10-10', 412_30, 'amazon web services'), purchase(2, '2026-10-02', 1240_00, 'zomato')];
    expect(
      matchRefund({ date: '2026-10-11', amountPaise: 412_30, merchantKey: 'amazon web services', rule: 'card_credit' }, debits)
    ).toBe(1);
  });

  it('does not match a refund bigger than the purchase, another merchant, or older than 60 days', () => {
    const debits = [purchase(1, '2026-10-10', 100_00, 'amazon'), purchase(2, '2026-07-01', 500_00, 'amazon'), purchase(3, '2026-10-10', 500_00, 'zomato')];
    expect(matchRefund({ date: '2026-10-11', amountPaise: 400_00, merchantKey: 'amazon', rule: 'card_credit' }, debits)).toBeNull();
  });

  it('does not match a purchase made after the refund', () => {
    expect(
      matchRefund({ date: '2026-10-01', amountPaise: 100_00, merchantKey: 'amazon', rule: 'card_credit' }, [purchase(1, '2026-10-05', 100_00, 'amazon')])
    ).toBeNull();
  });

  it('picks the most recent of several fitting purchases', () => {
    const debits = [purchase(1, '2026-09-01', 500_00, 'amazon'), purchase(2, '2026-10-01', 500_00, 'amazon')];
    expect(matchRefund({ date: '2026-10-11', amountPaise: 500_00, merchantKey: 'amazon', rule: 'refund_keyword' }, debits)).toBe(2);
  });

  it('a fuel surcharge waiver matches the nearest fuel purchase within 3 days', () => {
    const debits = [
      purchase(1, '2026-10-08', 2500_00, 'm s shree murari', 'M S SHREE MURARI PETROPune'),
      purchase(2, '2026-10-08', 649_00, 'netflix', 'NETFLIXMUMBAI'),
    ];
    expect(matchRefund({ date: '2026-10-08', amountPaise: 25_00, merchantKey: 'petro surcharge waiver', rule: 'surcharge_waiver' }, debits)).toBe(1);
    expect(matchRefund({ date: '2026-10-20', amountPaise: 25_00, merchantKey: 'petro surcharge waiver', rule: 'surcharge_waiver' }, debits)).toBeNull();
  });
});
