// What a shared item looks like before encryption, and the Mine filter.
// AGENTS.md hard rule 1: nothing with scope = 'mine' may enter a sync
// payload. The only way to build a payload is through these functions, and
// they refuse anything that isn't Ours.

import { parseNarration } from '../domain/narration';

export type SharedType =
  | 'ours_txn'
  | 'loan'
  | 'fund'
  | 'allocation'
  | 'topup'
  | 'contribution'
  | 'upcoming_cost'
  | 'agenda_note'
  | 'settings';

export interface SharedItem<T = unknown> {
  /** Stable across devices: "<deviceId>:<type>:<local id>". */
  id: string;
  type: SharedType;
  updatedAt: string;
  deleted: boolean;
  /** null for a deletion: a tombstone carries no data at all. */
  data: T | null;
}

export class MineDataError extends Error {
  constructor(what: string) {
    super(`Refusing to sync ${what}: it isn't Ours. Mine data never leaves this phone.`);
    this.name = 'MineDataError';
  }
}

export interface OursTxnData {
  date: string;
  amountPaise: number;
  direction: 'debit' | 'credit';
  kind: string;
  payee: string;
  note: string | null;
  category: string | null;
  labels: string[];
  accountName: string;
  /** "Paid from a fund?": the shared fund's id, or null. */
  fundKey: string | null;
}

export interface TxnForSync {
  id: number;
  date: string;
  amountPaise: number;
  direction: 'debit' | 'credit';
  kind: string;
  description: string;
  scope: 'mine' | 'ours' | 'ignore' | null;
  updatedAt: string | null;
  categoryName: string | null;
  labels: string[];
  accountName: string;
  fundKey: string | null;
}

export const itemId = (deviceId: string, type: SharedType, localId: number | string) => `${deviceId}:${type}:${localId}`;

/**
 * An Ours transaction as the partner will see it. Only what the household
 * view needs: payee and the UPI note, never the raw bank narration (it can
 * hold account numbers and references).
 */
export function oursTxnItem(row: TxnForSync, deviceId: string): SharedItem<OursTxnData> {
  if (row.scope !== 'ours') throw new MineDataError(`transaction ${row.id}`);
  const parsed = parseNarration(row.description);
  return {
    id: itemId(deviceId, 'ours_txn', row.id),
    type: 'ours_txn',
    updatedAt: row.updatedAt ?? new Date(0).toISOString(),
    deleted: false,
    data: {
      date: row.date,
      amountPaise: row.amountPaise,
      direction: row.direction,
      kind: row.kind,
      payee: parsed.payee,
      note: parsed.note,
      category: row.categoryName,
      labels: row.labels,
      accountName: row.accountName,
      fundKey: row.fundKey,
    },
  };
}

export interface LoanForSync {
  id: number;
  name: string;
  lender: string | null;
  emiAmountPaise: number;
  scope: 'mine' | 'ours';
  endDate: string | null;
  updatedAt: string | null;
}

export function oursLoanItem(loan: LoanForSync, deviceId: string): SharedItem {
  if (loan.scope !== 'ours') throw new MineDataError(`loan ${loan.id}`);
  const { id, scope: _scope, updatedAt, ...data } = loan;
  return { id: itemId(deviceId, 'loan', id), type: 'loan', updatedAt: updatedAt ?? new Date(0).toISOString(), deleted: false, data };
}

/** A deletion: the row was shared before and isn't Ours any more. Carries no data. */
export function tombstone(deviceId: string, type: SharedType, localId: number, updatedAt: string): SharedItem<null> {
  return { id: itemId(deviceId, type, localId), type, updatedAt, deleted: true, data: null };
}

/** Household-wide items (funds, allocations, top-ups, settings) as stored on the phone. */
export interface HouseholdRow {
  id: string;
  type: string;
  updatedAt: string;
  deleted: boolean;
  dataJson: string;
}

const HOUSEHOLD: readonly SharedType[] = ['fund', 'allocation', 'topup', 'settings', 'upcoming_cost', 'agenda_note'];

export function householdItem(row: HouseholdRow): SharedItem {
  if (!HOUSEHOLD.includes(row.type as SharedType)) throw new MineDataError(`a "${row.type}" item`);
  if (row.deleted) return { id: row.id, type: row.type as SharedType, updatedAt: row.updatedAt, deleted: true, data: null };
  const data = JSON.parse(row.dataJson) as Record<string, unknown>;
  // A guilt-free fund's balance is its owner's business (logic §4).
  if (row.type === 'fund' && data.kind === 'guilt_free') data.openingPaise = 0;
  return { id: row.id, type: row.type as SharedType, updatedAt: row.updatedAt, deleted: false, data };
}

export interface ContributionData {
  month: string;
  /** null when no income credit was found (not confident, logic §2). */
  contributionPaise: number | null;
}

/** The only thing about Mine spending that leaves the phone: one total per month (logic §2). */
export function contributionItem(deviceId: string, month: string, contributionPaise: number | null, updatedAt: string): SharedItem<ContributionData> {
  return { id: itemId(deviceId, 'contribution', month), type: 'contribution', updatedAt, deleted: false, data: { month, contributionPaise } };
}
