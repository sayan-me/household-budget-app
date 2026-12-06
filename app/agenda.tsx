// Guided Money Date agenda (screens.md §8): four short steps, one decision.
import { useCallback, useEffect, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Check, X } from 'lucide-react-native';

import { Button, Card, Screen } from '../src/components';
import { agendaState, saveNote, type AgendaState } from '../src/db/agenda';
import { getSettings } from '../src/db/household';
import { householdMonths } from '../src/db/savings';
import { formatINR } from '../src/domain/money';
import { addMonths, defaultMonth, monthName, shortMonthName } from '../src/domain/months';
import { coveredLine, savedTogetherLine } from '../src/domain/plan';
import { nextReminders, reminderDate } from '../src/domain/reminder';
import { getDeviceId } from '../src/sync/household';
import { onSyncChange } from '../src/sync/runtime';
import { colors, radius, size, space, type as typeTokens } from '../src/theme/tokens';

export default function AgendaScreen() {
  const [me, setMe] = useState<string | null>(null);
  const [state, setState] = useState<AgendaState | null>(null);
  const [step, setStep] = useState(1);
  const [text, setText] = useState('');
  const touched = useRef(false);
  const [finished, setFinished] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  useEffect(() => {
    void getDeviceId().then(setMe);
  }, []);

  const load = useCallback(() => {
    if (!me) return;
    const today = new Date();
    const next = agendaState(defaultMonth(householdMonths(), today), me, today);
    setState(next);
    // The note is last-write-wins: show the partner's edit unless this phone is typing.
    if (!touched.current) setText(next.note?.text ?? '');
  }, [me]);

  useFocusEffect(
    useCallback(() => {
      load();
      return onSyncChange(load);
    }, [load])
  );

  if (!state || !me) return <Screen back="close">{null}</Screen>;

  const month = monthName(state.month);
  const r = getSettings().reminder;
  const nextDate = r ? reminderDate(nextReminders(r, new Date(), 1)[0]) : null;

  if (finished) {
    return (
      <Screen back="close" footer={<Button label="Back home" onPress={() => router.replace('/')} />}>
        <View style={styles.doneWrap}>
          <View style={styles.doneCircle}>
            <Check size={28} color={colors.good} />
          </View>
          <Text style={styles.big}>{month}&apos;s Money Date is done.</Text>
          <Text style={styles.muted}>{nextDate ? `Next one: ${nextDate}. We'll remind you both.` : 'Set a reminder in Settings for next month.'}</Text>
        </View>
      </Screen>
    );
  }

  function close() {
    if (step > 1 && !confirmLeave) {
      setConfirmLeave(true);
      return;
    }
    router.back();
  }

  function next() {
    if (step < 4) {
      setStep(step + 1);
      return;
    }
    saveNote(state!.month, text, me!);
    setFinished(true);
  }

  const header = (
    <View>
      <View style={styles.headerRow}>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={styles.icon}>
          <X size={22} color={colors.ink} />
        </Pressable>
        <Text style={styles.headerTitle}>Money Date · {month}</Text>
        <Text style={styles.muted}>Step {step} of 4</Text>
      </View>
      <View style={styles.progress} accessibilityLabel={`Step ${step} of 4`}>
        {[1, 2, 3, 4].map((i) => (
          <View key={i} style={[styles.segment, i <= step && styles.segmentOn]} />
        ))}
      </View>
      {confirmLeave ? (
        <Card variant="warn">
          <Text style={styles.body}>Leave the Money Date? Your place isn&apos;t saved.</Text>
          <View style={styles.footer}>
            <View style={{ flex: 1 }}>
              <Button variant="secondary" label="Stay" onPress={() => setConfirmLeave(false)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Leave" onPress={() => router.back()} />
            </View>
          </View>
        </Card>
      ) : null}
    </View>
  );

  const footer = (
    <View style={styles.footer}>
      <View style={{ flex: 1 }}>
        <Button variant="secondary" label="Back" onPress={() => setStep(Math.max(1, step - 1))} disabled={step === 1} />
      </View>
      <View style={{ flex: 1 }}>
        <Button label={step === 4 ? 'Save and finish' : 'Next'} onPress={next} />
      </View>
    </View>
  );

  return (
    <Screen footer={footer} scrollKey={step}>
      {header}
      {step === 1 ? <Wins s={state} /> : null}
      {step === 2 ? <FundsStand s={state} /> : null}
      {step === 3 ? <ComingUp s={state} /> : null}
      {step === 4 ? (
        <Decision
          s={state}
          me={me}
          text={text}
          onChange={(t) => {
            touched.current = true;
            setText(t);
          }}
        />
      ) : null}
    </Screen>
  );
}

function Wins({ s }: { s: AgendaState }) {
  const lower = s.prevSpendPaise !== null && s.spendPaise < s.prevSpendPaise;
  return (
    <>
      <Text style={styles.overline}>1 · Wins this month</Text>
      <Text style={styles.big}>{savedTogetherLine(s.savedPaise, s.prevSavedPaise, s.prevMonth)}</Text>
      <Card>
        <Line label="Funds topped up" value={`${s.fundsToppedUp} of ${s.fundCount}`} />
        <Line
          label={`Household spending vs ${shortMonthName(s.prevMonth)}`}
          value={
            s.prevSpendPaise === null
              ? formatINR(s.spendPaise)
              : `${formatINR(s.spendPaise)} vs ${formatINR(s.prevSpendPaise)}`
          }
          good={lower}
        />
        <Line label="Paid from funds, not stress" value={formatINR(s.fromFundsPaise)} last />
      </Card>
      <Text style={styles.muted}>Take a moment. Say one thing that went well.</Text>
    </>
  );
}

function FundsStand({ s }: { s: AgendaState }) {
  return (
    <>
      <Text style={styles.overline}>2 · Where the funds stand</Text>
      <Text style={styles.big}>
        {formatINR(s.totalSavedPaise)} saved across {s.fundCount} funds.
      </Text>
      <Card>
        {s.topFunds.map((f, i) => (
          <Line
            key={f.id}
            label={f.low ? `${f.name} · low` : f.name}
            warn={f.low}
            value={f.balancePaise === null ? 'Private' : formatINR(f.balancePaise)}
            last={i === s.topFunds.length - 1}
          />
        ))}
      </Card>
      <Pressable onPress={() => router.push('/(tabs)/funds')} accessibilityRole="link" style={styles.link}>
        <Text style={styles.linkText}>See all funds</Text>
      </Pressable>
    </>
  );
}

function ComingUp({ s }: { s: AgendaState }) {
  const short = s.comingUp.filter((c) => c.shortPaise > 0).length;
  return (
    <>
      <Text style={styles.overline}>3 · Coming up in 60 days</Text>
      <Text style={styles.big}>{coveredLine(s.comingUp.length - short, short)}</Text>
      {s.comingUp.length ? (
        <Card>
          {s.comingUp.map((c, i) => (
            <Line
              key={c.id}
              label={`${c.name} · ${shortMonthName(c.dueMonth)}`}
              value={c.shortPaise > 0 ? `${formatINR(c.shortPaise)} short` : '✓ Covered'}
              warn={c.shortPaise > 0}
              good={c.shortPaise === 0}
              last={i === s.comingUp.length - 1}
            />
          ))}
        </Card>
      ) : null}
      {short > 0 ? (
        <Pressable onPress={() => router.push('/(tabs)/funds')} accessibilityRole="link" style={styles.link}>
          <Text style={styles.linkText}>Fix the shortfall (raise weight or add a top-up)</Text>
        </Pressable>
      ) : null}
    </>
  );
}

function Decision({ s, me, text, onChange }: { s: AgendaState; me: string; text: string; onChange: (t: string) => void }) {
  const editedByPartner = s.note && s.note.editedBy !== me && s.note.text === text && text !== '';
  return (
    <>
      <Text style={styles.overline}>4 · One decision together</Text>
      <Text style={styles.big}>What&apos;s one thing you&apos;ll do differently in {monthName(addMonths(s.month, 1))}?</Text>
      <Text style={styles.label}>Saved to your shared history</Text>
      <TextInput
        value={text}
        onChangeText={onChange}
        multiline
        numberOfLines={4}
        placeholder="e.g. Book the January train tickets this week"
        placeholderTextColor={colors.inkMuted}
        accessibilityLabel="Your decision"
        style={styles.textarea}
      />
      {editedByPartner ? <Text style={styles.muted}>Edited by Partner</Text> : null}
      {s.lastNote ? <Text style={styles.muted}>Last month: “{s.lastNote.text}”</Text> : null}
    </>
  );
}

function Line({ label, value, good, warn, last }: { label: string; value: string; good?: boolean; warn?: boolean; last?: boolean }) {
  return (
    <View style={[styles.line, !last && styles.divider]}>
      <Text style={[styles.body, { flex: 1 }, warn && { color: colors.warn }]}>{label}</Text>
      <Text style={[styles.bodyStrong, good && { color: colors.good }, warn && { color: colors.warn }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  icon: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { ...typeTokens.bodyStrong, color: colors.ink, flex: 1 },
  progress: { flexDirection: 'row', gap: space.xs, marginVertical: space.m },
  segment: { flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: colors.divider },
  segmentOn: { backgroundColor: colors.ink },
  overline: { ...typeTokens.overline, color: colors.inkMuted },
  big: { ...typeTokens.titleSm, color: colors.ink, marginVertical: space.s },
  body: { ...typeTokens.body, color: colors.ink },
  bodyStrong: { ...typeTokens.bodyStrong, color: colors.ink },
  muted: { ...typeTokens.small, color: colors.inkMuted },
  label: { ...typeTokens.small, color: colors.inkMuted, marginBottom: space.xs },
  line: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.s, gap: space.s },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  link: { minHeight: size.touch, justifyContent: 'center' },
  linkText: { ...typeTokens.bodyStrong, color: colors.ours },
  textarea: {
    ...typeTokens.body,
    color: colors.ink,
    minHeight: 110,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.control,
    backgroundColor: colors.surface,
    padding: space.m,
    textAlignVertical: 'top',
  },
  footer: { flexDirection: 'row', gap: space.m },
  doneWrap: { alignItems: 'center', gap: space.m, paddingTop: space.xxl },
  doneCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.goodTint, alignItems: 'center', justifyContent: 'center' },
});
