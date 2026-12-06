// Early builds (before drizzle-kit) created the tables with a hand-written
// `CREATE TABLE IF NOT EXISTS` script and never wrote to Drizzle's
// `__drizzle_migrations` journal. On those phones the Drizzle migrator thinks
// migration 0000 has never run, tries `CREATE TABLE accounts` again, and
// SQLite refuses with "table `accounts` already exists".
//
// The old script made the same tables and columns as migration 0000, so on
// such a database we record 0000 as already applied instead of running it.
// This runs once, before useMigrations, and does nothing on a fresh install or
// on a database the migrator already manages.

export interface SqlRunner {
  getFirstSync<T>(source: string, ...params: (string | number)[]): T | null;
  execSync(source: string): void;
  runSync(source: string, ...params: (string | number)[]): unknown;
}

export interface JournalEntry {
  when: number;
  tag: string;
}

const MIGRATIONS_TABLE = '__drizzle_migrations';

// Same definition the Drizzle migrator uses, so its own
// `CREATE TABLE IF NOT EXISTS` is a no-op afterwards.
const CREATE_MIGRATIONS_TABLE = `CREATE TABLE IF NOT EXISTS "${MIGRATIONS_TABLE}" (
  id SERIAL PRIMARY KEY,
  hash text NOT NULL,
  created_at numeric
)`;

function tableExists(db: SqlRunner, name: string): boolean {
  const row = db.getFirstSync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
    name
  );
  return row !== null;
}

/** Returns true when it marked the first migration as applied. */
export function adoptLegacySchema(db: SqlRunner, firstMigration: JournalEntry): boolean {
  if (!tableExists(db, 'accounts')) return false; // fresh install

  if (tableExists(db, MIGRATIONS_TABLE)) {
    const row = db.getFirstSync<{ count: number }>(
      `SELECT COUNT(*) AS count FROM "${MIGRATIONS_TABLE}"`
    );
    if (row && row.count > 0) return false; // already managed by Drizzle
  }

  db.execSync(CREATE_MIGRATIONS_TABLE);
  // The old script declared UNIQUE inline, so SQLite named these indexes
  // automatically. Add the names 0000 uses so later migrations can refer to them.
  db.execSync(
    'CREATE UNIQUE INDEX IF NOT EXISTS `categories_name_unique` ON `categories` (`name`)'
  );
  db.execSync(
    'CREATE UNIQUE INDEX IF NOT EXISTS `transactions_dedupe_hash_unique` ON `transactions` (`dedupe_hash`)'
  );
  // The Expo migrator stores an empty hash and compares only created_at.
  db.runSync(
    `INSERT INTO "${MIGRATIONS_TABLE}" ("hash", "created_at") VALUES (?, ?)`,
    '',
    firstMigration.when
  );
  return true;
}
