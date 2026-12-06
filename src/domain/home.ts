// Copy for Home's "Tonight's plan" (screens.md §2). Pure.

import { formatINR } from './money';

export interface StepCopyInput {
  importedAccounts: number;
  totalAccounts: number;
  partnerImported: boolean;
  needYou: number;
  sortedCount: number;
  suggestionPaise: number | null;
  fundCount: number;
  allocationPaise: number | null;
  agendaDone: boolean;
  statuses: readonly ('todo' | 'current' | 'done')[];
}

export function stepSubtitles(s: StepCopyInput): [string, string, string, string] {
  const [imp, rev, sav, agenda] = s.statuses;
  return [
    imp === 'done'
      ? `Done · ${s.importedAccounts} of ${s.totalAccounts} accounts`
      : `You: ${s.importedAccounts} of ${s.totalAccounts} accounts · Partner: ${s.partnerImported ? 'done' : 'not yet'}`,
    rev === 'done' ? `Done · ${s.sortedCount} sorted automatically` : `${s.needYou} need you · ${s.sortedCount} sorted automatically`,
    sav === 'done' && s.allocationPaise !== null
      ? `Done · ${formatINR(s.allocationPaise)} split`
      : s.suggestionPaise !== null && s.suggestionPaise > 0
        ? `Suggested ${formatINR(s.suggestionPaise)} across ${s.fundCount} funds`
        : `Split across ${s.fundCount} funds`,
    agenda === 'done' ? 'Done · decision saved' : '4 short steps, one decision',
  ];
}

/** "You paid {p}% · Partner paid {q}%" (rounded so they add up to 100). */
export function paidShareLine(youPaise: number, partnerPaise: number): string {
  const total = youPaise + partnerPaise;
  if (total <= 0) return 'No household spends yet';
  const p = Math.round((youPaise / total) * 100);
  return `You paid ${p}% · Partner paid ${100 - p}%`;
}
