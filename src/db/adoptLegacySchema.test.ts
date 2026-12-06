import { adoptLegacySchema, SqlRunner } from './adoptLegacySchema';

const FIRST = { when: 1796346627893, tag: '0000_majestic_proteus' };

// A tiny fake of the expo-sqlite sync API: it only knows which tables exist
// and how many rows the migrations journal holds.
function fakeDb(tables: string[], journalRows = 0) {
  const state = {
    tables: new Set(tables),
    journalRows,
    executed: [] as string[],
    inserts: [] as unknown[][],
  };
  const db: SqlRunner = {
    getFirstSync<T>(source: string, ...params: (string | number)[]): T | null {
      if (source.includes('sqlite_master')) {
        return (state.tables.has(String(params[0])) ? { name: params[0] } : null) as T | null;
      }
      if (source.includes('COUNT(*)')) return { count: state.journalRows } as T;
      throw new Error(`unexpected query: ${source}`);
    },
    execSync(source: string) {
      state.executed.push(source);
      if (source.includes('__drizzle_migrations')) state.tables.add('__drizzle_migrations');
    },
    runSync(_source: string, ...params: (string | number)[]) {
      state.inserts.push(params);
      state.journalRows += 1;
    },
  };
  return { db, state };
}

describe('adoptLegacySchema', () => {
  it('does nothing on a fresh install', () => {
    const { db, state } = fakeDb([]);
    expect(adoptLegacySchema(db, FIRST)).toBe(false);
    expect(state.executed).toEqual([]);
    expect(state.inserts).toEqual([]);
  });

  it('does nothing when Drizzle already manages the database', () => {
    const { db, state } = fakeDb(['accounts', '__drizzle_migrations'], 1);
    expect(adoptLegacySchema(db, FIRST)).toBe(false);
    expect(state.inserts).toEqual([]);
  });

  it('marks 0000 as applied on a database made by the old bootstrap script', () => {
    const { db, state } = fakeDb(['accounts', 'categories', 'transactions']);
    expect(adoptLegacySchema(db, FIRST)).toBe(true);
    expect(state.inserts).toEqual([['', FIRST.when]]);
    expect(state.executed.some((s) => s.includes('categories_name_unique'))).toBe(true);
    expect(state.executed.some((s) => s.includes('transactions_dedupe_hash_unique'))).toBe(true);
  });

  it('also adopts when a failed migrate left an empty journal table behind', () => {
    const { db, state } = fakeDb(['accounts', '__drizzle_migrations'], 0);
    expect(adoptLegacySchema(db, FIRST)).toBe(true);
    expect(state.inserts).toEqual([['', FIRST.when]]);
  });

  it('is a no-op the second time', () => {
    const { db, state } = fakeDb(['accounts']);
    adoptLegacySchema(db, FIRST);
    expect(adoptLegacySchema(db, FIRST)).toBe(false);
    expect(state.inserts).toHaveLength(1);
  });
});
