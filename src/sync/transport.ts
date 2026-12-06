// How encrypted items travel. Supabase in the app, an in-memory server in
// tests, a tiny local HTTP server for browser testing. The server side only
// ever sees EncryptedRow: ids, type, timestamps and ciphertext.

export interface EncryptedRow {
  id: string;
  householdId: string;
  authorId: string;
  type: string;
  ciphertext: string;
  nonce: string;
  updatedAt: string;
  deleted: boolean;
}

export interface PullResult {
  rows: EncryptedRow[];
  /** Opaque position to pass to the next pull (server order, not phone clocks). */
  cursor: string | null;
}

export type JoinResult = 'ok' | 'full';

export interface Transport {
  /** Adds this phone's member row. A household holds exactly two people. */
  join(householdId: string, memberId: string, displayName: string): Promise<JoinResult>;
  memberCount(householdId: string): Promise<number>;
  push(rows: EncryptedRow[]): Promise<void>;
  pull(householdId: string, cursor: string | null): Promise<PullResult>;
  /** Calls back when anything in the household changes (Realtime). Returns an unsubscribe. */
  subscribe?(householdId: string, onChange: () => void): () => void;
}

/** In-memory server for tests: what a Supabase table would hold. */
export class MemoryServer {
  rows = new Map<string, EncryptedRow & { seq: number }>();
  members = new Map<string, Set<string>>();
  private seq = 0;
  private listeners = new Set<(householdId: string) => void>();

  transport(): Transport {
    return {
      join: async (householdId, memberId) => {
        const set = this.members.get(householdId) ?? new Set<string>();
        if (!set.has(memberId) && set.size >= 2) return 'full';
        set.add(memberId);
        this.members.set(householdId, set);
        return 'ok';
      },
      memberCount: async (householdId) => this.members.get(householdId)?.size ?? 0,
      push: async (rows) => {
        for (const row of rows) this.rows.set(row.id, { ...row, seq: ++this.seq });
        for (const l of this.listeners) l(rows[0]?.householdId ?? '');
      },
      pull: async (householdId, cursor) => {
        const after = cursor ? Number(cursor) : 0;
        const rows = [...this.rows.values()].filter((r) => r.householdId === householdId && r.seq > after);
        rows.sort((a, b) => a.seq - b.seq);
        return {
          rows: rows.map(({ seq: _seq, ...r }) => r),
          cursor: rows.length ? String(rows[rows.length - 1].seq) : cursor,
        };
      },
      subscribe: (householdId, onChange) => {
        const l = (id: string) => id === householdId && onChange();
        this.listeners.add(l);
        return () => this.listeners.delete(l);
      },
    };
  }
}
