/**
 * @jest-environment node
 */
// M6 "Done when": the logic §5 worked example shows "₹6,000 short" on Home
// and Agenda too (same data as upcoming.test.ts), and Home's step statuses
// follow the database.

import { openRealDb, type RealDb } from './testing/realDb';
import { addAllocation, addFund } from './household';
import { addCost, addTopUp, listCosts } from './upcoming';
import { agendaState, getNote, NO_DECISION, saveNote } from './agenda';
import { homeState } from './home';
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
    addAllocation({ month, amountPaise: R(22450), shares: [{ fundId: vehicle, sharePaise: R(2640) }], createdBy: 'me' });
  }
  addCost({ name: 'Car insurance', amountPaise: R(24000), dueMonth: '2027-03', repeat: 'yearly', fundId: vehicle });
});

it('Home shows the ₹6,000 shortfall, and Add once clears it', () => {
  expect(homeState('2026-12', 'me', DEC).shortfall).toEqual({ fund: 'Vehicle maintenance', shortPaise: R(6000), cost: 'Car insurance', dueMonth: '2027-03' });
  addTopUp(vehicle, R(6000), listCosts()[0].id, DEC);
  expect(homeState('2026-12', 'me', DEC).shortfall).toBeNull();
});

it('Agenda marks the short fund low', () => {
  const a = agendaState('2026-12', 'me', DEC);
  expect(a.topFunds.find((f) => f.id === vehicle)?.low).toBe(true);
});

it('step 1 is current until an account is imported; later steps follow the database', () => {
  const accountId = mockDb.insert(accounts).values({ owner: 'me', name: 'HDFC', bankId: 'hdfc', type: 'bank' }).returning().get().id;
  let h = homeState('2026-12', 'me', DEC);
  expect(h.statuses).toEqual(['current', 'todo', 'todo', 'todo']);
  mockDb
    .insert(transactions)
    .values({ accountId, date: '2026-12-02', amountPaise: R(500), direction: 'debit', description: 'SWIGGY', kind: 'spend', scope: 'ours', reviewedAt: '2026-12-02T10:00:00Z', dedupeHash: 'x' })
    .run();
  h = homeState('2026-12', 'me', DEC);
  expect(h.statuses.slice(0, 2)).toEqual(['done', 'done']);
  addAllocation({ month: '2026-12', amountPaise: R(20000), shares: [], createdBy: 'me' });
  saveNote('2026-12', '', 'me');
  h = homeState('2026-12', 'me', DEC);
  expect(h.statuses[2]).toBe('done');
  expect(h.statuses[3]).toBe('done');
});

it('an empty decision saves "No decision this month"', () => {
  saveNote('2026-12', '   ', 'me');
  expect(getNote('2026-12')).toMatchObject({ text: NO_DECISION, done: true, editedBy: 'me' });
});

it('step 1 of the agenda compares savings with last month', () => {
  addAllocation({ month: '2026-12', amountPaise: R(25000), shares: [{ fundId: vehicle, sharePaise: R(3000) }], createdBy: 'me' });
  const a = agendaState('2026-12', 'me', DEC);
  expect(a).toMatchObject({ savedPaise: R(25000), prevSavedPaise: R(22450), fundsToppedUp: 1, fundCount: 14 });
});
