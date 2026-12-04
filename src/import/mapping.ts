import { eq } from 'drizzle-orm';

import { getDb } from '../db';
import { accounts } from '../db/schema';
import type { ColumnMapping, StatementFormat } from './types';

export type SavedMappings = Partial<Record<StatementFormat, ColumnMapping>>;

export function getSavedMapping(accountId: number, format: StatementFormat): ColumnMapping | null {
  const db = getDb();
  const account = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
  if (!account) return null;

  try {
    const mappings = JSON.parse(account.columnMappingJson) as SavedMappings;
    return mappings[format] ?? null;
  } catch {
    return null;
  }
}

export function saveAccountMapping(
  accountId: number,
  format: StatementFormat,
  mapping: ColumnMapping
): void {
  const db = getDb();
  const account = db.select().from(accounts).where(eq(accounts.id, accountId)).get();
  if (!account) return;

  let mappings: SavedMappings = {};
  try {
    mappings = JSON.parse(account.columnMappingJson) as SavedMappings;
  } catch {
    mappings = {};
  }
  mappings[format] = mapping;

  db.update(accounts)
    .set({ columnMappingJson: JSON.stringify(mappings) })
    .where(eq(accounts.id, accountId))
    .run();
}
