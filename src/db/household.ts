// Household-wide items either partner can edit: funds, allocations, extra
// top-ups, settings (M5). Stored the same way on both phones; the sync
// runtime sends rows whose shared_at is behind updated_at.

import { and, eq, isNull } from 'drizzle-orm';

import { getDb } from './index';
import { notifyLocalChange } from './changes';
import { householdItems, syncMeta } from './schema';
import { randomId } from '../sync/random';
import { DEFAULT_REMINDER, type Reminder } from '../domain/reminder';

export type HouseholdType = 'fund' | 'allocation' | 'topup' | 'settings' | 'upcoming_cost' | 'agenda_note';
export const HOUSEHOLD_TYPES: readonly HouseholdType[] = ['fund', 'allocation', 'topup', 'settings', 'upcoming_cost', 'agenda_note'];

export type FundKind = 'normal' | 'guilt_free';

export interface FundData {
  name: string;
  weight: 1 | 2 | 3;
  monthlyTargetPaise: number | null;
  /** Balance brought in from the sheet. Always 0 for a guilt-free fund (its owner keeps it on the phone). */
  openingPaise: number;
  kind: FundKind;
  /** Guilt-free funds: the device that owns it. */
  ownerId: string | null;
  archived: boolean;
  sortOrder: number;
}

export interface AllocationData {
  month: string; // YYYY-MM
  amountPaise: number;
  /** weight = the fund's weight when split; lets projections follow a later weight change. */
  shares: { fundId: string; sharePaise: number; weight?: number }[];
  /** Sum of all weights when split (missing on older allocations). */
  totalWeight?: number;
  createdBy: string;
}

export interface TopUpData {
  fundId: string;
  amountPaise: number;
  /** The split it is counted in (nextSplitMonth when it was added). */
  month: string;
  costId?: string | null;
}

export interface UpcomingCostData {
  name: string;
  amountPaise: number;
  dueMonth: string;
  repeat: 'yearly' | 'once';
  fundId: string | null;
  paid: boolean;
}

export interface AgendaNoteData {
  month: string;
  text: string;
  /** Device that last edited it ("Edited by Partner"). */
  editedBy: string;
  /** The Money Date for this month was finished. */
  done: boolean;
}

export interface SettingsData {
  /** Your share of Ours spending as the agreed split, from the creator's side; null = no split. */
  splitRatio: number | null;
  /** Device the ratio is "you" for; the partner sees 1 − ratio. */
  ratioOwner: string | null;
  /** Monthly Money Date reminder; null = off. Missing in older items → default on. */
  reminder?: Reminder | null;
}

export interface Item<T> {
  id: string;
  updatedAt: string;
  authorId: string;
  data: T;
}

export const SETTINGS_ID = 'household-settings';
export const LOCAL_AUTHOR = 'local';


/** A strictly increasing timestamp so two quick edits never tie. */
let lastStamp = '';
export function stamp(): string {
  let now = new Date().toISOString();
  if (now <= lastStamp) now = new Date(new Date(lastStamp).getTime() + 1).toISOString();
  lastStamp = now;
  return now;
}

export function listItems<T>(type: HouseholdType): Item<T>[] {
  return getDb()
    .select()
    .from(householdItems)
    .where(and(eq(householdItems.type, type), eq(householdItems.deleted, false)))
    .all()
    .map((r) => ({ id: r.id, updatedAt: r.updatedAt, authorId: r.authorId, data: JSON.parse(r.dataJson) as T }));
}

export function getItem<T>(id: string): Item<T> | null {
  const r = getDb().select().from(householdItems).where(eq(householdItems.id, id)).get();
  if (!r || r.deleted) return null;
  return { id: r.id, updatedAt: r.updatedAt, authorId: r.authorId, data: JSON.parse(r.dataJson) as T };
}

/** Creates or replaces an item. Returns its id. */
export function putItem<T>(type: HouseholdType, data: T, id: string = randomId()): string {
  const values = { type, authorId: LOCAL_AUTHOR, updatedAt: stamp(), sharedAt: null, deleted: false, dataJson: JSON.stringify(data) };
  getDb()
    .insert(householdItems)
    .values({ id, ...values })
    .onConflictDoUpdate({ target: householdItems.id, set: values })
    .run();
  notifyLocalChange();
  return id;
}

export function deleteItem(id: string): void {
  getDb()
    .update(householdItems)
    .set({ deleted: true, updatedAt: stamp(), sharedAt: null, dataJson: 'null' })
    .where(eq(householdItems.id, id))
    .run();
  notifyLocalChange();
}

// ---- Funds ---------------------------------------------------------------

export type Fund = Item<FundData>;

export function listFunds(opts: { includeArchived?: boolean } = {}): Fund[] {
  return listItems<FundData>('fund')
    .filter((f) => opts.includeArchived || !f.data.archived)
    .sort((a, b) => a.data.sortOrder - b.data.sortOrder || a.data.name.localeCompare(b.data.name));
}

export function addFund(input: Omit<FundData, 'sortOrder' | 'archived'> & { sortOrder?: number }): string {
  const sortOrder = input.sortOrder ?? listFunds({ includeArchived: true }).length;
  const { openingPaise, ...rest } = input;
  const id = putItem<FundData>('fund', {
    ...rest,
    openingPaise: input.kind === 'guilt_free' ? 0 : openingPaise,
    archived: false,
    sortOrder,
  });
  if (input.kind === 'guilt_free' && openingPaise) setPrivateOpening(id, openingPaise);
  return id;
}

export function updateFund(id: string, patch: Partial<FundData>): void {
  const fund = getItem<FundData>(id);
  if (!fund) return;
  putItem<FundData>('fund', { ...fund.data, ...patch }, id);
}

/** A guilt-free fund's opening balance stays on its owner's phone. */
export function getPrivateOpening(fundId: string): number {
  const r = getDb().select().from(syncMeta).where(eq(syncMeta.key, `gf.opening.${fundId}`)).get();
  return r ? Number(r.value) : 0;
}

export function setPrivateOpening(fundId: string, paise: number): void {
  getDb()
    .insert(syncMeta)
    .values({ key: `gf.opening.${fundId}`, value: String(paise) })
    .onConflictDoUpdate({ target: syncMeta.key, set: { value: String(paise) } })
    .run();
}

// ---- Allocations ---------------------------------------------------------

export function allocationFor(month: string): Item<AllocationData> | null {
  return listItems<AllocationData>('allocation').find((a) => a.data.month === month) ?? null;
}

export class AllocationExistsError extends Error {
  constructor(readonly existing: Item<AllocationData>) {
    super(`Savings for ${existing.data.month} were already split.`);
    this.name = 'AllocationExistsError';
  }
}

/** One allocation per month (screens.md §6): checks before insert. */
export function addAllocation(data: AllocationData): string {
  const existing = allocationFor(data.month);
  if (existing) throw new AllocationExistsError(existing);
  return putItem<AllocationData>('allocation', data);
}

// ---- Settings ------------------------------------------------------------

export function getSettings(): SettingsData {
  const data = getItem<SettingsData>(SETTINGS_ID)?.data ?? { splitRatio: null, ratioOwner: null };
  return { ...data, reminder: data.reminder === undefined ? DEFAULT_REMINDER : data.reminder };
}

export function setSettings(patch: Partial<SettingsData>): void {
  putItem<SettingsData>('settings', { ...getSettings(), ...patch }, SETTINGS_ID);
}

/**
 * The partner split this month first (screens.md §6): drop this phone's
 * unsent allocation for it. It was never sent, so no deletion goes out.
 */
export function dropUnsentAllocation(month: string): void {
  const db = getDb();
  for (const r of db.select().from(householdItems).where(and(eq(householdItems.type, 'allocation'), isNull(householdItems.sharedAt))).all()) {
    const data = JSON.parse(r.dataJson) as AllocationData | null;
    if (data?.month === month) db.delete(householdItems).where(eq(householdItems.id, r.id)).run();
  }
}
