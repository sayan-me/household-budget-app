import { Text } from 'react-native';

import { Button, Screen } from '../../src/components';

export default function BackupScreen() {
  return (
    <Screen title="Back up my private data" back="back">
      <Text>Saves an encrypted file. Mine rows exist only on this phone.</Text>
      <Button label="Export backup" onPress={() => {}} />
    </Screen>
  );
}
