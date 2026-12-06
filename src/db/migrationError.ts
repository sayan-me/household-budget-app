// Drizzle wraps the SQLite error when a migration fails: its own message is
// only the failing SQL ("Failed to run the query 'CREATE TABLE ...'"), and the
// real reason ("table `accounts` already exists") is in `cause`. The database
// error screen shows this so a tester can tell us what actually went wrong.
export function describeMigrationError(error: Error): string {
  const { cause } = error as Error & { cause?: unknown };
  return cause instanceof Error ? cause.message : error.message;
}
