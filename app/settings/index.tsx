import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Card, MoneyText, Row, Screen } from '../../src/components';
import { listLoans, type Loan } from '../../src/db/loans';
import { loanSubtitle } from '../../src/domain/loans';
import { colors, type as typeTokens } from '../../src/theme/tokens';

export default function SettingsScreen() {
  const [loans, setLoans] = useState<Loan[]>([]);
  useFocusEffect(
    useCallback(() => {
      setLoans(listLoans());
    }, [])
  );

  return (
    <Screen title="Settings" back="back">
      <Text style={styles.heading}>Household</Text>
      <Card variant="list">
        <Row title="Paired with Partner" subtitle="Setup comes in M4" divider={false} />
      </Card>

      <Text style={styles.heading}>My accounts and cards</Text>
      <Card variant="list">
        <Row
          title="Accounts and cards"
          subtitle="Banks, cards and EMI account flags"
          onPress={() => router.push('/settings/accounts')}
          divider={false}
        />
      </Card>

      <Text style={styles.heading}>Loans</Text>
      <Card variant="list">
        {loans.map((loan) => (
          <Row
            key={loan.id}
            title={loan.name}
            subtitle={loanSubtitle(loan, new Date())}
            right={<MoneyText paise={loan.emiAmountPaise} style={styles.amount} />}
          />
        ))}
        <Row title="+ Add loan" onPress={() => router.push('/settings/loans/new')} divider={false} />
      </Card>

      <Text style={styles.heading}>Money Date</Text>
      <Card variant="list">
        <Row title="Import statements" onPress={() => router.push('/import')} divider={false} />
      </Card>

      <Text style={styles.heading}>My data</Text>
      <Card variant="list">
        <Row
          title="Saved statement passwords"
          subtitle="Kept in this phone's keychain"
          onPress={() => router.push('/settings/passwords')}
        />
        <Row
          title="Back up my private data"
          subtitle="Saves an encrypted file. Mine rows exist only on this phone."
          onPress={() => router.push('/settings/backup')}
          divider={false}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  amount: { ...typeTokens.bodyStrong, color: colors.ink },
  heading: {
    ...typeTokens.caption,
    color: colors.inkMuted,
    fontFamily: typeTokens.bodyStrong.fontFamily,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 8,
  },
});
