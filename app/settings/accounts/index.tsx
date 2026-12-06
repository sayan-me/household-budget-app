import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';

import { Banner, Button, Card, Row, Screen, Switch } from '../../../src/components';
import { getDb } from '../../../src/db';
import { accounts } from '../../../src/db/schema';
import { reclassifyUnreviewed } from '../../../src/import/persist';
import { eq } from 'drizzle-orm';

type Account = typeof accounts.$inferSelect;

export default function AccountsScreen() {
  const [rows, setRows] = useState<Account[]>([]);
  // After the EMI switch changes, offer to re-sort rows already imported
  // (screens.md §9 "Done when"). Future imports use the new setting anyway.
  const [resort, setResort] = useState<{ account: Account } | { done: number } | null>(null);

  const refresh = useCallback(() => {
    setRows(getDb().select().from(accounts).all());
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  function toggleEmi(account: Account, value: boolean) {
    getDb().update(accounts).set({ isEmiAccount: value }).where(eq(accounts.id, account.id)).run();
    setResort({ account });
    refresh();
  }

  function resortRows(account: Account) {
    setResort({ done: reclassifyUnreviewed(account.id) });
  }

  return (
    <Screen title="My accounts and cards" back="back">
      <Card variant="list">
        {rows.map((account, index) => (
          <Row
            key={account.id}
            title={account.name}
            subtitle={`${account.type === 'card' ? 'Credit card' : 'Bank'} · ${account.bankId.toUpperCase()}${account.isEmiAccount ? ' · every debit is a loan EMI' : ''}`}
            divider={index < rows.length - 1}
            right={
              <Switch
                label="EMI account"
                value={account.isEmiAccount}
                onChange={(value) => toggleEmi(account, value)}
              />
            }
          />
        ))}
      </Card>
      {resort && 'account' in resort ? (
        <Card>
          <Banner tone="neutral" body="Re-sort this month's rows? Only rows you haven't reviewed yet change." />
          <Button label="Re-sort rows" onPress={() => resortRows(resort.account)} />
          <Button variant="link" label="Not now" onPress={() => setResort(null)} />
        </Card>
      ) : null}
      {resort && 'done' in resort ? (
        <Banner
          tone="good"
          body={`✓ Re-sorted. ${resort.done} ${resort.done === 1 ? 'row' : 'rows'} changed.`}
        />
      ) : null}
      <Button variant="secondary" label="+ Add account or card" onPress={() => router.push('/settings/accounts/new')} />
    </Screen>
  );
}
