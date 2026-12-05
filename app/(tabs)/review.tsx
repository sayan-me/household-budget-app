import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { X } from 'lucide-react-native';

import { Button, Card, Chip, MoneyText, Row, Screen, ScopeButton } from '../../src/components';
import { commitReview, countReviewed, listCategories, listUnreviewed, undoReview } from '../../src/db/review';
import { formatINR } from '../../src/domain/money';
import { parseNarration } from '../../src/domain/narration';
import { formatShortDate, splitReviewQueue, sumPaise, type ReviewRow } from '../../src/domain/review';
import { colors, radius, size, space, type as typeTokens } from '../../src/theme/tokens';

type Scope = 'mine' | 'ours' | 'ignore';
type Category = { id: number; name: string };
interface Committed {
  ids: number[];
  // Set for a batch tag, so the banner can say what happened.
  batchLabel?: string;
  scope: Scope;
}

export default function ReviewScreen() {
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [reviewed, setReviewed] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [pulledOut, setPulledOut] = useState<Set<number>>(new Set());
  const [history, setHistory] = useState<Committed[]>([]);

  const reload = useCallback(() => {
    setRows(listUnreviewed());
    setReviewed(countReviewed());
    setCategories(listCategories());
  }, []);

  useFocusEffect(reload);

  const { small, needsYou } = useMemo(() => splitReviewQueue(rows, pulledOut), [rows, pulledOut]);
  const total = reviewed + rows.length;

  function commit(ids: number[], scope: Scope, categoryId: number | null, batchLabel?: string) {
    commitReview(ids, scope, categoryId);
    setHistory((h) => [...h, { ids, batchLabel, scope }]);
    reload();
  }

  function undo() {
    const last = history[history.length - 1];
    if (!last) return;
    undoReview(last.ids);
    setHistory((h) => h.slice(0, -1));
    reload();
  }

  const lastBatch = history[history.length - 1]?.batchLabel;
  const tally = { mine: 0, ours: 0, ignore: 0 };
  for (const h of history) tally[h.scope] += h.ids.length;

  if (total === 0) {
    return (
      <Screen title="Review spends">
        <Card>
          <Text style={styles.body}>Nothing to review yet. Import last month&apos;s statements first.</Text>
          <Button label="Import" onPress={() => router.push('/import')} />
        </Card>
      </Screen>
    );
  }

  return (
    <Screen title="Review spends" subtitle={`${reviewed} of ${total}`}>
      {lastBatch ? (
        <Card variant="good">
          <Text style={styles.body}>{lastBatch}</Text>
          <Button variant="link" label="Undo" onPress={undo} />
        </Card>
      ) : null}

      {small.length > 0 ? (
        <SmallBatch
          rows={small}
          categories={categories}
          onTag={(scope, category) =>
            commit(
              small.map((r) => r.id),
              scope,
              category.id,
              `✓ ${small.length} tagged as ${scope === 'mine' ? 'Mine' : 'Ours'} · ${category.name}`
            )
          }
          onPullOut={(id) => setPulledOut((s) => new Set(s).add(id))}
        />
      ) : null}

      {needsYou.length > 0 ? (
        <NeedsYouCard
          key={needsYou[0].id}
          row={needsYou[0]}
          remaining={needsYou.length - 1}
          categories={categories}
          canUndo={history.length > 0}
          onCommit={(scope, categoryId) => commit([needsYou[0].id], scope, categoryId)}
          onUndo={undo}
        />
      ) : null}

      {rows.length === 0 ? (
        <Card>
          <Text style={styles.cardTitle}>All caught up</Text>
          <Text style={styles.muted}>
            {tally.ours} Ours · {tally.mine} Mine · {tally.ignore} ignored
          </Text>
          <Text style={styles.muted}>
            Your choices are remembered per merchant, so next month most of these will be pre-filled.
          </Text>
          <Button label="Next: split savings" onPress={() => router.replace('/savings')} />
        </Card>
      ) : null}
    </Screen>
  );
}

// ------------------------------------------------------------------
// Small payments batch (screens.md §4 item 3)
// ------------------------------------------------------------------

function SmallBatch({
  rows,
  categories,
  onTag,
  onPullOut,
}: {
  rows: ReviewRow[];
  categories: Category[];
  onTag: (scope: 'mine' | 'ours', category: Category) => void;
  onPullOut: (id: number) => void;
}) {
  const [scope, setScope] = useState<'mine' | 'ours'>('ours');
  const [categoryName, setCategoryName] = useState('Daily spends');
  const [open, setOpen] = useState(false);
  const category = categories.find((c) => c.name === categoryName) ?? categories[0];

  return (
    <Card>
      <Text style={styles.cardTitle}>
        {rows.length} small payments under ₹200 · {formatINR(sumPaise(rows))}
      </Text>
      <Text style={styles.muted}>Mostly UPI to shops and QR codes</Text>

      <View style={styles.scopeGrid}>
        <View style={styles.flex}>
          <ScopeButton scope="mine" suggested={scope === 'mine'} onPress={() => setScope('mine')} />
        </View>
        <View style={styles.flex}>
          <ScopeButton scope="ours" suggested={scope === 'ours'} onPress={() => setScope('ours')} />
        </View>
      </View>

      <CategoryChips categories={categories} selected={categoryName} onSelect={setCategoryName} />

      {category ? <Button label={`Tag all ${rows.length}`} onPress={() => onTag(scope, category)} /> : null}
      <Button variant="link" label={open ? 'Hide them' : 'Look through them'} onPress={() => setOpen(!open)} />

      {open
        ? rows.map((row) => {
            const parsed = parseNarration(row.description);
            return (
              <Row
                key={row.id}
                title={parsed.payee}
                subtitle={[formatShortDate(row.date), parsed.note ? `“${parsed.note}”` : parsed.channelLabel].join(' · ')}
                right={
                  <View style={styles.rowRight}>
                    <MoneyText paise={row.amountPaise} style={styles.rowAmount} />
                    <Pressable
                      onPress={() => onPullOut(row.id)}
                      style={styles.iconButton}
                      accessibilityRole="button"
                      accessibilityLabel={`Take ${parsed.payee} out of the batch`}
                    >
                      <X size={18} color={colors.inkMuted} />
                    </Pressable>
                  </View>
                }
              />
            );
          })
        : null}
    </Card>
  );
}

// ------------------------------------------------------------------
// Needs you: one card at a time (screens.md §4 item 5)
// ------------------------------------------------------------------

function NeedsYouCard({
  row,
  remaining,
  categories,
  canUndo,
  onCommit,
  onUndo,
}: {
  row: ReviewRow;
  remaining: number;
  categories: Category[];
  canUndo: boolean;
  onCommit: (scope: Scope, categoryId: number | null) => void;
  onUndo: () => void;
}) {
  const parsed = parseNarration(row.description);
  const [categoryName, setCategoryName] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const categoryId = categories.find((c) => c.name === categoryName)?.id ?? null;

  return (
    <View style={styles.needsYou}>
      <Text style={styles.overline}>Needs you · {remaining} more after this</Text>
      <Card>
        <View style={styles.headline}>
          <Text style={[styles.payee, styles.flex]}>{parsed.payee}</Text>
          <MoneyText paise={row.amountPaise} style={styles.payee} />
        </View>
        <Text style={styles.muted}>
          {formatShortDate(row.date)} · {row.accountName} · {parsed.channelLabel}
        </Text>

        {parsed.note ? (
          <View style={styles.box}>
            <Text style={styles.body}>Your note: “{parsed.note}”</Text>
          </View>
        ) : null}

        <View style={styles.box}>
          <Text style={styles.small}>New merchant, nothing remembered yet. Pick once and it sticks.</Text>
        </View>

        <Pressable
          onPress={() => setShowRaw(!showRaw)}
          style={styles.disclosure}
          accessibilityRole="button"
          accessibilityState={{ expanded: showRaw }}
        >
          <Text style={styles.link}>{showRaw ? 'Hide bank text' : 'Show bank text'}</Text>
        </Pressable>
        {showRaw ? (
          <Text style={styles.raw} selectable>
            {row.description}
          </Text>
        ) : null}

        <Text style={styles.label}>Category</Text>
        <CategoryChips categories={categories} selected={categoryName} onSelect={setCategoryName} />
      </Card>

      <View style={styles.scopeGrid}>
        <View style={styles.flex}>
          <ScopeButton scope="mine" suggested={false} onPress={() => onCommit('mine', categoryId)} />
        </View>
        <View style={styles.flex}>
          <ScopeButton scope="ours" suggested={false} onPress={() => onCommit('ours', categoryId)} />
        </View>
      </View>
      <View style={styles.footerRow}>
        <Pressable
          onPress={onUndo}
          disabled={!canUndo}
          style={styles.textButton}
          accessibilityRole="button"
          accessibilityState={{ disabled: !canUndo }}
        >
          <Text style={[styles.link, !canUndo && styles.disabled]}>← Undo</Text>
        </Pressable>
        <Text style={[styles.caption, styles.flex, styles.center]}>Mine stays on this phone · Ours is shared</Text>
        <Pressable onPress={() => onCommit('ignore', null)} style={styles.textButton} accessibilityRole="button">
          <Text style={styles.link}>Ignore</Text>
        </Pressable>
      </View>
    </View>
  );
}

function CategoryChips({
  categories,
  selected,
  onSelect,
}: {
  categories: Category[];
  selected: string | null;
  onSelect: (name: string) => void;
}) {
  return (
    <View style={styles.chips}>
      {categories.map((c) => (
        <Chip key={c.id} label={c.name} selected={c.name === selected} onPress={() => onSelect(c.name)} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  body: { ...typeTokens.body, color: colors.ink },
  small: { ...typeTokens.small, color: colors.ink },
  caption: { ...typeTokens.caption, color: colors.inkMuted },
  muted: { ...typeTokens.small, color: colors.inkMuted },
  cardTitle: { ...typeTokens.bodyStrong, color: colors.ink },
  overline: { ...typeTokens.overline, color: colors.inkMuted },
  label: { ...typeTokens.small, fontFamily: typeTokens.bodyStrong.fontFamily, color: colors.ink, marginTop: space.s },
  link: { ...typeTokens.bodyStrong, color: colors.ours },
  disabled: { color: colors.inkMuted },
  payee: { ...typeTokens.amount, color: colors.ink },
  headline: { flexDirection: 'row', alignItems: 'flex-start', gap: space.m },
  needsYou: { gap: space.m },
  box: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: radius.small,
    padding: space.m,
    marginTop: space.s,
  },
  disclosure: { minHeight: size.touch, justifyContent: 'center' },
  raw: { ...typeTokens.caption, color: colors.inkMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginVertical: space.s },
  scopeGrid: { flexDirection: 'row', gap: space.m, marginVertical: space.s },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  textButton: { minHeight: size.touch, minWidth: size.touch, justifyContent: 'center', paddingHorizontal: space.xs },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  rowAmount: { ...typeTokens.bodyStrong, color: colors.ink },
  iconButton: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
});
