import { router } from 'expo-router';
import { Text } from 'react-native';

import { Banner, Button, Card, Screen } from '../../src/components';

export default function HomeScreen() {
  return (
    <Screen title="Money Date" right={<Text>Nov</Text>}>
      <Banner tone="warn" body="Vehicle maintenance will be ₹6,000 short. Car insurance is due in March." />
      <Card>
        <Text style={{ fontWeight: '700' }}>Tonight&apos;s plan · about 15 min</Text>
        <Text>1. Import statements</Text>
        <Text>2. Review spends</Text>
        <Text>3. Split this month&apos;s savings</Text>
        <Text>4. Talk it through together</Text>
      </Card>
      <Button label="Next: review spends" onPress={() => router.push('/(tabs)/review')} />
    </Screen>
  );
}
