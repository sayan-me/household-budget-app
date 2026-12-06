import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Button, Card, Row, Screen } from '../../src/components';
import { colors, type as typeTokens } from '../../src/theme/tokens';

const STEPS = [
  { title: 'Import statements', subtitle: 'CSV, Excel or PDF', href: '/import' },
  { title: 'Review spends', subtitle: 'Tag Mine or Ours', href: '/(tabs)/review' },
  { title: "Split this month's savings", subtitle: 'Weighted funds', href: '/savings' },
  { title: 'Talk it through together', subtitle: 'The 4-step agenda', href: '/agenda' },
] as const;

export default function HomeScreen() {
  return (
    <Screen title="Money Date" right={<Text style={styles.month}>Nov</Text>}>
      <Card variant="list">
        <Text style={styles.planTitle}>Tonight&apos;s plan · about 15 min</Text>
        {STEPS.map((step, index) => (
          <Row
            key={step.href}
            title={`${index + 1}. ${step.title}`}
            subtitle={step.subtitle}
            onPress={() => router.push(step.href)}
          />
        ))}
      </Card>
      <Button label="Next: review spends" onPress={() => router.push('/(tabs)/review')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  month: { ...typeTokens.body, color: colors.inkMuted },
  planTitle: {
    ...typeTokens.bodyStrong,
    color: colors.ink,
    paddingTop: 8,
  },
});
