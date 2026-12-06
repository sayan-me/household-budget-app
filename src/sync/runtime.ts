// Wires sync into the app: push on change, pull on focus, Realtime.
import { AppState } from 'react-native';

import { onLocalChange } from '../db/changes';
import { dropUnsentAllocation } from '../db/household';
import { AllocationConflictError, SyncEngine, lastSyncedAt } from './engine';
import { getHousehold } from './household';
import { httpTransport } from './httpTransport';
import { sqliteStore } from './localStore';
import { supabaseTransport } from './supabaseTransport';
import type { Transport } from './transport';

let transport: Transport | null | undefined;

/** The configured server, or null when this build has none (sharing off). */
export function getTransport(): Transport | null {
  if (transport !== undefined) return transport;
  const mock = process.env.EXPO_PUBLIC_SYNC_MOCK_URL;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  transport = mock ? httpTransport(mock) : url && anon ? supabaseTransport(url, anon) : null;
  return transport;
}

let engine: SyncEngine | null = null;
let stop: (() => void) | null = null;
const listeners = new Set<() => void>();
const conflicts = new Set<string>();

/** True once after this phone's split for `month` lost to the partner's. */
export function takeAllocationConflict(month: string): boolean {
  return conflicts.delete(month);
}

/** Screens re-read sync status / partner data when this fires. */
export function onSyncChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function run(what: 'push' | 'pull' | 'both') {
  if (!engine) return;
  try {
    if (what === 'push') await engine.push();
    else if (what === 'pull') await engine.pull();
    else await engine.syncNow();
    for (const l of listeners) l();
  } catch (error) {
    if (error instanceof AllocationConflictError) {
      // Partner confirmed this month first; theirs stands (screens.md §6).
      dropUnsentAllocation(error.month);
      conflicts.add(error.month);
      for (const l of listeners) l();
      return run(what);
    }
    // Offline or server trouble: changes stay pending and go next time.
    // Never log payloads or the household code.
    console.warn('Sync failed:', error instanceof Error ? error.name : 'error');
  }
}

/** Starts (or restarts) syncing if this phone is in a household. */
export async function startSync(): Promise<boolean> {
  stop?.();
  stop = null;
  engine = null;
  const t = getTransport();
  const household = await getHousehold();
  if (!t || !household) return false;
  engine = new SyncEngine({ transport: t, store: sqliteStore, ...household });

  let timer: ReturnType<typeof setTimeout> | null = null;
  const offChange = onLocalChange(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void run('push'), 500);
  });
  const appState = AppState.addEventListener('change', (s) => s === 'active' && void run('both'));
  const unsubscribe = t.subscribe?.(household.householdId, () => void run('pull'));
  stop = () => {
    offChange();
    appState.remove();
    unsubscribe?.();
    if (timer) clearTimeout(timer);
  };
  await run('both');
  return true;
}

export function syncNow(): Promise<void> {
  return run('both');
}

export function lastSynced(): string | null {
  return lastSyncedAt(sqliteStore);
}
