import { useState } from 'react';
import { router } from 'expo-router';
import Papa from 'papaparse';
import { StyleSheet, Text, View } from 'react-native';

import { Banner, Button, Card, Chip, MoneyText, Row, Screen, WeightDots } from '../../src/components';
import { addFund, listFunds } from '../../src/db/household';
import { guessFundColumns, parseFundSheet, type FundColumns, type SheetFund } from '../../src/domain/fundSheet';
import { decodeCsvBytes } from '../../src/import/importStatement';
import { pickStatementFile } from '../../src/import/file';
import { colors, space, type as typeTokens } from '../../src/theme/tokens';

type Field = keyof FundColumns;
const FIELDS: { field: Field; label: string }[] = [
  { field: 'name', label: 'Name' },
  { field: 'weight', label: 'Weight' },
  { field: 'target', label: 'Target' },
  { field: 'balance', label: 'Balance' },
];

// Import funds from the owner's sheet (CSV export). One screen: pick the file,
// check which column is which, import. Fund names that already exist are skipped.
export default function ImportFundsScreen() {
  const [rows, setRows] = useState<string[][] | null>(null);
  const [cols, setCols] = useState<FundColumns | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pick() {
    setError(null);
    const file = await pickStatementFile();
    if (!file) return;
    const parsed = Papa.parse<string[]>(decodeCsvBytes(file.bytes), { skipEmptyLines: true }).data;
    if (!/\.csv$/i.test(file.name) || parsed.length < 2) {
      setError('Export the sheet as CSV (File › Download › Comma-separated values) and pick that file.');
      return;
    }
    setRows(parsed);
    setCols(guessFundColumns(parsed[0]));
  }

  const headers = rows?.[0] ?? [];
  const existing = new Set(listFunds({ includeArchived: true }).map((f) => f.data.name.toLowerCase()));
  const result = rows && cols ? parseFundSheet(rows, cols) : null;
  const fresh: SheetFund[] = result ? result.funds.filter((f) => !f.problem && !existing.has(f.name.toLowerCase())) : [];

  function save() {
    fresh.forEach(({ problem: _problem, ...f }, i) => addFund({ ...f, kind: 'normal', ownerId: null, sortOrder: existing.size + i }));
    router.back();
  }

  return (
    <Screen
      title="Import funds from my sheet"
      back="back"
      footer={rows ? <Button label={`Import ${fresh.length} funds`} disabled={fresh.length === 0} onPress={save} /> : undefined}
    >
      {!rows ? (
        <Card>
          <Text style={styles.body}>
            Export your funds sheet as CSV with a row per fund: its name, and if you have them, weight (1 to 3), monthly target and balance today.
          </Text>
          <Button label="Pick CSV file" onPress={() => void pick()} />
          {error ? <Banner tone="warn" body={error} /> : null}
        </Card>
      ) : (
        <>
          {FIELDS.map(({ field, label }) => (
            <View key={field} style={styles.field}>
              <Text style={styles.label}>{label}</Text>
              <View style={styles.chips}>
                {field !== 'name' ? (
                  <Chip label="None" selected={cols?.[field] === null} onPress={() => setCols({ ...cols!, [field]: null })} />
                ) : null}
                {headers.map((h, i) => (
                  <Chip key={`${h}-${i}`} label={h || `Column ${i + 1}`} selected={cols?.[field] === i} onPress={() => setCols({ ...cols!, [field]: i })} />
                ))}
              </View>
            </View>
          ))}
          <Text style={styles.section}>Preview</Text>
          <Card variant="list">
            {result?.funds.map((f, i) => (
              <Row
                key={`${f.name}-${i}`}
                left={<WeightDots weight={f.weight} />}
                title={f.name}
                subtitle={f.problem ?? (existing.has(f.name.toLowerCase()) ? 'Already a fund, skipped' : undefined)}
                right={<MoneyText paise={f.openingPaise} style={styles.body} />}
                divider={i < (result?.funds.length ?? 0) - 1}
              />
            ))}
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...typeTokens.body, color: colors.ink },
  label: { ...typeTokens.small, color: colors.inkMuted },
  section: { ...typeTokens.overline, color: colors.inkMuted, marginTop: space.s },
  field: { gap: space.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
});
