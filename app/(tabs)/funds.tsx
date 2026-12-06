import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, MoneyText, Row, Screen, WeightDots } from '../../src/components';
import { addTopUp, autoMarkPaid, dueWithin, planState, previewRaiseWeight, raiseWeight, shortfalls, type PlanState } from '../../src/db/upcoming';
import { comingUpSubtitle, raisedCard, shortfallBody, shortfallTitle, topUpCard } from '../../src/domain/plan';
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
  const [plan, setPlan] = useState<PlanState | null>(null);
  // The last fix, shown as a good card with Undo (screens.md §7 item 3).
  const [fixed, setFixed] = useState<{ title: string; body: string; undo: () => void } | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const load = () =>
        void getDeviceId().then((id) => {
          if (!alive) return;
          setMe(id);
          autoMarkPaid();
          setViews(fundViews(id));
          setPlan(planState(new Date(), id));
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
  const refresh = () => {
    if (!me) return;
    setViews(fundViews(me));
    setPlan(planState(new Date(), me));
  };
  const shorts = plan ? shortfalls(plan) : [];
  const comingUp = plan ? dueWithin(plan, 6) : [];
  const names = new Map(views.map((v) => [v.fund.id, v.fund.data.name]));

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
      {fixed ? (
        <Card variant="good">
          <Text style={styles.strong}>{fixed.title}</Text>
          <Text style={styles.body}>{fixed.body}</Text>
          <Button
            variant="link"
            label="Undo"
            onPress={() => {
              fixed.undo();
              setFixed(null);
              refresh();
            }}
          />
        </Card>
      ) : null}
      {plan
        ? shorts.map(({ cost, projection, fund }) => {
            const preview = previewRaiseWeight(plan, cost.id);
            return (
              <Card key={cost.id} variant="warn">
                <Text style={styles.strong}>{shortfallTitle(fund.name, projection.shortfallPaise)}</Text>
                <Text style={styles.body}>{shortfallBody(cost.name, cost.amountPaise, cost.dueMonth, projection.projectedPaise ?? 0)}</Text>
                {fund.weight < 3 ? (
                  <Button
                    variant="secondary"
                    label={`Raise weight to ${fund.weight + 1}`}
                    onPress={() => {
                      const undo = raiseWeight(fund.id);
                      setFixed({ ...raisedCard(fund.name, fund.weight + 1, preview.shortfallPaise, cost.dueMonth, preview.othersLessPaise), undo });
                      refresh();
                    }}
                  />
                ) : null}
                <Button
                  variant="secondary"
                  label={`Add ${formatINR(projection.shortfallPaise)} once`}
                  onPress={() => {
                    const undo = addTopUp(fund.id, projection.shortfallPaise, cost.id, new Date());
                    setFixed({ ...topUpCard(projection.shortfallPaise, cost.name), undo });
                    refresh();
                  }}
                />
                <Text style={styles.small}>We never move money between funds on our own.</Text>
              </Card>
            );
          })
        : null}

      <Text style={styles.section}>Coming up</Text>
      {comingUp.length ? (
        <Card variant="list">
          {comingUp.map(({ cost, projection }, i) => (
            <Row
              key={cost.id}
              title={cost.name}
              subtitle={comingUpSubtitle(cost.dueMonth, cost.repeat, cost.fundId ? (names.get(cost.fundId) ?? null) : null)}
              right={
                <View style={styles.right}>
                  <MoneyText paise={cost.amountPaise} style={styles.amount} />
                  {projection.projectedPaise === null ? null : projection.shortfallPaise > 0 ? (
                    <Text style={styles.warnSmall}>Short</Text>
                  ) : (
                    <Text style={styles.goodSmall}>Covered</Text>
                  )}
                </View>
              }
              onPress={() => router.push(`/upcoming/new?id=${cost.id}`)}
              divider={i < comingUp.length - 1}
            />
          ))}
        </Card>
      ) : null}
      <Button variant="secondary" label="+ Add a cost (Diwali, school fees, insurance…)" onPress={() => router.push('/upcoming/new')} />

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
  goodSmall: { ...typeTokens.caption, color: colors.good },
  strong: { ...typeTokens.bodyStrong, color: colors.ink },
  small: { ...typeTokens.small, color: colors.inkMuted },
  right: { alignItems: 'flex-end' },
});
