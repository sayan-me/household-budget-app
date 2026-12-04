import { Text } from 'react-native';

import { Screen, Switch } from '../../src/components';

export default function SettingsScreen() {
  return (
    <Screen title="Settings" back="back">
      <Text>Household, accounts, loans, reminders, backups.</Text>
      <Switch label="EMI account" value={false} onChange={() => {}} />
    </Screen>
  );
}
