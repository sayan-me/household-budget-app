import { Text } from 'react-native';

import { Button, Card, Screen } from '../../src/components';

export default function FundsScreen() {
  return (
    <Screen title="Funds" right={<Text>₹1,20,000 saved</Text>}>
      <Card variant="warn">
        <Text>Vehicle maintenance will be ₹6,000 short</Text>
        <Text>Car insurance (₹24,000) is due in March.</Text>
        <Button label="Add ₹6,000 once" onPress={() => {}} />
      </Card>
      <Card>
        <Text>All funds placeholder</Text>
      </Card>
    </Screen>
  );
}
