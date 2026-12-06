import { useState } from 'react';
import { StyleSheet, Text, TextInput } from 'react-native';
import { router } from 'expo-router';

import { Button, Screen, SegmentedControl, Switch } from '../../../src/components';
import { getDb } from '../../../src/db';
import { accounts } from '../../../src/db/schema';
import { colors, radius, space, type as typeTokens } from '../../../src/theme/tokens';

export default function NewAccountScreen() {
  const [name, setName] = useState('');
  const [bankId, setBankId] = useState('');
  const [type, setType] = useState('bank');
  const [isEmi, setIsEmi] = useState(false);

  function handleSave() {
    if (!name.trim() || !bankId.trim()) return;
    getDb()
      .insert(accounts)
      .values({
        owner: 'me',
        name: name.trim(),
        bankId: bankId.trim().toLowerCase(),
        type: type as 'bank' | 'card',
        isEmiAccount: isEmi,
      })
      .run();
    router.back();
  }

  return (
    <Screen title="Add account or card" back="back">
      <Text style={styles.label}>Name (e.g. HDFC Savings ••4521)</Text>
      <TextInput value={name} onChangeText={setName} style={styles.input} accessibilityLabel="Account name" />

      <Text style={styles.label}>Bank id (e.g. hdfc, icici, sbi)</Text>
      <TextInput
        value={bankId}
        onChangeText={setBankId}
        autoCapitalize="none"
        style={styles.input}
        accessibilityLabel="Bank id"
      />

      <SegmentedControl
        options={[
          { value: 'bank', label: 'Bank account' },
          { value: 'card', label: 'Credit card' },
        ]}
        value={type}
        onChange={setType}
      />

      <Switch label="EMI account · all debits count as loan EMIs" value={isEmi} onChange={setIsEmi} />

      <Button label="Save account" onPress={handleSave} disabled={!name.trim() || !bankId.trim()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { ...typeTokens.small, color: colors.inkMuted },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.control,
    paddingHorizontal: space.m,
    backgroundColor: colors.surface,
    color: colors.ink,
    ...typeTokens.body,
  },
});
