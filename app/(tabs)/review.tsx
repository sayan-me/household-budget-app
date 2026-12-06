import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { X } from 'lucide-react-native';

import { Banner, Button, Card, Chip, MoneyText, Row, Screen, ScopeButton, ScopePill } from '../../src/components';
import {
  acceptPrefilled,
  addCategory,
  addLabel,
  commitReview,
  listAutoSorted,
  sendToReview,
  type ReviewUndo,
  deleteCategory,
  deleteLabel,
  countReviewed,
  listCategories,
  listLabels,
  listUnreviewed,
  renameCategory,
  renameLabel,
  undoReview,
} from '../../src/db/review';
import { listFunds, type Fund } from '../../src/db/household';
import { fundDisplayName } from '../../src/domain/funds';
import { getDeviceId } from '../../src/sync/household';
import { checkNewCategory, checkNewLabel, checkRename, FALLBACK_CATEGORY } from '../../src/domain/categories';
import { formatINR } from '../../src/domain/money';
import { parseNarration } from '../../src/domain/narration';
import {
  confirmationText,
  flipScope,
  formatShortDate,
  hintFor,
  NO_CATEGORY_WARNING,
  prefilledSubtitle,
  fundFitsScope,
  FUND_NEEDS_MINE,
  FUND_NEEDS_OURS,
  reviewStep,
  shouldWarnNoCategory,
  splitReviewQueue,
  sumPaise,
  type ReviewRow,
} from '../../src/domain/review';
import { sortedBannerTitle, summariseSorted, type AutoSortedRow, type SortedLine } from '../../src/domain/sorted';
import { colors, radius, size, space, type as typeTokens } from '../../src/theme/tokens';
import { hapticSaved, hapticWarning } from '../../src/ui/haptics';

type Scope = 'mine' | 'ours' | 'ignore';
type Category = { id: number; name: string };
/** Creates (or finds) a category or label from typed text, or says what's wrong. */
type CreateItem = (input: string) => { item: Category } | { error: string };
/** What the category and label pickers need, passed down as one bundle. */
/** Rename/delete for one list (categories or labels). */
interface Editor {
  canEdit: (item: Category) => boolean;
  rename: (id: number, input: string) => { item: Category } | { error: string };
  remove: (id: number) => void;
}
interface Pickers {
  categories: Category[];
  labels: Category[];
  createCategory: CreateItem;
  createLabel: CreateItem;
  editCategory: Editor;
  editLabel: Editor;
}
interface Committed {
  undo: ReviewUndo;
  /** For the done-state tally: how many rows went to each scope. */
  counts: Record<Scope, number>;
}
/** One line in the action bar: what was just saved, or a warning. */
type Notice = { tone: 'good' | 'warn'; text: string } | null;

export default function ReviewScreen() {
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [reviewed, setReviewed] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [labels, setLabels] = useState<Category[]>([]);
  const [pulledOut, setPulledOut] = useState<Set<number>>(new Set());
  const [history, setHistory] = useState<Committed[]>([]);
  // Choices for the item on screen. Reset whenever that item changes.
  const [categoryName, setCategoryName] = useState<string | null>(null);
  const [labelNames, setLabelNames] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState<Notice>(null);
  const [warnedFor, setWarnedFor] = useState<'mine' | 'ours' | null>(null);
  // Pre-filled rows whose pill was tapped: id → the flipped scope.
  const [flips, setFlips] = useState<Map<number, Scope>>(new Map());
  const [sorted, setSorted] = useState<AutoSortedRow[]>([]);
  // "Paid from a fund?": shared funds plus this phone's own guilt-free fund.
  const [funds, setFunds] = useState<Fund[]>([]);
  const [fundKey, setFundKey] = useState<string | null>(null);
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => {
    void getDeviceId().then(setMe);
  }, []);

  const reload = useCallback(() => {
    setRows(listUnreviewed());
    setSorted(listAutoSorted());
    setReviewed(countReviewed());
    setCategories(listCategories());
    setLabels(listLabels());
    setFunds(listFunds());
  }, []);

  useFocusEffect(reload);

  const { prefilled, small, needsYou } = useMemo(() => splitReviewQueue(rows, pulledOut), [rows, pulledOut]);
  const total = reviewed + rows.length;

  // One thing on screen at a time, so the fixed action bar always means "this".
  // Single spends come first: they're the bigger amounts where the details
  // (payee, date, note) decide Mine or Ours. The small-payments batch is the
  // quick mop-up at the end.
  // Pre-filled from last time comes first: one "Accept all" clears most rows.
  const step = reviewStep(small.length, needsYou.length, prefilled.length);
  const current = step === 'card' ? needsYou[0] : null;
  const itemKey = step === 'batch' || step === 'prefilled' ? step : current ? `row-${current.id}` : 'done';

  const [shownKey, setShownKey] = useState(itemKey);
  if (shownKey !== itemKey) {
    // New item on screen: batch defaults to "Daily spends"; a single card
    // starts with the category the classifier pre-set (Fees, Fuel) or none.
    setShownKey(itemKey);
    setCategoryName(itemKey === 'batch' ? 'Daily spends' : (current?.categoryName ?? null));
    setLabelNames(new Set());
    setWarnedFor(null);
    setFundKey(itemKey === 'batch' ? null : (current?.remembered?.fundKey ?? null));
  }

  const pickableFunds = funds.filter((f) => f.data.kind === 'normal' || f.data.ownerId === me);
  const fundById = new Map(funds.map((f) => [f.id, f]));
  const chosenFund = fundKey ? (fundById.get(fundKey) ?? null) : null;

  function pickCategory(name: string | null) {
    setCategoryName(name);
    setWarnedFor(null);
    if (notice?.tone === 'warn') setNotice(null);
  }

  function saved(undo: ReviewUndo, counts: Partial<Record<Scope, number>>, message: string) {
    setHistory((h) => [...h, { undo, counts: { mine: 0, ours: 0, ignore: 0, ...counts } }]);
    setNotice({ tone: 'good', text: message });
    hapticSaved();
    reload();
  }

  /** Batch: no merchant memory (one-off QR payees). Single card: remember the merchant. */
  function commit(ids: number[], scope: Scope, message: string, remember: boolean, fund: string | null = null) {
    const categoryId = categories.find((c) => c.name === categoryName)?.id ?? null;
    const undo = commitReview(ids, scope, categoryId, scope === 'ignore' ? [] : labelIdsFor(labels, labelNames), {
      remember,
      fundKey: fund,
    });
    saved(undo, { [scope]: ids.length }, message);
  }

  function acceptAll() {
    const items = prefilled.map((r) => {
      const scope = flips.get(r.id) ?? r.remembered!.scope;
      const fund = r.remembered!.fundKey ? fundById.get(r.remembered!.fundKey) : undefined;
      const fundKeyForRow = fund && fundFitsScope(fund.data.kind, scope) ? fund.id : null;
      return { id: r.id, scope, categoryId: r.remembered!.categoryId, fundKey: fundKeyForRow, flipped: flips.has(r.id) };
    });
    const counts: Record<Scope, number> = { mine: 0, ours: 0, ignore: 0 };
    for (const i of items) counts[i.scope]++;
    const undo = acceptPrefilled(items);
    setFlips(new Map());
    saved(undo, counts, '✓ Accepted. Changed your mind? Undo brings them back.');
  }

  function flip(row: ReviewRow) {
    const next = new Map(flips);
    next.set(row.id, flipScope(flips.get(row.id) ?? row.remembered!.scope));
    setFlips(next);
  }

  function reviewIt(id: number) {
    sendToReview(id);
    setNotice({ tone: 'good', text: 'Moved to review. It will come up as a card.' });
    reload();
  }

  function act(scope: Scope) {
    if (step === 'batch') {
      commit(
        small.map((r) => r.id),
        scope,
        confirmationText({ count: small.length }, scope, categoryName),
        false
      );
    } else if (current) {
      if (shouldWarnNoCategory(scope, categoryName, warnedFor)) {
        setWarnedFor(scope as 'mine' | 'ours');
        setNotice({ tone: 'warn', text: NO_CATEGORY_WARNING });
        hapticWarning();
        return;
      }
      if (chosenFund && scope !== 'ignore' && !fundFitsScope(chosenFund.data.kind, scope)) {
        setNotice({ tone: 'warn', text: chosenFund.data.kind === 'guilt_free' ? FUND_NEEDS_MINE : FUND_NEEDS_OURS });
        hapticWarning();
        return;
      }
      const payee = parseNarration(current.description).payee;
      commit(
        [current.id],
        scope,
        confirmationText({ payee }, scope, scope === 'ignore' ? null : categoryName),
        true,
        scope === 'ignore' ? null : (chosenFund?.id ?? null)
      );
    }
  }

  function undo() {
    const last = history[history.length - 1];
    if (!last) return;
    undoReview(last.undo);
    setHistory((h) => h.slice(0, -1));
    setNotice({ tone: 'good', text: '↩ Undone' });
    reload();
  }

  const pickers: Pickers = {
    categories,
    labels,
    createCategory: (input) => {
      const check = checkNewCategory(input, categories);
      if (!check.ok) return { error: check.error };
      const item = check.existingId !== null ? { id: check.existingId, name: check.name } : addCategory(check.name);
      setCategories(listCategories());
      return { item };
    },
    createLabel: (input) => {
      const check = checkNewLabel(input, labels);
      if (!check.ok) return { error: check.error };
      const item = check.existingId !== null ? { id: check.existingId, name: check.name } : addLabel(check.name);
      setLabels(listLabels());
      return { item };
    },
    editCategory: {
      canEdit: (c) => c.name !== FALLBACK_CATEGORY,
      rename: (id, input) => {
        const check = checkRename(input, categories, id);
        if (!check.ok) return { error: check.error };
        renameCategory(id, check.name);
        setCategories(listCategories());
        return { item: { id, name: check.name } };
      },
      remove: (id) => {
        deleteCategory(id);
        setCategories(listCategories());
      },
    },
    editLabel: {
      canEdit: () => true,
      rename: (id, input) => {
        const check = checkRename(input, labels, id);
        if (!check.ok) return { error: check.error };
        renameLabel(id, check.name);
        setLabels(listLabels());
        return { item: { id, name: check.name } };
      },
      remove: (id) => {
        deleteLabel(id);
        setLabels(listLabels());
      },
    },
  };

  const tally = { mine: 0, ours: 0, ignore: 0 };
  for (const h of history) {
    tally.mine += h.counts.mine;
    tally.ours += h.counts.ours;
    tally.ignore += h.counts.ignore;
  }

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

  const choices = (
    <CategoryAndLabels
      pickers={pickers}
      categoryName={categoryName}
      onCategory={pickCategory}
      labelNames={labelNames}
      onLabels={setLabelNames}
    />
  );

  return (
    <Screen
      title="Review spends"
      subtitle={`${reviewed} of ${total}`}
      bottomInset={false}
      scrollKey={itemKey}
      footer={
        step === 'done' ? undefined : step === 'prefilled' ? (
          <AcceptBar
            count={prefilled.length}
            notice={notice}
            canUndo={history.length > 0}
            onAccept={acceptAll}
            onUndo={undo}
          />
        ) : (
          <ActionBar
            prompt={step === 'batch' ? `Tag all ${small.length} small payments as` : null}
            notice={notice}
            suggested={
              step === 'batch' ? 'ours' : chosenFund ? (chosenFund.data.kind === 'guilt_free' ? 'mine' : 'ours') : null
            }
            canUndo={history.length > 0}
            onScope={act}
            onUndo={undo}
            right={
              step === 'batch' ? null : { label: 'Ignore', onPress: () => act('ignore') }
            }
          />
        )
      }
    >
      {step !== 'done' && sorted.length > 0 ? <SortedBanner rows={sorted} onReviewIt={reviewIt} /> : null}

      {step === 'prefilled' ? (
        <PrefilledList
          rows={prefilled}
          flips={flips}
          onFlip={flip}
          fundName={(row, scope) => {
            const f = row.remembered?.fundKey ? fundById.get(row.remembered.fundKey) : undefined;
            return f && fundFitsScope(f.data.kind, scope) ? fundDisplayName(f.data, me) : null;
          }}
        />
      ) : null}

      {step === 'batch' ? (
        <SmallBatch rows={small} onPullOut={(id) => setPulledOut((s) => new Set(s).add(id))}>
          {choices}
        </SmallBatch>
      ) : null}

      {current ? (
        <NeedsYouCard key={current.id} row={current} remaining={needsYou.length - 1}>
          {choices}
          {pickableFunds.length ? (
            <FundPicker
              funds={pickableFunds}
              value={fundKey}
              me={me}
              onChange={(key) => {
                setFundKey(key);
                if (notice?.tone === 'warn') setNotice(null);
              }}
            />
          ) : null}
        </NeedsYouCard>
      ) : null}

      {step === 'done' ? (
        <Card>
          {notice ? (
            <Text style={styles.muted} testID="review-notice" accessibilityLiveRegion="polite">
              {notice.text}
            </Text>
          ) : null}
          <Text style={styles.cardTitle}>All caught up</Text>
          <Text style={styles.muted}>
            {tally.ours} Ours · {tally.mine} Mine · {tally.ignore} ignored
          </Text>
          <Text style={styles.muted}>
            Your choices are remembered per merchant, so next month most of these will be pre-filled.
          </Text>
          <Button label="Next: split savings" onPress={() => router.replace('/savings')} />
          {history.length > 0 ? <Button variant="link" label="← Undo" onPress={undo} /> : null}
        </Card>
      ) : null}
    </Screen>
  );
}

// ------------------------------------------------------------------
// Fixed action bar: the same Mine / Ours / Undo / tip / Ignore for whichever
// item is on screen, always in the same place above the tab bar.
// ------------------------------------------------------------------

function ActionBar({
  prompt,
  notice,
  suggested,
  canUndo,
  onScope,
  onUndo,
  right,
}: {
  prompt: string | null;
  notice: Notice;
  suggested: 'mine' | 'ours' | null;
  canUndo: boolean;
  onScope: (scope: Scope) => void;
  onUndo: () => void;
  right: { label: string; onPress: () => void } | null;
}) {
  return (
    <View style={styles.actionBar}>
      {notice ? (
        // A live region, so screen readers announce what was saved.
        <View
          style={[styles.notice, notice.tone === 'warn' ? styles.noticeWarn : styles.noticeGood]}
          accessibilityLiveRegion="polite"
          accessibilityRole={notice.tone === 'warn' ? 'alert' : 'text'}
          testID="review-notice"
        >
          <Text style={[styles.small, notice.tone === 'warn' ? styles.noticeWarnText : styles.noticeGoodText]}>
            {notice.text}
          </Text>
        </View>
      ) : null}
      {prompt ? <Text style={[styles.caption, styles.center]}>{prompt}</Text> : null}
      <View style={styles.scopeGrid}>
        <View style={styles.flex}>
          <ScopeButton scope="mine" suggested={suggested === 'mine'} onPress={() => onScope('mine')} />
        </View>
        <View style={styles.flex}>
          <ScopeButton scope="ours" suggested={suggested === 'ours'} onPress={() => onScope('ours')} />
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
        {right ? (
          <Pressable onPress={right.onPress} style={styles.textButton} accessibilityRole="button">
            <Text style={styles.link}>{right.label}</Text>
          </Pressable>
        ) : (
          <View style={styles.textButton} />
        )}
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// Pre-filled from last time (screens.md §4 item 4)
// ------------------------------------------------------------------

const SCOPE_WORD: Record<Scope, string> = { mine: 'Mine', ours: 'Ours', ignore: 'Ignore' };

function PrefilledList({
  rows,
  flips,
  onFlip,
  fundName,
}: {
  rows: ReviewRow[];
  flips: ReadonlyMap<number, Scope>;
  onFlip: (row: ReviewRow) => void;
  fundName: (row: ReviewRow, scope: Scope) => string | null;
}) {
  return (
    <View style={styles.needsYou}>
      <View>
        <Text style={styles.overline}>Pre-filled from last time · {rows.length}</Text>
        <Text style={styles.caption}>tap a tag to flip it</Text>
      </View>
      <Card variant="list">
        {rows.map((row, index) => {
          const scope = flips.get(row.id) ?? row.remembered!.scope;
          const payee = parseNarration(row.description).payee;
          return (
            <Row
              key={row.id}
              title={payee}
              subtitle={prefilledSubtitle(row, scope, fundName(row, scope))}
              divider={index < rows.length - 1}
              right={
                <View style={styles.rowRight}>
                  <MoneyText paise={row.amountPaise} style={styles.rowAmount} />
                  <ScopePill
                    scope={scope}
                    onPress={() => onFlip(row)}
                    accessibilityLabel={`${payee}: ${SCOPE_WORD[scope]}. Tap to switch to ${SCOPE_WORD[flipScope(scope)]}`}
                  />
                </View>
              }
            />
          );
        })}
      </Card>
    </View>
  );
}

function AcceptBar({
  count,
  notice,
  canUndo,
  onAccept,
  onUndo,
}: {
  count: number;
  notice: Notice;
  canUndo: boolean;
  onAccept: () => void;
  onUndo: () => void;
}) {
  return (
    <View style={styles.actionBar}>
      {notice ? (
        <View style={[styles.notice, styles.noticeGood]} accessibilityLiveRegion="polite" testID="review-notice">
          <Text style={[styles.small, styles.noticeGoodText]}>{notice.text}</Text>
        </View>
      ) : null}
      <Button label={`Accept all ${count}`} onPress={onAccept} />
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
        <View style={styles.textButton} />
      </View>
    </View>
  );
}

// ------------------------------------------------------------------
// Sorted for you (screens.md §4 item 2): what the classifier kept out of
// review, with a way to send any row back if it guessed wrong.
// ------------------------------------------------------------------

function SortedBanner({ rows, onReviewIt }: { rows: AutoSortedRow[]; onReviewIt: (id: number) => void }) {
  const [open, setOpen] = useState(false);
  const [openLine, setOpenLine] = useState<SortedLine['group'] | null>(null);
  const { total, lines } = summariseSorted(rows);

  return (
    <View>
      <Pressable
        onPress={() => setOpen(!open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityHint="Shows what was sorted"
      >
        <Banner tone="good" body={`${sortedBannerTitle(total)} · ${open ? 'hide' : 'see what'}`} />
      </Pressable>
      {open ? (
        <Card variant="list">
          {lines.map((line, index) => (
            <View key={line.group}>
              <Row
                title={line.text}
                subtitle={openLine === line.group ? 'Tap a row’s “Review it” if we got it wrong' : undefined}
                onPress={() => setOpenLine(openLine === line.group ? null : line.group)}
                divider={index < lines.length - 1 || openLine === line.group}
              />
              {openLine === line.group
                ? line.rows.map((row) => {
                    const payee = parseNarration(row.description).payee;
                    return (
                      <Row
                        key={row.id}
                        title={payee}
                        subtitle={`${formatShortDate(row.date)} · ${row.accountName}`}
                        right={
                          <View style={styles.rowRight}>
                            <MoneyText paise={row.amountPaise} style={styles.rowAmount} />
                            <Pressable
                              onPress={() => onReviewIt(row.id)}
                              style={styles.textButton}
                              accessibilityRole="button"
                              accessibilityLabel={`Review ${payee} myself`}
                            >
                              <Text style={styles.link}>Review it</Text>
                            </Pressable>
                          </View>
                        }
                      />
                    );
                  })
                : null}
            </View>
          ))}
        </Card>
      ) : null}
    </View>
  );
}

// ------------------------------------------------------------------
// Small payments batch (screens.md §4 item 3)
// ------------------------------------------------------------------

const PREVIEW_COUNT = 5;

function SmallBatch({
  rows,
  onPullOut,
  children,
}: {
  rows: ReviewRow[];
  onPullOut: (id: number) => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Card>
      <Text style={styles.cardTitle}>
        {rows.length} small payments under ₹200 · {formatINR(sumPaise(rows))}
      </Text>
      <Text style={styles.muted}>Mostly UPI to shops and QR codes</Text>

      {(open ? rows : rows.slice(0, PREVIEW_COUNT)).map((row) => {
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
          })}
      {rows.length > PREVIEW_COUNT ? (
        <Button
          variant="link"
          label={open ? 'Show fewer' : `Show all ${rows.length}`}
          onPress={() => setOpen(!open)}
        />
      ) : null}

      {children}
    </Card>
  );
}

// ------------------------------------------------------------------
// Needs you: one card at a time (screens.md §4 item 5)
// ------------------------------------------------------------------

function NeedsYouCard({
  row,
  remaining,
  children,
}: {
  row: ReviewRow;
  remaining: number;
  children: React.ReactNode;
}) {
  const parsed = parseNarration(row.description);
  const hint = hintFor(row);
  const [showRaw, setShowRaw] = useState(false);

  return (
    <View style={styles.needsYou}>
      <Text style={styles.overline}>Needs you · {remaining} more after this</Text>
      <Card>
        <View style={styles.headline}>
          <Text style={[styles.payee, styles.flex]}>{parsed.payee}</Text>
          <MoneyText paise={row.amountPaise} style={styles.payee} />
        </View>
        <Text style={styles.muted}>
          {formatShortDate(row.date)} · {row.accountName} · {row.direction === 'credit' ? 'Refund' : parsed.channelLabel}
        </Text>

        {parsed.note ? (
          <View style={styles.box}>
            <Text style={styles.body}>Your note: “{parsed.note}”</Text>
          </View>
        ) : null}

        <View style={[styles.box, hint.tone === 'mine' && styles.boxMine, hint.tone === 'ours' && styles.boxOurs]}>
          <Text style={styles.small}>{hint.text}</Text>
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

        {children}
      </Card>
    </View>
  );
}

function labelIdsFor(labels: Category[], names: ReadonlySet<string>): number[] {
  return labels.filter((l) => names.has(l.name)).map((l) => l.id);
}

/** Category (pick one) and labels (pick any), each with a "+ New" chip. */
function CategoryAndLabels({
  pickers,
  categoryName,
  onCategory,
  labelNames,
  onLabels,
}: {
  pickers: Pickers;
  categoryName: string | null;
  onCategory: (name: string | null) => void;
  labelNames: ReadonlySet<string>;
  onLabels: (names: Set<string>) => void;
}) {
  function toggleLabel(name: string) {
    const next = new Set(labelNames);
    if (next.has(name)) next.delete(name);
    else next.add(name);
    onLabels(next);
  }

  return (
    <View>
      <Text style={styles.label}>Category</Text>
      <NameChips
        items={pickers.categories}
        isSelected={(name) => name === categoryName}
        onPress={onCategory}
        onCreate={pickers.createCategory}
        placeholder="New category, e.g. Kids"
        addLabel="Add category"
        noun="category"
        editor={pickers.editCategory}
        onRenamed={(from, to) => {
          if (categoryName === from) onCategory(to);
        }}
        onRemoved={(name) => {
          if (categoryName === name) onCategory(null);
        }}
      />
      <Text style={styles.label}>Labels (optional, pick any)</Text>
      <NameChips
        items={pickers.labels}
        isSelected={(name) => labelNames.has(name)}
        onPress={toggleLabel}
        onCreated={(name) => onLabels(new Set(labelNames).add(name))}
        onCreate={pickers.createLabel}
        placeholder="New label, e.g. Goa trip"
        addLabel="Add label"
        noun="label"
        editor={pickers.editLabel}
        onRenamed={(from, to) => {
          if (!labelNames.has(from)) return;
          const next = new Set(labelNames);
          next.delete(from);
          next.add(to);
          onLabels(next);
        }}
        onRemoved={(name) => {
          if (!labelNames.has(name)) return;
          const next = new Set(labelNames);
          next.delete(name);
          onLabels(next);
        }}
      />
    </View>
  );
}

function NameChips({
  items,
  isSelected,
  onPress,
  onCreated = onPress,
  onCreate,
  placeholder,
  addLabel,
  noun,
  editor,
  onRenamed,
  onRemoved,
}: {
  items: Category[];
  isSelected: (name: string) => boolean;
  onPress: (name: string) => void;
  /** Called with the new item's name; defaults to onPress (selects it). */
  onCreated?: (name: string) => void;
  onCreate: CreateItem;
  placeholder: string;
  addLabel: string;
  noun: 'category' | 'label';
  editor: Editor;
  onRenamed: (from: string, to: string) => void;
  onRemoved: (name: string) => void;
}) {
  const [sheet, setSheet] = useState<{ mode: 'add' } | { mode: 'edit'; item: Category } | null>(null);

  return (
    <View>
      <View style={styles.chips}>
        {items.map((c) => (
          <Chip
            key={c.id}
            label={c.name}
            selected={isSelected(c.name)}
            onPress={() => onPress(c.name)}
            onLongPress={editor.canEdit(c) ? () => setSheet({ mode: 'edit', item: c }) : undefined}
            longPressLabel="Rename or delete"
          />
        ))}
        <Chip label="+ New" selected={false} onPress={() => setSheet({ mode: 'add' })} />
      </View>
      {items.some((c) => editor.canEdit(c)) ? (
        <Text style={styles.caption}>Hold a {noun} to rename or delete it.</Text>
      ) : null}
      {sheet ? (
        <NameSheet
          key={sheet.mode === 'edit' ? `edit-${sheet.item.id}` : 'add'}
          title={sheet.mode === 'edit' ? `Edit ${noun} “${sheet.item.name}”` : `New ${noun}`}
          initial={sheet.mode === 'edit' ? sheet.item.name : ''}
          inputLabel={sheet.mode === 'edit' ? `Rename ${noun}` : placeholder}
          placeholder={placeholder}
          saveLabel={sheet.mode === 'edit' ? 'Save' : addLabel}
          deleteWarning={
            sheet.mode === 'edit'
              ? noun === 'category'
                ? `Delete “${sheet.item.name}”? Spends in it move to ${FALLBACK_CATEGORY}.`
                : `Delete “${sheet.item.name}”? It comes off every spend.`
              : null
          }
          onSave={(text) => {
            if (sheet.mode === 'add') {
              const result = onCreate(text);
              if ('error' in result) return result.error;
              onCreated(result.item.name);
            } else {
              const result = editor.rename(sheet.item.id, text);
              if ('error' in result) return result.error;
              onRenamed(sheet.item.name, result.item.name);
            }
            setSheet(null);
            return null;
          }}
          onDelete={
            sheet.mode === 'edit'
              ? () => {
                  editor.remove(sheet.item.id);
                  onRemoved(sheet.item.name);
                  setSheet(null);
                }
              : null
          }
          onCancel={() => setSheet(null)}
        />
      ) : null}
    </View>
  );
}

/**
 * The name box for "+ New" and for renaming, in a small sheet pinned to the
 * TOP of the screen. The keyboard rises from the bottom, so a box up here can
 * never be covered, whatever the phone, keyboard height or scroll position
 * (owner bug, 6 Dec 2026: the inline box sat under the iPhone keyboard).
 */
function NameSheet({
  title,
  initial,
  inputLabel,
  placeholder,
  saveLabel,
  deleteWarning,
  onSave,
  onDelete,
  onCancel,
}: {
  title: string;
  initial: string;
  inputLabel: string;
  placeholder: string;
  saveLabel: string;
  /** Shown after the first Delete tap; null hides Delete (adding). */
  deleteWarning: string | null;
  /** Returns an error message to show, or null when saved. */
  onSave: (text: string) => string | null;
  onDelete: (() => void) | null;
  onCancel: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  function save() {
    setError(onSave(draft));
  }

  return (
    <Modal transparent animationType="fade" visible onRequestClose={onCancel}>
      <View style={[styles.sheetBackdrop, { paddingTop: insets.top + space.s }]} testID="name-sheet-backdrop">
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onCancel}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View style={styles.sheet} testID="name-sheet">
          <Text style={styles.cardTitle}>{title}</Text>
          <TextInput
            value={draft}
            onChangeText={(text) => {
              setDraft(text);
              setError(null);
            }}
            onSubmitEditing={save}
            placeholder={placeholder}
            placeholderTextColor={colors.inkMuted}
            autoFocus
            autoCapitalize="sentences"
            returnKeyType="done"
            maxLength={40}
            style={styles.input}
            accessibilityLabel={inputLabel}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {confirming && deleteWarning ? <Text style={styles.error}>{deleteWarning}</Text> : null}
          <View style={styles.newCategoryActions}>
            {onDelete ? (
              <Pressable
                onPress={() => (confirming ? onDelete() : setConfirming(true))}
                style={styles.textButton}
                accessibilityRole="button"
              >
                <Text style={[styles.link, styles.danger]}>{confirming ? 'Yes, delete' : 'Delete'}</Text>
              </Pressable>
            ) : null}
            <View style={styles.flex} />
            <Pressable onPress={onCancel} style={styles.textButton} accessibilityRole="button">
              <Text style={styles.link}>Cancel</Text>
            </Pressable>
            <Pressable onPress={save} style={styles.textButton} accessibilityRole="button">
              <Text style={styles.link}>{saveLabel}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fundChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  boxMine: { backgroundColor: colors.mineTint },
  boxOurs: { backgroundColor: colors.oursTint },
  disclosure: { minHeight: size.touch, justifyContent: 'center' },
  raw: { ...typeTokens.caption, color: colors.inkMuted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s, marginVertical: space.s },
  scopeGrid: { flexDirection: 'row', gap: space.m },
  actionBar: { gap: space.s },
  notice: { borderRadius: radius.small, borderWidth: 1, paddingVertical: space.s, paddingHorizontal: space.m },
  noticeGood: { backgroundColor: colors.goodTint, borderColor: colors.goodBorder },
  noticeWarn: { backgroundColor: colors.warnTint, borderColor: colors.warnBorder },
  noticeGoodText: { color: colors.goodInk },
  noticeWarnText: { color: colors.warnInk },
  footerRow: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  textButton: { minHeight: size.touch, minWidth: size.touch, justifyContent: 'center', paddingHorizontal: space.xs },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  rowAmount: { ...typeTokens.bodyStrong, color: colors.ink },
  newCategory: { gap: space.s, marginBottom: space.s },
  newCategoryActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: space.l },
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
  error: { ...typeTokens.small, color: colors.mine },
  danger: { color: colors.mine },
  sheetBackdrop: { flex: 1, backgroundColor: colors.scrim, paddingHorizontal: space.screen },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.l,
    gap: space.s,
  },
  iconButton: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center' },
});

/** "Paid from a fund?" (screens.md §4): "No, regular spend" + funds. */
function FundPicker({
  funds,
  value,
  me,
  onChange,
}: {
  funds: Fund[];
  value: string | null;
  me: string | null;
  onChange: (key: string | null) => void;
}) {
  return (
    <View>
      <Text style={styles.label}>Paid from a fund?</Text>
      <View style={styles.fundChips}>
        <Chip label="No, regular spend" selected={value === null} onPress={() => onChange(null)} />
        {funds.map((f) => (
          <Chip key={f.id} label={fundDisplayName(f.data, me)} selected={value === f.id} onPress={() => onChange(f.id)} />
        ))}
      </View>
    </View>
  );
}
