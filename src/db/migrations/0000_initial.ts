// Initial SQLite schema for Money Date v1.
// Run via expo-sqlite execSync during app bootstrap.

export const migration = `
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner TEXT NOT NULL,
  name TEXT NOT NULL,
  bank_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('bank','card')),
  is_emi_account INTEGER NOT NULL DEFAULT 0,
  column_mapping_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS loans (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  lender TEXT,
  emi_amount_paise INTEGER NOT NULL,
  scope TEXT NOT NULL CHECK(scope IN ('mine','ours')),
  end_date TEXT
);

CREATE TABLE IF NOT EXISTS merchant_rules (
  merchant_key TEXT PRIMARY KEY,
  scope TEXT NOT NULL CHECK(scope IN ('mine','ours','ignore')),
  category_id INTEGER REFERENCES categories(id),
  fund_id INTEGER
);

CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id),
  date TEXT NOT NULL,
  amount_paise INTEGER NOT NULL,
  direction TEXT NOT NULL CHECK(direction IN ('debit','credit')),
  description TEXT NOT NULL,
  merchant_key TEXT,
  kind TEXT NOT NULL CHECK(kind IN ('spend','income','transfer','refund','card_emi','loan_emi','loan_disbursement','cash')),
  scope TEXT CHECK(scope IN ('mine','ours','ignore')),
  category_id INTEGER REFERENCES categories(id),
  fund_id INTEGER,
  loan_id INTEGER REFERENCES loans(id),
  linked_txn_id INTEGER,
  dedupe_hash TEXT NOT NULL UNIQUE,
  reviewed_at TEXT
);
`;
