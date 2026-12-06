// Copy for shortfalls, fixes and the agenda (screens.md §7, §8). Pure.

import { formatINR } from './money';
import { monthName, shortMonthName } from './months';
import { roundAbout } from './projection';

export function shortfallTitle(fund: string, shortPaise: number): string {
  return `${fund} will be ${formatINR(shortPaise)} short`;
}

export function shortfallBody(cost: string, amountPaise: number, dueMonth: string, projectedPaise: number): string {
  return `${cost} (${formatINR(amountPaise)}) is due in ${monthName(dueMonth)}. At the current pace the fund reaches ${formatINR(Math.max(0, projectedPaise))} by then.`;
}

export function raisedCard(fund: string, weight: number, shortAfterPaise: number, dueMonth: string, othersLessPaise: number) {
  const others = `Other funds get about ${formatINR(roundAbout(othersLessPaise))} less each month.`;
  return {
    title: `${fund} weight is now ${weight}`,
    body: shortAfterPaise <= 0 ? `Covered by ${monthName(dueMonth)}. ${others}` : `Still ${formatINR(shortAfterPaise)} short by ${monthName(dueMonth)}. ${others}`,
  };
}

export function topUpCard(amountPaise: number, cost: string) {
  return { title: `${formatINR(amountPaise)} extra top-up added`, body: `Counted in next month’s split. ${cost} is covered.` };
}

export function comingUpSubtitle(dueMonth: string, repeat: 'yearly' | 'once', fund: string | null): string {
  return fund ? `${shortMonthName(dueMonth)} · ${repeat} · ${fund}` : `${shortMonthName(dueMonth)} · ${repeat} · Link a fund to see if it's covered`;
}

/** Agenda step 3 big line: "{a} costs are covered. {b} later cost needs a plan." */
export function coveredLine(covered: number, short: number): string {
  if (covered + short === 0) return 'Nothing due in the next 60 days.';
  const a = covered === 1 ? '1 cost is covered.' : `${covered} costs are covered.`;
  if (short === 0) return covered === 1 ? 'The 1 cost coming up is covered.' : `All ${covered} costs coming up are covered.`;
  const b = short === 1 ? '1 cost needs a plan.' : `${short} costs need a plan.`;
  return covered === 0 ? b : `${a} ${b}`;
}

/** Agenda step 1: "You saved ₹x together, ₹d more than {prev}." */
export function savedTogetherLine(thisPaise: number, prevPaise: number | null, prevMonth: string): string {
  const base = `You saved ${formatINR(thisPaise)} together`;
  if (prevPaise === null) return `${base}.`;
  const d = thisPaise - prevPaise;
  if (d === 0) return `${base}, the same as ${monthName(prevMonth)}.`;
  return `${base}, ${formatINR(Math.abs(d))} ${d > 0 ? 'more' : 'less'} than ${monthName(prevMonth)}.`;
}
