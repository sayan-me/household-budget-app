import { useState } from 'react';
import { router } from 'expo-router';
import { Linking, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';

import { Banner, Button, Screen } from '../../src/components';
import { joinHousehold } from '../../src/sync/household';
import { getTransport, startSync } from '../../src/sync/runtime';
import { colors, radius, size, space, type as typeTokens } from '../../src/theme/tokens';

const MESSAGES = {
  not_a_code: "That isn't a Money Date code.",
  full: 'This household already has two people.',
  offline: "Couldn't reach the server. Check your connection and try again.",
} as const;

export default function ScanScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [pasted, setPasted] = useState('');
  const [error, setError] = useState<keyof typeof MESSAGES | null>(null);
  const [busy, setBusy] = useState(false);

  async function tryCode(code: string) {
    const transport = getTransport();
    if (busy || !transport) return;
    setBusy(true);
    try {
      const outcome = await joinHousehold(transport, code.trim(), 'Partner');
      if (outcome === 'ok') {
        await startSync();
        router.replace('/(onboarding)/paired');
        return;
      }
      setError(outcome);
    } catch {
      setError('offline');
    } finally {
      setBusy(false);
    }
  }

  const camera = Platform.OS !== 'web';
  return (
    <Screen title="Scan your partner's code" back="back">
      {camera && permission?.granted ? (
        <View style={styles.frame}>
          <CameraView
            style={StyleSheet.absoluteFill}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={busy ? undefined : ({ data }) => void tryCode(data)}
          />
        </View>
      ) : null}
      {camera && permission && !permission.granted ? (
        permission.canAskAgain ? (
          <Button label="Allow camera" onPress={() => void requestPermission()} />
        ) : (
          <>
            <Text style={styles.muted}>Allow camera access in Settings to scan the code.</Text>
            <Button variant="secondary" label="Open Settings" onPress={() => void Linking.openSettings()} />
          </>
        )
      ) : null}
      {camera ? <Text style={styles.muted}>Camera access is only used to read this code.</Text> : null}
      {error ? <Banner tone="warn" body={MESSAGES[error]} /> : null}

      <Text style={styles.label}>Or paste the code from their phone</Text>
      <TextInput
        value={pasted}
        onChangeText={(t) => {
          setPasted(t);
          setError(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
        accessibilityLabel="Household code"
      />
      <Button label="Join" onPress={() => void tryCode(pasted)} disabled={!pasted.trim() || busy} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  frame: { alignSelf: 'center', width: 220, height: 220, borderRadius: radius.card, overflow: 'hidden' },
  muted: { ...typeTokens.body, color: colors.inkMuted },
  label: { ...typeTokens.small, color: colors.inkMuted },
  input: {
    ...typeTokens.body,
    minHeight: size.input,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.control,
    paddingHorizontal: space.m,
    backgroundColor: colors.surface,
    color: colors.ink,
  },
});
