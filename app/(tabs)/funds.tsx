import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, MoneyText, Row, Screen, WeightDots } from '../../src/components';
import { fundViews, type FundView } from '../../src/db/funds';
import { listLoans, type Loan } from '../../src/db/loans';
import { monthsLeft } from '../../src/domain/loans';
import { formatINR } from '../../src/domain/money';
import { fundDisplayName } from '../../src/domain/funds';
import { getDeviceId } from '../../src/sync/household';
import { onSyncChange } from '../../src/sync/runtime';
import { colors, space, type as typeTokens } from '../../src/theme/tokens';

export default function FundsScreen() {
  const [views, setViews] = useState<FundView[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [me, setMe] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const load = () =>
        void getDeviceId().then((id) => {
          if (!alive) return;
          setMe(id);
          setViews(fundViews(id));
          setLoans(listLoans());
        });
      load();
      const off = onSyncChange(load);
      return () => {
        alive = false;
        off();
      };
    }, [])
  );

  const total = views.reduce((t, v) => t + (v.balancePaise ?? 0), 0);

  if (views.length === 0) {
    return (
      <Screen title="Funds" bottomInset={false}>
        <Card>
          <Text style={styles.body}>
            Funds are where your savings go: Vacation, Doctor, Vehicle… Import them from your sheet or add one.
          </Text>
          <Button label="Import from sheet" onPress={() => router.push('/funds/import')} />
          <Button variant="secondary" label="Add a fund" onPress={() => router.push('/funds/new')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen title="Funds" bottomInset={false} right={<Text style={styles.saved}>{formatINR(total)} saved</Text>}>
      <Text style={styles.section}>All funds</Text>
      <Card variant="list">
        {views.map((v, i) => (
          <Row
            key={v.fund.id}
            left={<WeightDots weight={v.fund.data.weight} />}
            title={fundDisplayName(v.fund.data, me)}
            subtitle={caption(v)}
            right={
              v.balancePaise === null ? (
                <Text style={styles.muted}>Private</Text>
              ) : (
                <View style={styles.right}>
                  <MoneyText paise={v.balancePaise} style={v.overdrawn ? styles.warnAmount : styles.amount} />
                  {v.overdrawn ? <Text style={styles.warnSmall}>Overdrawn</Text> : null}
                </View>
              )
            }
            onPress={() => router.push(`/funds/${v.fund.id}`)}
            divider={i < views.length - 1}
          />
        ))}
      </Card>
      <Button variant="secondary" label="+ Add a fund" onPress={() => router.push('/funds/new')} />
      {loans.map((loan) => (
        <Row
          key={loan.id}
          title={`Loans: ${loan.name} ${formatINR(loan.emiAmountPaise)}/month${loan.endDate ? ` · ${monthsLeft(loan.endDate, new Date())} months left` : ''}`}
          onPress={() => router.push('/settings')}
          divider={false}
        />
      ))}
    </Screen>
  );
}

function caption(v: FundView): string | undefined {
  const d = v.fund.data;
  if (d.kind === 'guilt_free') return v.balancePaise === null ? 'Only Partner sees what this is spent on' : 'Spends stay private';
  const parts: string[] = [];
  if (d.monthlyTargetPaise) parts.push(`Target ${formatINR(d.monthlyTargetPaise)}/month`);
  if (v.lastWithdrawal) parts.push(`${v.lastWithdrawal.payee} −${formatINR(v.lastWithdrawal.amountPaise).replace('−', '')}`);
  return parts.join(' · ') || undefined;
}

const styles = StyleSheet.create({
  saved: { ...typeTokens.bodyStrong, color: colors.ink },
  section: { ...typeTokens.overline, color: colors.inkMuted, marginTop: space.s },
  body: { ...typeTokens.body, color: colors.ink },
  muted: { ...typeTokens.body, color: colors.inkMuted },
  amount: { ...typeTokens.bodyStrong, color: colors.ink },
  warnAmount: { ...typeTokens.bodyStrong, color: colors.warn },
  warnSmall: { ...typeTokens.caption, color: colors.warn },
  right: { alignItems: 'flex-end' },
});
