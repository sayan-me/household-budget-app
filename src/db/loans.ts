// Loans (screens.md §9). Adding a loan re-sorts rows nobody has reviewed yet,
// so an EMI already imported gets matched to the new loan right away.

import { getDb } from './index';
import { loans } from './schema';
import { reclassifyUnreviewed } from '../import/persist';
import { notifyLocalChange } from './changes';

export type Loan = typeof loans.$inferSelect;

export function listLoans(): Loan[] {
  return getDb().select().from(loans).orderBy(loans.id).all();
}

export function addLoan(values: Omit<Loan, 'id' | 'updatedAt' | 'sharedAt'>): Loan {
  const loan = getDb()
    .insert(loans)
    .values({ ...values, updatedAt: new Date().toISOString() })
    .returning()
    .get();
  notifyLocalChange();
  reclassifyUnreviewed();
  return loan;
}
