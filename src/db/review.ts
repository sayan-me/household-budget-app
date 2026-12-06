// Queries behind the Review screen (screens.md §4). Kept thin: the screen
// decides what to show, these only read and write rows.

import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';

import { getDb } from './index';
import { accounts, categories, labels, merchantRules, transactionLabels, transactions } from './schema';
import { FALLBACK_CATEGORY } from '../domain/categories';
import type { ReviewRow } from '../domain/review';

// Rows that belong in review: money going out as a spend, card EMI or cash.
// The classifier (M3) will later move transfers, bill payments etc. out of
// 'spend'; until then they show up here and can be marked Ignore.
const REVIEWABLE = and(
  eq(transactions.direction, 'debit'),
  inArray(transactions.kind, ['spend', 'card_emi', 'cash'])
);

export function listUnreviewed(): ReviewRow[] {
  return getDb()
    .select({
      id: transactions.id,
      date: transactions.date,
      amountPaise: transactions.amountPaise,
      description: transactions.description,
      accountName: accounts.name,
    })
    .from(transactions)
    .innerJoin(accounts, eq(transactions.accountId, accounts.id))
    .where(and(REVIEWABLE, isNull(transactions.reviewedAt)))
    .orderBy(transactions.date, transactions.id)
    .all();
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
}

/** Deletes a category; its spends and remembered merchants move to "Other". */
export function deleteCategory(id: number): void {
  const db = getDb();
  const other = db.select().from(categories).where(eq(categories.name, FALLBACK_CATEGORY)).get();
  if (!other || other.id === id) throw new Error(`“${FALLBACK_CATEGORY}” can't be deleted.`);
  db.transaction((tx) => {
    tx.update(transactions).set({ categoryId: other.id }).where(eq(transactions.categoryId, id)).run();
    tx.update(merchantRules).set({ categoryId: other.id }).where(eq(merchantRules.categoryId, id)).run();
    tx.delete(categories).where(eq(categories.id, id)).run();
  });
}

export function renameLabel(id: number, name: string): void {
  getDb().update(labels).set({ name }).where(eq(labels.id, id)).run();
}

/** Deletes a label and takes it off every spend. */
export function deleteLabel(id: number): void {
  getDb().transaction((tx) => {
    tx.delete(transactionLabels).where(eq(transactionLabels.labelId, id)).run();
    tx.delete(labels).where(eq(labels.id, id)).run();
  });
}

/** Tags rows. A missing category commits as "Other" (screens.md §4: never block). */
export function commitReview(
  ids: number[],
  scope: 'mine' | 'ours' | 'ignore',
  categoryId: number | null,
  labelIds: number[] = []
): void {
  if (ids.length === 0) return;
  const db = getDb();
  let category = categoryId;
  if (category === null && scope !== 'ignore') {
    category = db.select().from(categories).where(eq(categories.name, 'Other')).get()?.id ?? null;
  }
  db.update(transactions)
    .set({ scope, categoryId: category, reviewedAt: new Date().toISOString() })
    .where(inArray(transactions.id, ids))
    .run();
  if (labelIds.length > 0) {
    db.transaction((tx) => {
      for (const transactionId of ids) {
        for (const labelId of labelIds) {
          tx.insert(transactionLabels).values({ transactionId, labelId }).onConflictDoNothing().run();
        }
      }
    });
  }
}

/** Undo puts rows back to unreviewed (they had no tags or labels before review). */
export function undoReview(ids: number[]): void {
  if (ids.length === 0) return;
  getDb().delete(transactionLabels).where(inArray(transactionLabels.transactionId, ids)).run();
  getDb()
    .update(transactions)
    .set({ scope: null, categoryId: null, reviewedAt: null })
    .where(inArray(transactions.id, ids))
    .run();
}
