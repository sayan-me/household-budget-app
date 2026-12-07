/**
 * @jest-environment node
 */
// M6 "Done when": the logic §5 worked example shows ₹6,000 short and the
// fixes change it, on real SQLite through the same functions the screens use.

import { openRealDb, type RealDb } from './testing/realDb';
import { addAllocation, addFund, listFunds } from './household';
import { addCost, addTopUp, autoMarkPaid, listCosts, planState, previewRaiseWeight, raiseWeight, shortfalls, topUpsFor } from './upcoming';
import { fundViews } from './funds';
import { accounts, transactions } from './schema';

let mockDb: RealDb;
jest.mock('./index', () => ({ getDb: () => mockDb }));
jest.mock('../db', () => ({ getDb: () => mockDb }));

const R = (r: number) => r * 100;
const DEC = new Date(2026, 11, 6);
let vehicle: string;

beforeEach(() => {
  mockDb = openRealDb().db;
  vehicle = addFund({ name: 'Vehicle maintenance', weight: 2, monthlyTargetPaise: null, openingPaise: R(2160), kind: 'normal', ownerId: null });
  addFund({ name: 'Vacation', weight: 3, monthlyTargetPaise: null, openingPaise: 0, kind: 'normal', ownerId: null });
  for (let i = 0; i < 12; i++) addFund({ name: `Fund ${i}`, weight: 1, monthlyTargetPaise: null, openingPaise: 0, kind: 'normal', ownerId: null });
  for (const month of ['2026-09', '2026-10', '2026-11']) {
    addAllocation({ month, amountPaise: R(22450), shares: [{ fundId: vehicle, sharePaise: R(2640), weight: 2 }], totalWeight: 17, createdBy: 'me' });
  }
  addCost({ name: 'Car insurance', amountPaise: R(24000), dueMonth: '2027-03', repeat: 'yearly', fundId: vehicle });
});

it('Vehicle maintenance will be ₹6,000 short for car insurance in March', () => {
  expect(listFunds().reduce((t, f) => t + f.data.weight, 0)).toBe(17);
  const [s] = shortfalls(planState(DEC, 'me'));
  expect(s.fund.name).toBe('Vehicle maintenance');
  expect(s.projection).toMatchObject({ projectedPaise: R(18000), shortfallPaise: R(6000) });
});

it('Add ₹6,000 once clears it; Undo brings it back', () => {
  const undo = addTopUp(vehicle, R(6000), listCosts()[0].id, DEC);
  expect(shortfalls(planState(DEC, 'me'))).toEqual([]);
  undo();
  expect(shortfalls(planState(DEC, 'me'))[0].projection.shortfallPaise).toBe(R(6000));
});

it('Raise weight to 3 shrinks it as previewed; Undo restores weight 2', () => {
  const state = planState(DEC, 'me');
  const preview = previewRaiseWeight(state, listCosts()[0].id);
  const undo = raiseWeight(vehicle);
  expect(listFunds().find((f) => f.id === vehicle)!.data.weight).toBe(3);
  expect(preview.shortfallPaise).toBeLessThan(R(6000));
  // Bug (browser test, 6 Dec 2026): the shortfall card ignored the new weight
  // and kept showing ₹6,000 while the fix card said otherwise.
  expect(shortfalls(planState(DEC, 'me'))[0].projection.shortfallPaise).toBe(preview.shortfallPaise);
  undo();
  expect(listFunds().find((f) => f.id === vehicle)!.data.weight).toBe(2);
});

it('a fund spend near the due month marks it paid and rolls a yearly cost on', () => {
  const accountId = mockDb.insert(accounts).values({ owner: 'me', name: 'HDFC', bankId: 'hdfc', type: 'bank' }).returning().get().id;
  mockDb
    .insert(transactions)
    .values({ accountId, date: '2027-03-02', amountPaise: R(23500), direction: 'debit', description: 'ACKO INSURANCE', kind: 'spend', scope: 'ours', fundKey: vehicle, dedupeHash: 'x' })
    .run();
  expect(autoMarkPaid()).toBe(1);
  expect(listCosts()[0]).toMatchObject({ dueMonth: '2028-03', paid: false });
});

// Review on PR 7: one spend marked two similar costs on the same fund as paid.
it('one fund spend pays only one cost', () => {
  addCost({ name: 'Bike insurance', amountPaise: R(24000), dueMonth: '2027-03', repeat: 'once', fundId: vehicle });
  const accountId = mockDb.insert(accounts).values({ owner: 'me', name: 'HDFC', bankId: 'hdfc', type: 'bank' }).returning().get().id;
  mockDb
    .insert(transactions)
    .values({ accountId, date: '2027-03-02', amountPaise: R(24000), direction: 'debit', description: 'ACKO INSURANCE', kind: 'spend', scope: 'ours', fundKey: vehicle, dedupeHash: 'y' })
    .run();
  expect(autoMarkPaid()).toBe(1);
  const unpaid = listCosts().filter((c) => c.dueMonth === '2027-03' && !c.paid);
  expect(unpaid.map((c) => c.name)).toEqual(['Car insurance']);
});

// Found while adding "Add money" (7 Dec 2026): a top-up was dated next
// calendar month, so one added before a split skipped that split.
it('a top-up is counted in the next split still to be made', () => {
  addTopUp(vehicle, R(5000), null, DEC);
  // September–November are split, so the next split is December's.
  expect(topUpsFor('2026-12')).toEqual([expect.objectContaining({ fundId: vehicle, amountPaise: R(5000) })]);
  expect(topUpsFor('2027-01')).toEqual([]);
});

it('a guilt-free fund takes no top-up (it would be shared)', () => {
  const gf = addFund({ name: 'Guilt-free money · You', weight: 1, monthlyTargetPaise: null, openingPaise: 0, kind: 'guilt_free', ownerId: 'me' });
  expect(() => addTopUp(gf, R(100), null, DEC)).toThrow();
});

it('Add money shows on the fund and in its balance', () => {
  const before = fundViews('me').find((v) => v.fund.id === vehicle)!.balancePaise!;
  addTopUp(vehicle, R(5000), null, DEC);
  const after = fundViews('me').find((v) => v.fund.id === vehicle)!;
  expect(after.balancePaise).toBe(before + R(5000));
  expect(after.topUps).toEqual([expect.objectContaining({ month: '2026-12', amountPaise: R(5000), fromShortfall: false })]);
});
