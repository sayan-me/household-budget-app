// Small per-device preferences (never synced), e.g. the last Spending tab.
import { eq } from 'drizzle-orm';

import { getDb } from './index';
import { syncMeta } from './schema';

export function getPref(key: string): string | null {
  return getDb().select().from(syncMeta).where(eq(syncMeta.key, `pref.${key}`)).get()?.value ?? null;
}

export function setPref(key: string, value: string): void {
  getDb()
    .insert(syncMeta)
    .values({ key: `pref.${key}`, value })
    .onConflictDoUpdate({ target: syncMeta.key, set: { value } })
    .run();
}
