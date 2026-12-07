// Everything the Savings screen needs for one month (screens.md §6).

import { allocationFor, listFunds, listItems, type AllocationData, type Fund, type Item } from './household';
import { contributionBreakdown, monthsWithData, type ContributionBreakdown } from './month';
import { listPartnerItems } from '../sync/localStore';
import type { ContributionData } from '../sync/payload';
import { contribution, householdSuggestion, type Suggestion } from '../domain/savings';
import { addMonths, defaultMonth } from '../domain/months';

export interface SavingsState {
  month: string;
  breakdown: ContributionBreakdown;
  mine: number | null;
  /** undefined = partner hasn't imported this month; null = not confident. */
  partner: number | null | undefined;
  suggestion: Suggestion;
  funds: Fund[];
  allocation: Item<AllocationData> | null;
}

export function partnerContribution(month: string): number | null | undefined {
  const item = listPartnerItems<ContributionData>('contribution').find((c) => c.data.month === month);
  return item ? item.data.contributionPaise : undefined;
}

export function savingsState(month: string): SavingsState {
  const breakdown = contributionBreakdown(month);
  const mine = contribution(breakdown);
  const partner = partnerContribution(month);
  return {
    month,
    breakdown,
    mine,
    partner,
    suggestion: householdSuggestion(mine, partner),
    funds: listFunds(),
    allocation: allocationFor(month),
  };
}

/**
 * Months the household has data for: this phone's rows, plus the partner's
 * shared spends and contributions, plus allocations. Without the partner's
 * months, a phone with no import of its own opened on the wrong month
 * (browser test, 6 Dec 2026).
 */
/**
 * The split that money added to a fund today is counted in: the month the
 * Savings screen opens on, or the one after if that month is already split.
 */
export function nextSplitMonth(today: Date): string {
  const month = defaultMonth(householdMonths(), today);
  return allocationFor(month) ? addMonths(month, 1) : month;
}

export function householdMonths(): string[] {
  const months = new Set(monthsWithData());
  for (const c of listPartnerItems<ContributionData>('contribution')) months.add(c.data.month);
  for (const t of listPartnerItems<{ date: string }>('ours_txn')) months.add(t.data.date.slice(0, 7));
  for (const a of listItems<AllocationData>('allocation')) months.add(a.data.month);
  return [...months].sort().reverse();
}
