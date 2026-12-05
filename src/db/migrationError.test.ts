import { describeMigrationError } from './migrationError';

describe('describeMigrationError (regression: iPhone showed only the failing SQL)', () => {
  it('shows the SQLite reason from `cause`, not the wrapped query', () => {
    const sqliteError = new Error('table `accounts` already exists');
    const wrapped = new Error('Failed to run the query \'CREATE TABLE `accounts` (...)\'', { cause: sqliteError });
    expect(describeMigrationError(wrapped)).toBe('table `accounts` already exists');
  });

  it('falls back to the message when there is no cause', () => {
    expect(describeMigrationError(new Error('disk I/O error'))).toBe('disk I/O error');
  });
});
