import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Button, Card, MoneyText, Row, Screen } from '../../src/components';
import { FundForm } from '../../src/components/FundForm';
import { fundViews, listWithdrawals, type FundView, type Withdrawal } from '../../src/db/funds';
import { getPrivateOpening, setPrivateOpening, updateFund } from '../../src/db/household';
import { formatShortDate } from '../../src/domain/review';
import { monthName } from '../../src/domain/months';
import { fundDisplayName } from '../../src/domain/funds';
import { getDeviceId } from '../../src/sync/household';
import { colors, space, type as typeTokens } from '../../src/theme/tokens';

// Fund detail (navigation.md: "history of allocations + withdrawals – light,
// list only") with edit name / weight / target.
export default function FundDetailScreen() {
  const { fundId } = useLocalSearchParams<{ fundId: string }>();
  const [view, setView] = useState<FundView | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [editing, setEditing] = useState(false);
  const [me, setMe] = useState<string | null>(null);

  const load = useCallback(() => {
    void getDeviceId().then((id) => {
      setMe(id);
      const v = fundViews(id).find((f) => f.fund.id === fundId) ?? null;
      setView(v);
      setWithdrawals(v && v.balancePaise !== null ? listWithdrawals().filter((w) => w.fundId === fundId) : []);
    });
  }, [fundId]);
  useFocusEffect(load);

  if (!view) return <Screen title="Fund" back="back">{null}</Screen>;
  const d = view.fund.data;
  const isPrivate = view.balancePaise === null;
  const isMyGuiltFree = d.kind === 'guilt_free' && !isPrivate;

  if (editing) {
    return (
      <Screen title={`Edit ${d.name}`} back="back">
        <FundForm
          initial={{ ...d, openingPaise: isMyGuiltFree ? getPrivateOpening(view.fund.id) : d.openingPaise }}
          saveLabel="Save changes"
          allowKind={false}
          onSave={(v) => {
            if (isMyGuiltFree) {
              setPrivateOpening(view.fund.id, v.openingPaise);
              updateFund(view.fund.id, { name: v.name, weight: v.weight, monthlyTargetPaise: v.monthlyTargetPaise });
            } else {
              updateFund(view.fund.id, { name: v.name, weight: v.weight, monthlyTargetPaise: v.monthlyTargetPaise, openingPaise: v.openingPaise });
            }
            setEditing(false);
            load();
          }}
        />
      </Screen>
    );
  }

  return (
    <Screen title={fundDisplayName(d, me)} back="back">
      <Card>
        <Text style={styles.overline}>Balance</Text>
        {isPrivate ? (
          <Text style={styles.amount}>Private</Text>
        ) : (
          <MoneyText paise={view.balancePaise!} style={view.overdrawn ? styles.warnAmount : styles.amount} />
        )}
        {view.overdrawn ? <Text style={styles.warn}>Overdrawn</Text> : null}
      </Card>

      <Text style={styles.section}>Added from savings</Text>
      <Card variant="list">
        {view.allocations.length === 0 ? <Row title="Nothing yet" divider={false} /> : null}
        {view.allocations.map((a, i) => (
          <Row
            key={a.month}
            title={`${monthName(a.month)} ${a.month.slice(0, 4)}`}
            right={<MoneyText paise={a.sharePaise} sign="always" style={styles.body} />}
            divider={i < view.allocations.length - 1}
          />
        ))}
      </Card>

      {!isPrivate ? (
        <>
          <Text style={styles.section}>Paid from this fund</Text>
          <Card variant="list">
            {withdrawals.length === 0 ? <Row title="Nothing yet" divider={false} /> : null}
            {withdrawals.map((w, i) => (
              <Row
                key={`${w.date}-${i}`}
                title={w.payee}
                subtitle={`${formatShortDate(w.date)}${w.byPartner ? ' · Partner' : ''}`}
                right={<MoneyText paise={-w.amountPaise} sign="always" style={styles.body} />}
                divider={i < withdrawals.length - 1}
              />
            ))}
          </Card>
        </>
      ) : null}

      {!isPrivate ? <Button variant="secondary" label="Edit fund" onPress={() => setEditing(true)} /> : null}
      {!isPrivate ? (
        <Button
          variant="dangerLink"
          label="Archive fund"
          onPress={() => {
            updateFund(view.fund.id, { archived: true });
            router.back();
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  overline: { ...typeTokens.overline, color: colors.inkMuted },
  amount: { ...typeTokens.amountLg, color: colors.ink },
  warnAmount: { ...typeTokens.amountLg, color: colors.warn },
  warn: { ...typeTokens.small, color: colors.warn },
  section: { ...typeTokens.overline, color: colors.inkMuted, marginTop: space.s },
  body: { ...typeTokens.body, color: colors.ink },
});
