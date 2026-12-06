// Home's "Tonight's plan" (screens.md §2): each step's status from the database.

import { like, sql } from 'drizzle-orm';

import { getDb } from './index';
import { getNote } from './agenda';
import { allocationFor, listFunds } from './household';
import { countUnreviewed, listAutoSorted } from './review';
import { savingsState } from './savings';
import { accounts, transactions } from './schema';
import { oursView } from './spending';
import { planState, shortfalls } from './upcoming';

export type StepStatus = 'todo' | 'current' | 'done';

export interface HomeState {
  month: string;
  hasAccounts: boolean;
  importedAccounts: number;
  totalAccounts: number;
  partnerImported: boolean;
  needYou: number;
  sortedCount: number;
  suggestionPaise: number | null;
  fundCount: number;
  allocationPaise: number | null;
  agendaDone: boolean;
  statuses: [StepStatus, StepStatus, StepStatus, StepStatus];
  shortfall: { fund: string; shortPaise: number; cost: string; dueMonth: string } | null;
  youPaise: number;
  partnerPaise: number;
}

export function homeState(month: string, me: string, today: Date): HomeState {
  const db = getDb();
  const totalAccounts = db.select({ n: sql<number>`count(*)` }).from(accounts).get()?.n ?? 0;
  const importedAccounts =
    db
      .select({ n: sql<number>`count(distinct ${transactions.accountId})` })
      .from(transactions)
      .where(like(transactions.date, `${month}-%`))
      .get()?.n ?? 0;
  const savings = savingsState(month);
  const allocation = allocationFor(month);
  const needYou = countUnreviewed();
  const agendaDone = getNote(month)?.done ?? false;

  const done = [importedAccounts > 0 && importedAccounts >= totalAccounts, importedAccounts > 0 && needYou === 0, allocation !== null, agendaDone];
  const firstOpen = done.findIndex((d) => !d);
  const statuses = done.map((d, i) => (d ? 'done' : i === firstOpen ? 'current' : 'todo')) as HomeState['statuses'];

  const [top] = shortfalls(planState(today, me));
  const ours = oursView(month, me);
  return {
    month,
    hasAccounts: totalAccounts > 0,
    importedAccounts,
    totalAccounts,
    partnerImported: savings.partner !== undefined,
    needYou,
    sortedCount: listAutoSorted().length,
    suggestionPaise: savings.suggestion.amountPaise,
    fundCount: listFunds().length,
    allocationPaise: allocation?.data.amountPaise ?? null,
    agendaDone,
    statuses,
    shortfall: top ? { fund: top.fund.name, shortPaise: top.projection.shortfallPaise, cost: top.cost.name, dueMonth: top.cost.dueMonth } : null,
    youPaise: ours.youPaise,
    partnerPaise: ours.partnerPaise,
  };
}
