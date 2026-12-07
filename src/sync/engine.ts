// The sync loop (AGENTS.md M4): push local Ours changes, pull the partner's.
// Last write wins by updatedAt, except allocations: one per month, checked
// before a new one is sent. Everything is sealed before it leaves.

import { open, seal, slotFor } from './crypto';
import type { SharedItem } from './payload';
import { SlotTakenError, type EncryptedRow, type Transport } from './transport';

export interface LocalStore {
  /** Ours items changed since they were last sent (plus tombstones). */
  outbox(deviceId: string): SharedItem[];
  /** Marks items as sent at the updatedAt they had when read. */
  markSent(items: SharedItem[]): void;
  /** Saves the partner's items. Returns how many changed the local copy. */
  applyRemote(items: (SharedItem & { authorId: string })[]): number;
  getMeta(key: string): string | null;
  setMeta(key: string, value: string): void;
}

export interface SyncConfig {
  transport: Transport;
  store: LocalStore;
  householdId: string;
  deviceId: string;
  key: Uint8Array;
}

export class AllocationConflictError extends Error {
  constructor(readonly month: string) {
    super(`Savings for ${month} were already split on the other phone.`);
    this.name = 'AllocationConflictError';
  }
}

const CURSOR = 'sync.cursor';
const LAST_SYNC = 'sync.lastSyncedAt';

export class SyncEngine {
  constructor(private readonly config: SyncConfig) {}

  async push(): Promise<number> {
    const { store, deviceId, householdId, key, transport } = this.config;
    const items = store.outbox(deviceId);
    if (items.length === 0) return 0;
    for (const item of items) {
      if (item.type === 'allocation' && !item.deleted) await this.assertAllocationFree(item);
    }
    const rows: EncryptedRow[] = items.map((item) => {
      const sealed = seal({ type: item.type, data: item.data }, key);
      return {
        id: item.id,
        householdId,
        authorId: deviceId,
        type: item.type,
        updatedAt: item.updatedAt,
        deleted: item.deleted,
        slot: item.type === 'allocation' ? slotFor(key, `allocation:${(item.data as { month?: string } | null)?.month ?? item.id}`) : null,
        ...sealed,
      };
    });
    // Live allocations go one at a time, so a refused one names its own month
    // (Graphify review on PR 8: in one batch, Supabase can't say which row
    // clashed, and the wrong month's split could be dropped).
    const single = rows.map((r, n) => ({ r, item: items[n] })).filter(({ r }) => r.slot && !r.deleted);
    for (const { r, item } of single) {
      try {
        await transport.push([r]);
      } catch (error) {
        // Both phones pulled, both found the month free, and the other phone's
        // push landed first: the server refused ours (Graphify review on PR 5).
        const month = (item.data as { month?: string } | null)?.month;
        if (error instanceof SlotTakenError && month) throw new AllocationConflictError(month);
        throw error;
      }
    }
    const rest = rows.filter((r) => !(r.slot && !r.deleted));
    if (rest.length) await transport.push(rest);
    store.markSent(items);
    store.setMeta(LAST_SYNC, new Date().toISOString());
    return rows.length;
  }

  async pull(): Promise<number> {
    const { store, deviceId, householdId, key, transport } = this.config;
    const { rows, cursor } = await transport.pull(householdId, store.getMeta(CURSOR));
    const incoming = rows
      .filter((r) => r.authorId !== deviceId)
      .map((r) => {
        const { type, data } = open<{ type: SharedItem['type']; data: unknown }>(r, key);
        return { id: r.id, type, updatedAt: r.updatedAt, deleted: r.deleted, data: r.deleted ? null : data, authorId: r.authorId };
      });
    const changed = store.applyRemote(incoming);
    if (cursor) store.setMeta(CURSOR, cursor);
    store.setMeta(LAST_SYNC, new Date().toISOString());
    return changed;
  }

  async syncNow(): Promise<{ pushed: number; pulled: number }> {
    const pulled = await this.pull();
    const pushed = await this.push();
    return { pushed, pulled };
  }

  /** One allocation per month for the household: pull first, refuse a second one. */
  private async assertAllocationFree(item: SharedItem) {
    await this.pull();
    const month = (item.data as { month?: string } | null)?.month;
    if (!month) return;
    const existing = this.config.store.getMeta(`allocation.${month}`);
    if (existing && existing !== item.id) throw new AllocationConflictError(month);
  }
}

export function lastSyncedAt(store: LocalStore): string | null {
  return store.getMeta(LAST_SYNC);
}
