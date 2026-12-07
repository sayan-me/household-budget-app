// The real transport: one Supabase project (free tier), tables and RLS in
// supabase/migrations. Needs EXPO_PUBLIC_SUPABASE_URL and
// EXPO_PUBLIC_SUPABASE_ANON_KEY (the anon key is public by design; RLS
// protects the data, and the data is ciphertext anyway).
//
// Sign-in: Apple/Google (screens.md §1) needs the owner's provider setup.
// Until then this signs in anonymously (Supabase "anonymous sign-ins" must be
// enabled), which is enough for two phones to pair and sync.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { getSecret, setSecret, deleteSecret } from './secrets';
import { SlotTakenError, type EncryptedRow, type JoinResult, type Transport } from './transport';

const authStorage = {
  getItem: (key: string) => getSecret(`sb.${key}`),
  setItem: (key: string, value: string) => setSecret(`sb.${key}`, value),
  removeItem: (key: string) => deleteSecret(`sb.${key}`),
};

type Row = {
  id: string;
  household_id: string;
  author_id: string;
  type: string;
  ciphertext: string;
  nonce: string;
  updated_at: string;
  deleted: boolean;
  seq: number;
};

export function supabaseTransport(url: string, anonKey: string): Transport {
  const client: SupabaseClient = createClient(url, anonKey, {
    auth: { storage: authStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  async function signedIn() {
    const { data } = await client.auth.getSession();
    if (data.session) return;
    const { error } = await client.auth.signInAnonymously();
    if (error) throw error;
  }

  return {
    async join(householdId, memberId, displayName) {
      await signedIn();
      const { data, error } = await client.rpc('join_household', { p_household: householdId, p_device: memberId, p_name: displayName });
      if (error) throw error;
      return data as JoinResult;
    },
    async memberCount(householdId) {
      await signedIn();
      const { data, error } = await client.rpc('household_member_count', { p_household: householdId });
      if (error) throw error;
      return data as number;
    },
    async push(rows: EncryptedRow[]) {
      await signedIn();
      const { error } = await client.from('shared_items').upsert(
        rows.map((r) => ({
          id: r.id,
          household_id: r.householdId,
          author_id: r.authorId,
          type: r.type,
          ciphertext: r.ciphertext,
          nonce: r.nonce,
          updated_at: r.updatedAt,
          deleted: r.deleted,
          slot: r.slot ?? null,
        }))
      );
      // 23505 = unique violation on (household_id, slot): the other phone won.
      if (error?.code === '23505') throw new SlotTakenError(rows.find((r) => r.slot && !r.deleted)?.slot ?? null);
      if (error) throw error;
    },
    async pull(householdId, cursor) {
      await signedIn();
      const { data, error } = await client
        .from('shared_items')
        .select('*')
        .eq('household_id', householdId)
        .gt('seq', Number(cursor ?? 0))
        .order('seq')
        .limit(1000);
      if (error) throw error;
      const rows = (data ?? []) as Row[];
      return {
        rows: rows.map((r) => ({
          id: r.id,
          householdId: r.household_id,
          authorId: r.author_id,
          type: r.type,
          ciphertext: r.ciphertext,
          nonce: r.nonce,
          updatedAt: r.updated_at,
          deleted: r.deleted,
        })),
        cursor: rows.length ? String(rows[rows.length - 1].seq) : cursor,
      };
    },
    subscribe(householdId, onChange) {
      const channel = client
        .channel(`household:${householdId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'shared_items', filter: `household_id=eq.${householdId}` }, onChange)
        .subscribe();
      return () => {
        void client.removeChannel(channel);
      };
    },
  };
}
