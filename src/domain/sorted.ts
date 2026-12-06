// The "✓ {k} sorted for you" banner on Review (screens.md §4 item 2): rows
// the classifier kept out of review, grouped into one line per kind. Pure.

import { parseNarration } from './narration';

export interface AutoSortedRow {
  id: number;
  date: string;
  amountPaise: number;
  direction: 'debit' | 'credit';
  description: string;
  kind: 'transfer' | 'income' | 'refund' | 'loan_emi' | 'loan_disbursement';
  linkedTxnId: number | null;
  accountName: string;
  loanName: string | null;
}

export type SortedGroup = 'own_transfer' | 'card_bill' | 'income' | 'refund' | 'loan_emi' | 'loan_payout';

export interface SortedLine {
  group: SortedGroup;
  text: string;
  rows: AutoSortedRow[];
}

const ORDER: SortedGroup[] = ['own_transfer', 'card_bill', 'income', 'refund', 'loan_emi', 'loan_payout'];

function groupOf(row: AutoSortedRow): SortedGroup {
  switch (row.kind) {
    case 'transfer':
      return parseNarration(row.description).channel === 'card_bill' ? 'card_bill' : 'own_transfer';
    case 'income':
      return 'income';
    case 'refund':
      return 'refund';
    case 'loan_emi':
      return 'loan_emi';
    case 'loan_disbursement':
      return 'loan_payout';
  }
}

function lineText(group: SortedGroup, rows: AutoSortedRow[]): string {
  const n = rows.length;
  switch (group) {
    case 'own_transfer':
      return `${n} ${n === 1 ? 'transfer' : 'transfers'} between your own accounts`;
    case 'card_bill':
      return `${n} credit card bill ${n === 1 ? 'payment' : 'payments'} (not spend)`;
    case 'income':
      return `${n} income ${n === 1 ? 'credit' : 'credits'}`;
    case 'refund':
      return `${n} ${n === 1 ? 'refund' : 'refunds'}, netted against the original purchase`;
    case 'loan_emi': {
      const names = new Set(rows.map((r) => r.loanName));
      const loan = names.size === 1 ? [...names][0] : null;
      const label = `${n} loan ${n === 1 ? 'EMI' : 'EMIs'}`;
      return loan ? `${label}, matched to “${loan}”` : label;
    }
    case 'loan_payout':
      return `${n} loan ${n === 1 ? 'payout' : 'payouts'} (won't count as income)`;
  }
}

/** One line per non-empty group, in a fixed order. */
export function summariseSorted(rows: AutoSortedRow[]): { total: number; lines: SortedLine[] } {
  const groups = new Map<SortedGroup, AutoSortedRow[]>();
  for (const row of rows) {
    const g = groupOf(row);
    groups.set(g, [...(groups.get(g) ?? []), row]);
  }
  const lines = ORDER.filter((g) => groups.has(g)).map((g) => ({
    group: g,
    text: lineText(g, groups.get(g)!),
    rows: groups.get(g)!,
  }));
  return { total: rows.length, lines };
}

export function sortedBannerTitle(total: number): string {
  return `✓ ${total} sorted for you, no action needed`;
}
