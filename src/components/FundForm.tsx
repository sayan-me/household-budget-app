import { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';

import { Button, SegmentedControl } from './index';
import { sheetAmount } from '../domain/fundSheet';
import { parseRupees } from '../domain/loans';
import { groupTyped } from '../domain/savings';
import { colors, radius, size, space, type as typeTokens } from '../theme/tokens';

export interface FundFormValues {
  name: string;
  weight: 1 | 2 | 3;
  monthlyTargetPaise: number | null;
  openingPaise: number;
  kind: 'normal' | 'guilt_free';
}

/** Add / edit a fund (screens.md "Not designed yet": one screen, one primary button). */
export function FundForm({
  initial,
  saveLabel,
  allowKind,
  onSave,
}: {
  initial?: FundFormValues;
  saveLabel: string;
  allowKind: boolean;
  onSave: (values: FundFormValues) => void;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [weight, setWeight] = useState(String(initial?.weight ?? 1));
  const [target, setTarget] = useState(initial?.monthlyTargetPaise ? groupTyped(initial.monthlyTargetPaise) : '');
  const [balance, setBalance] = useState(initial?.openingPaise ? groupTyped(initial.openingPaise) : '');
  const [kind, setKind] = useState<string>(initial?.kind ?? 'normal');

  const targetPaise = target.trim() ? parseRupees(target) : null;
  const balancePaise = sheetAmount(balance);
  const targetOk = !target.trim() || targetPaise !== null;
  const canSave = name.trim().length > 0 && targetOk && balancePaise !== null;

  return (
    <>
      <Text style={styles.label}>Name (e.g. Vacation)</Text>
      <TextInput value={name} onChangeText={setName} style={styles.input} accessibilityLabel="Fund name" />

      <Text style={styles.label}>Weight: how much of each month&apos;s savings it gets</Text>
      <SegmentedControl
        options={[
          { value: '1', label: '● 1' },
          { value: '2', label: '●● 2' },
          { value: '3', label: '●●● 3' },
        ]}
        value={weight}
        onChange={setWeight}
      />

      <Text style={styles.label}>Monthly target (₹, optional)</Text>
      <TextInput
        value={target}
        onChangeText={setTarget}
        keyboardType="number-pad"
        style={styles.input}
        accessibilityLabel="Monthly target in rupees"
      />
      {!targetOk ? <Text style={styles.error}>Type the target as a number, e.g. 2500.</Text> : null}

      <Text style={styles.label}>Balance today (₹, optional)</Text>
      <TextInput
        value={balance}
        onChangeText={setBalance}
        keyboardType="numbers-and-punctuation"
        style={styles.input}
        accessibilityLabel="Balance today in rupees"
      />
      {balancePaise === null ? <Text style={styles.error}>Type the balance as a number, e.g. 12400.</Text> : null}

      {allowKind ? (
        <>
          <SegmentedControl
            options={[
              { value: 'normal', label: 'Shared fund' },
              { value: 'guilt_free', label: 'Guilt-free · You' },
            ]}
            value={kind}
            onChange={setKind}
          />
          {kind === 'guilt_free' ? (
            <Text style={styles.label}>
              Partner sees how much goes in each month. What you spend it on, and its balance, stay on this phone.
            </Text>
          ) : null}
        </>
      ) : null}

      <Button
        label={saveLabel}
        disabled={!canSave}
        onPress={() =>
          canSave &&
          onSave({
            name: name.trim(),
            weight: Number(weight) as 1 | 2 | 3,
            monthlyTargetPaise: targetPaise,
            openingPaise: balancePaise ?? 0,
            kind: kind as 'normal' | 'guilt_free',
          })
        }
      />
    </>
  );
}

const styles = StyleSheet.create({
  label: { ...typeTokens.small, color: colors.inkMuted },
  error: { ...typeTokens.small, color: colors.warnInk },
  input: {
    minHeight: size.input,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.control,
    paddingHorizontal: space.m,
    backgroundColor: colors.surface,
    color: colors.ink,
    ...typeTokens.body,
  },
});
