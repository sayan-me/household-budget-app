import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Button, Card, Screen } from '../../src/components';
import { colors, space, type as typeTokens } from '../../src/theme/tokens';

const STEPS = [
  ['Add your accounts and cards.', 'Mark the one your loan EMIs come out of.'],
  ['Bring in your funds.', 'Import your sheet as CSV, or create funds by hand.'],
  ['Pick a Money Date day.', "We'll remind you both."],
] as const;

export default function PairedScreen() {
  return (
    <Screen title="You're paired">
      <Text style={styles.muted}>Next, three quick things. You can do them later too.</Text>
      <Card>
        {STEPS.map(([strong, rest], i) => (
          <View key={strong} style={styles.step}>
            <Text style={styles.number}>{i + 1}</Text>
            <Text style={styles.body}>
              <Text style={styles.strong}>{strong}</Text> {rest}
            </Text>
          </View>
        ))}
      </Card>
      <Button label="Add accounts" onPress={() => router.replace('/settings/accounts/new')} />
      <Button variant="secondary" label="Skip for now" onPress={() => router.replace('/(tabs)')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { ...typeTokens.body, color: colors.inkMuted },
  step: { flexDirection: 'row', gap: space.m, paddingVertical: space.s },
  number: { ...typeTokens.bodyStrong, color: colors.ours, width: 20 },
  body: { ...typeTokens.body, color: colors.ink, flex: 1 },
  strong: { ...typeTokens.bodyStrong },
});
