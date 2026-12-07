/**
 * @jest-environment node
 */
// Two phones on REAL SQLite talking through an in-memory server (what the
// Supabase table would hold). AGENTS.md M4 "Done when", minus real Supabase:
// an Ours row tagged on one phone appears on the other; the server holds only
// ciphertext; Mine rows never reach it.

import { eq } from 'drizzle-orm';

import { openRealDb, type RealDb } from '../db/testing/realDb';
import { accounts, categories, transactions } from '../db/schema';
import { commitReview, listUnreviewed, renameCategory, undoReview } from '../db/review';
import { addLoan } from '../db/loans';
import { addAllocation, addFund, allocationFor, deleteItem, getPrivateOpening, listFunds, updateFund } from '../db/household';
import { importRows } from '../import/persist';
import { generateHouseholdKey, open } from './crypto';
import { AllocationConflictError, SyncEngine, type LocalStore } from './engine';
import { listPartnerItems, sqliteStore } from './localStore';
import { MemoryServer, SlotTakenError } from './transport';
import type { ContributionData, OursTxnData, SharedItem } from './payload';

let mockDb: RealDb;
jest.mock('../db', () => ({ getDb: () => mockDb }));
jest.mock('../db/index', () => ({ getDb: () => mockDb }));

const HOUSEHOLD = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';

function phone(name: string, server: MemoryServer, key: Uint8Array) {
  const db = openRealDb().db;
  // Every store call runs against this phone's database.
  const on = <T,>(fn: () => T): T => {
    const before = mockDb;
    mockDb = db;
    try {
      return fn();
    } finally {
      mockDb = before;
    }
  };
  const store: LocalStore = {
    outbox: (d) => on(() => sqliteStore.outbox(d)),
    markSent: (i) => on(() => sqliteStore.markSent(i)),
    applyRemote: (i) => on(() => sqliteStore.applyRemote(i)),
    getMeta: (k) => on(() => sqliteStore.getMeta(k)),
    setMeta: (k, v) => on(() => sqliteStore.setMeta(k, v)),
  };
  const engine = new SyncEngine({ transport: server.transport(), store, householdId: HOUSEHOLD, deviceId: name, key });
  return { db, on, engine };
}

async function setUp() {
  const server = new MemoryServer();
  const key = generateHouseholdKey();
  const a = phone('phone-a', server, key);
  const b = phone('phone-b', server, key);
  const accountId = a.on(() => a.db.insert(accounts).values({ owner: 'me', name: 'HDFC savings', bankId: 'hdfc', type: 'bank' }).returning().get().id);
  mockDb = a.db;
  await importRows(accountId, [
    { date: '2026-09-03', description: 'UPI-SWIGGY-swiggy.payu@hdfcbank-HDFC0000001-277660601409-TEAM LUNCH', amountPaise: 1074_29, direction: 'debit' },
    { date: '2026-09-04', description: 'UPI-GIFT SHOP-gift@ybl-HDFC0000001-111111111111-SURPRISE FOR PARTNER', amountPaise: 2500_00, direction: 'debit' },
  ]);
  const [swiggy, gift] = listUnreviewed();
  // The month's contribution total goes out once on first sync (logic §2);
  // send it now so each test counts only what it changes.
  await a.engine.push();
  server.rows.clear();
  return { server, key, a, b, swiggy, gift };
}

const catId = (db: RealDb, name: string) => db.select().from(categories).where(eq(categories.name, name)).get()!.id;

describe('two phones, one household', () => {
  it('an Ours row tagged on phone A shows up on phone B', async () => {
    const { a, b, swiggy } = await setUp();
    a.on(() => commitReview([swiggy.id], 'ours', catId(a.db, 'Eating out'), [], { remember: true }));
    expect(await a.engine.push()).toBe(1);
    expect(await b.engine.pull()).toBe(1);
    const shared = b.on(() => listPartnerItems<OursTxnData>('ours_txn'));
    expect(shared).toHaveLength(1);
    expect(shared[0].data).toMatchObject({ payee: 'Swiggy', amountPaise: 1074_29, category: 'Eating out', note: 'Team lunch' });
  });

  it('Mine rows never reach the server, and the server holds only ciphertext', async () => {
    const { a, server, key, swiggy, gift } = await setUp();
    a.on(() => commitReview([swiggy.id], 'ours', catId(a.db, 'Eating out')));
    a.on(() => commitReview([gift.id], 'mine', catId(a.db, 'Shopping')));
    await a.engine.push();

    const stored = [...server.rows.values()];
    expect(stored).toHaveLength(1);
    const raw = JSON.stringify(stored);
    for (const secret of ['Swiggy', 'SWIGGY', 'Gift', 'GIFT', 'SURPRISE', '107429', 'Eating out']) expect(raw).not.toContain(secret);
    // Decrypting everything on the server finds no Mine data at all.
    const opened = stored.map((r) => JSON.stringify(open(r, key)));
    expect(opened.join()).not.toMatch(/gift|surprise/i);
  });

  it('nothing is sent twice: a second push with no changes sends 0', async () => {
    const { a, swiggy } = await setUp();
    a.on(() => commitReview([swiggy.id], 'ours', null));
    expect(await a.engine.push()).toBe(1);
    expect(await a.engine.push()).toBe(0);
  });

  it('Undo after sharing sends a deletion; phone B drops it', async () => {
    const { a, b, swiggy } = await setUp();
    const undo = a.on(() => commitReview([swiggy.id], 'ours', null));
    await a.engine.push();
    await b.engine.pull();
    a.on(() => undoReview(undo));
    expect(await a.engine.push()).toBe(1);
    await b.engine.pull();
    expect(b.on(() => listPartnerItems('ours_txn'))).toEqual([]);
  });

  it('switching a shared row from Ours to Mine removes it from phone B, with no data in the deletion', async () => {
    const { a, b, server, key, swiggy } = await setUp();
    a.on(() => commitReview([swiggy.id], 'ours', null));
    await a.engine.push();
    await b.engine.pull();
    a.on(() => commitReview([swiggy.id], 'mine', null));
    await a.engine.push();
    await b.engine.pull();
    expect(b.on(() => listPartnerItems('ours_txn'))).toEqual([]);
    const row = [...server.rows.values()][0];
    expect(row.deleted).toBe(true);
    expect(open<{ data: unknown }>(row, key).data).toBeNull();
  });

  it('renaming a category re-sends the Ours rows that use it', async () => {
    const { a, b, swiggy } = await setUp();
    a.on(() => commitReview([swiggy.id], 'ours', catId(a.db, 'Eating out')));
    await a.engine.push();
    // Same millisecond guard: make the rename strictly later.
    a.on(() => a.db.update(transactions).set({ updatedAt: '2000-01-01T00:00:00.000Z', sharedAt: '2000-01-01T00:00:00.000Z' }).run());
    a.on(() => renameCategory(catId(a.db, 'Eating out'), 'Food out'));
    expect(await a.engine.push()).toBe(1);
    await b.engine.pull();
    expect(b.on(() => listPartnerItems<OursTxnData>('ours_txn'))[0].data.category).toBe('Food out');
  });

  it('an Ours loan syncs; a Mine loan does not', async () => {
    const { a, b } = await setUp();
    a.on(() => addLoan({ name: 'Home loan', lender: 'HDFC', emiAmountPaise: 42000_00, scope: 'ours', endDate: '2031-03' }));
    a.on(() => addLoan({ name: 'Bike loan', lender: null, emiAmountPaise: 3000_00, scope: 'mine', endDate: null }));
    expect(await a.engine.push()).toBe(1);
    await b.engine.pull();
    expect(b.on(() => listPartnerItems<{ name: string }>('loan')).map((l) => l.data.name)).toEqual(['Home loan']);
  });

  it('last write wins: an older copy never overwrites a newer one', async () => {
    const { b } = await setUp();
    const item = (updatedAt: string, payee: string) => ({ id: 'phone-a:ours_txn:1', type: 'ours_txn' as const, updatedAt, deleted: false, data: { payee }, authorId: 'phone-a' });
    b.on(() => sqliteStore.applyRemote([item('2026-09-05T00:00:00.000Z', 'New')]));
    expect(b.on(() => sqliteStore.applyRemote([item('2026-09-04T00:00:00.000Z', 'Old')]))).toBe(0);
    expect(b.on(() => listPartnerItems<{ payee: string }>('ours_txn'))[0].data.payee).toBe('New');
  });

  it('a household holds two people', async () => {
    const server = new MemoryServer();
    const t = server.transport();
    expect(await t.join(HOUSEHOLD, 'phone-a', 'A')).toBe('ok');
    expect(await t.join(HOUSEHOLD, 'phone-b', 'B')).toBe('ok');
    expect(await t.join(HOUSEHOLD, 'phone-c', 'C')).toBe('full');
    expect(await t.join(HOUSEHOLD, 'phone-a', 'A')).toBe('ok'); // rejoin after reinstall
    expect(await t.memberCount(HOUSEHOLD)).toBe(2);
  });
});

describe('allocations: one per month (AGENTS.md M4)', () => {
  function memoryStore(outbox: SharedItem[]): LocalStore {
    const meta = new Map<string, string>();
    return {
      outbox: () => outbox,
      markSent: (items) => {
        for (const i of items) {
          const month = (i.data as { month?: string }).month;
          if (month) meta.set(`allocation.${month}`, i.id);
        }
        outbox = [];
      },
      applyRemote: (items) => {
        for (const i of items) {
          const month = (i.data as { month?: string } | null)?.month;
          if (i.type === 'allocation' && month) meta.set(`allocation.${month}`, i.id);
        }
        return items.length;
      },
      getMeta: (k) => meta.get(k) ?? null,
      setMeta: (k, v) => void meta.set(k, v),
    };
  }
  const allocation = (id: string, month: string): SharedItem => ({ id, type: 'allocation', updatedAt: '2026-10-01T00:00:00.000Z', deleted: false, data: { month } });

  it('the second phone to split the same month is refused', async () => {
    const server = new MemoryServer();
    const key = generateHouseholdKey();
    const a = new SyncEngine({ transport: server.transport(), store: memoryStore([allocation('phone-a:allocation:1', '2026-09')]), householdId: HOUSEHOLD, deviceId: 'phone-a', key });
    const b = new SyncEngine({ transport: server.transport(), store: memoryStore([allocation('phone-b:allocation:1', '2026-09')]), householdId: HOUSEHOLD, deviceId: 'phone-b', key });
    await a.push();
    await expect(b.push()).rejects.toThrow(AllocationConflictError);
  });

  // Graphify review on PR 5: if both phones pull before either pushes, both
  // local checks pass. The server must refuse the second one.
  it('the server refuses the second split even when both phones checked first', async () => {
    const server = new MemoryServer();
    const key = generateHouseholdKey();
    const stale = { ...server.transport(), pull: async () => ({ rows: [], cursor: null }) };
    const a = new SyncEngine({ transport: server.transport(), store: memoryStore([allocation('phone-a:allocation:1', '2026-09')]), householdId: HOUSEHOLD, deviceId: 'phone-a', key });
    const b = new SyncEngine({ transport: stale, store: memoryStore([allocation('phone-b:allocation:1', '2026-09')]), householdId: HOUSEHOLD, deviceId: 'phone-b', key });
    await a.push();
    await expect(b.push()).rejects.toThrow(AllocationConflictError);
    expect([...server.rows.values()].filter((r) => r.type === 'allocation' && !r.deleted)).toHaveLength(1);
    // The slot says nothing readable about the month.
    expect([...server.rows.values()][0].slot).toMatch(/^[0-9a-f]{32}$/);
  });

  // Graphify review on PR 8: Supabase can't say which row of a batch clashed,
  // so the wrong month's split could be dropped.
  it('names the month that clashed when two splits go at once', async () => {
    const server = new MemoryServer();
    const key = generateHouseholdKey();
    const mem = server.transport();
    // Like Supabase: refuses the whole batch without naming the row.
    const vague = { ...mem, pull: async () => ({ rows: [], cursor: null }), push: async (rows: Parameters<typeof mem.push>[0]) => {
      try { await mem.push(rows); } catch (e) { if (e instanceof SlotTakenError) throw new SlotTakenError(null); throw e; }
    } };
    const a = new SyncEngine({ transport: mem, store: memoryStore([allocation('phone-a:allocation:1', '2026-10')]), householdId: HOUSEHOLD, deviceId: 'phone-a', key });
    await a.push();
    const b = new SyncEngine({
      transport: vague,
      store: memoryStore([allocation('phone-b:allocation:9', '2026-09'), allocation('phone-b:allocation:10', '2026-10')]),
      householdId: HOUSEHOLD,
      deviceId: 'phone-b',
      key,
    });
    await expect(b.push()).rejects.toMatchObject({ name: 'AllocationConflictError', month: '2026-10' });
    // September's split still reached the server.
    expect(server.rows.has('phone-b:allocation:9')).toBe(true);
  });

  it('a different month is fine', async () => {
    const server = new MemoryServer();
    const key = generateHouseholdKey();
    const a = new SyncEngine({ transport: server.transport(), store: memoryStore([allocation('phone-a:allocation:1', '2026-09')]), householdId: HOUSEHOLD, deviceId: 'phone-a', key });
    const b = new SyncEngine({ transport: server.transport(), store: memoryStore([allocation('phone-b:allocation:1', '2026-10')]), householdId: HOUSEHOLD, deviceId: 'phone-b', key });
    await a.push();
    await expect(b.push()).resolves.toBe(1);
  });
});

describe('household items and contributions (M5)', () => {
  it('a fund made on A appears on B, and an edit on B comes back to A', async () => {
    const { a, b } = await setUp();
    const id = a.on(() => addFund({ name: 'Doctor', weight: 2, monthlyTargetPaise: 2500_00, openingPaise: 1000_00, kind: 'normal', ownerId: null }));
    await a.engine.push();
    await b.engine.pull();
    expect(b.on(() => listFunds()).map((f) => f.data.name)).toEqual(['Doctor']);
    b.on(() => updateFund(id, { weight: 3 }));
    await b.engine.push();
    await a.engine.pull();
    expect(a.on(() => listFunds())[0].data.weight).toBe(3);
    // Applied remote items are not echoed back.
    expect(await a.engine.push()).toBe(0);
  });

  it('a guilt-free opening balance stays on its owner\'s phone', async () => {
    const { a, b } = await setUp();
    const id = a.on(() => addFund({ name: 'Guilt-free money · You', weight: 1, monthlyTargetPaise: null, openingPaise: 4000_00, kind: 'guilt_free', ownerId: 'phone-a' }));
    expect(a.on(() => getPrivateOpening(id))).toBe(4000_00);
    await a.engine.push();
    await b.engine.pull();
    expect(b.on(() => listFunds())[0].data.openingPaise).toBe(0);
    expect(b.on(() => getPrivateOpening(id))).toBe(0);
  });

  it('only one allocation per month: the second phone is refused', async () => {
    const { a, b } = await setUp();
    a.on(() => addAllocation({ month: '2026-11', amountPaise: 100_00, shares: [], createdBy: 'phone-a' }));
    await a.engine.push();
    b.on(() => addAllocation({ month: '2026-11', amountPaise: 200_00, shares: [], createdBy: 'phone-b' }));
    await expect(b.engine.push()).rejects.toThrow(AllocationConflictError);
  });

  it('undoing an allocation frees the month for a new one', async () => {
    const { a, b } = await setUp();
    const id = a.on(() => addAllocation({ month: '2026-11', amountPaise: 100_00, shares: [], createdBy: 'phone-a' }));
    await a.engine.push();
    a.on(() => deleteItem(id));
    await a.engine.push();
    await b.engine.pull();
    expect(b.on(() => allocationFor('2026-11'))).toBeNull();
    b.on(() => addAllocation({ month: '2026-11', amountPaise: 200_00, shares: [], createdBy: 'phone-b' }));
    await expect(b.engine.push()).resolves.toBe(1);
  });

  it('the partner gets one contribution total per month, re-sent only when it changes', async () => {
    const { a, b, swiggy } = await setUp();
    const accountId = a.on(() => a.db.select().from(accounts).get()!.id);
    await importRows(accountId, [{ date: '2026-09-01', description: 'NEFT CR-ACME CORP-SALARY SEP', amountPaise: 50000_00, direction: 'credit' }]);
    a.on(() => commitReview([swiggy.id], 'mine', null));
    await a.engine.push();
    await b.engine.pull();
    const c = b.on(() => listPartnerItems<ContributionData>('contribution'));
    expect(c.map((i) => i.data)).toEqual([{ month: '2026-09', contributionPaise: 50000_00 - 1074_29 }]);
    expect(await a.engine.push()).toBe(0);
  });
});
