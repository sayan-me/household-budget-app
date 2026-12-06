import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Card, MoneyText, Row, Screen } from '../../src/components';
import { listLoans, type Loan } from '../../src/db/loans';
import { getHousehold } from '../../src/sync/household';
import { listPartnerItems } from '../../src/sync/localStore';
import { syncedLabel } from '../../src/sync/qr';
import { lastSynced, onSyncChange } from '../../src/sync/runtime';
import { loanSubtitle } from '../../src/domain/loans';
import { colors, type as typeTokens } from '../../src/theme/tokens';

export default function SettingsScreen() {
  const [loans, setLoans] = useState<Loan[]>([]);
  const [paired, setPaired] = useState(false);
  const [synced, setSynced] = useState<string | null>(null);
  const [partnerItems, setPartnerItems] = useState(0);
  useFocusEffect(
    useCallback(() => {
      setLoans(listLoans());
      const refresh = () => {
        setSynced(lastSynced());
        setPartnerItems(listPartnerItems('ours_txn').length);
      };
      refresh();
      void getHousehold().then((h) => setPaired(h !== null));
      return onSyncChange(refresh);
    }, [])
  );

  return (
    <Screen title="Settings" back="back">
      <Text style={styles.heading}>Household</Text>
      <Card variant="list">
        {paired ? (
          <>
            <Row
              title="Paired with Partner"
              subtitle={`${partnerItems} Ours ${partnerItems === 1 ? 'spend' : 'spends'} from Partner`}
              right={<Text style={styles.good}>{syncedLabel(synced, new Date())}</Text>}
            />
            <Row
              title="Show household code again"
              subtitle="for a new phone"
              onPress={() => router.push('/(onboarding)/show-code')}
              divider={false}
            />
          </>
        ) : (
          <Row
            title="Pair with Partner"
            subtitle="Pair with Partner to share Ours spending"
            onPress={() => router.push('/(onboarding)/household')}
            divider={false}
          />
        )}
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
  good: { ...typeTokens.small, color: colors.good },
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
