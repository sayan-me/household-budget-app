// The engine's view of this phone's SQLite database.

import { and, eq, gt, inArray, isNotNull, isNull, like, or } from 'drizzle-orm';

import { getDb } from '../db';
import { HOUSEHOLD_TYPES, type HouseholdType } from '../db/household';
import { contributionBreakdown, monthsWithData } from '../db/month';
import { accounts, categories, householdItems, labels, loans, sharedCache, syncMeta, transactionLabels, transactions } from '../db/schema';
import { contribution } from '../domain/savings';
import type { LocalStore } from './engine';
import { contributionItem, householdItem, oursLoanItem, oursTxnItem, tombstone, type SharedItem } from './payload';

const isHousehold = (type: string): type is HouseholdType => (HOUSEHOLD_TYPES as readonly string[]).includes(type);

/** Rows changed since last sent that are Ours now, or were shared before (→ tombstone). */
function pending(table: typeof transactions | typeof loans) {
  return and(
    isNotNull(table.updatedAt),
    or(isNull(table.sharedAt), gt(table.updatedAt, table.sharedAt)),
    or(eq(table.scope, 'ours'), isNotNull(table.sharedAt))
  );
}

function localId(item: SharedItem): number {
  return Number(item.id.split(':').pop());
}

export const sqliteStore: LocalStore = {
  outbox(deviceId) {
    const db = getDb();
    const items: SharedItem[] = [];

    const txns = db
      .select({
        id: transactions.id,
        date: transactions.date,
        amountPaise: transactions.amountPaise,
        direction: transactions.direction,
        kind: transactions.kind,
        description: transactions.description,
        scope: transactions.scope,
        updatedAt: transactions.updatedAt,
        categoryName: categories.name,
        accountName: accounts.name,
        fundKey: transactions.fundKey,
      })
      .from(transactions)
      .innerJoin(accounts, eq(transactions.accountId, accounts.id))
      .leftJoin(categories, eq(transactions.categoryId, categories.id))
      .where(pending(transactions))
      .all();
    const labelRows = txns.length
      ? db
          .select({ transactionId: transactionLabels.transactionId, name: labels.name })
          .from(transactionLabels)
          .innerJoin(labels, eq(transactionLabels.labelId, labels.id))
          .where(inArray(transactionLabels.transactionId, txns.map((t) => t.id)))
          .all()
      : [];
    for (const t of txns) {
      if (t.scope === 'ours') {
        const names = labelRows.filter((l) => l.transactionId === t.id).map((l) => l.name);
        items.push(oursTxnItem({ ...t, labels: names }, deviceId));
      } else {
        items.push(tombstone(deviceId, 'ours_txn', t.id, t.updatedAt!));
      }
    }

    for (const loan of db.select().from(loans).where(pending(loans)).all()) {
      items.push(loan.scope === 'ours' ? oursLoanItem(loan, deviceId) : tombstone(deviceId, 'loan', loan.id, loan.updatedAt!));
    }

    const household = db
      .select()
      .from(householdItems)
      .where(or(isNull(householdItems.sharedAt), gt(householdItems.updatedAt, householdItems.sharedAt)))
      .all();
    for (const row of household) items.push(householdItem(row));

    // Each month's contribution total, when it changed since last sent.
    for (const month of monthsWithData()) {
      const value = contribution(contributionBreakdown(month));
      const sent = metaOf(db, `contribution.sent.${month}`);
      if (sent !== null && sent === JSON.stringify(value)) continue;
      items.push(contributionItem(deviceId, month, value, new Date().toISOString()));
    }
    return items;
  },

  markSent(items) {
    const db = getDb();
    db.transaction((tx) => {
      for (const item of items) {
        if (isHousehold(item.type)) {
          tx.update(householdItems)
            .set({ sharedAt: item.updatedAt })
            .where(and(eq(householdItems.id, item.id), eq(householdItems.updatedAt, item.updatedAt)))
            .run();
        }
        if (item.type === 'contribution') {
          const { month, contributionPaise } = item.data as { month: string; contributionPaise: number | null };
          setMetaTx(tx, `contribution.sent.${month}`, JSON.stringify(contributionPaise));
        }
        trackAllocation(tx, item);
        const table = item.type === 'loan' ? loans : item.type === 'ours_txn' ? transactions : null;
        if (!table) continue;
        // Only if nothing changed since it was read; a newer edit stays pending.
        tx.update(table)
          .set({ sharedAt: item.deleted ? null : item.updatedAt })
          .where(and(eq(table.id, localId(item)), eq(table.updatedAt, item.updatedAt)))
          .run();
      }
    });
  },

  applyRemote(items) {
    const db = getDb();
    let changed = 0;
    db.transaction((tx) => {
      for (const item of items) {
        if (isHousehold(item.type)) {
          // Same row on both phones: last write wins against the local copy.
          const local = tx.select().from(householdItems).where(eq(householdItems.id, item.id)).get();
          if (local && local.updatedAt >= item.updatedAt) continue;
          const values = {
            type: item.type,
            authorId: item.authorId,
            updatedAt: item.updatedAt,
            sharedAt: item.updatedAt,
            deleted: item.deleted,
            dataJson: JSON.stringify(item.data ?? null),
          };
          tx.insert(householdItems)
            .values({ id: item.id, ...values })
            .onConflictDoUpdate({ target: householdItems.id, set: values })
            .run();
          trackAllocation(tx, item);
          changed++;
          continue;
        }
        const existing = tx.select().from(sharedCache).where(eq(sharedCache.id, item.id)).get();
        if (existing && existing.updatedAt >= item.updatedAt) continue; // last write wins
        const values = {
          type: item.type,
          authorId: item.authorId,
          updatedAt: item.updatedAt,
          deleted: item.deleted,
          dataJson: JSON.stringify(item.data ?? null),
        };
        tx.insert(sharedCache)
          .values({ id: item.id, ...values })
          .onConflictDoUpdate({ target: sharedCache.id, set: values })
          .run();
        changed++;
      }
    });
    return changed;
  },

  getMeta(key) {
    return getDb().select().from(syncMeta).where(eq(syncMeta.key, key)).get()?.value ?? null;
  },

  setMeta(key, value) {
    setMetaTx(getDb(), key, value);
  },
};

type Writer = Pick<ReturnType<typeof getDb>, 'insert'>;
type Reader = Pick<ReturnType<typeof getDb>, 'select'>;

function metaOf(db: Reader, key: string): string | null {
  return db.select().from(syncMeta).where(eq(syncMeta.key, key)).get()?.value ?? null;
}

/**
 * Remembers which allocation holds each month, for the one-per-month check
 * before a push. An undone (deleted) allocation frees its month again.
 */
function trackAllocation(db: Writer & Reader & Pick<ReturnType<typeof getDb>, 'delete'>, item: SharedItem) {
  if (item.type !== 'allocation') return;
  if (item.deleted) {
    db.delete(syncMeta).where(and(like(syncMeta.key, 'allocation.%'), eq(syncMeta.value, item.id))).run();
    return;
  }
  const month = (item.data as { month?: string } | null)?.month;
  if (month) setMetaTx(db, `allocation.${month}`, item.id);
}
function setMetaTx(db: Writer, key: string, value: string) {
  db.insert(syncMeta).values({ key, value }).onConflictDoUpdate({ target: syncMeta.key, set: { value } }).run();
}

export type PartnerItem<T> = Omit<SharedItem<T>, 'data'> & { authorId: string; data: T };

/** Ours items the partner shared, decrypted and not deleted. */
export function listPartnerItems<T = unknown>(type: SharedItem['type']): PartnerItem<T>[] {
  return getDb()
    .select()
    .from(sharedCache)
    .where(and(eq(sharedCache.type, type), eq(sharedCache.deleted, false)))
    .all()
    .map((r) => ({
      id: r.id,
      type: r.type as SharedItem['type'],
      updatedAt: r.updatedAt,
      deleted: r.deleted,
      authorId: r.authorId,
      data: JSON.parse(r.dataJson) as T,
    }));
}
