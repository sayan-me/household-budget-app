// This phone's numbers for one month (logic.md §2, screens.md §5). Reads
// local rows only. Refunds linked to a purchase are netted into it.

import { and, eq, inArray, like, sql } from 'drizzle-orm';

import { getDb } from './index';
import { categories, loans, transactions } from './schema';
import { FALLBACK_CATEGORY } from '../domain/categories';

const SPEND_KINDS = ['spend', 'card_emi', 'cash'] as const;

export interface SpendRow {
  id: number;
  date: string;
  amountPaise: number;
  description: string;
  category: string;
  fundKey: string | null;
  /** Linked refunds already taken off. */
  netPaise: number;
}

/** Reviewed spends of one scope in a month, refunds netted. */
export function spendsFor(month: string, scope: 'mine' | 'ours'): SpendRow[] {
  const db = getDb();
  const rows = db
    .select({
      id: transactions.id,
      date: transactions.date,
      amountPaise: transactions.amountPaise,
      description: transactions.description,
      category: categories.name,
      fundKey: transactions.fundKey,
    })
    .from(transactions)
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .where(
      and(
        like(transactions.date, `${month}-%`),
        eq(transactions.scope, scope),
        eq(transactions.direction, 'debit'),
        inArray(transactions.kind, [...SPEND_KINDS])
      )
    )
    .orderBy(transactions.date, transactions.id)
    .all();
  if (rows.length === 0) return [];
  const refunds = db
    .select({ linkedTxnId: transactions.linkedTxnId, total: sql<number>`sum(${transactions.amountPaise})` })
    .from(transactions)
    .where(and(eq(transactions.direction, 'credit'), inArray(transactions.linkedTxnId, rows.map((r) => r.id))))
    .groupBy(transactions.linkedTxnId)
    .all();
  const refunded = new Map(refunds.map((r) => [r.linkedTxnId, Number(r.total)]));
  // Unmatched refunds reviewed into a scope reduce that scope's total too.
  return rows.map((r) => ({
    ...r,
    category: r.category ?? FALLBACK_CATEGORY,
    netPaise: r.amountPaise - (refunded.get(r.id) ?? 0),
  }));
}

/** Unmatched refund credits someone reviewed as Mine or Ours this month. */
function reviewedRefundsPaise(month: string, scope: 'mine' | 'ours'): number {
  const r = getDb()
    .select({ total: sql<number>`coalesce(sum(${transactions.amountPaise}), 0)` })
    .from(transactions)
    .where(
      and(
        like(transactions.date, `${month}-%`),
        eq(transactions.scope, scope),
        eq(transactions.direction, 'credit'),
        sql`${transactions.linkedTxnId} is null`
      )
    )
    .get();
  return Number(r?.total ?? 0);
}

export function totalFor(month: string, scope: 'mine' | 'ours'): number {
  return spendsFor(month, scope).reduce((t, r) => t + r.netPaise, 0) - reviewedRefundsPaise(month, scope);
}

export interface CategoryTotal {
  category: string;
  paise: number;
}

export function byCategory(rows: { category: string | null; paise: number }[]): CategoryTotal[] {
  const totals = new Map<string, number>();
  for (const r of rows) {
    const name = r.category ?? FALLBACK_CATEGORY;
    totals.set(name, (totals.get(name) ?? 0) + r.paise);
  }
  return [...totals.entries()]
    .map(([category, paise]) => ({ category, paise }))
    .filter((c) => c.paise > 0)
    .sort((a, b) => b.paise - a.paise || a.category.localeCompare(b.category));
}

export interface ContributionBreakdown {
  incomePaise: number;
  incomeCredits: number;
  minePaise: number;
  oursPaidPaise: number;
  emis: { name: string; paise: number }[];
  emiPaise: number;
}

/** logic §2 inputs, from this phone's rows for the month. */
export function contributionBreakdown(month: string): ContributionBreakdown {
  const db = getDb();
  const income = db
    .select({ total: sql<number>`coalesce(sum(${transactions.amountPaise}), 0)`, n: sql<number>`count(*)` })
    .from(transactions)
    .where(and(like(transactions.date, `${month}-%`), eq(transactions.kind, 'income'), eq(transactions.direction, 'credit')))
    .get();
  const emiRows = db
    .select({ name: loans.name, amountPaise: transactions.amountPaise })
    .from(transactions)
    .leftJoin(loans, eq(transactions.loanId, loans.id))
    .where(and(like(transactions.date, `${month}-%`), eq(transactions.kind, 'loan_emi'), eq(transactions.direction, 'debit')))
    .all();
  const emiByName = new Map<string, number>();
  for (const e of emiRows) {
    const name = e.name ?? 'Loan EMI';
    emiByName.set(name, (emiByName.get(name) ?? 0) + e.amountPaise);
  }
  const emis = [...emiByName.entries()].map(([name, paise]) => ({ name, paise }));
  return {
    incomePaise: Number(income?.total ?? 0),
    incomeCredits: Number(income?.n ?? 0),
    minePaise: totalFor(month, 'mine'),
    oursPaidPaise: totalFor(month, 'ours'),
    emis,
    emiPaise: emis.reduce((t, e) => t + e.paise, 0),
  };
}

/** Months (YYYY-MM) with any imported row, newest first. */
export function monthsWithData(): string[] {
  return getDb()
    .selectDistinct({ month: sql<string>`substr(${transactions.date}, 1, 7)` })
    .from(transactions)
    .orderBy(sql`1 desc`)
    .all()
    .map((r) => r.month);
}

