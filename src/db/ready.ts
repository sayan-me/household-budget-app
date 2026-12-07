export interface DatabaseReady {
  ready: boolean;
  /** Why the database couldn't be opened (web only). */
  error: string | null;
}

// On iOS and Android, expo-sqlite opens synchronously: the database is ready at once.
export function useDatabaseReady(): DatabaseReady {
  return { ready: true, error: null };
}
