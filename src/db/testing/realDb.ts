// TEST-ONLY: a real SQLite database (Node's built-in node:sqlite) behind the
// same synchronous API expo-sqlite gives Drizzle on the phone, with every
// migration applied and the categories seeded. Lets query code in src/db and
// src/import run against real SQL in Jest instead of a hand-written fake.
//
// Use it from a test file that starts with `@jest-environment node`:
//   const handle = openRealDb();
//   jest.mock('../db', () => ({ getDb: () => handle.db }));   // (lazy, see tests)
//
// Needs Node >= 22.16 (StatementSync#setReturnArrays), pinned in .nvmrc.

/* eslint-disable @typescript-eslint/no-require-imports */
import fs from 'fs';
import path from 'path';
// The driver file only: the package index also loads expo-sqlite's React hooks,
// which need expo-asset (not installed in CI).
import { drizzle } from 'drizzle-orm/expo-sqlite/driver';

import * as schema from '../schema';
import { CATEGORY_SEED } from '../categorySeed';

// jest-expo installs lazy globals whose first use does a `require`; touch them
// before node:sqlite loads (same reason as in migrations.test.ts).
for (const name of ['URL', 'URLSearchParams', 'structuredClone', 'DOMException', 'TextDecoderStream', 'TextEncoderStream', '__ExpoImportMetaRegistry', 'fetch']) {
  void (globalThis as Record<string, unknown>)[name];
}

type Param = string | number | bigint | null | Uint8Array;
type Row = Record<string, unknown>;

interface NodeStatement {
  all(...params: Param[]): unknown[];
  run(...params: Param[]): { changes: number | bigint; lastInsertRowid: number | bigint };
  setReturnArrays(enabled: boolean): void;
  readonly reader?: boolean;
  columns(): unknown[];
}

const MIGRATIONS = path.join(__dirname, '../migrations');

function toParams(params: unknown): Param[] {
  const list = Array.isArray(params) ? params : params === undefined ? [] : [params];
  return list.map((p) => (p === undefined ? null : typeof p === 'boolean' ? Number(p) : (p as Param)));
}

export function openRealDb() {
  const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');

  const journal = JSON.parse(fs.readFileSync(path.join(MIGRATIONS, 'meta/_journal.json'), 'utf8')) as {
    entries: { tag: string }[];
  };
  for (const entry of journal.entries) {
    const source = fs.readFileSync(path.join(MIGRATIONS, `${entry.tag}.sql`), 'utf8');
    for (const statement of source.split('--> statement-breakpoint')) {
      if (statement.trim()) sqlite.exec(statement);
    }
  }

  // The subset of expo-sqlite's SQLiteDatabase that drizzle-orm/expo-sqlite calls.
  const client = {
    prepareSync(source: string) {
      const stmt = sqlite.prepare(source) as unknown as NodeStatement;
      const returnsRows = stmt.columns().length > 0;
      return {
        executeSync(params: unknown) {
          const args = toParams(params);
          if (returnsRows) {
            const rows = stmt.all(...args) as Row[];
            return { changes: 0, lastInsertRowId: 0, getAllSync: () => rows, getFirstSync: () => rows[0] ?? null };
          }
          const result = stmt.run(...args);
          return {
            changes: Number(result.changes),
            lastInsertRowId: Number(result.lastInsertRowid),
            getAllSync: () => [],
            getFirstSync: () => null,
          };
        },
        executeForRawResultSync(params: unknown) {
          stmt.setReturnArrays(true);
          try {
            const rows = stmt.all(...toParams(params));
            return { getAllSync: () => rows, getFirstSync: () => rows[0] ?? null };
          } finally {
            stmt.setReturnArrays(false);
          }
        },
        finalizeSync() {},
      };
    },
  };

  const db = drizzle(client as never, { schema });
  for (const name of CATEGORY_SEED) db.insert(schema.categories).values({ name }).run();

  return { db, sqlite };
}

export type RealDb = ReturnType<typeof openRealDb>['db'];
