import { Text } from 'react-native';

import { Card, Screen, ScopeButton, ScopePill, Chip, MoneyText, WeightDots } from '../../src/components';

export default function ReviewScreen() {
  return (
    <Screen title="Review spends">
      <Card variant="good">
        <Text>12 sorted for you, no action needed</Text>
      </Card>
      <Card>
        <Text>Small payments batch</Text>
        <ScopePill scope="ours" />
        <Chip label="Daily spends" selected onPress={() => {}} />
        <ScopeButton scope="mine" suggested={false} onPress={() => {}} />
        <ScopeButton scope="ours" suggested onPress={() => {}} />
      </Card>
      <Card>
        <Text>Pre-filled from last time</Text>
        <ScopePill scope="mine" />
        <MoneyText paise={22450} />
      </Card>
      <WeightDots weight={2} />
    </Screen>
  );
}
