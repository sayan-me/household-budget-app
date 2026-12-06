// Copy and small sums for the Spending screen (screens.md §5). Pure.

import { formatINR } from './money';
import { monthName } from './months';
import type { Settle } from './settle';

/** "₹1,120 less than October" / "₹800 more than October" / "Same as October". */
export function deltaText(thisMonth: number, lastMonth: number | null, lastMonthKey: string): string | null {
  if (lastMonth === null) return null;
  const d = thisMonth - lastMonth;
  const prev = monthName(lastMonthKey);
  if (Math.abs(d) < 100) return `Same as ${prev}`;
  return `${formatINR(Math.abs(d))} ${d < 0 ? 'less' : 'more'} than ${prev}`;
}

/** Your share of the agreed split as stored (ratio is for ratioOwner). */
export function myRatio(settings: { splitRatio: number | null; ratioOwner: string | null }, me: string): number | null {
  if (settings.splitRatio === null) return null;
  return settings.ratioOwner === me || settings.ratioOwner === null ? settings.splitRatio : 1 - settings.splitRatio;
}

/** "60/40" from your share 0.6. */
export function ratioLabel(r: number): string {
  const you = Math.round(r * 100);
  return `${you}/${100 - you}`;
}

/** Spending footer (screens.md §5). */
export function settleFooter(settle: Settle, ratio: number | null): string {
  if (settle.kind === 'none' || ratio === null) {
    return 'No split ratio set, so nobody owes anybody. You can set one (e.g. 60/40) in Settings.';
  }
  const split = ratioLabel(ratio);
  if (settle.kind === 'square') return `With your ${split} split, you're square.`;
  if (settle.kind === 'partner_owes') return `With your ${split} split, Partner owes you ${formatINR(settle.amountPaise)}.`;
  return `With your ${split} split, you owe Partner ${formatINR(settle.amountPaise)}.`;
}

/** Settings line under the chips: "For November: Partner owes you ₹16,350". */
export function settleSettingsLine(settle: Settle, month: string): string | null {
  if (settle.kind === 'none') return null;
  const m = monthName(month);
  if (settle.kind === 'square') return `For ${m}: You're square`;
  if (settle.kind === 'partner_owes') return `For ${m}: Partner owes you ${formatINR(settle.amountPaise)}`;
  return `For ${m}: You owe Partner ${formatINR(settle.amountPaise)}`;
}
