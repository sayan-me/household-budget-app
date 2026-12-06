import { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { router } from 'expo-router';

import { Button, Screen, SegmentedControl } from '../../../src/components';
import { addLoan } from '../../../src/db/loans';
import { parseEndMonth, parseRupees } from '../../../src/domain/loans';
import { colors, radius, size, space, type as typeTokens } from '../../../src/theme/tokens';

// Add loan (screens.md "Not designed yet": one screen, one primary button).
// The EMI amount is what matches the monthly auto-debit to this loan.
export default function NewLoanScreen() {
  const [name, setName] = useState('');
  const [lender, setLender] = useState('');
  const [emi, setEmi] = useState('');
  const [scope, setScope] = useState('ours');
  const [end, setEnd] = useState('');

  const emiPaise = parseRupees(emi);
  const endMonth = parseEndMonth(end);
  const canSave = name.trim().length > 0 && emiPaise !== null && endMonth !== undefined;

  function handleSave() {
    if (!canSave || emiPaise === null || endMonth === undefined) return;
    addLoan({
      name: name.trim(),
      lender: lender.trim() || null,
      emiAmountPaise: emiPaise,
      scope: scope as 'mine' | 'ours',
      endDate: endMonth,
    });
    router.back();
  }

  return (
    <Screen title="Add loan" back="back">
      <Text style={styles.label}>Name (e.g. Home loan)</Text>
      <TextInput value={name} onChangeText={setName} style={styles.input} accessibilityLabel="Loan name" />

      <Text style={styles.label}>Lender (optional)</Text>
      <TextInput value={lender} onChangeText={setLender} style={styles.input} accessibilityLabel="Lender" />

      <Text style={styles.label}>Monthly EMI (₹)</Text>
      <TextInput
        value={emi}
        onChangeText={setEmi}
        keyboardType="decimal-pad"
        style={styles.input}
        accessibilityLabel="Monthly EMI in rupees"
      />
      {emi && emiPaise === null ? <Text style={styles.error}>Type the EMI as a number, e.g. 42000.</Text> : null}

      <SegmentedControl
        options={[
          { value: 'ours', label: 'Ours' },
          { value: 'mine', label: 'Mine' },
        ]}
        value={scope}
        onChange={setScope}
      />

      <Text style={styles.label}>Last EMI month (MM/YYYY, optional)</Text>
      <TextInput
        value={end}
        onChangeText={setEnd}
        placeholder="03/2031"
        placeholderTextColor={colors.inkMuted}
        keyboardType="numbers-and-punctuation"
        style={styles.input}
        accessibilityLabel="Last EMI month"
      />
      {endMonth === undefined ? <Text style={styles.error}>Use month/year, e.g. 03/2031.</Text> : null}

      <Button label="Save loan" onPress={handleSave} disabled={!canSave} />
    </Screen>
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
