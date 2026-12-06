// Savings suggestion and the weighted split (logic.md §2, §3). Pure, paise.

import { formatINR } from './money';

export interface ContributionInput {
  incomePaise: number;
  minePaise: number;
  /** Ours spends paid from my accounts. */
  oursPaidPaise: number;
  /** Loan EMIs paid from my accounts. */
  emiPaise: number;
  /** How many income credits were detected this month. */
  incomeCredits: number;
}

/** This phone's part of the month's savings; null when no income was found (not confident). */
export function contribution(i: ContributionInput): number | null {
  if (i.incomeCredits === 0) return null;
  return i.incomePaise - i.minePaise - i.oursPaidPaise - i.emiPaise;
}

export type Suggestion =
  | { state: 'suggested'; amountPaise: number }
  | { state: 'partner_missing'; amountPaise: number }
  | { state: 'blank'; amountPaise: null };

/**
 * mine: this phone's contribution (null = not confident).
 * partner: the partner's shared total; undefined = they haven't imported yet.
 */
export function householdSuggestion(mine: number | null, partner: number | null | undefined): Suggestion {
  if (mine === null || partner === null) return { state: 'blank', amountPaise: null };
  if (partner === undefined) return { state: 'partner_missing', amountPaise: mine };
  return { state: 'suggested', amountPaise: mine + partner };
}

export interface SplitFund {
  id: string;
  weight: number;
  monthlyTargetPaise?: number | null;
}

export interface Share {
  fundId: string;
  sharePaise: number;
  capped: boolean;
}

/** Splits by weight with one overflow pass, then rounds to whole rupees (logic §3). */
export function splitSavings(amountPaise: number, funds: SplitFund[]): Share[] {
  if (funds.length === 0) return [];
  const W = funds.reduce((t, f) => t + f.weight, 0);
  const raw = funds.map((f) => (amountPaise * f.weight) / W);
  const capped = funds.map(() => false);
  let pool = 0;
  funds.forEach((f, i) => {
    const target = f.monthlyTargetPaise;
    if (target != null && raw[i] > target) {
      pool += raw[i] - target;
      raw[i] = target;
      capped[i] = true;
    }
  });
  const uncappedW = funds.reduce((t, f, i) => (capped[i] ? t : t + f.weight), 0);
  if (pool > 0 && uncappedW > 0) {
    funds.forEach((f, i) => {
      if (!capped[i]) raw[i] += (pool * f.weight) / uncappedW;
    });
  }
  // Whole rupees, remainder to the highest weight (first on ties).
  const shares = raw.map((r) => Math.floor(r / 100) * 100);
  const remainder = amountPaise - shares.reduce((t, s) => t + s, 0);
  let top = 0;
  funds.forEach((f, i) => {
    if (f.weight > funds[top].weight) top = i;
  });
  shares[top] += remainder;
  return funds.map((f, i) => ({ fundId: f.id, sharePaise: shares[i], capped: capped[i] }));
}


/** What's typed in the big ₹ input → whole rupees in paise; '' → null. */
export function parseTypedAmount(text: string): number | null {
  const digits = text.replace(/[^\d]/g, '');
  return digits ? Number(digits) * 100 : null;
}

/** Indian grouping while typing, no ₹ (the input shows its own prefix). */
export function groupTyped(paise: number | null): string {
  return paise === null ? '' : formatINR(paise, { sign: 'never' }).replace('₹', '');
}

export type StatusLine = { tone: 'good' | 'mine' | 'neutral'; text: string; useSuggested?: string };

/** The line under the amount (screens.md §6 states). */
export function savingsStatus(s: Suggestion, amountPaise: number | null): StatusLine[] {
  const lines: StatusLine[] = [];
  if (s.state === 'blank') {
    lines.push({ tone: 'neutral', text: "We couldn't find a salary credit this month. Enter the amount you saved." });
    return lines;
  }
  const suggested = formatINR(s.amountPaise);
  if (amountPaise === s.amountPaise) lines.push({ tone: 'good', text: 'Suggested from your statements' });
  else lines.push({ tone: 'mine', text: `Your number (suggested ${suggested})`, useSuggested: `Use suggested ${suggested}` });
  if (s.state === 'partner_missing') lines.push({ tone: 'neutral', text: "Partner hasn't imported yet. This is your part only." });
  return lines;
}

/** Soft warning when the typed amount is > 150% of what statements show. */
export function looksTooHigh(amountPaise: number | null, s: Suggestion): boolean {
  if (amountPaise === null || s.amountPaise === null || s.amountPaise <= 0) return false;
  return amountPaise > s.amountPaise * 1.5;
}
