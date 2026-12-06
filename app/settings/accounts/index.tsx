import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';

import { Button, Card, Row, Screen, Switch } from '../../../src/components';
import { getDb } from '../../../src/db';
import { accounts } from '../../../src/db/schema';
import { eq } from 'drizzle-orm';

type Account = typeof accounts.$inferSelect;

export default function AccountsScreen() {
  const [rows, setRows] = useState<Account[]>([]);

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
    refresh();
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
      <Button variant="secondary" label="+ Add account or card" onPress={() => router.push('/settings/accounts/new')} />
    </Screen>
  );
}
