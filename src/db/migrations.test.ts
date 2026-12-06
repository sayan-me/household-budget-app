/**
 * @jest-environment node
 */
// Migration regression tests on a REAL SQLite database (Node's built-in
// node:sqlite, Node >= 22.13 per .nvmrc), running Drizzle's own expo migrator
// over the real .sql files. These guard the "Couldn't open the local database"
// crash: phones made by the pre-drizzle bootstrap had the tables but no
// migration journal, so migration 0000 re-ran and SQLite refused.

import fs from 'fs';
import path from 'path';
import { getTableConfig } from 'drizzle-orm/sqlite-core';
import { drizzle } from 'drizzle-orm/sqlite-proxy';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';

import { adoptLegacySchema, type SqlRunner } from './adoptLegacySchema';
import * as schema from './schema';

// jest-expo installs lazy globals (URL, structuredClone, ...) whose first use
// does a `require`. Touch them now, inside the test's module scope (before node:sqlite is required), so a late
// first use (e.g. from Node's experimental-warning machinery) can't trip Jest's
// "require outside of the scope of the test code" guard.
const LAZY_GLOBALS = [
  'URL',
  'URLSearchParams',
  'structuredClone',
  'DOMException',
  'TextDecoderStream',
  'TextEncoderStream',
  '__ExpoImportMetaRegistry',
  'fetch',
];
for (const name of LAZY_GLOBALS) {
  void (globalThis as Record<string, unknown>)[name];
}


const DIR = path.join(__dirname, 'migrations');
const journal = JSON.parse(fs.readFileSync(path.join(DIR, 'meta/_journal.json'), 'utf8')) as {
  entries: { idx: number; when: number; tag: string; breakpoints: boolean }[];
};
// Same shape metro builds from migrations.js: { m0000: '<sql>', ... }.
const bundled = Object.fromEntries(
  journal.entries.map((e) => [
    `m${String(e.idx).padStart(4, '0')}`,
    fs.readFileSync(path.join(DIR, `${e.tag}.sql`), 'utf8'),
  ])
);

type Row = Record<string, unknown>;

function openDb() {
  // Required here, not imported at the top: imports are hoisted above the
  // LAZY_GLOBALS loop, and loading node:sqlite triggers the lazy globals.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
  const sqlite = new DatabaseSync(':memory:');
  const db = drizzle(async (sql, params, method) => {
    const stmt = sqlite.prepare(sql);
    const args = params as (string | number | null)[];
    if (method === 'run') {
      stmt.run(...args);
      return { rows: [] };
    }
    const rows = (stmt.all(...args) as Row[]).map((r) => Object.values(r));
    return { rows: method === 'get' ? (rows[0] ?? []) : rows };
  });
  const runner: SqlRunner = {
    getFirstSync: <T,>(source: string, ...params: (string | number)[]) =>
      (sqlite.prepare(source).get(...params) as T | undefined) ?? null,
    execSync: (source: string) => sqlite.exec(source),
    runSync: (source: string, ...params: (string | number)[]) => sqlite.prepare(source).run(...params),
  };
  const tables = () =>
    (sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(
      (t) => t.name
    );
  const columns = (table: string) =>
    (sqlite.prepare(`PRAGMA table_info(\`${table}\`)`).all() as { name: string }[]).map((c) => c.name).sort();
  return { sqlite, db, runner, tables, columns };
}

const runMigrations = (db: ReturnType<typeof openDb>['db']) =>
  migrate(db as never, { journal, migrations: bundled } as never);

describe('database migrations (real SQLite)', () => {
  it('a fresh install applies every migration in order', async () => {
    const { db, tables } = openDb();
    await runMigrations(db);
    expect(tables()).toEqual(
      expect.arrayContaining(['accounts', 'transactions', 'categories', 'labels', 'transaction_labels'])
    );
  });

  it('running the migrator again on the next launch is a no-op', async () => {
    const { db } = openDb();
    await runMigrations(db);
    await expect(runMigrations(db)).resolves.not.toThrow();
  });

  it('the tables match schema.ts (a schema change without a generated migration fails here)', async () => {
    const { db, columns } = openDb();
    await runMigrations(db);
    for (const table of Object.values(schema)) {
      const config = getTableConfig(table);
      expect({ table: config.name, columns: columns(config.name) }).toEqual({
        table: config.name,
        columns: config.columns.map((c) => c.name).sort(),
      });
    }
  });

  describe('a phone set up by the pre-drizzle bootstrap (tables, no journal)', () => {
    function legacyPhone() {
      const handle = openDb();
      // The old bootstrap made the same tables as 0000 but never wrote __drizzle_migrations.
      for (const stmt of bundled.m0000.split('--> statement-breakpoint')) handle.sqlite.exec(stmt);
      handle.sqlite.exec("INSERT INTO accounts (owner, name, bank_id, type) VALUES ('me', 'HDFC savings', 'hdfc', 'bank')");
      return handle;
    }

    it('without the fix, migrating fails with "already exists" (the original crash)', async () => {
      const { db } = legacyPhone();
      await expect(runMigrations(db)).rejects.toThrow();
    });

    it('with adoptLegacySchema, later migrations still run and data is kept', async () => {
      const { db, runner, tables, sqlite } = legacyPhone();
      adoptLegacySchema(runner, journal.entries[0]);
      await runMigrations(db);
      expect(tables()).toEqual(expect.arrayContaining(['labels', 'transaction_labels']));
      expect(sqlite.prepare('SELECT name FROM accounts').all()).toEqual([{ name: 'HDFC savings' }]);
    });
  });
});

describe('migrations.js (what the app bundle actually loads)', () => {
  it('registers every journal entry, so a new migration is never left out of the app', () => {
    const source = fs.readFileSync(path.join(DIR, 'migrations.js'), 'utf8');
    for (const e of journal.entries) {
      const key = `m${String(e.idx).padStart(4, '0')}`;
      expect(source).toContain(`import ${key} from './${e.tag}.sql';`);
      expect(source).toMatch(new RegExp(`migrations:\\s*\\{[^}]*\\b${key}\\b`));
    }
  });

  it('every .sql file in the folder is in the journal', () => {
    const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.sql'));
    expect(files.sort()).toEqual(journal.entries.map((e) => `${e.tag}.sql`).sort());
  });
});
