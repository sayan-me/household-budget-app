import { router } from 'expo-router';
import { Text } from 'react-native';

import { Button, Screen } from '../../src/components';

export default function PairedScreen() {
  return (
    <Screen title="You're paired" back="back">
      <Text>Next, three quick things. You can do them later too.</Text>
      <Text>1. Add your accounts and cards.</Text>
      <Text>2. Bring in your funds.</Text>
      <Text>3. Pick a Money Date day.</Text>
      <Button label="Add accounts" onPress={() => router.replace('/settings')} />
      <Button variant="secondary" label="Skip for now" onPress={() => router.replace('/(tabs)')} />
    </Screen>
  );
}
