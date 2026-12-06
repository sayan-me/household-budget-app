import { openDatabaseSync, SQLiteDatabase } from 'expo-sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';

import * as schema from './schema';
import { categories } from './schema';
import { adoptLegacySchema } from './adoptLegacySchema';
import migrations from './migrations/migrations';

const CATEGORY_SEED = [
  'Groceries',
  'Daily spends',
  'Eating out',
  'Fuel',
  'Vehicle',
  'Health',
  'Shopping',
  'Home',
  'Utilities',
  'Subscriptions',
  'Fees',
  'Other',
];

let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb() {
  if (!dbInstance) {
    const sqlite = openDatabaseSync('moneydate.db');
    // Must run before useMigrations: see adoptLegacySchema.ts.
    adoptLegacySchema(sqlite, migrations.journal.entries[0]);
    dbInstance = drizzle(sqlite, { schema });
  }
  return dbInstance;
}

export function getRawDb(): SQLiteDatabase {
  return getDb().$client;
}

// Migrations run through useMigrations in app/_layout.tsx before the router
// Stack renders, so no screen can query a table that doesn't exist yet.
export function seedCategories() {
  const sqlite = getRawDb();
  const existing = sqlite.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM categories'
  );
  if (existing && existing.count > 0) return;

  const db = getDb();
  for (const name of CATEGORY_SEED) {
    try {
      db.insert(categories).values({ name }).run();
    } catch {
      // Ignore duplicate races during hot reload.
    }
  }
}
