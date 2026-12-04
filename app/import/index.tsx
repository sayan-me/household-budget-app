import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { and, eq, isNull, sql } from 'drizzle-orm';

import { Button, Card, Screen } from '../../src/components';
import { getDb } from '../../src/db';
import { accounts, transactions } from '../../src/db/schema';
import { pickStatementFile } from '../../src/import/file';
import { parseStatement, PasswordRequiredError } from '../../src/import/importStatement';
import { continueWithParsed } from '../../src/import/flow';
import { getSavedStatementPassword } from '../../src/import/passwords';
import { useImportStore, PendingImport } from '../../src/store/importStore';
import { colors, radius, space, type as typeTokens } from '../../src/theme/tokens';

type AccountRow = typeof accounts.$inferSelect & { rowCount: number };

export default function ImportIndexScreen() {
  const [rows, setRows] = useState<AccountRow[]>([]);
  const [unreviewedCount, setUnreviewedCount] = useState(0);
  const [readingId, setReadingId] = useState<number | null>(null);
  const setPending = useImportStore((s) => s.setPending);
  const clearPending = useImportStore((s) => s.clear);
  const month = new Date().toLocaleString('en-US', { month: 'long' });

  const refresh = useCallback(() => {
    // Drop any picked bytes/parsed tables from a finished or cancelled import.
    clearPending();
    const db = getDb();
    const list = db.select().from(accounts).all();
    setRows(
      list.map((account) => {
        const count = db
          .select({ count: sql<number>`count(*)` })
          .from(transactions)
          .where(eq(transactions.accountId, account.id))
          .get();
        return { ...account, rowCount: count?.count ?? 0 };
      })
    );

    const unreviewed = db
      .select({ count: sql<number>`count(*)` })
      .from(transactions)
      .where(and(isNull(transactions.reviewedAt), eq(transactions.direction, 'debit')))
      .get();
    setUnreviewedCount(unreviewed?.count ?? 0);
  }, [clearPending]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  async function afterParse(pending: PendingImport, parsed: Awaited<ReturnType<typeof parseStatement>>) {
    const withParsed = { ...pending, parsed };
    setPending(withParsed);
    const result = await continueWithParsed(withParsed, parsed);
    if (result.kind === 'needsMapping') {
      router.push(`/import/${pending.accountId}/map`);
      return;
    }
    reportResult(result.added, result.skipped);
    refresh();
  }

  async function handleAddFile(account: AccountRow) {
    const picked = await pickStatementFile();
    if (!picked) return;

    const pending: PendingImport = {
      accountId: account.id,
      accountName: account.name,
      accountType: account.type,
      accountLast4: account.name.match(/(\d{4})\s*$/)?.[1],
      bankId: account.bankId,
      fileName: picked.name,
      bytes: picked.bytes,
      parsed: null,
      unlockError: false,
    };
    setPending(pending);
    setReadingId(account.id);

    try {
      const parsed = await parseStatement(picked.name, picked.bytes);
      await afterParse(pending, parsed);
    } catch (error) {
      if (error instanceof PasswordRequiredError) {
        const savedPassword = await getSavedStatementPassword(account.bankId);
        if (savedPassword) {
          try {
            const parsed = await parseStatement(picked.name, picked.bytes, savedPassword);
            await afterParse(pending, parsed);
            return;
          } catch {
            setPending({ ...pending, unlockError: true });
          }
        }
        router.push(`/import/${account.id}/unlock`);
        return;
      }
      Alert.alert('Import failed', error instanceof Error ? error.message : String(error));
    } finally {
      setReadingId(null);
    }
  }

  const allDone = rows.length > 0 && rows.every((row) => row.rowCount > 0);

  return (
    <Screen title={`Import ${month}`} back="back">
      <Text style={styles.intro}>
        Download last month&apos;s statement from each bank app (CSV, Excel or PDF), then add it
        here.
      </Text>
      <Text style={styles.formats}>CSV · Excel .xls · Excel .xlsx · PDF</Text>

      <Text style={styles.section}>Your accounts</Text>
      <Card variant="list">
        {rows.length === 0 ? (
          <Text style={styles.empty}>No accounts yet. Add one to get started.</Text>
        ) : (
          rows.map((account, index) => (
            <View
              key={account.id}
              style={[styles.accountRow, index < rows.length - 1 && styles.accountDivider]}
            >
              <View style={styles.accountBody}>
                <Text style={styles.accountName}>
                  {account.name}
                  {account.isEmiAccount ? '  · EMI account' : ''}
                </Text>
                <Text style={styles.accountSub}>
                  {account.rowCount > 0
                    ? `✓ Done · ${account.rowCount} rows`
                    : 'Not imported yet'}
                  {account.isEmiAccount ? ' · All debits count as loan EMIs' : ''}
                </Text>
              </View>
              <Pressable
                onPress={() => handleAddFile(account)}
                style={styles.addFile}
                disabled={readingId !== null}
                accessibilityRole="button"
                accessibilityLabel={`Add file for ${account.name}`}
              >
                {readingId === account.id ? (
                  <View style={styles.reading}>
                    <ActivityIndicator size="small" color={colors.surface} />
                    <Text style={styles.addFileLabel}>Reading…</Text>
                  </View>
                ) : (
                  <Text style={styles.addFileLabel}>Add file</Text>
                )}
              </Pressable>
            </View>
          ))
        )}
      </Card>

      <Pressable
        onPress={() => router.push('/settings/accounts/new')}
        style={styles.addAccount}
        accessibilityRole="button"
      >
        <Text style={styles.addAccountLabel}>+ Add account or card</Text>
      </Pressable>

      <Text style={styles.section}>Partner</Text>
      <Card>
        <Text style={styles.partnerTitle}>Not started</Text>
        <Text style={styles.accountSub}>
          Partner imports on their own phone. You only see whether they&apos;re done.
        </Text>
      </Card>

      {allDone ? (
        <Button
          label={`Next: review ${unreviewedCount} spends`}
          onPress={() => router.push('/(tabs)/review')}
        />
      ) : null}
    </Screen>
  );
}

function reportResult(added: number, skipped: number) {
  const message =
    added === 0
      ? `Nothing new in this file. All ${skipped} rows were already imported.`
      : skipped > 0
        ? `${added} rows · ${skipped} already imported, skipped`
        : `${added} rows imported`;
  Alert.alert('Import complete', message);
}

const styles = StyleSheet.create({
  intro: { ...typeTokens.small, color: colors.inkMuted },
  formats: { ...typeTokens.caption, color: colors.inkMuted },
  section: { ...typeTokens.bodyStrong, color: colors.ink, marginTop: space.s },
  empty: { ...typeTokens.small, color: colors.inkMuted, paddingVertical: space.m },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: space.m,
  },
  accountDivider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  accountBody: { flex: 1 },
  accountName: { ...typeTokens.bodyStrong, color: colors.ink },
  accountSub: { ...typeTokens.caption, color: colors.inkMuted, marginTop: 2 },
  addFile: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: space.m,
    borderRadius: radius.small,
    backgroundColor: colors.ink,
  },
  addFileLabel: { ...typeTokens.small, color: colors.surface, fontFamily: typeTokens.bodyStrong.fontFamily },
  reading: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  addAccount: {
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    borderRadius: radius.control,
  },
  addAccountLabel: { ...typeTokens.small, color: colors.ink, fontFamily: typeTokens.bodyStrong.fontFamily },
  partnerTitle: { ...typeTokens.bodyStrong, color: colors.ink, marginBottom: space.xs },
});
