// Agenda decision notes (screens.md §8): one shared note per month, last
// write wins; saving step 4 marks that month's Money Date done.
import { fundViews, listWithdrawals } from './funds';
import { allocationFor as allocationForMonth, getItem, listItems, putItem, type AgendaNoteData } from './household';
import { savingsState } from './savings';
import { oursView } from './spending';
import { dueWithin, planState, shortfalls } from './upcoming';
import { fundDisplayName } from '../domain/funds';
import { addMonths } from '../domain/months';

export const NO_DECISION = 'No decision this month';
const idFor = (month: string) => `agenda:${month}`;

export function getNote(month: string): AgendaNoteData | null {
  return getItem<AgendaNoteData>(idFor(month))?.data ?? null;
}

export function saveNote(month: string, text: string, editedBy: string): void {
  putItem<AgendaNoteData>('agenda_note', { month, text: text.trim() || NO_DECISION, editedBy, done: true }, idFor(month));
}

/** Past decisions, newest first. */
export function noteHistory(): AgendaNoteData[] {
  return listItems<AgendaNoteData>('agenda_note')
    .map((n) => n.data)
    .sort((a, b) => b.month.localeCompare(a.month));
}

// ---- What the four agenda steps show (screens.md §8) ----------------------


export interface AgendaState {
  month: string;
  prevMonth: string;
  savedPaise: number;
  prevSavedPaise: number | null;
  fundsToppedUp: number;
  fundCount: number;
  spendPaise: number;
  prevSpendPaise: number | null;
  fromFundsPaise: number;
  totalSavedPaise: number;
  topFunds: { id: string; name: string; balancePaise: number | null; low: boolean }[];
  comingUp: { id: string; name: string; dueMonth: string; amountPaise: number; shortPaise: number }[];
  note: AgendaNoteData | null;
  lastNote: AgendaNoteData | null;
}

export function agendaState(month: string, me: string, today: Date): AgendaState {
  const prevMonth = addMonths(month, -1);
  const allocation = allocationForMonth(month);
  const prev = allocationForMonth(prevMonth);
  const views = fundViews(me);
  const shared = new Set(views.filter((v) => v.fund.data.kind !== 'guilt_free').map((v) => v.fund.id));
  const plan = planState(today, me);
  const lowFunds = new Set(shortfalls(plan).map((s) => s.fund.id));
  const prevOurs = oursView(prevMonth, me);
  return {
    month,
    prevMonth,
    savedPaise: allocation?.data.amountPaise ?? Math.max(0, savingsState(month).suggestion.amountPaise ?? 0),
    prevSavedPaise: prev?.data.amountPaise ?? null,
    fundsToppedUp: allocation ? allocation.data.shares.filter((s) => s.sharePaise > 0).length : 0,
    fundCount: views.length,
    spendPaise: oursView(month, me).totalPaise,
    prevSpendPaise: prevOurs.totalPaise > 0 ? prevOurs.totalPaise : null,
    // Only shared funds: a guilt-free fund's spends are nobody else's business.
    fromFundsPaise: listWithdrawals()
      .filter((w) => shared.has(w.fundId) && w.date.startsWith(month))
      .reduce((t, w) => t + w.amountPaise, 0),
    totalSavedPaise: views.reduce((t, v) => t + Math.max(0, v.balancePaise ?? 0), 0),
    topFunds: [...views]
      .sort((a, b) => (b.balancePaise ?? -1) - (a.balancePaise ?? -1))
      .slice(0, 5)
      .map((v) => ({
        id: v.fund.id,
        name: fundDisplayName(v.fund.data, me),
        balancePaise: v.balancePaise,
        low: lowFunds.has(v.fund.id),
      })),
    comingUp: dueWithin(plan, 2).map(({ cost, projection }) => ({
      id: cost.id,
      name: cost.name,
      dueMonth: cost.dueMonth,
      amountPaise: cost.amountPaise,
      shortPaise: projection.fundId ? projection.shortfallPaise : 0,
    })),
    note: getNote(month),
    lastNote: getNote(prevMonth),
  };
}
