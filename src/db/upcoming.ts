// Upcoming costs, their projections and the two fixes (logic.md §5,
// screens.md §7). Nothing here moves money between funds on its own.

import { deleteItem, getItem, listFunds, listItems, putItem, updateFund, type AllocationData, type TopUpData, type UpcomingCostData } from './household';
import { fundViews, listWithdrawals } from './funds';
import { nextSplitMonth } from './savings';
import { addMonths, monthKey } from '../domain/months';
import {
  isPaidBy,
  nextDue,
  projectCosts,
  scaleToWeight,
  raiseWeightEffect,
  type Projection,
  type ProjectionContext,
  type ProjectionFund,
  type UpcomingCost,
} from '../domain/projection';

export type CostItem = UpcomingCost;

export function listCosts(): CostItem[] {
  return listItems<UpcomingCostData>('upcoming_cost').map((i) => ({ id: i.id, ...i.data }));
}

export function addCost(data: Omit<UpcomingCostData, 'paid'>): string {
  return putItem<UpcomingCostData>('upcoming_cost', { ...data, paid: false });
}

export function updateCost(id: string, data: UpcomingCostData): void {
  putItem<UpcomingCostData>('upcoming_cost', data, id);
}

export function deleteCost(id: string): void {
  deleteItem(id);
}

export interface PlanState {
  currentMonth: string;
  ctx: ProjectionContext;
  funds: (ProjectionFund & { name: string })[];
  costs: CostItem[];
  projections: Projection[];
}

function contextFor(today: Date, viewerId: string): Omit<PlanState, 'costs' | 'projections'> {
  const currentMonth = monthKey(today);
  const views = fundViews(viewerId);
  const allocations = listItems<AllocationData>('allocation').sort((a, b) => b.data.month.localeCompare(a.data.month));
  const totalWeight = views.reduce((t, v) => t + v.fund.data.weight, 0);
  const funds = views.map((v) => ({
    id: v.fund.id,
    name: v.fund.data.name,
    weight: v.fund.data.weight,
    // A partner's private fund has no visible balance: plan with 0.
    balancePaise: v.balancePaise ?? 0,
    recentAllocations: v.allocations.map((a) => scaleToWeight(a.sharePaise, a, { weight: v.fund.data.weight, totalWeight })),
  }));
  return {
    currentMonth,
    funds,
    ctx: {
      currentMonth,
      totalWeight,
      lastNetSavingsPaise: allocations[0]?.data.amountPaise ?? 0,
    },
  };
}

export function planState(today: Date, viewerId: string): PlanState {
  const base = contextFor(today, viewerId);
  const costs = listCosts();
  return { ...base, costs, projections: projectCosts(costs, base.funds, base.ctx) };
}

/** Shortfalls, largest first (Funds cards, Home banner, Agenda). */
export function shortfalls(state: PlanState): { cost: CostItem; projection: Projection; fund: PlanState['funds'][number] }[] {
  return state.projections
    .filter((p) => p.shortfallPaise > 0 && p.fundId)
    .map((p) => ({ cost: state.costs.find((c) => c.id === p.costId)!, projection: p, fund: state.funds.find((f) => f.id === p.fundId)! }))
    .sort((a, b) => b.projection.shortfallPaise - a.projection.shortfallPaise);
}

/** Costs due between now and `months` ahead (inclusive), unpaid, in due order. */
export function dueWithin(state: PlanState, months: number): { cost: CostItem; projection: Projection }[] {
  const last = addMonths(state.currentMonth, months);
  return state.projections
    .map((p) => ({ cost: state.costs.find((c) => c.id === p.costId)!, projection: p }))
    .filter(({ cost }) => cost.dueMonth >= state.currentMonth && cost.dueMonth <= last);
}

// ---- Fixes (never automatic) ---------------------------------------------

export function previewRaiseWeight(state: PlanState, costId: string) {
  const cost = state.costs.find((c) => c.id === costId)!;
  const fund = state.funds.find((f) => f.id === cost.fundId)!;
  return raiseWeightEffect(cost, fund, state.ctx);
}

/** Fix 1. Returns an undo. */
export function raiseWeight(fundId: string): () => void {
  const fund = getItem<{ weight: 1 | 2 | 3 }>(fundId);
  if (!fund || fund.data.weight >= 3) return () => {};
  const before = fund.data.weight;
  updateFund(fundId, { weight: (before + 1) as 1 | 2 | 3 });
  return () => updateFund(fundId, { weight: before });
}

/** Fix 2: an extra top-up of exactly the shortfall, counted in next month's split. Returns an undo. */
export function addTopUp(fundId: string, amountPaise: number, costId: string | null, today: Date): () => void {
  // Counted in the next split still to be made. It used to be next calendar
  // month, so a top-up added before November's split skipped it (found while
  // adding "Add money", 7 Dec 2026).
  // Top-ups are shared items: a guilt-free fund's would tell the partner.
  if (getItem<{ kind: string }>(fundId)?.data.kind === 'guilt_free') throw new Error('Guilt-free funds take no top-ups.');
  const id = putItem<TopUpData>('topup', { fundId, amountPaise, month: nextSplitMonth(today), costId });
  return () => deleteItem(id);
}

export function topUpsFor(month: string): TopUpData[] {
  return listItems<TopUpData>('topup')
    .map((t) => t.data)
    .filter((t) => t.month === month);
}

// ---- Mark as paid ---------------------------------------------------------

/** Marks costs paid when a matching fund spend exists; yearly ones roll forward. Returns how many changed. */
export function autoMarkPaid(): number {
  const withdrawals = listWithdrawals();
  // One spend pays one cost (review on PR 7: a single spend marked two
  // similar costs on the same fund as paid). Earliest due costs go first.
  const used = new Set<number>();
  let changed = 0;
  const costs = listCosts().sort((a, b) => a.dueMonth.localeCompare(b.dueMonth) || a.name.localeCompare(b.name));
  for (const cost of costs) {
    if (cost.paid || !cost.fundId) continue;
    const hit = withdrawals.findIndex((w, i) => !used.has(i) && isPaidBy(cost, { fundId: w.fundId, amountPaise: w.amountPaise, date: w.date }));
    if (hit < 0) continue;
    used.add(hit);
    const { id, ...data } = cost;
    updateCost(id, { ...data, ...nextDue(cost) });
    changed++;
  }
  return changed;
}

export function fundNames(): Map<string, string> {
  return new Map(listFunds({ includeArchived: true }).map((f) => [f.id, f.data.name]));
}
