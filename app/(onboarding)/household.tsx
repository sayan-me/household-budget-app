import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text } from 'react-native';

import { Banner, Card, Screen } from '../../src/components';
import { createHousehold } from '../../src/sync/household';
import { getTransport } from '../../src/sync/runtime';
import { colors, type as typeTokens } from '../../src/theme/tokens';

export default function HouseholdScreen() {
  const transport = getTransport();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleCreate() {
    if (!transport || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await createHousehold(transport, 'Partner');
      router.push('/(onboarding)/show-code');
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Set up your household" back="back">
      <Text style={styles.muted}>One of you creates it. The other joins by scanning a code.</Text>
      {!transport ? (
        <Banner tone="warn" body="Sharing isn't switched on in this build yet. Everything still works on this phone." />
      ) : null}
      {failed ? <Banner tone="warn" body="Couldn't reach the server. Check your connection and try again." /> : null}
      <Card onPress={transport ? handleCreate : undefined}>
        <Text style={styles.choice}>Create a household</Text>
        <Text style={styles.muted}>You&apos;ll show a QR code to your partner</Text>
      </Card>
      <Card onPress={transport ? () => router.push('/(onboarding)/scan') : undefined}>
        <Text style={styles.choice}>Join my partner</Text>
        <Text style={styles.muted}>Scan the code on their phone</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  choice: { ...typeTokens.bodyStrong, color: colors.ink },
  muted: { ...typeTokens.body, color: colors.inkMuted },
});
