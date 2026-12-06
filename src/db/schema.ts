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
  // Sync bookkeeping (M4): when this row last changed, and when that change
  // was last sent to the household. Only Ours loans are ever sent.
  updatedAt: text('updated_at'),
  sharedAt: text('shared_at'),
});

export const merchantRules = sqliteTable('merchant_rules', {
  merchantKey: text('merchant_key').primaryKey(),
  scope: text('scope', { enum: ['mine', 'ours', 'ignore'] }).notNull(),
  categoryId: integer('category_id').references(() => categories.id),
  fundId: integer('fund_id'),
  fundKey: text('fund_key'),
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
  // "Paid from a fund?" (M5): the household item id of the fund. fund_id
  // (integer) predates shared funds and stays unused.
  fundKey: text('fund_key'),
  dedupeHash: text('dedupe_hash').notNull().unique(),
  reviewedAt: text('reviewed_at'),
  // Sync bookkeeping (M4): when the review tags last changed, and when they
  // were last sent. Only scope = 'ours' rows are ever sent (AGENTS.md rule 1);
  // a row that stops being Ours after it was sent is sent as a deletion.
  updatedAt: text('updated_at'),
  sharedAt: text('shared_at'),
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

// What the partner shared, decrypted on this phone (M4). One row per shared
// item; `data_json` is the item's payload. Never sent anywhere from here.
export const sharedCache = sqliteTable('shared_cache', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  authorId: text('author_id').notNull(),
  updatedAt: text('updated_at').notNull(),
  deleted: integer('deleted', { mode: 'boolean' }).notNull().default(false),
  dataJson: text('data_json').notNull(),
});

// Small key/value settings for sync (last pull time and so on).
export const syncMeta = sqliteTable('sync_meta', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
});

// Household-wide shared items that either partner can edit (M5): funds,
// allocations, extra top-ups, settings. Same row on both phones, keyed by a
// random id; last write wins on updated_at. Written locally with shared_at
// null (→ outbox); items from the partner arrive with shared_at = updated_at.
// data_json shape per type lives in src/db/household.ts.
export const householdItems = sqliteTable('household_items', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  authorId: text('author_id').notNull(),
  updatedAt: text('updated_at').notNull(),
  sharedAt: text('shared_at'),
  deleted: integer('deleted', { mode: 'boolean' }).notNull().default(false),
  dataJson: text('data_json').notNull(),
});
