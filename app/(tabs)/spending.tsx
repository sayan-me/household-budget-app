import { useState } from 'react';
import { Text } from 'react-native';

import { Banner, Card, Screen, SegmentedControl } from '../../src/components';

export default function SpendingScreen() {
  const [tab, setTab] = useState('ours');

  return (
    <Screen title="Spending">
      <SegmentedControl
        options={[
          { value: 'mine', label: 'Mine' },
          { value: 'ours', label: 'Ours' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'mine' ? (
        <Banner tone="mine" body="Only on this phone. Partner never sees these rows." />
      ) : (
        <Banner tone="warn" body="Waiting for Partner to import November." />
      )}
      <Card>
        <Text>{tab === 'mine' ? 'My spending' : 'Household spending'}</Text>
        <Text>₹22,450</Text>
      </Card>
    </Screen>
  );
}
