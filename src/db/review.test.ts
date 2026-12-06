/**
 * @jest-environment node
 */
// The Review screen's database calls, run against REAL SQLite (node:sqlite)
// through the real Drizzle expo driver, with all migrations applied. Guards
// renaming and deleting categories and labels (owner: "a typo was stuck").

import fs from 'fs';
import path from 'path';

// See migrations.test.ts: touch jest-expo's lazy globals before node:sqlite loads.
for (const name of ['URL', 'URLSearchParams', 'structuredClone', 'DOMException', 'TextDecoderStream', 'TextEncoderStream', '__ExpoImportMetaRegistry', 'fetch']) {
  void (globalThis as Record<string, unknown>)[name];
}

type Sqlite = InstanceType<typeof import('node:sqlite').DatabaseSync>;
type Params = (string | number | null)[];

/** The slice of expo-sqlite's sync API that Drizzle's expo driver uses, backed by node:sqlite. */
function mockExpoClient(sqlite: Sqlite) {
  return {
    prepareSync(sql: string) {
      const st = sqlite.prepare(sql);
      return {
        executeSync(params: Params) {
          let ran: { changes: number | bigint; lastInsertRowid: number | bigint } | null = null;
          const run = () => (ran ??= st.run(...params));
          return {
            get changes() {
              return Number(run().changes);
            },
            get lastInsertRowId() {
              return Number(run().lastInsertRowid);
            },
            getAllSync: () => st.all(...params),
            getFirstSync: () => st.get(...params) ?? null,
          };
        },
        executeForRawResultSync(params: Params) {
          return { getAllSync: () => (st.all(...params) as Record<string, unknown>[]).map((r) => Object.values(r)) };
        },
        finalizeSync() {},
      };
    },
  };
}

const mockState = {} as { sqlite: Sqlite };

jest.mock('./index', () => ({
  getDb: () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { drizzle } = require('drizzle-orm/expo-sqlite/driver') as typeof import('drizzle-orm/expo-sqlite/driver');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const schema = require('./schema') as typeof import('./schema');
    return drizzle(mockExpoClient(mockState.sqlite) as never, { schema });
  },
}));

// eslint-disable-next-line import/first
import {
  addCategory,
  addLabel,
  commitReview,
  deleteCategory,
  deleteLabel,
  renameCategory,
  renameLabel,
  undoReview,
} from './review';

beforeEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
  mockState.sqlite = new DatabaseSync(':memory:');
  const sqlite = mockState.sqlite;
  const dir = path.join(__dirname, 'migrations');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    sqlite.exec(fs.readFileSync(path.join(dir, file), 'utf8').split('--> statement-breakpoint').join('\n'));
  }
  sqlite.exec(`
    INSERT INTO accounts (id, owner, name, bank_id, type) VALUES (1, 'me', 'HDFC savings', 'hdfc', 'bank');
    INSERT INTO categories (id, name) VALUES (1, 'Groceries'), (12, 'Other');
    INSERT INTO transactions (id, account_id, date, amount_paise, direction, description, kind, dedupe_hash)
      VALUES (1, 1, '2026-09-03', 39500, 'debit', 'UPI-SHOP', 'spend', 'h1'),
             (2, 1, '2026-09-04', 9000, 'debit', 'UPI-TEA', 'spend', 'h2');
  `);
});

const categoryOf = (id: number) =>
  mockState.sqlite
    .prepare('SELECT c.name FROM transactions t LEFT JOIN categories c ON c.id = t.category_id WHERE t.id = ?')
    .get(id) as { name: string | null };
const labelsOf = (id: number) =>
  (
    mockState.sqlite
      .prepare(
        'SELECT l.name FROM transaction_labels tl JOIN labels l ON l.id = tl.label_id WHERE tl.transaction_id = ? ORDER BY l.name'
      )
      .all(id) as { name: string }[]
  ).map((r) => r.name);

describe('categories', () => {
  it('renaming fixes the typo on every spend already using it', () => {
    const kidz = addCategory('Kidz');
    commitReview([1, 2], 'ours', kidz.id);
    renameCategory(kidz.id, 'Kids');
    expect(categoryOf(1).name).toBe('Kids');
    expect(categoryOf(2).name).toBe('Kids');
  });

  it('deleting moves its spends and remembered merchants to Other', () => {
    const kidz = addCategory('Kidz');
    commitReview([1], 'mine', kidz.id);
    mockState.sqlite.exec(`INSERT INTO merchant_rules (merchant_key, scope, category_id) VALUES ('shop@ybl', 'mine', ${kidz.id})`);
    deleteCategory(kidz.id);
    expect(categoryOf(1).name).toBe('Other');
    expect(mockState.sqlite.prepare('SELECT category_id FROM merchant_rules').get()).toEqual({ category_id: 12 });
    expect(mockState.sqlite.prepare('SELECT COUNT(*) AS n FROM categories WHERE id = ?').get(kidz.id)).toEqual({ n: 0 });
  });

  it('"Other" itself can never be deleted', () => {
    expect(() => deleteCategory(12)).toThrow('can\'t be deleted');
    expect(mockState.sqlite.prepare("SELECT COUNT(*) AS n FROM categories WHERE name = 'Other'").get()).toEqual({ n: 1 });
  });
});

describe('labels', () => {
  it('renaming keeps it on every spend', () => {
    const goa = addLabel('Goa trp');
    commitReview([1, 2], 'ours', 1, [goa.id]);
    renameLabel(goa.id, 'Goa trip');
    expect(labelsOf(1)).toEqual(['Goa trip']);
    expect(labelsOf(2)).toEqual(['Goa trip']);
  });

  it('deleting takes it off every spend and leaves other labels alone', () => {
    const goa = addLabel('Goa trip');
    const diwali = addLabel('Diwali');
    commitReview([1], 'ours', 1, [goa.id, diwali.id]);
    deleteLabel(goa.id);
    expect(labelsOf(1)).toEqual(['Diwali']);
  });

  it('undo removes the labels a commit added', () => {
    const goa = addLabel('Goa trip');
    commitReview([1], 'ours', 1, [goa.id]);
    undoReview([1]);
    expect(labelsOf(1)).toEqual([]);
    expect(categoryOf(1).name).toBeNull();
  });
});
