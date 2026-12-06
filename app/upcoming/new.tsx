import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Button, Chip, Screen, SegmentedControl } from '../../src/components';
import { listFunds } from '../../src/db/household';
import { addCost, deleteCost, listCosts, updateCost } from '../../src/db/upcoming';
import { parseEndMonth, parseRupees } from '../../src/domain/loans';
import { groupTyped } from '../../src/domain/savings';
import { colors, radius, size, space, type as typeTokens } from '../../src/theme/tokens';

// Seeded suggestions (screens.md §7 item 5).
const SUGGESTIONS = [
  'Diwali',
  'Holi',
  'Raksha Bandhan',
  'Car insurance',
  'Two-wheeler insurance',
  'Health insurance premium',
  'Term insurance premium',
  'School fees',
  "Parents' annual check-up",
  'Wedding season gifts',
  'Home-town trip',
  'Vehicle service',
];

// Add / edit an upcoming cost (screens.md "Not designed yet": one screen, one primary button).
export default function UpcomingCostScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const existing = id ? listCosts().find((c) => c.id === id) : undefined;
  const funds = listFunds().filter((f) => f.data.kind === 'normal');
  const [name, setName] = useState(existing?.name ?? '');
  const [amount, setAmount] = useState(existing ? groupTyped(existing.amountPaise) : '');
  const [due, setDue] = useState(existing ? `${existing.dueMonth.slice(5, 7)}/${existing.dueMonth.slice(0, 4)}` : '');
  const [repeat, setRepeat] = useState<string>(existing?.repeat ?? 'yearly');
  const [fundId, setFundId] = useState<string | null>(existing?.fundId ?? null);

  const amountPaise = parseRupees(amount);
  const dueMonth = parseEndMonth(due);
  const canSave = name.trim().length > 0 && amountPaise !== null && typeof dueMonth === 'string';

  function save() {
    if (!canSave || amountPaise === null || typeof dueMonth !== 'string') return;
    const data = { name: name.trim(), amountPaise, dueMonth, repeat: repeat as 'yearly' | 'once', fundId };
    if (existing) updateCost(existing.id, { ...data, paid: existing.paid });
    else addCost(data);
    router.back();
  }

  return (
    <Screen title={existing ? 'Edit cost' : 'Add a cost'} back="close">
      {!existing ? (
        <View style={styles.chips}>
          {SUGGESTIONS.map((s) => (
            <Chip key={s} label={s} selected={name === s} onPress={() => setName(s)} />
          ))}
        </View>
      ) : null}
      <Text style={styles.label}>Name</Text>
      <TextInput value={name} onChangeText={setName} style={styles.input} accessibilityLabel="Cost name" />
      <Text style={styles.label}>Amount (₹)</Text>
      <TextInput value={amount} onChangeText={setAmount} keyboardType="number-pad" style={styles.input} accessibilityLabel="Amount in rupees" />
      <Text style={styles.label}>Due (MM/YYYY)</Text>
      <TextInput
        value={due}
        onChangeText={setDue}
        placeholder="03/2027"
        placeholderTextColor={colors.inkMuted}
        keyboardType="numbers-and-punctuation"
        style={styles.input}
        accessibilityLabel="Due month"
      />
      {due && typeof dueMonth !== 'string' ? <Text style={styles.error}>Use month/year, e.g. 03/2027.</Text> : null}
      <SegmentedControl
        options={[
          { value: 'yearly', label: 'Every year' },
          { value: 'once', label: 'Once' },
        ]}
        value={repeat}
        onChange={setRepeat}
      />
      <Text style={styles.label}>Paid from which fund?</Text>
      <View style={styles.chips}>
        <Chip label="No fund" selected={fundId === null} onPress={() => setFundId(null)} />
        {funds.map((f) => (
          <Chip key={f.id} label={f.data.name} selected={fundId === f.id} onPress={() => setFundId(f.id)} />
        ))}
      </View>
      <Button label={existing ? 'Save changes' : 'Save cost'} onPress={save} disabled={!canSave} />
      {existing ? (
        <Button
          variant="dangerLink"
          label="Delete cost"
          onPress={() => {
            deleteCost(existing.id);
            router.back();
          }}
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { ...typeTokens.small, color: colors.inkMuted },
  error: { ...typeTokens.small, color: colors.warnInk },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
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
