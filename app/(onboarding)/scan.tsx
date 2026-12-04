import { Text } from 'react-native';

import { Screen } from '../../src/components';
import { colors } from '../../src/theme/tokens';

export default function ScanScreen() {
  return (
    <Screen title="Scan your partner's code" back="back">
      <Text style={{ color: colors.inkMuted }}>
        Camera access is only used to read this code.
      </Text>
    </Screen>
  );
}
