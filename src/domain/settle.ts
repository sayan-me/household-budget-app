// Who paid what and the optional agreed split (logic.md §6). Pure, paise.

export interface WhoPaid {
  youPaise: number;
  partnerPaise: number;
  totalPaise: number;
}

export function whoPaid(yourOurs: number[], partnerOurs: number[]): WhoPaid {
  const youPaise = yourOurs.reduce((t, a) => t + a, 0);
  const partnerPaise = partnerOurs.reduce((t, a) => t + a, 0);
  return { youPaise, partnerPaise, totalPaise: youPaise + partnerPaise };
}

export type Settle =
  | { kind: 'none'; amountPaise: 0 }
  | { kind: 'square'; amountPaise: 0 }
  | { kind: 'partner_owes' | 'you_owe'; amountPaise: number };

/** ratio = your share (0.6 for 60/40); null = no agreed split. */
export function settleUp(youPaidPaise: number, totalPaise: number, ratio: number | null): Settle {
  if (ratio === null) return { kind: 'none', amountPaise: 0 };
  const diff = Math.round(youPaidPaise - totalPaise * ratio);
  if (Math.abs(diff) < 100_00) return { kind: 'square', amountPaise: 0 };
  return diff > 0 ? { kind: 'partner_owes', amountPaise: diff } : { kind: 'you_owe', amountPaise: -diff };
}
