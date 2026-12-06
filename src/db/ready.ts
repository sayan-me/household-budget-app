// On iOS and Android, expo-sqlite opens synchronously: the database is ready at once.
export function useDatabaseReady(): boolean {
  return true;
}
