// Talks to scripts/sync-mock-server.mjs: a stand-in for Supabase used to test
// two "phones" (two browser windows) on one laptop. Set
// EXPO_PUBLIC_SYNC_MOCK_URL=http://localhost:8787 to use it.
import { SlotTakenError, type EncryptedRow, type JoinResult, type PullResult, type Transport } from './transport';

export function httpTransport(baseUrl: string): Transport {
  const call = async <T,>(path: string, body?: unknown): Promise<T> => {
    const res = await fetch(`${baseUrl}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 409) throw new SlotTakenError(((await res.json()) as { slot?: string }).slot ?? null);
    if (!res.ok) throw new Error(`Sync server answered ${res.status}`);
    return (await res.json()) as T;
  };
  return {
    join: async (householdId, memberId, displayName) =>
      (await call<{ result: JoinResult }>('/join', { householdId, memberId, displayName })).result,
    memberCount: async (householdId) =>
      (await call<{ count: number }>(`/members?household=${encodeURIComponent(householdId)}`)).count,
    push: async (rows: EncryptedRow[]) => {
      await call('/items', { rows });
    },
    pull: (householdId, cursor) =>
      call<PullResult>(`/items?household=${encodeURIComponent(householdId)}&cursor=${encodeURIComponent(cursor ?? '')}`),
    subscribe: (_householdId, onChange) => {
      // Polling stands in for Supabase Realtime here.
      const timer = setInterval(onChange, 2000);
      return () => clearInterval(timer);
    },
  };
}
