import { useCallback, useEffect, useMemo, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Banner, Button, Card, MoneyText, Screen, WeightDots } from '../src/components';
import { AllocationExistsError, addAllocation, deleteItem, type Fund } from '../src/db/household';
import { householdMonths, savingsState, type SavingsState } from '../src/db/savings';
import { topUpsFor } from '../src/db/upcoming';
import { formatINR } from '../src/domain/money';
import { fundDisplayName } from '../src/domain/funds';
import { defaultMonth, monthName } from '../src/domain/months';
import { groupTyped, looksTooHigh, parseTypedAmount, savingsStatus, splitSavings } from '../src/domain/savings';
import { getDeviceId } from '../src/sync/household';
import { onSyncChange, syncNow, takeAllocationConflict } from '../src/sync/runtime';
import { colors, radius, space, type as typeTokens } from '../src/theme/tokens';

export default function SavingsScreen() {
  const params = useLocalSearchParams<{ month?: string }>();
  const month = params.month ?? defaultMonth(householdMonths(), new Date());
  const [state, setState] = useState<SavingsState | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const [open, setOpen] = useState(false);
  const [conflict, setConflict] = useState<string | null>(null);
  const [deviceId, setDeviceId] = useState('me');

  const reload = useCallback(() => {
    const s = savingsState(month);
    setState(s);
    if (s.allocation && takeAllocationConflict(month)) {
      setConflict(`Partner already added ${formatINR(s.allocation.data.amountPaise)} for ${monthName(month)}.`);
    }
    if (!touched) setAmount(s.suggestion.amountPaise);
  }, [month, touched]);

  useFocusEffect(
    useCallback(() => {
      reload();
      void syncNow(); // pull first: the partner may have split this month already
      return onSyncChange(reload);
    }, [reload])
  );
  useEffect(() => {
    void getDeviceId().then(setDeviceId);
  }, []);

  // Extra top-ups added last month come off the top (screens.md §7 fix 2).
  const topUps = useMemo(() => topUpsFor(month), [month, state]);
  const topUpTotal = topUps.reduce((t, x) => t + x.amountPaise, 0);
  const shares = useMemo(
    () =>
      state && amount && amount - topUpTotal > 0
        ? splitSavings(
            amount - topUpTotal,
            state.funds.map((f) => ({ id: f.id, weight: f.data.weight, monthlyTargetPaise: f.data.monthlyTargetPaise }))
          )
        : [],
    [state, amount, topUpTotal]
  );

  if (!state) return null;
  const title = `Split ${monthName(month)}'s savings`;

  if (state.allocation) {
    const a = state.allocation.data;
    return (
      <Screen title={title} back="back">
        {conflict ? <Banner tone="ours" body={conflict} /> : null}
        <Card variant="good">
          <Text style={styles.strong}>
            {formatINR(a.amountPaise)} added to {a.shares.length} funds
          </Text>
          <Text style={styles.muted}>Partner will see the new balances next time they open the app.</Text>
        </Card>
        <Button label="Next: talk it through" onPress={() => router.replace('/agenda')} />
        <Button variant="secondary" label="See fund balances" onPress={() => router.replace('/(tabs)/funds')} />
        <Button
          variant="link"
          label="Undo"
          onPress={() => {
            deleteItem(state.allocation!.id);
            setConflict(null);
            reload();
          }}
        />
      </Screen>
    );
  }

  if (state.funds.length === 0) {
    return (
      <Screen title={title} back="back">
        <Card>
          <Text style={styles.strong}>Create a fund first</Text>
          <Button label="Go to Funds" onPress={() => router.replace('/(tabs)/funds')} />
        </Card>
      </Screen>
    );
  }

  const total = amount ?? 0;
  const status = savingsStatus(state.suggestion, amount);

  function confirm() {
    if (total <= 0 || !state) return;
    try {
      const weights = new Map(state.funds.map((f) => [f.id, f.data.weight]));
      addAllocation({
        month,
        amountPaise: total,
        shares: shares.map((s) => ({ fundId: s.fundId, sharePaise: s.sharePaise, weight: weights.get(s.fundId) })),
        totalWeight: state.funds.reduce((t, f) => t + f.data.weight, 0),
        createdBy: deviceId,
      });
    } catch (error) {
      if (!(error instanceof AllocationExistsError)) throw error;
      setConflict(`Partner already added ${formatINR(error.existing.data.amountPaise)} for ${monthName(month)}.`);
    }
    reload();
  }

  return (
    <Screen
      title={title}
      back="back"
      footer={
        <View style={styles.footer}>
          <Button label={`Add ${formatINR(Math.max(total, 0))} to funds`} onPress={confirm} disabled={total <= 0} />
          <Text style={[styles.muted, styles.center]}>Both of you see this. You can undo until the next Money Date.</Text>
        </View>
      }
    >
      <Card>
        <Text style={styles.label}>How much did we save this month?</Text>
        <View style={styles.inputRow}>
          <Text style={styles.amount}>₹</Text>
          <TextInput
            value={groupTyped(amount)}
            onChangeText={(t) => {
              setTouched(true);
              setAmount(parseTypedAmount(t));
            }}
            keyboardType="number-pad"
            style={[styles.amount, styles.input]}
            accessibilityLabel="Amount saved this month in rupees"
          />
        </View>
        {status.map((line) => (
          <View key={line.text}>
            <Text style={[styles.small, line.tone === 'good' && styles.good, line.tone === 'mine' && styles.mine]}>{line.text}</Text>
            {line.useSuggested ? (
              <Button
                variant="link"
                label={line.useSuggested}
                onPress={() => {
                  setTouched(false);
                  setAmount(state.suggestion.amountPaise);
                }}
              />
            ) : null}
          </View>
        ))}
        {looksTooHigh(amount, state.suggestion) ? (
          <Text style={[styles.small, styles.mine]}>That&apos;s a lot more than we found in your statements. Double-check?</Text>
        ) : null}
        {state.suggestion.state === 'suggested' || state.suggestion.state === 'partner_missing' ? (
          <Pressable
            onPress={() => setOpen(!open)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            style={styles.disclosure}
          >
            <Text style={styles.link}>How we got this number</Text>
          </Pressable>
        ) : null}
        {open ? <Breakdown state={state} /> : null}
      </Card>
      {total <= 0 && amount !== null ? <Banner tone="neutral" body="Nothing to add to funds this month." /> : null}
      {topUps.map((t) => (
        <Banner
          key={`${t.fundId}-${t.amountPaise}`}
          tone="neutral"
          body={`Includes the ${formatINR(t.amountPaise)} extra top-up for ${state.funds.find((f) => f.id === t.fundId)?.data.name ?? 'a fund'}, already in its balance. The rest is split below.`}
        />
      ))}

      <View>
        <Text style={styles.section}>Split by weight</Text>
        <Text style={styles.muted}>● = weight 1 to 3</Text>
      </View>
      <Card variant="list">
        {state.funds.map((fund) => {
          const share = shares.find((s) => s.fundId === fund.id);
          return (
            <ShareRow key={fund.id} fund={fund} sharePaise={share?.sharePaise ?? 0} capped={share?.capped ?? false} me={deviceId} />
          );
        })}
        <View style={[styles.shareRow, styles.totalRow]}>
          <Text style={[styles.strong, styles.flex]}>Total</Text>
          <MoneyText paise={shares.reduce((t, s) => t + s.sharePaise, 0) + (shares.length ? topUpTotal : 0)} style={styles.strong} />
        </View>
      </Card>
    </Screen>
  );
}

function ShareRow({ fund, sharePaise, capped, me }: { fund: Fund; sharePaise: number; capped: boolean; me: string }) {
  const caption =
    fund.data.kind === 'guilt_free'
      ? 'Spends stay private'
      : capped && fund.data.monthlyTargetPaise
        ? `Hit its ${formatINR(fund.data.monthlyTargetPaise)} monthly target, extra shared out`
        : null;
  return (
    <View style={styles.shareRow}>
      <WeightDots weight={fund.data.weight} />
      <View style={styles.flex}>
        <Text style={styles.body}>{fundDisplayName(fund.data, me)}</Text>
        {caption ? <Text style={styles.small}>{caption}</Text> : null}
      </View>
      <MoneyText paise={sharePaise} style={styles.body} />
    </View>
  );
}

function Breakdown({ state }: { state: SavingsState }) {
  const b = state.breakdown;
  const line = (label: string, paise: number | null, strong = false) => (
    <View style={styles.breakRow} key={label}>
      <Text style={[strong ? styles.strong : styles.body, styles.flex]}>{label}</Text>
      {paise === null ? <Text style={styles.muted}>Not found</Text> : <MoneyText paise={paise} style={strong ? styles.strong : styles.body} />}
    </View>
  );
  return (
    <View style={styles.breakdown}>
      <Text style={styles.overline}>You · worked out on your phone</Text>
      {line('Income', b.incomePaise)}
      {line('Mine spending', -b.minePaise)}
      {line('Ours spending you paid', -b.oursPaidPaise)}
      {b.emis.map((e) => line(e.name, -e.paise))}
      {line('Your contribution', state.mine, true)}
      {state.partner !== undefined ? (
        <>
          <Text style={[styles.overline, styles.gap]}>Partner · shared as a total only</Text>
          {line("Partner's contribution", state.partner, true)}
          {state.partner !== null && state.partner < 0 ? (
            <Text style={styles.small}>Partner spent {formatINR(-state.partner)} more than they earned this month.</Text>
          ) : null}
        </>
      ) : null}
      <Text style={[styles.small, styles.gap]}>
        Transfers between accounts, card bill payments, refunds and loan disbursements are left out.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { ...typeTokens.small, color: colors.inkMuted },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: radius.control,
    paddingHorizontal: space.m,
    gap: space.xs,
  },
  amount: { ...typeTokens.amountLg, color: colors.ink },
  input: { flex: 1, minWidth: 0, borderWidth: 0, paddingVertical: space.s },
  small: { ...typeTokens.small, color: colors.inkMuted },
  good: { color: colors.good },
  mine: { color: colors.mine },
  link: { ...typeTokens.bodyStrong, color: colors.ours },
  disclosure: { minHeight: 44, justifyContent: 'center' },
  breakdown: { backgroundColor: colors.surfaceSunken, borderRadius: radius.small, padding: space.m, gap: space.xs },
  breakRow: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  overline: { ...typeTokens.overline, color: colors.inkMuted },
  gap: { marginTop: space.s },
  section: { ...typeTokens.bodyStrong, color: colors.ink },
  muted: { ...typeTokens.small, color: colors.inkMuted },
  body: { ...typeTokens.body, color: colors.ink },
  strong: { ...typeTokens.bodyStrong, color: colors.ink },
  shareRow: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 52, paddingVertical: space.s },
  totalRow: { borderTopWidth: 1, borderTopColor: colors.divider },
  flex: { flex: 1 },
  footer: { gap: space.s },
  center: { textAlign: 'center' },
});
