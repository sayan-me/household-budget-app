import { openDatabaseSync, SQLiteDatabase } from 'expo-sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';

import * as schema from './schema';
import { migration } from './migrations/0000_initial';
import { categories } from './schema';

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
let initDone = false;

export function getDb() {
  if (!dbInstance) {
    const sqlite = openDatabaseSync('moneydate.db');
    dbInstance = drizzle(sqlite, { schema });
  }
  return dbInstance;
}

export function getRawDb(): SQLiteDatabase {
  return getDb().$client;
}

export function initDatabase() {
  if (initDone) return;
  const sqlite = getRawDb();

  sqlite.execSync(migration);
  seedCategories(sqlite);

  initDone = true;
}

function seedCategories(sqlite: SQLiteDatabase) {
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
