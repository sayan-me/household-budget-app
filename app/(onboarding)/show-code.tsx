import { Text } from 'react-native';

import { Banner, Screen } from '../../src/components';
import { colors } from '../../src/theme/tokens';

export default function ShowCodeScreen() {
  return (
    <Screen title="Show this to your partner" back="back">
      <Text style={{ color: colors.inkMuted }}>
        They open Money Date, tap “Join my partner” and scan.
      </Text>
      <Banner
        tone="ours"
        body="This code holds your household's secret key. Shared data is locked with it, so not even our server can read it. Only show it to your partner."
      />
    </Screen>
  );
}
