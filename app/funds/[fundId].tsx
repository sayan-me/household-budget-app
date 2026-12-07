import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, TextInput } from 'react-native';

import { Button, Card, MoneyText, Row, Screen } from '../../src/components';
import { FundForm } from '../../src/components/FundForm';
import { fundViews, listWithdrawals, type FundView, type Withdrawal } from '../../src/db/funds';
import { getPrivateOpening, setPrivateOpening, updateFund } from '../../src/db/household';
import { nextSplitMonth } from '../../src/db/savings';
import { addTopUp } from '../../src/db/upcoming';
import { formatINR } from '../../src/domain/money';
import { groupTyped, parseTypedAmount } from '../../src/domain/savings';
import { formatShortDate } from '../../src/domain/review';
import { monthName } from '../../src/domain/months';
import { fundDisplayName } from '../../src/domain/funds';
import { getDeviceId } from '../../src/sync/household';
import { colors, radius, size, space, type as typeTokens } from '../../src/theme/tokens';

// Fund detail (navigation.md: "history of allocations + withdrawals – light,
// list only") with edit name / weight / target.
export default function FundDetailScreen() {
  const { fundId } = useLocalSearchParams<{ fundId: string }>();
  const [view, setView] = useState<FundView | null>(null);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [editing, setEditing] = useState(false);
  const [me, setMe] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [addPaise, setAddPaise] = useState<number | null>(null);
  const [added, setAdded] = useState<{ amountPaise: number; undo: () => void } | null>(null);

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
  // Top-ups are shared items, so only shared funds take them; a guilt-free
  // fund's balance stays private (change it with Edit fund).
  const canAddMoney = d.kind === 'normal';

  function saveAdd() {
    if (!view || !addPaise) return;
    const undo = addTopUp(view.fund.id, addPaise, null, new Date());
    setAdded({ amountPaise: addPaise, undo });
    setAdding(false);
    setAddPaise(null);
    load();
  }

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

      {added ? (
        <Card variant="good">
          <Text style={styles.strong}>{formatINR(added.amountPaise)} added to {d.name}</Text>
          <Button
            variant="link"
            label="Undo"
            onPress={() => {
              added.undo();
              setAdded(null);
              load();
            }}
          />
        </Card>
      ) : null}

      {canAddMoney && adding ? (
        <Card>
          <Text style={styles.label}>Amount to add</Text>
          <TextInput
            value={groupTyped(addPaise)}
            onChangeText={(t) => setAddPaise(parseTypedAmount(t))}
            keyboardType="number-pad"
            placeholder="₹"
            placeholderTextColor={colors.inkMuted}
            accessibilityLabel="Amount to add in rupees"
            style={styles.input}
            autoFocus
          />
          <Text style={styles.caption}>
            Goes straight into {d.name}, not split by weight. It comes out of {monthName(nextSplitMonth(new Date()))}&apos;s savings before the rest is split.
          </Text>
          <Button label={addPaise ? `Add ${formatINR(addPaise)}` : 'Add money'} disabled={!addPaise} onPress={saveAdd} />
          <Button variant="link" label="Cancel" onPress={() => setAdding(false)} />
        </Card>
      ) : null}
      {canAddMoney && !adding ? <Button variant="secondary" label="Add money" onPress={() => setAdding(true)} /> : null}

      {view.topUps.length ? (
        <>
          <Text style={styles.section}>Added directly</Text>
          <Card variant="list">
            {view.topUps.map((t, i) => (
              <Row
                key={t.id}
                title={`${monthName(t.month)} ${t.month.slice(0, 4)}`}
                subtitle={t.fromShortfall ? 'Shortfall top-up' : 'Added directly'}
                right={<MoneyText paise={t.amountPaise} sign="always" style={styles.body} />}
                divider={i < view.topUps.length - 1}
              />
            ))}
          </Card>
        </>
      ) : null}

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
  strong: { ...typeTokens.bodyStrong, color: colors.goodInk },
  label: { ...typeTokens.small, color: colors.inkMuted },
  caption: { ...typeTokens.small, color: colors.inkMuted },
  input: {
    ...typeTokens.amount,
    color: colors.ink,
    minHeight: size.input,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    paddingHorizontal: space.m,
    marginVertical: space.s,
  },
});
