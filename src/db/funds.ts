// Fund balances (logic.md §4) from everything this phone knows: shared
// funds/allocations/top-ups, this phone's tagged spends (any scope) and the
// partner's Ours spends. Guilt-free balances only for their owner.

import { and, eq, isNotNull } from 'drizzle-orm';

import { getDb } from './index';
import { getPrivateOpening, listFunds, listItems, type AllocationData, type Fund, type TopUpData } from './household';
import { sharedCache, transactions } from './schema';
import { fundBalance, visibleBalance } from '../domain/funds';
import { parseNarration } from '../domain/narration';

export interface Withdrawal {
  fundId: string;
  date: string;
  amountPaise: number;
  payee: string;
  byPartner: boolean;
}

interface PartnerTxn {
  date: string;
  amountPaise: number;
  direction: 'debit' | 'credit';
  payee: string;
  fundKey?: string | null;
}

/** Every spend tagged to a fund (refund credits count negative). */
export function listWithdrawals(): Withdrawal[] {
  const db = getDb();
  const mine = db
    .select({
      fundId: transactions.fundKey,
      date: transactions.date,
      amountPaise: transactions.amountPaise,
      direction: transactions.direction,
      description: transactions.description,
      linkedTxnId: transactions.linkedTxnId,
    })
    .from(transactions)
    .where(isNotNull(transactions.fundKey))
    .all();
  const out: Withdrawal[] = mine.map((t) => ({
    fundId: t.fundId!,
    date: t.date,
    amountPaise: t.direction === 'credit' ? -t.amountPaise : t.amountPaise,
    payee: parseNarration(t.description).payee,
    byPartner: false,
  }));
  // Refunds linked to a fund spend come back to the fund.
  const fundOf = new Map(
    db
      .select({ id: transactions.id, fundKey: transactions.fundKey })
      .from(transactions)
      .where(isNotNull(transactions.fundKey))
      .all()
      .map((r) => [r.id, r.fundKey!])
  );
  if (fundOf.size) {
    for (const r of db
      .select()
      .from(transactions)
      .where(and(eq(transactions.direction, 'credit'), isNotNull(transactions.linkedTxnId)))
      .all()) {
      const fundId = fundOf.get(r.linkedTxnId!);
      if (fundId && !r.fundKey) out.push({ fundId, date: r.date, amountPaise: -r.amountPaise, payee: parseNarration(r.description).payee, byPartner: false });
    }
  }
  for (const r of db.select().from(sharedCache).where(and(eq(sharedCache.type, 'ours_txn'), eq(sharedCache.deleted, false))).all()) {
    const t = JSON.parse(r.dataJson) as PartnerTxn;
    if (!t.fundKey) continue;
    out.push({
      fundId: t.fundKey,
      date: t.date,
      amountPaise: t.direction === 'credit' ? -t.amountPaise : t.amountPaise,
      payee: t.payee,
      byPartner: true,
    });
  }
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

export interface FundView {
  fund: Fund;
  /** null when it's the partner's guilt-free fund ("Private"). */
  balancePaise: number | null;
  overdrawn: boolean;
  allocations: { month: string; sharePaise: number; weight?: number; totalWeight?: number }[];
  lastWithdrawal: Withdrawal | null;
  /** Money added straight to this fund (Add money, or a shortfall fix), newest first. */
  topUps: { id: string; month: string; amountPaise: number; fromShortfall: boolean }[];
}

export function fundViews(viewerId: string): FundView[] {
  const allocations = listItems<AllocationData>('allocation');
  const topUps = listItems<TopUpData>('topup');
  const withdrawals = listWithdrawals();
  return listFunds().map((fund) => {
    const allocs = allocations
      .flatMap((a) => a.data.shares.filter((s) => s.fundId === fund.id).map((s) => ({ month: a.data.month, sharePaise: s.sharePaise, weight: s.weight, totalWeight: a.data.totalWeight })))
      .sort((a, b) => b.month.localeCompare(a.month));
    const mine = withdrawals.filter((w) => w.fundId === fund.id);
    const isGuiltFree = fund.data.kind === 'guilt_free';
    const { balancePaise, overdrawn } = fundBalance({
      openingPaise: isGuiltFree ? getPrivateOpening(fund.id) : fund.data.openingPaise,
      allocations: allocs.map((a) => a.sharePaise),
      topUps: topUps.filter((t) => t.data.fundId === fund.id).map((t) => t.data.amountPaise),
      withdrawals: mine.map((w) => w.amountPaise),
    });
    const visible = visibleBalance({ kind: fund.data.kind, ownerId: fund.data.ownerId }, viewerId, balancePaise);
    return {
      fund,
      balancePaise: visible.show === 'balance' ? visible.balancePaise : null,
      overdrawn: visible.show === 'balance' && overdrawn,
      allocations: allocs,
      lastWithdrawal: visible.show === 'balance' ? (mine[0] ?? null) : null,
      // Graphify review on PR 8: the partner could see top-up amounts on a
      // private (guilt-free) fund.
      topUps: topUps
        .filter((t) => visible.show === 'balance' && t.data.fundId === fund.id)
        .map((t) => ({ id: t.id, month: t.data.month, amountPaise: t.data.amountPaise, fromShortfall: !!t.data.costId }))
        .sort((a, b) => b.month.localeCompare(a.month)),
    };
  });
}
