// Queries behind the Review screen (screens.md §4). Kept thin: the screen
// decides what to show, these only read and write rows.

import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';

import { getDb } from './index';
import { accounts, categories, transactions } from './schema';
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

/** Tags rows. A missing category commits as "Other" (screens.md §4: never block). */
export function commitReview(ids: number[], scope: 'mine' | 'ours' | 'ignore', categoryId: number | null): void {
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
}

/** Undo puts rows back to unreviewed (they had no tags before review). */
export function undoReview(ids: number[]): void {
  if (ids.length === 0) return;
  getDb()
    .update(transactions)
    .set({ scope: null, categoryId: null, reviewedAt: null })
    .where(inArray(transactions.id, ids))
    .run();
}
