import { router } from 'expo-router';
import { Text } from 'react-native';

import { Card, Screen } from '../../src/components';
import { colors } from '../../src/theme/tokens';

export default function HouseholdScreen() {
  return (
    <Screen title="Set up your household" back="back">
      <Text style={{ color: colors.inkMuted }}>
        One of you creates it. The other joins by scanning a code.
      </Text>
      <Card onPress={() => router.push('/(onboarding)/show-code')}>
        <Text>Create a household</Text>
        <Text style={{ color: colors.inkMuted }}>You&apos;ll show a QR code to your partner</Text>
      </Card>
      <Card onPress={() => router.push('/(onboarding)/scan')}>
        <Text>Join my partner</Text>
        <Text style={{ color: colors.inkMuted }}>Scan the code on their phone</Text>
      </Card>
    </Screen>
  );
}
