import { integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Local SQLite schema. Money is always integer paise.
// Source: docs/product/mvp-spec.md §6 + docs/design/navigation.md

export const accounts = sqliteTable('accounts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  owner: text('owner').notNull(),
  name: text('name').notNull(),
  bankId: text('bank_id').notNull(),
  type: text('type', { enum: ['bank', 'card'] }).notNull(),
  isEmiAccount: integer('is_emi_account', { mode: 'boolean' }).notNull().default(false),
  columnMappingJson: text('column_mapping_json').notNull().default('{}'),
});

export const categories = sqliteTable('categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull().unique(),
});

export const loans = sqliteTable('loans', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  lender: text('lender'),
  emiAmountPaise: integer('emi_amount_paise').notNull(),
  scope: text('scope', { enum: ['mine', 'ours'] }).notNull(),
  endDate: text('end_date'),
});

export const merchantRules = sqliteTable('merchant_rules', {
  merchantKey: text('merchant_key').primaryKey(),
  scope: text('scope', { enum: ['mine', 'ours', 'ignore'] }).notNull(),
  categoryId: integer('category_id').references(() => categories.id),
  fundId: integer('fund_id'),
});

export const transactions = sqliteTable('transactions', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  accountId: integer('account_id')
    .notNull()
    .references(() => accounts.id),
  date: text('date').notNull(), // ISO date string YYYY-MM-DD
  amountPaise: integer('amount_paise').notNull(),
  direction: text('direction', { enum: ['debit', 'credit'] }).notNull(),
  description: text('description').notNull(),
  merchantKey: text('merchant_key'),
  kind: text('kind', {
    enum: [
      'spend',
      'income',
      'transfer',
      'refund',
      'card_emi',
      'loan_emi',
      'loan_disbursement',
      'cash',
    ],
  }).notNull(),
  scope: text('scope', { enum: ['mine', 'ours', 'ignore'] }),
  categoryId: integer('category_id').references(() => categories.id),
  fundId: integer('fund_id'),
  loanId: integer('loan_id').references(() => loans.id),
  linkedTxnId: integer('linked_txn_id'),
  dedupeHash: text('dedupe_hash').notNull().unique(),
  reviewedAt: text('reviewed_at'),
});

// Free labels the person types on Review ("Goa trip", "Diwali"), any number
// per spend. Unlike scope (Mine/Ours) they don't decide what syncs.
export const labels = sqliteTable('labels', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull().unique(),
});

export const transactionLabels = sqliteTable(
  'transaction_labels',
  {
    transactionId: integer('transaction_id')
      .notNull()
      .references(() => transactions.id, { onDelete: 'cascade' }),
    labelId: integer('label_id')
      .notNull()
      .references(() => labels.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.transactionId, t.labelId] })]
);
