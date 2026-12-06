import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';

import { Banner, Screen } from '../../src/components';
import { QrCode } from '../../src/components/QrCode';
import { currentCode, getHousehold } from '../../src/sync/household';
import { getTransport, startSync } from '../../src/sync/runtime';
import { colors, radius, space, type as typeTokens } from '../../src/theme/tokens';

export default function ShowCodeScreen() {
  const [code, setCode] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void currentCode().then((c) => alive && setCode(c));
    // Waits for the partner's member row, then moves on by itself.
    const transport = getTransport();
    const timer = setInterval(async () => {
      const h = await getHousehold();
      if (!transport || !h) return;
      try {
        if ((await transport.memberCount(h.householdId)) >= 2 && alive) {
          clearInterval(timer);
          await startSync();
          router.replace('/(onboarding)/paired');
        }
      } catch {
        // Offline: keep waiting.
      }
    }, 2000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <Screen title="Show this to your partner" back="back">
      <Text style={styles.muted}>They open Money Date, tap “Join my partner” and scan.</Text>
      <View style={styles.qrCard}>{code ? <QrCode value={code} size={220} /> : null}</View>
      <Banner
        tone="ours"
        icon={<Lock size={18} color={colors.ours} />}
        body="This code holds your household's secret key. Shared data is locked with it, so not even our server can read it. Only show it to your partner."
      />
      {code ? (
        <>
          <Text style={styles.muted}>No camera? Your partner can paste this code instead:</Text>
          <Text selectable style={styles.code} accessibilityLabel="Household code as text">
            {code}
          </Text>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { ...typeTokens.body, color: colors.inkMuted },
  qrCard: {
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: space.l,
  },
  code: { ...typeTokens.caption, color: colors.ink },
});
