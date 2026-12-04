import { eq } from 'drizzle-orm';

import { getDb } from '../db';
import { transactions } from '../db/schema';
import { dedupeRows } from './normalise';
import type { NormalisedRow } from './types';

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

  db.transaction((tx) => {
    for (const row of fresh) {
      tx.insert(transactions)
        .values({
          accountId,
          date: row.date,
          amountPaise: row.amountPaise,
          direction: row.direction,
          description: row.description,
          kind: row.direction === 'debit' ? 'spend' : 'income',
          dedupeHash: row.dedupeHash,
        })
        .run();
    }
  });

  return { added: fresh.length, skipped };
}
