// Loans (screens.md §9). Adding a loan re-sorts rows nobody has reviewed yet,
// so an EMI already imported gets matched to the new loan right away.

import { getDb } from './index';
import { loans } from './schema';
import { reclassifyUnreviewed } from '../import/persist';

export type Loan = typeof loans.$inferSelect;

export function listLoans(): Loan[] {
  return getDb().select().from(loans).orderBy(loans.id).all();
}

export function addLoan(values: Omit<Loan, 'id'>): Loan {
  const loan = getDb().insert(loans).values(values).returning().get();
  reclassifyUnreviewed();
  return loan;
}
