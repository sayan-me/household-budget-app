import { useCallback, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { Button, Card, Row, Screen } from '../../src/components';
import { getDb } from '../../src/db';
import { accounts } from '../../src/db/schema';
import {
  clearAllStatementPasswords,
  clearStatementPassword,
  getSavedStatementPassword,
} from '../../src/import/passwords';
import { colors, type as typeTokens } from '../../src/theme/tokens';

export default function PasswordsScreen() {
  const [bankIds, setBankIds] = useState<string[]>([]);

  const refresh = useCallback(async () => {
    const banks = getDb().select().from(accounts).all();
    const withPasswords: string[] = [];
    for (const bankId of [...new Set(banks.map((a) => a.bankId))]) {
      if (await getSavedStatementPassword(bankId)) {
        withPasswords.push(bankId);
      }
    }
    setBankIds(withPasswords);
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  return (
    <Screen title="Saved statement passwords" back="back">
      <Text style={styles.subtitle}>
        {bankIds.length === 0
          ? "No saved passwords. They're kept in this phone's secure keychain, never anywhere else."
          : `${bankIds.length} ${bankIds.length === 1 ? 'bank' : 'banks'} · kept in this phone's keychain`}
      </Text>

      {bankIds.length > 0 ? (
        <Card variant="list">
          {bankIds.map((bankId, index) => (
            <Row
              key={bankId}
              title={bankId.toUpperCase()}
              divider={index < bankIds.length - 1}
              right={
                <Button
                  variant="dangerLink"
                  label="Clear"
                  onPress={async () => {
                    await clearStatementPassword(bankId);
                    await refresh();
                  }}
                />
              }
            />
          ))}
        </Card>
      ) : null}

      {bankIds.length > 0 ? (
        <Button
          variant="dangerLink"
          label="Clear all"
          onPress={async () => {
            await clearAllStatementPasswords(bankIds);
            await refresh();
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  subtitle: { ...typeTokens.small, color: colors.inkMuted },
});
