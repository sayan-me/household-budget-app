import { and, eq, gte, inArray, isNull, lte } from 'drizzle-orm';

import { getDb } from '../db';
import { accounts, categories, loans, transactions } from '../db/schema';
import { classify, matchRefund, REFUND_WINDOW_DAYS, type RuleId } from '../domain/classify';
import { merchantKey } from '../domain/merchantKey';
import { dedupeRows } from './normalise';
import type { NormalisedRow } from './types';

type Db = ReturnType<typeof getDb>;
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/**
 * Saves new rows from one statement. Each row is classified (M3) on the way
 * in, so card bills, own transfers, salary and loan EMIs never reach Review,
 * and refunds are linked to the purchase they reverse.
 */
export async function importRows(
  accountId: number,
  rows: NormalisedRow[]
): Promise<{ added: number; skipped: number }> {
  const db = getDb();
  const existing = db
    .select({ dedupeHash: transactions.dedupeHash })
    .from(transactions)
    .where(eq(transactions.accountId, accountId))
    .all();

  const hashes = new Set(existing.map((r) => r.dedupeHash));
  const { fresh, skipped } = dedupeRows(accountId, rows, hashes);
  const context = loadContext(db, accountId);

  db.transaction((tx) => {
    const refunds: { id: number; rule: RuleId }[] = [];
    for (const row of fresh) {
      const c = classify(row, context.account, context.loans);
      const inserted = tx
        .insert(transactions)
        .values({
          accountId,
          date: row.date,
          amountPaise: row.amountPaise,
          direction: row.direction,
          description: row.description,
          merchantKey: merchantKey(row.description),
          kind: c.kind,
          loanId: c.loanId,
          categoryId: c.category ? (context.categoryIds.get(c.category) ?? null) : null,
          dedupeHash: row.dedupeHash,
        })
        .returning({ id: transactions.id })
        .get();
      if (c.kind === 'refund') refunds.push({ id: inserted.id, rule: c.rule });
    }
    // Refunds from an earlier statement whose purchase only arrives now
    // (Graphify review on PR 3: they stayed unlinked and sat in Review).
    const waiting = tx
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, accountId), eq(transactions.kind, 'refund'), isNull(transactions.linkedTxnId), isNull(transactions.reviewedAt)))
      .all()
      .filter((r) => !refunds.some((n) => n.id === r.id));
    for (const row of waiting) {
      const c = classify(row, context.account, context.loans);
      if (c.kind === 'refund') refunds.push({ id: row.id, rule: c.rule });
    }
    linkRefunds(tx, accountId, refunds);
  });

  return { added: fresh.length, skipped };
}

/**
 * Runs the classifier again over rows nobody has reviewed yet, e.g. after the
 * EMI-account switch is flipped or a loan is added. Reviewed rows are never
 * touched: the person's own decision wins. Returns how many rows changed kind.
 */
export function reclassifyUnreviewed(accountId?: number): number {
  const db = getDb();
  const accountIds = accountId !== undefined
    ? [accountId]
    : db.select({ id: accounts.id }).from(accounts).all().map((a) => a.id);
  let changed = 0;

  for (const id of accountIds) {
    const context = loadContext(db, id);
    const rows = db
      .select()
      .from(transactions)
      .where(and(eq(transactions.accountId, id), isNull(transactions.reviewedAt)))
      .all();
    db.transaction((tx) => {
      const refunds: { id: number; rule: RuleId }[] = [];
      for (const row of rows) {
        const c = classify(row, context.account, context.loans);
        if (c.kind !== row.kind || c.loanId !== row.loanId) changed++;
        tx.update(transactions)
          // The category follows the new kind: a row re-sorted from Fees to a
          // loan EMI used to keep "Fees" (Graphify review on PR 3).
          .set({ kind: c.kind, loanId: c.loanId, linkedTxnId: null, categoryId: c.category ? (context.categoryIds.get(c.category) ?? null) : null })
          .where(eq(transactions.id, row.id))
          .run();
        if (c.kind === 'refund') refunds.push({ id: row.id, rule: c.rule });
      }
      linkRefunds(tx, id, refunds);
    });
  }
  return changed;
}

function loadContext(db: Db, accountId: number) {
  const account = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
  if (!account) throw new Error(`Account ${accountId} not found.`);
  return {
    account,
    loans: db.select({ id: loans.id, emiAmountPaise: loans.emiAmountPaise }).from(loans).all(),
    categoryIds: new Map(db.select().from(categories).all().map((c) => [c.name, c.id])),
  };
}

/** Links each refund credit to the purchase it reverses (same account), if one fits. */
function linkRefunds(tx: Tx, accountId: number, refunds: { id: number; rule: RuleId }[]) {
  for (const refund of refunds) {
    const credit = tx.select().from(transactions).where(eq(transactions.id, refund.id)).get();
    if (!credit) continue;
    const from = shiftDays(credit.date, -REFUND_WINDOW_DAYS);
    const candidates = tx
      .select({
        id: transactions.id,
        date: transactions.date,
        amountPaise: transactions.amountPaise,
        merchantKey: transactions.merchantKey,
        description: transactions.description,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.accountId, accountId),
          eq(transactions.direction, 'debit'),
          inArray(transactions.kind, ['spend', 'card_emi', 'cash']),
          gte(transactions.date, from),
          lte(transactions.date, credit.date)
        )
      )
      .all();
    const original = matchRefund({ ...credit, rule: refund.rule }, candidates);
    if (original !== null) {
      tx.update(transactions).set({ linkedTxnId: original }).where(eq(transactions.id, refund.id)).run();
    }
  }
}

function shiftDays(iso: string, days: number): string {
  const t = Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}
