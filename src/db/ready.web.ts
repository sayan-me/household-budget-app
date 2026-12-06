// Web build only (browser testing). expo-sqlite's web worker loads
// asynchronously and openDatabaseSync throws until it has, so wait for one
// openDatabaseAsync before anything calls getDb().
import { useEffect, useState } from 'react';
import { openDatabaseAsync } from 'expo-sqlite';

import { DB_NAME } from './name';

let ready: Promise<unknown> | null = null;

export function useDatabaseReady(): boolean {
  const [done, setDone] = useState(false);
  useEffect(() => {
    ready ??= openDatabaseAsync(DB_NAME);
    let live = true;
    ready.then(() => live && setDone(true));
    return () => {
      live = false;
    };
  }, []);
  return done;
}
