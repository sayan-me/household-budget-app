// Web build only (browser testing). expo-sqlite's web worker loads
// asynchronously and openDatabaseSync throws until it has, so wait for one
// openDatabaseAsync before anything calls getDb().
import { useEffect, useState } from 'react';
import { openDatabaseAsync } from 'expo-sqlite';

import type { DatabaseReady } from './ready';
import { DB_NAME } from './name';

let ready: Promise<unknown> | null = null;

export function useDatabaseReady(): DatabaseReady {
  const [state, setState] = useState<DatabaseReady>({ ready: false, error: null });
  useEffect(() => {
    ready ??= openDatabaseAsync(DB_NAME);
    let live = true;
    // A failed open used to leave the app blank forever (Graphify review on PR 4).
    ready.then(
      () => live && setState({ ready: true, error: null }),
      (e: unknown) => {
        ready = null; // let a reload try again
        if (live) setState({ ready: false, error: e instanceof Error ? e.message : String(e) });
      }
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}
