import { Text } from 'react-native';

import { Button, Screen } from '../../src/components';

export default function PasswordsScreen() {
  return (
    <Screen title="Saved statement passwords" back="back">
      <Text>Kept in this phone&apos;s keychain.</Text>
      <Button variant="dangerLink" label="Clear all" onPress={() => {}} />
    </Screen>
  );
}
