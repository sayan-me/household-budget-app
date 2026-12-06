import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { Banner, Button, Card, Screen } from '../../../src/components';
import { continueWithMapping } from '../../../src/import/flow';
import { cellToString, mappingProblems } from '../../../src/import/table';
import { applyMapping } from '../../../src/import/importStatement';
import type { ColumnRole } from '../../../src/import/types';
import { useImportStore } from '../../../src/store/importStore';
import { colors, radius, space, type as typeTokens } from '../../../src/theme/tokens';

const ROLE_CYCLE: ColumnRole[] = ['date', 'description', 'amount', 'debit', 'credit', 'drcr', 'skip'];
const ROLE_LABELS: Record<ColumnRole, string> = {
  date: 'Date',
  description: 'Description',
  amount: 'Amount',
  debit: 'Debit',
  credit: 'Credit',
  drcr: 'Dr / Cr',
  time: 'Time',
  skip: 'Skip',
};

export default function MapScreen() {
  const pending = useImportStore((s) => s.pending);
  const clearPending = useImportStore((s) => s.clear);
  const parsed = pending?.parsed;
  const [mapping, setMapping] = useState<ColumnRole[]>(parsed?.suggestedMapping ?? []);
  const [busy, setBusy] = useState(false);

  if (!pending || !parsed) {
    return (
      <Screen title="Match the columns" back="back">
        <Text style={styles.muted}>No file selected. Pick a statement first.</Text>
        <Button label="Back to import" onPress={() => router.dismissTo('/import')} />
      </Screen>
    );
  }

  const problems = mappingProblems(mapping, parsed.table.rows.slice(0, 20));
  const valid = problems.blocking.length === 0;
  const previewRows = valid ? applyMapping(parsed, mapping, pending.accountId) : [];
  const spends = previewRows.filter((r) => r.direction === 'debit').length;
  const credits = previewRows.filter((r) => r.direction === 'credit').length;

  function cycleRole(index: number) {
    setMapping((current) => {
      const next = [...current];
      const role = next[index] ?? 'skip';
      next[index] = ROLE_CYCLE[(ROLE_CYCLE.indexOf(role) + 1) % ROLE_CYCLE.length];
      return next;
    });
  }

  async function handleImport() {
    if (!pending || !parsed || busy) return;
    setBusy(true);
    try {
      const result = await continueWithMapping(pending, parsed, mapping);
      if (result.kind === 'imported') {
        const message =
          result.added === 0
            ? `Nothing new in this file. All ${result.skipped} rows were already imported.`
            : result.skipped > 0
              ? `${result.added} rows · ${result.skipped} already imported, skipped`
              : `${result.added} rows imported`;
        Alert.alert('Import complete', message);
        clearPending();
        router.dismissTo('/import');
      }
    } catch (error) {
      Alert.alert('Import failed', error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title="Match the columns" back="back">
      <Banner
        tone="ours"
        body="First file from this account. Tell us which column is which. We'll remember it for next time."
      />
      <Text style={styles.muted}>
        {pending.fileName} · {parsed.table.rows.length} rows found
      </Text>

      {pending.accountLast4 &&
      parsed.statementLast4 &&
      pending.accountLast4 !== parsed.statementLast4 ? (
        <Banner
          tone="warn"
          body={`This looks like a statement for ••${parsed.statementLast4}, not ••${pending.accountLast4}. Check before importing.`}
        />
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator>
        <Card>
          <View style={styles.previewHeader}>
            {parsed.table.headers.map((header, index) => (
              <View key={`${header}-${index}`} style={styles.previewCol}>
                <Text style={styles.previewHeaderText} numberOfLines={1}>
                  {header || `Column ${index + 1}`}
                </Text>
                <Pressable
                  onPress={() => cycleRole(index)}
                  style={styles.roleButton}
                  accessibilityRole="button"
                  accessibilityLabel={`Column ${header}, currently ${ROLE_LABELS[mapping[index] ?? 'skip']}. Tap to change.`}
                >
                  <Text style={styles.roleButtonLabel}>{ROLE_LABELS[mapping[index] ?? 'skip']}</Text>
                </Pressable>
              </View>
            ))}
          </View>
          {parsed.table.rows.slice(0, 3).map((row, rowIndex) => (
            <View key={rowIndex} style={styles.previewRow}>
              {parsed.table.headers.map((_, colIndex) => (
                <Text key={colIndex} style={styles.previewCell} numberOfLines={1}>
                  {cellToString(row[colIndex])}
                </Text>
              ))}
            </View>
          ))}
        </Card>
      </ScrollView>

      {valid ? (
        <Text style={[styles.validation, { color: colors.good }]}>
          ✓ Looks right: {spends} spends and {credits} credits in the preview.
        </Text>
      ) : (
        problems.blocking.map((message) => (
          <Text key={message} style={[styles.validation, { color: colors.mine }]}>
            {message}
          </Text>
        ))
      )}
      {problems.warnings.map((message) => (
        <Banner key={message} tone="warn" body={message} />
      ))}

      <Button
        label={busy ? 'Importing…' : `Import ${parsed.table.rows.length} rows`}
        onPress={handleImport}
        disabled={!valid || busy}
      />
      <Text style={[styles.muted, styles.center]}>
        Rows already imported are skipped automatically.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  muted: { ...typeTokens.small, color: colors.inkMuted },
  center: { textAlign: 'center' },
  previewHeader: { flexDirection: 'row', gap: space.s, marginBottom: space.s },
  previewCol: { width: 110, gap: space.xs },
  previewHeaderText: { ...typeTokens.caption, color: colors.inkMuted, fontFamily: typeTokens.bodyStrong.fontFamily },
  roleButton: {
    minHeight: 36,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius.small,
    backgroundColor: colors.surface,
    paddingHorizontal: space.xs,
  },
  roleButtonLabel: { ...typeTokens.caption, color: colors.ink },
  previewRow: {
    flexDirection: 'row',
    gap: space.s,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingVertical: space.xs,
  },
  previewCell: { ...typeTokens.caption, color: colors.ink, width: 110 },
  validation: { ...typeTokens.small, fontFamily: typeTokens.bodyStrong.fontFamily },
});
