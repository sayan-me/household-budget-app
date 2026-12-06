import { importRows } from './persist';
import type { NormalisedRow } from './types';

// In-memory stand-in for the Drizzle/expo-sqlite database (expo-sqlite needs a
// native runtime, so the DB layer is mocked while the dedupe+insert flow runs
// for real).
const inserted: { dedupeHash: string }[] = [];

jest.mock('../db', () => {
  const api = {
    select: () => ({
      from: () => ({
        where: () => ({
          all: () => inserted.map((row) => ({ dedupeHash: row.dedupeHash })),
        }),
      }),
    }),
    insert: () => ({
      values: (value: { dedupeHash: string }) => ({
        run: () => {
          inserted.push(value);
        },
      }),
    }),
  };
  return {
    getDb: () => ({
      ...api,
      transaction: (fn: (tx: typeof api) => void) => fn(api),
    }),
  };
});

const ROWS: NormalisedRow[] = [
  { date: '2026-08-01', description: 'NEFT CR SALARY', amountPaise: 12000000, direction: 'credit' },
  { date: '2026-08-02', description: 'UPI-SHOP', amountPaise: 24000, direction: 'debit' },
];

describe('importRows (through the db layer)', () => {
  it('a second import of the same rows adds 0', async () => {
    inserted.length = 0;

    const first = await importRows(1, ROWS);
    expect(first).toEqual({ added: 2, skipped: 0 });
    expect(inserted).toHaveLength(2);

    const second = await importRows(1, ROWS);
    expect(second).toEqual({ added: 0, skipped: 2 });
    expect(inserted).toHaveLength(2);
  });
});
