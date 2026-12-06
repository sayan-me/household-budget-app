import { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Clock, Lock, Users } from 'lucide-react-native';

import { Banner, Card, MoneyText, ProgressBar, Screen, SegmentedControl, SplitBar } from '../../src/components';
import { MonthPicker } from '../../src/components/MonthPicker';
import { householdMonths } from '../../src/db/savings';
import { getPref, setPref } from '../../src/db/prefs';
import { mineView, oursView, type MineView, type OursView } from '../../src/db/spending';
import { monthsLeft } from '../../src/domain/loans';
import { formatINR } from '../../src/domain/money';
import { addMonths, defaultMonth, monthName } from '../../src/domain/months';
import { deltaText, settleFooter } from '../../src/domain/spending';
import { getDeviceId, getHousehold } from '../../src/sync/household';
import { syncedLabel } from '../../src/sync/qr';
import { lastSynced, onSyncChange } from '../../src/sync/runtime';
import { colors, radius, space, type as typeTokens } from '../../src/theme/tokens';

type Tab = 'mine' | 'ours';

export default function SpendingScreen() {
  const latest = defaultMonth(householdMonths(), new Date());
  const [month, setMonth] = useState(latest);
  const [tab, setTabState] = useState<Tab>(() => (getPref('spendingTab') as Tab | null) ?? 'ours');
  const [me, setMe] = useState<string | null>(null);
  const [paired, setPaired] = useState(false);
  // Each view keeps its own numbers, so switching never flashes the other's.
  const [mine, setMine] = useState<MineView | null>(null);
  const [ours, setOurs] = useState<OursView | null>(null);
  const [synced, setSynced] = useState<string | null>(null);

  useEffect(() => {
    void getDeviceId().then(setMe);
    void getHousehold().then((h) => setPaired(h !== null));
  }, []);

  const load = useCallback(() => {
    if (!me) return;
    setMine(mineView(month, me));
    setOurs(oursView(month, me));
    setSynced(lastSynced());
  }, [month, me]);

  useFocusEffect(
    useCallback(() => {
      load();
      return onSyncChange(load);
    }, [load])
  );

  function setTab(next: string) {
    setTabState(next as Tab);
    setPref('spendingTab', next);
  }

  return (
    <Screen title="Spending" bottomInset={false} right={<MonthPicker value={month} latest={latest} onChange={setMonth} />}>
      <SegmentedControl
        options={[
          { value: 'mine', label: 'Mine', icon: <Lock size={16} color={colors.mine} /> },
          { value: 'ours', label: 'Ours', icon: <Users size={16} color={colors.ours} /> },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'mine' && mine ? <Mine view={mine} month={month} /> : null}
      {tab === 'ours' && ours ? <Ours view={ours} month={month} paired={paired} synced={synced} /> : null}
    </Screen>
  );
}

function Mine({ view, month }: { view: MineView; month: string }) {
  const delta = deltaText(view.totalPaise, view.lastMonthPaise, addMonths(month, -1));
  const gf = view.guiltFree;
  return (
    <>
      <Banner
        tone="mine"
        icon={<Lock size={18} color={colors.mine} />}
        body="Only on this phone. Partner never sees these rows, only your monthly savings total."
      />
      <Card>
        <Text style={styles.overline}>My spending</Text>
        <MoneyText paise={view.totalPaise} style={styles.amountLg} />
        {delta ? <Text style={styles.muted}>{delta}</Text> : null}
      </Card>
      {gf ? (
        <Card>
          <View style={styles.between}>
            <Text style={styles.strong}>Guilt-free money</Text>
            <Text style={styles.strong}>{formatINR(gf.availablePaise)} available</Text>
          </View>
          <ProgressBar value={gf.availablePaise > 0 ? gf.spentPaise / gf.availablePaise : 0} color={colors.mine} track={colors.mineTint} />
          <View style={styles.between}>
            <Text style={styles.small}>{formatINR(gf.spentPaise)} spent</Text>
            <Text style={styles.small}>{formatINR(gf.leftPaise)} left</Text>
          </View>
          <Text style={styles.muted}>
            Partner sees how much goes in each month ({formatINR(gf.allocationPaise)} in {monthName(month)}). What you spend it on stays private.
          </Text>
        </Card>
      ) : null}
      <Categories rows={view.categories} color={colors.mine} empty="No Mine spending this month." />
    </>
  );
}

function Ours({ view, month, paired, synced }: { view: OursView; month: string; paired: boolean; synced: string | null }) {
  return (
    <>
      {paired && view.partnerContribution === undefined ? (
        <Banner
          tone="warn"
          icon={<Clock size={18} color={colors.warn} />}
          body={`Waiting for Partner to import ${monthName(month)}. Totals will update when they do.`}
        />
      ) : null}
      {view.totalPaise === 0 && view.categories.length === 0 ? (
        <Card>
          <Text style={styles.body}>No shared spending yet this month.</Text>
        </Card>
      ) : (
        <Card>
          <Text style={styles.overline}>Household spending</Text>
          <MoneyText paise={view.totalPaise} style={styles.amountLg} />
          <SplitBar
            parts={[
              { value: view.youPaise, color: colors.ours },
              { value: view.partnerPaise, color: colors.oursSoft },
            ]}
          />
          <View style={styles.between}>
            <Text style={styles.small}>
              <Text style={styles.strongSmall}>You</Text> paid {formatINR(view.youPaise)}
            </Text>
            <Text style={styles.small}>
              <Text style={styles.strongSmall}>Partner</Text> paid {formatINR(view.partnerPaise)}
            </Text>
          </View>
          {typeof view.partnerContribution === 'number' ? (
            view.partnerContribution < 0 ? (
              <Text style={styles.muted}>Partner spent {formatINR(-view.partnerContribution)} more than they earned this month.</Text>
            ) : (
              <Pressable onPress={() => router.push(`/savings?month=${month}`)} accessibilityRole="link" style={styles.tapRow}>
                <Text style={styles.muted}>
                  Partner also put {formatINR(view.partnerContribution)} into savings this month. <Text style={styles.link}>See contributions</Text>
                </Text>
              </Pressable>
            )
          ) : null}
        </Card>
      )}
      <Categories rows={view.categories} color={colors.ours} empty={null} />
      {view.loans.length ? (
        <Card>
          <Text style={styles.overline}>Committed every month</Text>
          {view.loans.map((l) => (
            <View key={l.name} style={styles.between}>
              <Text style={styles.body}>
                {l.name}
                {l.endDate ? ` · ${monthsLeft(l.endDate, new Date())} months left` : ''}
              </Text>
              <MoneyText paise={l.emiPaise} style={styles.body} />
            </View>
          ))}
          <Text style={styles.muted}>Not in spending above. Taken off before savings.</Text>
        </Card>
      ) : null}
      {view.fromFunds.length ? (
        <Card>
          <Text style={styles.overline}>Paid from funds</Text>
          {view.fromFunds.map((w, i) => (
            <View key={i} style={styles.between}>
              <Text style={styles.body}>
                {w.fund} · {w.payee}
              </Text>
              <MoneyText paise={-w.amountPaise} style={styles.body} />
            </View>
          ))}
        </Card>
      ) : null}
      <Text style={styles.muted}>{settleFooter(view.settle, view.ratio)}</Text>
      {paired ? <Text style={styles.muted}>{synced ? `Last synced ${syncedLabel(synced, new Date()).replace('✓ Synced ', '')}` : null}</Text> : null}
    </>
  );
}

function Categories({ rows, color, empty }: { rows: { category: string; paise: number }[]; color: string; empty: string | null }) {
  if (rows.length === 0) return empty ? <Text style={styles.muted}>{empty}</Text> : null;
  const max = rows[0].paise;
  return (
    <Card>
      {rows.map((r) => (
        <View key={r.category} style={styles.catRow}>
          <View style={styles.between}>
            <Text style={styles.body}>{r.category}</Text>
            <MoneyText paise={r.paise} style={styles.body} />
          </View>
          <View style={styles.barTrack}>
            <View style={[styles.bar, { width: `${(r.paise / max) * 100}%`, backgroundColor: color }]} />
          </View>
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  overline: { ...typeTokens.overline, color: colors.inkMuted },
  amountLg: { ...typeTokens.amountLg, color: colors.ink },
  muted: { ...typeTokens.small, color: colors.inkMuted },
  small: { ...typeTokens.small, color: colors.ink },
  strongSmall: { fontFamily: typeTokens.bodyStrong.fontFamily },
  body: { ...typeTokens.body, color: colors.ink, flexShrink: 1 },
  strong: { ...typeTokens.bodyStrong, color: colors.ink },
  link: { color: colors.ours, fontFamily: typeTokens.bodyStrong.fontFamily },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.s },
  catRow: { gap: space.xs, paddingVertical: space.xs },
  barTrack: { height: 6, borderRadius: radius.pill, backgroundColor: colors.divider },
  bar: { height: 6, borderRadius: radius.pill },
  tapRow: { minHeight: 44, justifyContent: 'center' },
});
