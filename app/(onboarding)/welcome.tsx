import { router } from 'expo-router';
import { Text } from 'react-native';

import { Button, Screen } from '../../src/components';

export default function WelcomeScreen() {
  return (
    <Screen title="Money Date" subtitle="Once a month, 15 minutes together.">
      <Text style={{ textAlign: 'center' }}>
        Swipe Mine or Ours, fill your savings funds, see what&apos;s coming.
      </Text>
      <Text style={{ textAlign: 'center', color: '#5E5D58' }}>
        Your personal spending never leaves your phone.
      </Text>
      <Button
        label="Continue with Apple"
        onPress={() => router.push('/(onboarding)/household')}
      />
      <Button
        variant="secondary"
        label="Continue with Google"
        onPress={() => router.push('/(onboarding)/household')}
      />
    </Screen>
  );
}
