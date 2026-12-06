// Queries behind the Review screen (screens.md §4). Kept thin: the screen
// decides what to show, these only read and write rows.

import { and, eq, gte, inArray, isNotNull, isNull, notInArray, or, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';

import { getDb } from './index';
import { accounts, categories, labels, loans, merchantRules, transactionLabels, transactions } from './schema';
import { FALLBACK_CATEGORY } from '../domain/categories';
import { notifyLocalChange } from './changes';
import type { AutoSortedRow } from '../domain/sorted';
import type { ReviewRow, Scope } from '../domain/review';

// Rows that belong in review (screens.md §4): money going out as a spend,
// card EMI or cash, plus refunds the classifier couldn't match to a purchase.
// Transfers, card bills, income, loan EMIs and matched refunds are sorted by
// the classifier and never land here.
const REVIEWABLE = or(
  and(eq(transactions.direction, 'debit'), inArray(transactions.kind, ['spend', 'card_emi', 'cash'])),
  and(eq(transactions.direction, 'credit'), eq(transactions.kind, 'refund'), isNull(transactions.linkedTxnId))
);

const ruleCategory = alias(categories, 'rule_category');

export function listUnreviewed(): ReviewRow[] {
  const rows = getDb()
    .select({
      id: transactions.id,
      date: transactions.date,
      amountPaise: transactions.amountPaise,
      description: transactions.description,
      accountName: accounts.name,
      direction: transactions.direction,
      kind: transactions.kind,
      merchantKey: transactions.merchantKey,
      categoryName: categories.name,
      ruleScope: merchantRules.scope,
      ruleCategoryId: merchantRules.categoryId,
      ruleCategoryName: ruleCategory.name,
      ruleFundKey: merchantRules.fundKey,
    })
    .from(transactions)
    .innerJoin(accounts, eq(transactions.accountId, accounts.id))
    .leftJoin(categories, eq(transactions.categoryId, categories.id))
    .leftJoin(merchantRules, eq(transactions.merchantKey, merchantRules.merchantKey))
    .leftJoin(ruleCategory, eq(merchantRules.categoryId, ruleCategory.id))
    .where(and(REVIEWABLE, isNull(transactions.reviewedAt)))
    .orderBy(transactions.date, transactions.id)
    .all();

  return rows.map(({ ruleScope, ruleCategoryId, ruleCategoryName, ruleFundKey, kind, ...row }) => ({
    ...row,
    kind: kind as ReviewRow['kind'],
    remembered: ruleScope
      ? { scope: ruleScope, categoryId: ruleCategoryId, categoryName: ruleCategoryName, fundKey: ruleFundKey }
      : null,
  }));
}

/**
 * How many rows are waiting in Review. Uses the same filter as the Review
 * screen, so the Import screen's "Next: review N spends" can't count card
 * bills, transfers or loan EMIs that never show up there.
 */
export function countUnreviewed(): number {
  return getDb()
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(REVIEWABLE, isNull(transactions.reviewedAt)))
    .all().length;
}

export function countReviewed(): number {
  return getDb()
    .select({ id: transactions.id })
    .from(transactions)
    .where(and(REVIEWABLE, isNotNull(transactions.reviewedAt)))
    .all().length;
}

export function listCategories(): { id: number; name: string }[] {
  return getDb().select().from(categories).orderBy(categories.id).all();
}

/** Adds a category the person typed (already checked by checkNewCategory). */
export function addCategory(name: string): { id: number; name: string } {
  const db = getDb();
  db.insert(categories).values({ name }).onConflictDoNothing().run();
  const row = db.select().from(categories).where(eq(categories.name, name)).get();
  if (!row) throw new Error(`Couldn't save the category "${name}".`);
  return row;
}

export function listLabels(): { id: number; name: string }[] {
  return getDb().select().from(labels).orderBy(labels.name).all();
}

/** Adds a label the person typed (already checked by checkNewLabel). */
export function addLabel(name: string): { id: number; name: string } {
  const db = getDb();
  db.insert(labels).values({ name }).onConflictDoNothing().run();
  const row = db.select().from(labels).where(eq(labels.name, name)).get();
  if (!row) throw new Error(`Couldn't save the label "${name}".`);
  return row;
}

/** Renames in place. Spends point at the id, so every one already using it shows the new name. */
export function renameCategory(id: number, name: string): void {
  getDb().update(categories).set({ name }).where(eq(categories.id, id)).run();
  touchOurs(eq(transactions.categoryId, id));
}

/** Ours rows whose shared copy shows a changed name get re-sent. */
function touchOurs(where: SQL | undefined) {
  getDb()
    .update(transactions)
    .set({ updatedAt: new Date().toISOString() })
    .where(and(eq(transactions.scope, 'ours'), where))
    .run();
  notifyLocalChange();
}

/** Deletes a category; its spends and remembered merchants move to "Other". */
export function deleteCategory(id: number): void {
  const db = getDb();
  const other = db.select().from(categories).where(eq(categories.name, FALLBACK_CATEGORY)).get();
  if (!other || other.id === id) throw new Error(`“${FALLBACK_CATEGORY}” can't be deleted.`);
  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.update(transactions)
      .set({ updatedAt: now })
      .where(and(eq(transactions.categoryId, id), eq(transactions.scope, 'ours')))
      .run();
    tx.update(transactions).set({ categoryId: other.id }).where(eq(transactions.categoryId, id)).run();
    tx.update(merchantRules).set({ categoryId: other.id }).where(eq(merchantRules.categoryId, id)).run();
    tx.delete(categories).where(eq(categories.id, id)).run();
  });
  notifyLocalChange();
}

const withLabel = (id: number) =>
  inArray(
    transactions.id,
    getDb()
      .select({ id: transactionLabels.transactionId })
      .from(transactionLabels)
      .where(eq(transactionLabels.labelId, id))
  );

export function renameLabel(id: number, name: string): void {
  getDb().update(labels).set({ name }).where(eq(labels.id, id)).run();
  touchOurs(withLabel(id));
}

/** Deletes a label and takes it off every spend. */
export function deleteLabel(id: number): void {
  touchOurs(withLabel(id));
  getDb().transaction((tx) => {
    tx.delete(transactionLabels).where(eq(transactionLabels.labelId, id)).run();
    tx.delete(labels).where(eq(labels.id, id)).run();
  });
}

type Rule = typeof merchantRules.$inferSelect;

/**
 * Everything Undo needs to put things back: the rows to un-review, the
 * category each had before (the classifier may have pre-set Fees or Fuel),
 * and the merchant rules as they were before this commit wrote them.
 */
export interface ReviewUndo {
  ids: number[];
  categoryBefore: { id: number; categoryId: number | null; fundKey?: string | null }[];
  rulesBefore: { merchantKey: string; rule: Rule | null }[];
}

function otherCategoryId(db: ReturnType<typeof getDb>): number | null {
  return db.select().from(categories).where(eq(categories.name, FALLBACK_CATEGORY)).get()?.id ?? null;
}

/**
 * Tags rows. A missing category commits as "Other" (screens.md §4: never
 * block). With `remember`, each row's merchant is upserted into
 * merchant_rules so next month it comes back pre-filled. The small-payments
 * batch passes remember: false: one-off QR payees would pollute memory.
 */
export function commitReview(
  ids: number[],
  scope: Scope,
  categoryId: number | null,
  labelIds: number[] = [],
  options: { remember?: boolean; fundKey?: string | null } = {}
): ReviewUndo {
  return commitEach(
    ids.map((id) => ({ id, scope, categoryId, fundKey: options.fundKey ?? null, remember: options.remember ?? false })),
    labelIds
  );
}

/**
 * "Accept all" on the Pre-filled list: each row takes its own scope and
 * category. Only rows whose pill was flipped update merchant memory (the
 * most recent choice wins, screens.md §4).
 */
export function acceptPrefilled(
  items: { id: number; scope: Scope; categoryId: number | null; fundKey?: string | null; flipped: boolean }[]
): ReviewUndo {
  return commitEach(
    items.map((i) => ({ id: i.id, scope: i.scope, categoryId: i.categoryId, fundKey: i.fundKey ?? null, remember: i.flipped })),
    []
  );
}

function commitEach(
  items: { id: number; scope: Scope; categoryId: number | null; fundKey: string | null; remember: boolean }[],
  labelIds: number[]
): ReviewUndo {
  const undo: ReviewUndo = { ids: items.map((i) => i.id), categoryBefore: [], rulesBefore: [] };
  if (items.length === 0) return undo;
  const db = getDb();
  const other = otherCategoryId(db);
  const now = new Date().toISOString();
  const before = db
    .select({
      id: transactions.id,
      categoryId: transactions.categoryId,
      fundKey: transactions.fundKey,
      merchantKey: transactions.merchantKey,
    })
    .from(transactions)
    .where(inArray(transactions.id, undo.ids))
    .all();
  const byId = new Map(before.map((r) => [r.id, r]));
  undo.categoryBefore = before.map(({ id, categoryId, fundKey }) => ({ id, categoryId, fundKey }));

  db.transaction((tx) => {
    for (const item of items) {
      const category = item.scope === 'ignore' ? null : (item.categoryId ?? other);
      const fundKey = item.scope === 'ignore' ? null : item.fundKey;
      tx.update(transactions)
        .set({ scope: item.scope, categoryId: category, fundKey, reviewedAt: now, updatedAt: now })
        .where(eq(transactions.id, item.id))
        .run();
      for (const labelId of item.scope === 'ignore' ? [] : labelIds) {
        tx.insert(transactionLabels).values({ transactionId: item.id, labelId }).onConflictDoNothing().run();
      }

      const key = byId.get(item.id)?.merchantKey;
      if (!item.remember || !key) continue;
      if (!undo.rulesBefore.some((r) => r.merchantKey === key)) {
        const rule = tx.select().from(merchantRules).where(eq(merchantRules.merchantKey, key)).get() ?? null;
        undo.rulesBefore.push({ merchantKey: key, rule });
      }
      const values = { scope: item.scope, categoryId: category, fundKey };
      tx.insert(merchantRules)
        .values({ merchantKey: key, ...values })
        .onConflictDoUpdate({ target: merchantRules.merchantKey, set: values })
        .run();
    }
  });
  notifyLocalChange();
  return undo;
}

/**
 * Undo puts rows back to unreviewed with the category they had before, takes
 * off labels added at review, and restores merchant memory. Also accepts a
 * plain id list (no memory to restore).
 */
export function undoReview(undo: ReviewUndo | number[]): void {
  const u: ReviewUndo = Array.isArray(undo) ? { ids: undo, categoryBefore: [], rulesBefore: [] } : undo;
  if (u.ids.length === 0) return;
  const db = getDb();
  const categoryOf = new Map(u.categoryBefore.map((c) => [c.id, c.categoryId]));
  const fundOf = new Map(u.categoryBefore.map((c) => [c.id, c.fundKey ?? null]));
  const now = new Date().toISOString();
  db.transaction((tx) => {
    tx.delete(transactionLabels).where(inArray(transactionLabels.transactionId, u.ids)).run();
    for (const id of u.ids) {
      tx.update(transactions)
        // updatedAt moves too: if this row was already shared as Ours, the
        // partner's phone must get a deletion.
        .set({ scope: null, categoryId: categoryOf.get(id) ?? null, fundKey: fundOf.get(id) ?? null, reviewedAt: null, updatedAt: now })
        .where(eq(transactions.id, id))
        .run();
    }
    for (const { merchantKey, rule } of u.rulesBefore) {
      if (rule) {
        tx.update(merchantRules)
          .set({ scope: rule.scope, categoryId: rule.categoryId, fundId: rule.fundId, fundKey: rule.fundKey })
          .where(eq(merchantRules.merchantKey, merchantKey))
          .run();
      } else {
        tx.delete(merchantRules).where(eq(merchantRules.merchantKey, merchantKey)).run();
      }
    }
  });
  notifyLocalChange();
}

// ---------------------------------------------------------------------------
// "Sorted for you" (screens.md §4 item 2): rows the classifier kept out of
// review, and the escape hatch that sends one back.
// ---------------------------------------------------------------------------

/**
 * Rows the classifier sorted (transfers, card bills, income, matched refunds,
 * loan EMIs, loan payouts) dated on or after the earliest row still waiting
 * for review, i.e. the months being reviewed now.
 */
export function listAutoSorted(): AutoSortedRow[] {
  const db = getDb();
  const earliest = db
    .select({ date: transactions.date })
    .from(transactions)
    .where(and(REVIEWABLE, isNull(transactions.reviewedAt)))
    .orderBy(transactions.date)
    .get();
  if (!earliest) return [];
  return db
    .select({
      id: transactions.id,
      date: transactions.date,
      amountPaise: transactions.amountPaise,
      direction: transactions.direction,
      description: transactions.description,
      kind: transactions.kind,
      linkedTxnId: transactions.linkedTxnId,
      accountName: accounts.name,
      loanName: loans.name,
    })
    .from(transactions)
    .innerJoin(accounts, eq(transactions.accountId, accounts.id))
    .leftJoin(loans, eq(transactions.loanId, loans.id))
    .where(
      and(
        gte(transactions.date, earliest.date),
        isNull(transactions.reviewedAt),
        or(
          notInArray(transactions.kind, ['spend', 'card_emi', 'cash', 'refund']),
          and(eq(transactions.kind, 'refund'), isNotNull(transactions.linkedTxnId))
        )
      )
    )
    .orderBy(transactions.date, transactions.id)
    .all() as AutoSortedRow[];
}

/**
 * Escape hatch for a classifier mistake: a debit becomes a spend, a credit an
 * unmatched refund, so it shows up as a Needs-you card.
 */
export function sendToReview(id: number): void {
  const db = getDb();
  const row = db.select().from(transactions).where(eq(transactions.id, id)).get();
  if (!row) return;
  db.update(transactions)
    .set(
      row.direction === 'debit'
        ? { kind: 'spend', loanId: null }
        : { kind: 'refund', linkedTxnId: null, loanId: null }
    )
    .where(eq(transactions.id, id))
    .run();
}
