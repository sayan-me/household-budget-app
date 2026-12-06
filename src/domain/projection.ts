// Upcoming-cost projection and shortfall (logic.md §5). Pure, paise.

import { addMonths } from './months';

export interface UpcomingCost {
  id: string;
  name: string;
  amountPaise: number;
  dueMonth: string; // YYYY-MM
  repeat: 'yearly' | 'once';
  fundId: string | null;
  paid: boolean;
}

export interface ProjectionFund {
  id: string;
  weight: number;
  balancePaise: number;
  /** Allocation shares to this fund, newest first. */
  recentAllocations: number[];
}

export interface ProjectionContext {
  currentMonth: string;
  totalWeight: number;
  /** The latest month's split amount, for funds with no allocation yet. */
  lastNetSavingsPaise: number;
}

export interface Projection {
  costId: string;
  fundId: string | null;
  /** null when the cost has no fund ("Link a fund to see if it's covered"). */
  projectedPaise: number | null;
  shortfallPaise: number;
  monthsUntilDue: number;
}

export function monthsUntil(current: string, due: string): number {
  const n = (Number(due.slice(0, 4)) - Number(current.slice(0, 4))) * 12 + Number(due.slice(5, 7)) - Number(current.slice(5, 7));
  return Math.max(0, n);
}

export function monthlyEstimate(recent: number[], weightSharePaise: number): number {
  const last = recent.slice(0, 3);
  if (last.length === 0) return weightSharePaise;
  return Math.round(last.reduce((t, a) => t + a, 0) / last.length);
}

function estimateFor(fund: ProjectionFund, ctx: ProjectionContext): number {
  const share = ctx.totalWeight > 0 ? Math.round((ctx.lastNetSavingsPaise * fund.weight) / ctx.totalWeight) : 0;
  return monthlyEstimate(fund.recentAllocations, share);
}

/** One projection per unpaid cost, in due order. Earlier unpaid costs on a fund come off later ones. */
export function projectCosts(costs: UpcomingCost[], funds: ProjectionFund[], ctx: ProjectionContext, override?: { fundId: string; estimatePaise: number }): Projection[] {
  const byFund = new Map(funds.map((f) => [f.id, f]));
  const unpaid = costs.filter((c) => !c.paid).sort((a, b) => a.dueMonth.localeCompare(b.dueMonth) || a.name.localeCompare(b.name));
  return unpaid.map((cost) => {
    const months = monthsUntil(ctx.currentMonth, cost.dueMonth);
    const fund = cost.fundId ? byFund.get(cost.fundId) : undefined;
    if (!fund) return { costId: cost.id, fundId: cost.fundId, projectedPaise: null, shortfallPaise: 0, monthsUntilDue: months };
    const estimate = override?.fundId === fund.id ? override.estimatePaise : estimateFor(fund, ctx);
    const earlier = unpaid
      .filter((c) => c.fundId === fund.id && c.id !== cost.id && c.dueMonth < cost.dueMonth)
      .reduce((t, c) => t + c.amountPaise, 0);
    const projectedPaise = fund.balancePaise + estimate * months - earlier;
    return { costId: cost.id, fundId: fund.id, projectedPaise, shortfallPaise: Math.max(0, cost.amountPaise - projectedPaise), monthsUntilDue: months };
  });
}

/**
 * A past allocation re-scaled to the fund's weight share today, so raising a
 * weight changes the projection straight away. Without the weights it was
 * split with (older allocations), it's used as it is.
 * Bug (browser test, 6 Dec 2026): after "Raise weight", the good card said
 * "Covered by March" but the shortfall card still showed the old shortfall.
 */
export function scaleToWeight(
  sharePaise: number,
  then: { weight?: number; totalWeight?: number },
  now: { weight: number; totalWeight: number }
): number {
  if (!then.weight || !then.totalWeight || now.totalWeight <= 0) return sharePaise;
  return Math.round((sharePaise * (now.weight / now.totalWeight)) / (then.weight / then.totalWeight));
}

/** Fix 1: weight + 1. The fund's estimate scales with its share of the split. */
export function raiseWeightEffect(cost: UpcomingCost, fund: ProjectionFund, ctx: ProjectionContext) {
  const W = ctx.totalWeight;
  const before = estimateFor(fund, ctx);
  const newEstimatePaise = W > 0 && fund.weight > 0 ? Math.round((before * ((fund.weight + 1) / (W + 1))) / (fund.weight / W)) : before;
  const [p] = projectCosts([cost], [fund], ctx, { fundId: fund.id, estimatePaise: newEstimatePaise });
  const S = ctx.lastNetSavingsPaise;
  const othersLessPaise = W > 0 ? Math.round(S / W - S / (W + 1)) : 0;
  return { newWeight: fund.weight + 1, newEstimatePaise, shortfallPaise: p.shortfallPaise, othersLessPaise };
}

/** "about ₹70": nearest ₹10. */
export function roundAbout(paise: number): number {
  return Math.round(paise / 1000) * 1000;
}

/** A spend from the cost's fund within ±10% of the amount, dated in the due month ±1. */
export function isPaidBy(cost: UpcomingCost, spend: { fundId: string | null; amountPaise: number; date: string }): boolean {
  if (!cost.fundId || spend.fundId !== cost.fundId) return false;
  if (Math.abs(spend.amountPaise - cost.amountPaise) > cost.amountPaise * 0.1) return false;
  const month = spend.date.slice(0, 7);
  return [addMonths(cost.dueMonth, -1), cost.dueMonth, addMonths(cost.dueMonth, 1)].includes(month);
}

/** After paying: yearly costs move 12 months on; one-off costs are done. */
export function nextDue(cost: UpcomingCost): { dueMonth: string; paid: boolean } {
  return cost.repeat === 'yearly' ? { dueMonth: addMonths(cost.dueMonth, 12), paid: false } : { dueMonth: cost.dueMonth, paid: true };
}
