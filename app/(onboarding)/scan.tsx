import { Text } from 'react-native';

import { Screen } from '../../src/components';

export default function ScanScreen() {
  return (
    <Screen title="Scan your partner's code" back="back">
      <Text style={{ color: '#5E5D58' }}>
        Camera access is only used to read this code.
      </Text>
    </Screen>
  );
}
