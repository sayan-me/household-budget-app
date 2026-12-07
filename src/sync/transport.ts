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
  /**
   * Opaque uniqueness key (allocations: one per household per month). The
   * server refuses a row whose slot another live row already holds.
   */
  slot?: string | null;
}

/** The server refused a push: another live row holds this slot. Nothing in the batch was saved. */
export class SlotTakenError extends Error {
  constructor(readonly slot: string | null) {
    super('Another row already holds this slot.');
    this.name = 'SlotTakenError';
  }
}

/** Which row in a batch would clash with the server's live rows (or each other). */
export function findSlotClash(
  existing: Iterable<EncryptedRow>,
  rows: EncryptedRow[]
): string | null {
  const held = new Map<string, string>();
  for (const r of existing) if (r.slot && !r.deleted) held.set(`${r.householdId}|${r.slot}`, r.id);
  for (const r of rows) {
    const k = `${r.householdId}|${r.slot}`;
    if (r.deleted) {
      if (held.get(k) === r.id) held.delete(k);
      continue;
    }
    if (!r.slot) continue;
    const owner = held.get(k);
    if (owner && owner !== r.id) return r.slot;
    held.set(k, r.id);
  }
  return null;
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
        const clash = findSlotClash(this.rows.values(), rows);
        if (clash) throw new SlotTakenError(clash);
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
