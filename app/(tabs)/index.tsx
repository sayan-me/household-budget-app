// Home (screens.md §2): where this month's Money Date stands and the next step.
import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Check, Settings as SettingsIcon, Users } from 'lucide-react-native';

import { Banner, Button, Card, MoneyText, Screen, SplitBar, StepList } from '../../src/components';
import { getSettings } from '../../src/db/household';
import { homeState, type HomeState } from '../../src/db/home';
import { householdMonths } from '../../src/db/savings';
import { shortfallTitle } from '../../src/domain/plan';
import { paidShareLine, stepSubtitles } from '../../src/domain/home';
import { defaultMonth, monthName } from '../../src/domain/months';
import { nextReminders, reminderDate } from '../../src/domain/reminder';
import { getDeviceId, getHousehold } from '../../src/sync/household';
import { onSyncChange } from '../../src/sync/runtime';
import { colors, size, space, type as typeTokens } from '../../src/theme/tokens';

const TITLES = ['Import statements', 'Review spends', "Split this month's savings", 'Talk it through together'];

export default function HomeScreen() {
  const [me, setMe] = useState<string | null>(null);
  const [paired, setPaired] = useState(true);
  const [state, setState] = useState<HomeState | null>(null);
  const [reminder, setReminder] = useState<string | null>(null);

  useEffect(() => {
    void getDeviceId().then(setMe);
  }, []);

  const load = useCallback(() => {
    if (!me) return;
    const today = new Date();
    const month = defaultMonth(householdMonths(), today);
    setState(homeState(month, me, today));
    const r = getSettings().reminder;
    setReminder(r ? reminderDate(nextReminders(r, today, 1)[0]) : null);
    void getHousehold().then((h) => setPaired(h !== null));
  }, [me]);

  useFocusEffect(
    useCallback(() => {
      load();
      return onSyncChange(load);
    }, [load])
  );

  const gear = (
    <Pressable
      onPress={() => router.push('/settings')}
      accessibilityRole="button"
      accessibilityLabel="Settings"
      hitSlop={8}
      style={styles.gear}
    >
      <SettingsIcon size={22} color={colors.ink} />
    </Pressable>
  );

  if (!state) return <Screen title="Money Date" right={gear} bottomInset={false}>{null}</Screen>;

  const month = monthName(state.month);
  const allDone = state.statuses.every((s) => s === 'done');
  const subtitles = stepSubtitles(state);
  const nothingImported = state.importedAccounts === 0;
  const hrefs = ['/import', '/(tabs)/review', `/savings?month=${state.month}`, '/agenda'] as const;

  return (
    <Screen bottomInset={false}>
      <View style={styles.header}>
        <Text style={styles.overline}>Money Date</Text>
        {gear}
      </View>
      <Text style={styles.display}>{month}</Text>
      {reminder ? (
        <Text style={styles.muted}>Planned for {reminder} · reminder on</Text>
      ) : (
        <Pressable onPress={() => router.push('/settings/reminder')} accessibilityRole="link" style={styles.link}>
          <Text style={styles.muted}>No reminder set</Text>
        </Pressable>
      )}

      {!paired ? (
        <Pressable onPress={() => router.push('/(onboarding)/household')} accessibilityRole="button">
          <Banner tone="ours" icon={<Users size={18} color={colors.ours} />} body="Pair with Partner to share Ours spending" />
        </Pressable>
      ) : null}

      {!state.hasAccounts ? (
        <Card>
          <Text style={styles.cardTitle}>Add your bank accounts and cards to get started</Text>
          <Button label="Add accounts" onPress={() => router.push('/settings/accounts/new')} />
        </Card>
      ) : allDone ? (
        <Card variant="good">
          <View style={styles.doneRow}>
            <Check size={20} color={colors.good} />
            <Text style={styles.doneText}>
              {month}&apos;s Money Date is done.{reminder ? ` Next one: ${reminder}.` : ''}
            </Text>
          </View>
        </Card>
      ) : (
        <Card variant="list">
          <Text style={styles.planTitle}>Tonight&apos;s plan · about 15 min</Text>
          <StepList
            steps={TITLES.map((title, i) => ({
              n: i + 1,
              title,
              subtitle: subtitles[i],
              status: state.statuses[i],
              disabled: nothingImported && i > 0,
              onPress: () => router.push(hrefs[i]),
            }))}
          />
        </Card>
      )}

      {state.shortfall ? (
        <Pressable onPress={() => router.push('/(tabs)/funds')} accessibilityRole="button">
          <Banner
            tone="warn"
            icon={<AlertTriangle size={18} color={colors.warn} />}
            title={shortfallTitle(state.shortfall.fund, state.shortfall.shortPaise)}
            body={`${state.shortfall.cost} is due in ${monthName(state.shortfall.dueMonth)}. See fixes`}
          />
        </Pressable>
      ) : null}

      {state.youPaise + state.partnerPaise > 0 ? (
        <Card onPress={() => router.push('/(tabs)/spending')}>
          <Text style={styles.overlineMuted}>Household spend so far</Text>
          <MoneyText paise={state.youPaise + state.partnerPaise} style={typeTokens.amountLg} />
          <SplitBar
            parts={[
              { value: state.youPaise, color: colors.ours },
              { value: state.partnerPaise, color: colors.oursSoft },
            ]}
          />
          <Text style={styles.muted}>{paidShareLine(state.youPaise, state.partnerPaise)}</Text>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gear: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  overline: { ...typeTokens.overline, color: colors.inkMuted },
  overlineMuted: { ...typeTokens.overline, color: colors.inkMuted, marginBottom: space.xs },
  display: { ...typeTokens.display, color: colors.ink },
  muted: { ...typeTokens.small, color: colors.inkMuted },
  link: { minHeight: size.touch, justifyContent: 'center' },
  cardTitle: { ...typeTokens.bodyStrong, color: colors.ink, marginBottom: space.m },
  planTitle: { ...typeTokens.bodyStrong, color: colors.ink, paddingTop: space.s },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  doneText: { ...typeTokens.bodyStrong, color: colors.goodInk, flex: 1 },
});
