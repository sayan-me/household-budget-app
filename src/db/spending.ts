// The Spending screen's numbers (screens.md §5). Mine: this phone only.
// Ours: this phone's Ours rows plus the partner's synced ones.

import { eq } from 'drizzle-orm';

import { getDb } from './index';
import { getSettings, listFunds, listItems, type AllocationData } from './household';
import { fundViews, listWithdrawals } from './funds';
import { byCategory, spendsFor, totalFor, type CategoryTotal } from './month';
import { loans } from './schema';
import { addMonths } from '../domain/months';
import { parseNarration } from '../domain/narration';
import { settleUp, type Settle } from '../domain/settle';
import { myRatio } from '../domain/spending';
import { listPartnerItems } from '../sync/localStore';
import type { OursTxnData } from '../sync/payload';
import { partnerContribution } from './savings';

export interface MineView {
  totalPaise: number;
  lastMonthPaise: number | null;
  categories: CategoryTotal[];
  guiltFree: { name: string; availablePaise: number; spentPaise: number; leftPaise: number; allocationPaise: number } | null;
}

export function mineView(month: string, me: string): MineView {
  const rows = spendsFor(month, 'mine');
  const prev = addMonths(month, -1);
  const prevRows = spendsFor(prev, 'mine');
  const gf = listFunds().find((f) => f.data.kind === 'guilt_free' && f.data.ownerId === me) ?? null;
  let guiltFree: MineView['guiltFree'] = null;
  if (gf) {
    const allocationPaise =
      listItems<AllocationData>('allocation')
        .find((a) => a.data.month === month)
        ?.data.shares.find((s) => s.fundId === gf.id)?.sharePaise ?? 0;
    const spentPaise = listWithdrawals()
      .filter((w) => w.fundId === gf.id && w.date.startsWith(month))
      .reduce((t, w) => t + w.amountPaise, 0);
    const leftPaise = fundViews(me).find((v) => v.fund.id === gf.id)?.balancePaise ?? 0;
    guiltFree = { name: gf.data.name, availablePaise: leftPaise + spentPaise, spentPaise, leftPaise, allocationPaise };
  }
  return {
    totalPaise: totalFor(month, 'mine'),
    lastMonthPaise: prevRows.length ? totalFor(prev, 'mine') : null,
    categories: byCategory(rows.map((r) => ({ category: r.category, paise: r.netPaise }))),
    guiltFree,
  };
}

export interface OursView {
  totalPaise: number;
  youPaise: number;
  partnerPaise: number;
  categories: CategoryTotal[];
  loans: { name: string; emiPaise: number; endDate: string | null }[];
  fromFunds: { fund: string; payee: string; amountPaise: number }[];
  /** undefined = partner hasn't imported this month. */
  partnerContribution: number | null | undefined;
  hasPartnerData: boolean;
  ratio: number | null;
  settle: Settle;
}

export function oursView(month: string, me: string): OursView {
  const mine = spendsFor(month, 'ours');
  const partner = listPartnerItems<OursTxnData>('ours_txn').filter((p) => p.data.date.startsWith(month));
  const partnerRows = partner.map((p) => ({
    category: p.data.category,
    paise: p.data.direction === 'credit' ? -p.data.amountPaise : p.data.amountPaise,
    payee: p.data.payee,
    fundKey: p.data.fundKey ?? null,
  }));
  const youPaise = mine.reduce((t, r) => t + r.netPaise, 0);
  const partnerPaise = partnerRows.reduce((t, r) => t + r.paise, 0);
  const totalPaise = youPaise + partnerPaise;

  const funds = new Map(listFunds({ includeArchived: true }).map((f) => [f.id, f.data.name]));
  const fromFunds = [
    ...mine.filter((r) => r.fundKey).map((r) => ({ fundKey: r.fundKey!, payee: parseNarration(r.description).payee, amountPaise: r.netPaise })),
    ...partnerRows.filter((r) => r.fundKey).map((r) => ({ fundKey: r.fundKey!, payee: r.payee, amountPaise: r.paise })),
  ]
    .filter((w) => funds.has(w.fundKey))
    .map((w) => ({ fund: funds.get(w.fundKey)!, payee: w.payee, amountPaise: w.amountPaise }));

  const localLoans = getDb()
    .select()
    .from(loans)
    .where(eq(loans.scope, 'ours'))
    .all()
    .map((l) => ({ name: l.name, emiPaise: l.emiAmountPaise, endDate: l.endDate }));
  const sharedLoans = listPartnerItems<{ name: string; emiAmountPaise: number; endDate: string | null }>('loan').map((l) => ({
    name: l.data.name,
    emiPaise: l.data.emiAmountPaise,
    endDate: l.data.endDate,
  }));

  const ratio = myRatio(getSettings(), me);
  return {
    totalPaise,
    youPaise,
    partnerPaise,
    categories: byCategory([
      ...mine.map((r) => ({ category: r.category, paise: r.netPaise })),
      ...partnerRows.map((r) => ({ category: r.category, paise: r.paise })),
    ]),
    loans: [...localLoans, ...sharedLoans],
    fromFunds,
    partnerContribution: partnerContribution(month),
    hasPartnerData: partner.length > 0,
    ratio,
    settle: settleUp(youPaise, totalPaise, ratio),
  };
}
