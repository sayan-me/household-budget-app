// Rule-based classifier (AGENTS.md M3, docs/product/mvp-spec.md §6
// "Classification rules", fixtures/statements/README.md). Decides what KIND of
// money movement a row is, so transfers, card bills, salary and loan EMIs
// never land in Review as if they were spends. Pure: no React, no DB.
//
// Rules run top to bottom and the first match wins. Each one has an id
// (`rule`) so tests and the "sorted for you" banner can say which fired.

export type Kind =
  | 'spend'
  | 'income'
  | 'transfer'
  | 'refund'
  | 'card_emi'
  | 'loan_emi'
  | 'loan_disbursement'
  | 'cash';

export type RuleId =
  | 'card_bill'
  | 'own_transfer'
  | 'deposit'
  | 'loan_disbursement'
  | 'refund_keyword'
  | 'surcharge_waiver'
  | 'card_credit'
  | 'income'
  | 'emi_account'
  | 'loan_auto_debit'
  | 'card_emi'
  | 'cash'
  | 'fee'
  | 'spend';

export interface ClassifyRow {
  description: string;
  direction: 'debit' | 'credit';
  amountPaise: number;
}

export interface ClassifyAccount {
  type: 'bank' | 'card';
  isEmiAccount: boolean;
}

export interface LoanRef {
  id: number;
  emiAmountPaise: number;
}

export interface Classification {
  kind: Kind;
  rule: RuleId;
  /** The loan an EMI was matched to by amount, if any. */
  loanId: number | null;
  /** A category name to pre-select (fees → "Fees", fuel waiver → "Fuel"). */
  category: string | null;
}

/** Loan payouts below this are more likely a refund or a friend paying back. */
export const LOAN_DISBURSEMENT_MIN_PAISE = 10_000_00;

// Card bill paid from a bank (IB BILLPAY, FUND TRF CC) and the matching credit
// on the card (CREDIT CARD PAYMENT, PAYMENT RECEIVED). Never spend: the card's
// own rows are the spends (mvp-spec edge cases).
// Start-anchored with no trailing \b: the card PDF glues words ("CREDIT CARD PAYMENTNet Banking").
const CARD_BILL = /^(IB BILLPAY|FUND TRF CC|CREDIT CARD PAYMENT|CC PAYMENT|PAYMENT RECEIVED)|\bCC PAYMENT\b/i;
// Moving money to your own account: FT / NEFT / IMPS / RTGS marked SELF.
const OWN_TRANSFER = /^(FT|NEFT|IMPS|RTGS)\b.*\bSELF\b/i;
// Recurring / fixed deposit instalments go to your own deposit account.
const DEPOSIT = /\b(RD|FD) INSTALL?MENT\b/i;
const LOAN_WORDS = /\b(LOAN|DISB|DISBURSE?MENT|DISBURSAL)\b/i;
const REFUND_WORDS = /\b(REFUND|REVERSAL)\b|^REV[-\s]/i;
const SURCHARGE_WAIVER = /\bSURCHARGE WAIVER\b/i;
const AUTO_DEBIT = /^(ACH D|NACH|ECS|SI)\b/i;
const LOAN_DEBIT_WORDS = /(LOAN|\bEMI\b)/i;
// Card EMI needs an instalment pattern ("3/12", "INST 3 OF 12"). The word
// "EMI" alone is NOT enough: HDFC prefixes ordinary purchases with "EMI "
// (fixtures README), so those stay spends and get asked in review.
const INSTALMENT = /\b\d{1,2}\s*(\/|OF)\s*\d{1,2}\b/i;
const CASH = /^(ATM|NWD|CASH WDL|EAW)\b|\bCASH WITHDRAWAL\b/i;
const FEES = /^(IGST|CGST|SGST)\b|\bDCC\b|\bMARKUP\b|\bLATE (PAYMENT )?FEE\b|\bANNUAL FEE\b|\bFINANCE CHARGES?\b/i;

function loanByAmount(amountPaise: number, loans: readonly LoanRef[]): number | null {
  return loans.find((l) => l.emiAmountPaise === amountPaise)?.id ?? null;
}

function result(kind: Kind, rule: RuleId, extra: Partial<Classification> = {}): Classification {
  return { kind, rule, loanId: null, category: null, ...extra };
}

export function classify(
  row: ClassifyRow,
  account: ClassifyAccount,
  loans: readonly LoanRef[] = []
): Classification {
  const text = row.description.trim().replace(/\s+/g, ' ');

  // Both directions.
  if (CARD_BILL.test(text)) return result('transfer', 'card_bill');
  if (OWN_TRANSFER.test(text)) return result('transfer', 'own_transfer');
  if (DEPOSIT.test(text)) return result('transfer', 'deposit');

  if (row.direction === 'credit') {
    if (LOAN_WORDS.test(text) && row.amountPaise >= LOAN_DISBURSEMENT_MIN_PAISE) {
      return result('loan_disbursement', 'loan_disbursement');
    }
    if (SURCHARGE_WAIVER.test(text)) return result('refund', 'surcharge_waiver', { category: 'Fuel' });
    if (REFUND_WORDS.test(text)) return result('refund', 'refund_keyword');
    // Money coming INTO a credit card is never income: it's a refund
    // (matched to the purchase later) unless a rule above said otherwise.
    if (account.type === 'card') return result('refund', 'card_credit');
    return result('income', 'income');
  }

  // Debits.
  if (account.isEmiAccount) {
    return result('loan_emi', 'emi_account', { loanId: loanByAmount(row.amountPaise, loans) });
  }
  if (AUTO_DEBIT.test(text)) {
    const loanId = loanByAmount(row.amountPaise, loans);
    if (loanId !== null || LOAN_DEBIT_WORDS.test(text)) return result('loan_emi', 'loan_auto_debit', { loanId });
  }
  if (account.type === 'card' && /\bEMI\b/i.test(text) && INSTALMENT.test(text)) {
    return result('card_emi', 'card_emi');
  }
  if (CASH.test(text)) return result('cash', 'cash');
  if (FEES.test(text)) return result('spend', 'fee', { category: 'Fees' });
  return result('spend', 'spend');
}

// ---------------------------------------------------------------------------
// Refund matching (mvp-spec: same merchant, amount ≤ original, within 60 days)
// ---------------------------------------------------------------------------

export interface MatchCandidate {
  id: number;
  date: string; // ISO yyyy-mm-dd
  amountPaise: number;
  merchantKey: string | null;
  description: string;
}

export const REFUND_WINDOW_DAYS = 60;
const WAIVER_WINDOW_DAYS = 3;
const FUEL = /PETRO|PETROL|FUEL|HPCL|IOCL|BPCL|INDIAN OIL|BHARAT PET|HINDUSTAN PET|\bSHELL\b|NAYARA/i;

function daysBetween(fromIso: string, toIso: string): number {
  return Math.round((Date.parse(`${toIso}T00:00:00Z`) - Date.parse(`${fromIso}T00:00:00Z`)) / 86_400_000);
}

/**
 * Finds the purchase a refund credit belongs to, from debits on the SAME
 * account. A normal refund needs the same merchant key, an amount at least as
 * big as the refund, and a date up to 60 days before. A fuel surcharge waiver
 * names no merchant, so it matches the nearest fuel purchase up to 3 days
 * before. Returns the purchase id, or null (then the refund goes to review).
 */
export function matchRefund(
  credit: { date: string; amountPaise: number; merchantKey: string | null; rule: RuleId },
  debits: readonly MatchCandidate[]
): number | null {
  const window = credit.rule === 'surcharge_waiver' ? WAIVER_WINDOW_DAYS : REFUND_WINDOW_DAYS;
  const fits = debits.filter((d) => {
    const days = daysBetween(d.date, credit.date);
    if (days < 0 || days > window || d.amountPaise < credit.amountPaise) return false;
    if (credit.rule === 'surcharge_waiver') return FUEL.test(d.description);
    return credit.merchantKey !== null && d.merchantKey === credit.merchantKey;
  });
  // Most recent purchase first; on the same day, the closest amount.
  fits.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      a.amountPaise - credit.amountPaise - (b.amountPaise - credit.amountPaise) ||
      b.id - a.id
  );
  return fits[0]?.id ?? null;
}
