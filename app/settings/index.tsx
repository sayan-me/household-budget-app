import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Card, Chip, MoneyText, Row, Screen, Switch } from '../../src/components';
import { getSettings, setSettings } from '../../src/db/household';
import { householdMonths } from '../../src/db/savings';
import { oursView } from '../../src/db/spending';
import { defaultMonth } from '../../src/domain/months';
import { reminderLabel, type Reminder } from '../../src/domain/reminder';
import { myRatio, settleSettingsLine } from '../../src/domain/spending';
import { getDeviceId } from '../../src/sync/household';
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
  const [me, setMe] = useState<string | null>(null);
  const [ratio, setRatio] = useState<number | null>(null);
  const [settleLine, setSettleLine] = useState<string | null>(null);
  const [reminder, setReminder] = useState<Reminder | null>(null);
  const month = defaultMonth(householdMonths(), new Date());
  useFocusEffect(
    useCallback(() => {
      setLoans(listLoans());
      const refresh = () => {
        setSynced(lastSynced());
        setPartnerItems(listPartnerItems('ours_txn').length);
      };
      refresh();
      void getHousehold().then((h) => setPaired(h !== null));
      void getDeviceId().then(setMe);
      return onSyncChange(refresh);
    }, [])
  );

  useFocusEffect(
    useCallback(() => {
      if (!me) return;
      const refresh = () => {
        setRatio(myRatio(getSettings(), me));
        setReminder(getSettings().reminder ?? null);
        setSettleLine(settleSettingsLine(oursView(month, me).settle, month));
      };
      refresh();
      return onSyncChange(refresh);
    }, [me, month])
  );

  function chooseRatio(r: number | null) {
    if (!me) return;
    setSettings({ splitRatio: r, ratioOwner: r === null ? null : me });
    setRatio(r);
    setSettleLine(settleSettingsLine(oursView(month, me).settle, month));
  }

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

      <Text style={styles.heading}>Who pays what</Text>
      <Card variant="list">
        <Row
          title="Agreed split"
          subtitle={ratio === null ? 'Off: we only show who paid what' : undefined}
          right={<Switch label="Agreed split" value={ratio !== null} onChange={(on) => chooseRatio(on ? 0.5 : null)} />}
          divider={false}
        />
        {ratio !== null ? (
          <View style={styles.chips}>
            {[0.5, 0.6, 0.7].map((r) => (
              <Chip
                key={r}
                label={`You ${Math.round(r * 100)} / ${100 - Math.round(r * 100)}`}
                selected={Math.abs(ratio - r) < 0.001}
                onPress={() => chooseRatio(r)}
              />
            ))}
          </View>
        ) : null}
        {ratio !== null && settleLine ? <Text style={styles.settle}>{settleLine}</Text> : null}
      </Card>

      <Text style={styles.heading}>Money Date</Text>
      <Card variant="list">
        <Row
          title="Money Date reminder"
          subtitle={reminder ? reminderLabel(reminder) : 'Off'}
          onPress={() => router.push('/settings/reminder')}
        />
        <Row title="Import statements" onPress={() => router.push('/import')} divider={false} />
      </Card>

      <Text style={styles.heading}>My data</Text>
      <Card variant="list">
        <Row
          title="Saved statement passwords"
          subtitle="Kept in this phone's keychain"
          onPress={() => router.push('/settings/passwords')}
        />
        <Row title="Import funds from my sheet (CSV)" onPress={() => router.push('/funds/import')} />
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
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 },
  settle: { ...typeTokens.bodyStrong, color: colors.ink, paddingBottom: 12 },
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
