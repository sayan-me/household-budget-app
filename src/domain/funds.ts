// Fund balance (logic.md §4). Pure, paise.

export interface BalanceInput {
  openingPaise: number;
  allocations: number[];
  topUps: number[];
  /** Spends tagged to the fund, net of matched refunds. */
  withdrawals: number[];
}

const sum = (xs: number[]) => xs.reduce((t, x) => t + x, 0);

export function fundBalance(i: BalanceInput): { balancePaise: number; overdrawn: boolean } {
  const balancePaise = i.openingPaise + sum(i.allocations) + sum(i.topUps) - sum(i.withdrawals);
  return { balancePaise, overdrawn: balancePaise < 0 };
}

export type FundKind = 'normal' | 'guilt_free';

/** A guilt-free fund's balance is only shown to its owner; the partner sees "Private". */
export function visibleBalance(
  fund: { kind: FundKind; ownerId: string | null },
  viewerId: string,
  balancePaise: number
): { show: 'balance'; balancePaise: number } | { show: 'private' } {
  if (fund.kind === 'guilt_free' && fund.ownerId !== viewerId) return { show: 'private' };
  return { show: 'balance', balancePaise };
}

/**
 * A guilt-free fund is "You" on its owner's phone and "Partner" on the other,
 * whatever name was typed (bug seen in the browser test, 6 Dec 2026: both
 * phones said "· You").
 */
export function fundDisplayName(fund: { name: string; kind: FundKind; ownerId: string | null }, viewerId: string | null): string {
  if (fund.kind !== 'guilt_free') return fund.name;
  return fund.ownerId === viewerId ? 'Guilt-free money · You' : 'Guilt-free money · Partner';
}
