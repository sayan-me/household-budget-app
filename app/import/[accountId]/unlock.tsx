import { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, View } from 'react-native';
import { Lock } from 'lucide-react-native';
import { router } from 'expo-router';

import { Button, Card, Screen, Switch } from '../../../src/components';
import { parseStatement } from '../../../src/import/importStatement';
import { continueWithParsed } from '../../../src/import/flow';
import { saveStatementPassword } from '../../../src/import/passwords';
import { bankPasswordHint } from '../../../src/import/bankHints';
import { useImportStore } from '../../../src/store/importStore';
import { colors, radius, space, type as typeTokens } from '../../../src/theme/tokens';

export default function UnlockScreen() {
  const pending = useImportStore((s) => s.pending);
  const setPending = useImportStore((s) => s.setPending);
  const clearPending = useImportStore((s) => s.clear);
  const [password, setPassword] = useState('');
  const [error, setError] = useState(pending?.unlockError ?? false);
  const [attempts, setAttempts] = useState(pending?.unlockError ? 1 : 0);
  const [remember, setRemember] = useState(pending?.unlockError ?? false);
  const [busy, setBusy] = useState(false);

  if (!pending) {
    return (
      <Screen title="Unlock statement" back="back">
        <Text style={styles.muted}>No file selected. Pick a statement first.</Text>
        <Button label="Back to import" onPress={() => router.dismissTo('/import')} />
      </Screen>
    );
  }

  async function handleUnlock() {
    if (!pending || busy) return;
    setBusy(true);
    setError(false);
    try {
      const parsed = await parseStatement(pending.fileName, pending.bytes, password);
      if (remember) {
        await saveStatementPassword(pending.bankId, password);
      }
      const withParsed = { ...pending, parsed, unlockError: false };
      setPending(withParsed);
      const result = await continueWithParsed(withParsed, parsed);
      if (result.kind === 'needsMapping') {
        router.replace(`/import/${pending.accountId}/map`);
        return;
      }
      const message =
        result.added === 0
          ? `Nothing new in this file. All ${result.skipped} rows were already imported.`
          : result.skipped > 0
            ? `${result.added} rows · ${result.skipped} already imported, skipped`
            : `${result.added} rows imported`;
      Alert.alert('Import complete', message);
      clearPending();
      router.dismissTo('/import');
    } catch (unlockError) {
      // Only a genuine pdf.js PasswordException means "wrong password";
      // anything else is an import failure and should say so.
      if (isPasswordError(unlockError)) {
        setError(true);
        setAttempts((count) => count + 1);
      } else {
        Alert.alert(
          'Import failed',
          unlockError instanceof Error ? unlockError.message : String(unlockError)
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Unlock statement" back="back">
      <Card>
        <View style={styles.fileRow}>
          <Lock size={22} color={colors.ink} />
          <View style={styles.fileBody}>
            <Text style={styles.fileName}>{pending.fileName}</Text>
            <Text style={styles.muted}>This file is password-protected</Text>
          </View>
        </View>
      </Card>

      <Text style={styles.label}>Statement password</Text>
      <TextInput
        value={password}
        onChangeText={(text) => {
          setPassword(text);
          setError(false);
        }}
        secureTextEntry
        autoFocus
        style={[styles.input, { borderColor: error ? colors.mine : colors.ink }]}
        accessibilityLabel="Statement password"
      />
      {error ? (
        <Text style={styles.error}>
          That password didn&apos;t open the file. Check the hint below and try again.
        </Text>
      ) : null}
      {attempts >= 5 ? (
        <Text style={styles.error}>
          Still stuck? Download the Excel/CSV version from your bank app instead.
        </Text>
      ) : null}

      <View style={styles.hint}>
        <Text style={styles.hintText}>
          <Text style={styles.hintBold}>
            Hint for {pending.bankId.toUpperCase()} {pending.accountType === 'card' ? 'cards' : 'accounts'}:
          </Text>{' '}
          {bankPasswordHint(pending.bankId)}
        </Text>
      </View>

      <Switch
        label={`Remember for ${pending.bankId.toUpperCase()}\nClear it any time in Settings.`}
        value={remember}
        onChange={setRemember}
      />

      <Button label={busy ? 'Unlocking…' : 'Unlock and read'} onPress={handleUnlock} disabled={busy} />

      <Text style={[styles.muted, styles.center]}>
        The file is opened on this phone only. We never upload it or keep an unlocked copy.
      </Text>
      <Text style={styles.tip}>
        <Text style={styles.hintBold}>Tip:</Text> most bank apps also let you download an Excel or
        CSV statement with no password. It&apos;s faster to import too.
      </Text>
    </Screen>
  );
}

function isPasswordError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return error.name === 'PasswordException' || /incorrect password/i.test(error.message);
}

const styles = StyleSheet.create({
  muted: { ...typeTokens.caption, color: colors.inkMuted },
  center: { textAlign: 'center' },
  fileRow: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  fileBody: { flex: 1, gap: 2 },
  fileName: { ...typeTokens.bodyStrong, color: colors.ink },
  label: { ...typeTokens.bodyStrong, color: colors.ink },
  input: {
    minHeight: 52,
    borderWidth: 2,
    borderRadius: radius.control,
    paddingHorizontal: space.m,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontSize: typeTokens.amount.fontSize,
  },
  error: { ...typeTokens.small, color: colors.mine, fontFamily: typeTokens.bodyStrong.fontFamily },
  hint: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: radius.control,
    padding: space.m,
  },
  hintText: { ...typeTokens.small, color: colors.ink },
  hintBold: { fontFamily: typeTokens.bodyStrong.fontFamily },
  tip: { ...typeTokens.small, color: colors.ink },
});
