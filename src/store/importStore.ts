import { create } from 'zustand';

import type { ParsedStatement } from '../import/types';

export interface PendingImport {
  accountId: number;
  accountName: string;
  accountType: 'bank' | 'card';
  accountLast4?: string;
  bankId: string;
  fileName: string;
  bytes: Uint8Array;
  parsed: ParsedStatement | null;
  unlockError: boolean;
}

interface ImportStore {
  pending: PendingImport | null;
  setPending: (pending: PendingImport) => void;
  clear: () => void;
}

export const useImportStore = create<ImportStore>((set) => ({
  pending: null,
  setPending: (pending) => set({ pending }),
  clear: () => set({ pending: null }),
}));
