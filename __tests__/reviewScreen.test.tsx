// Regression tests for the Review screen (screens.md §4 + owner feedback, 5 Dec 2026).
// The database layer is replaced by an in-memory fake so the real screen,
// components and pure helpers run together.

import { act, fireEvent, render, within } from '@testing-library/react-native';
import { Keyboard, ScrollView, StyleSheet } from 'react-native';

import ReviewScreen from '../app/(tabs)/review';
import { FUND_NEEDS_MINE, FUND_NEEDS_OURS, NO_CATEGORY_WARNING } from '../src/domain/review';

// ---- fakes ---------------------------------------------------------------

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: jest.fn(), replace: jest.fn() },
    useRouter: () => ({ back: jest.fn() }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light' },
  NotificationFeedbackType: { Warning: 'warning' },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

interface FakeRow {
  id: number;
  date: string;
  amountPaise: number;
  description: string;
  accountName: string;
  reviewed: boolean;
  merchantKey?: string;
  categoryName?: string | null;
  remembered?: {
    scope: 'mine' | 'ours' | 'ignore';
    categoryId: number | null;
    categoryName: string | null;
    fundKey?: string | null;
  } | null;
}

const fake = {
  rows: [] as FakeRow[],
  categories: [] as { id: number; name: string }[],
  labels: [] as { id: number; name: string }[],
  sorted: [] as Record<string, unknown>[],
  funds: [] as { id: string; data: { name: string; kind: 'normal' | 'guilt_free'; ownerId: string | null } }[],
};

jest.mock('../src/db/household', () => ({ listFunds: jest.fn(() => [...fake.funds]) }));
jest.mock('../src/sync/household', () => ({ getDeviceId: jest.fn(async () => 'me') }));

jest.mock('../src/db/review', () => ({
  listUnreviewed: jest.fn(() =>
    fake.rows.filter((r) => !r.reviewed).map(({ reviewed: _reviewed, ...rest }) => rest)
  ),
  countReviewed: jest.fn(() => fake.rows.filter((r) => r.reviewed).length),
  listCategories: jest.fn(() => [...fake.categories]),
  listLabels: jest.fn(() => [...fake.labels]),
  addCategory: jest.fn((name: string) => {
    const item = { id: 100 + fake.categories.length, name };
    fake.categories.push(item);
    return item;
  }),
  addLabel: jest.fn((name: string) => {
    const item = { id: 200 + fake.labels.length, name };
    fake.labels.push(item);
    return item;
  }),
  renameCategory: jest.fn((id: number, name: string) => {
    fake.categories = fake.categories.map((c) => (c.id === id ? { id, name } : c));
  }),
  deleteCategory: jest.fn((id: number) => {
    fake.categories = fake.categories.filter((c) => c.id !== id);
  }),
  renameLabel: jest.fn((id: number, name: string) => {
    fake.labels = fake.labels.map((l) => (l.id === id ? { id, name } : l));
  }),
  deleteLabel: jest.fn((id: number) => {
    fake.labels = fake.labels.filter((l) => l.id !== id);
  }),
  commitReview: jest.fn((ids: number[]) => {
    for (const r of fake.rows) if (ids.includes(r.id)) r.reviewed = true;
    return { ids, categoryBefore: [], rulesBefore: [] };
  }),
  acceptPrefilled: jest.fn((items: { id: number }[]) => {
    const ids = items.map((i) => i.id);
    for (const r of fake.rows) if (ids.includes(r.id)) r.reviewed = true;
    return { ids, categoryBefore: [], rulesBefore: [] };
  }),
  undoReview: jest.fn((undo: { ids: number[] }) => {
    for (const r of fake.rows) if (undo.ids.includes(r.id)) r.reviewed = false;
  }),
  listAutoSorted: jest.fn(() => [...fake.sorted]),
  sendToReview: jest.fn((id: number) => {
    fake.sorted = fake.sorted.filter((r) => r.id !== id);
  }),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const haptics = require('expo-haptics') as Record<string, jest.Mock>;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const db = require('../src/db/review') as Record<string, jest.Mock>;

// SYNTHETIC narrations shaped like real HDFC rows. Never paste real ones here.
const row = (id: number, amountPaise: number, description: string, date = '2026-09-03'): FakeRow => ({
  id,
  date,
  amountPaise,
  description,
  accountName: 'HDFC savings',
  reviewed: false,
});

beforeEach(() => {
  jest.clearAllMocks();
  fake.categories = ['Groceries', 'Daily spends', 'Eating out', 'Other'].map((name, i) => ({ id: i + 1, name }));
  fake.labels = [];
  fake.sorted = [];
  fake.funds = [];
  fake.rows = [
    row(1, 39500, 'UPI-GREEN LEAF CAFE-Q123456789@YBL-YESB0YBLUPI-111122223333-REMARK', '2026-09-02'),
    row(2, 110000, 'UPI-RAMESH KUMAR-RAMESHK99@OKSBI-SBIN0001234-222233334444-SCHOOL VAN'),
    ...[1, 2, 3, 4, 5, 6].map((n) =>
      row(10 + n, 5000 + n, `UPI-TEA STALL ${n}-******12${n}@YBL-YESB0YBLUPI-33334444555${n}-VEGGIES`)
    ),
  ];
});

/** Taps Ours; if the no-category warning shows, taps again (which saves as Other). */
async function tagOurs(view: Awaited<ReturnType<typeof render>>) {
  await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
  if (view.queryByText(NO_CATEGORY_WARNING)) {
    await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
  }
}

const scrollArea = (view: Awaited<ReturnType<typeof render>>) => view.getByTestId('screen-scroll');

// ---- tests ---------------------------------------------------------------

describe('Review screen', () => {
  it('shows the spend details: payee, amount, date · account · channel, and your UPI note', async () => {
    const view = await render(<ReviewScreen />);
    // Regression: cards once showed only "₹225" and no payee or date.
    expect(view.getByText('Green Leaf Cafe')).toBeTruthy();
    expect(view.getByText('₹395')).toBeTruthy();
    expect(view.getByText('Wed 2 Sep · HDFC savings · UPI')).toBeTruthy();

    await tagOurs(view);
    expect(view.getByText('Ramesh Kumar')).toBeTruthy();
    expect(view.getByText('Your note: “School van”')).toBeTruthy();
  });

  it('keeps the raw bank text one tap away', async () => {
    const view = await render(<ReviewScreen />);
    expect(view.queryByText(/^UPI-GREEN LEAF CAFE/)).toBeNull();
    await fireEvent.press(view.getByText('Show bank text'));
    expect(view.getByText(/^UPI-GREEN LEAF CAFE/)).toBeTruthy();
  });

  it('shows single spends before the small-payments batch', async () => {
    // Regression: batch-first hid every payee and date until 222 rows were tagged.
    const view = await render(<ReviewScreen />);
    expect(view.queryByText(/small payments under ₹200/)).toBeNull();
    await tagOurs(view);
    await tagOurs(view);
    expect(view.getByText(/6 small payments under ₹200/)).toBeTruthy();
  });

  it('has exactly one Mine and one Ours, in the fixed bar outside the scroll area', async () => {
    // Regression: the batch had its own Mine/Ours at the top and cards had them at the bottom.
    const view = await render(<ReviewScreen />);
    const check = () => {
      expect(view.getAllByRole('button', { name: 'Mine' })).toHaveLength(1);
      expect(view.getAllByRole('button', { name: 'Ours' })).toHaveLength(1);
      expect(within(scrollArea(view)).queryByRole('button', { name: 'Mine' })).toBeNull();
      expect(view.getByText('Mine stays on this phone · Ours is shared')).toBeTruthy();
      expect(within(scrollArea(view)).queryByText('Mine stays on this phone · Ours is shared')).toBeNull();
    };
    check(); // single card
    await tagOurs(view);
    await tagOurs(view);
    check(); // batch
  });

  it('the batch lists its first 5 payments with details and can show all', async () => {
    const view = await render(<ReviewScreen />);
    await tagOurs(view);
    await tagOurs(view);
    expect(view.getByText('Tea Stall 1')).toBeTruthy();
    expect(view.getByText('Tea Stall 5')).toBeTruthy();
    expect(view.queryByText('Tea Stall 6')).toBeNull();
    expect(view.getAllByText('Thu 3 Sep · “Veggies”').length).toBe(5);
    await fireEvent.press(view.getByText('Show all 6'));
    expect(view.getByText('Tea Stall 6')).toBeTruthy();
  });

  it('one tap on Mine tags the whole batch with the chosen category', async () => {
    const view = await render(<ReviewScreen />);
    await tagOurs(view);
    await tagOurs(view);
    await fireEvent.press(view.getByRole('button', { name: 'Mine' }));
    expect(db.commitReview).toHaveBeenLastCalledWith([11, 12, 13, 14, 15, 16], 'mine', 2, [], { remember: false, fundKey: null });
    expect(view.getByTestId('review-notice')).toHaveTextContent('✓ 6 tagged as Mine · Daily spends');
  });

  it('Ignore and Undo work on single cards', async () => {
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getByRole('button', { name: 'Ignore' }));
    expect(db.commitReview).toHaveBeenLastCalledWith([1], 'ignore', null, [], { remember: true, fundKey: null });
    expect(view.getByText('Ramesh Kumar')).toBeTruthy();
    await fireEvent.press(view.getByRole('button', { name: '← Undo' }));
    expect(db.undoReview).toHaveBeenLastCalledWith(expect.objectContaining({ ids: [1] }));
    expect(view.getByText('Green Leaf Cafe')).toBeTruthy();
  });

  it('creates a custom category with "+ New", selects it and saves the spend with it', async () => {
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getAllByText('+ New')[0]);
    await fireEvent.changeText(view.getByLabelText('New category, e.g. Kids'), '  kids school ');
    await fireEvent.press(view.getByText('Add category'));
    expect(db.addCategory).toHaveBeenCalledWith('Kids school');
    expect(view.getByRole('button', { name: 'Kids school' }).props.accessibilityState).toMatchObject({
      selected: true,
    });
    await tagOurs(view);
    expect(db.commitReview).toHaveBeenLastCalledWith([1], 'ours', 104, [], { remember: true, fundKey: null });
  });

  it('reuses an existing category instead of making a twin', async () => {
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getAllByText('+ New')[0]);
    await fireEvent.changeText(view.getByLabelText('New category, e.g. Kids'), 'groceries');
    await fireEvent.press(view.getByText('Add category'));
    expect(db.addCategory).not.toHaveBeenCalled();
    await fireEvent.press(view.getByRole('button', { name: 'Mine' }));
    expect(db.commitReview).toHaveBeenLastCalledWith([1], 'mine', 1, [], { remember: true, fundKey: null });
  });

  it('shows an error for an empty category name', async () => {
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getAllByText('+ New')[0]);
    await fireEvent.press(view.getByText('Add category'));
    expect(view.getByText('Type a name first.')).toBeTruthy();
  });

  it('creates a free label and saves it with the spend', async () => {
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getAllByText('+ New')[1]);
    await fireEvent.changeText(view.getByLabelText('New label, e.g. Goa trip'), 'Goa trip');
    await fireEvent.press(view.getByText('Add label'));
    expect(db.addLabel).toHaveBeenCalledWith('Goa trip');
    await tagOurs(view);
    expect(db.commitReview).toHaveBeenLastCalledWith([1], 'ours', null, [200], { remember: true, fundKey: null });
  });

  it('category and labels reset for the next card', async () => {
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getByRole('button', { name: 'Eating out' }));
    await tagOurs(view);
    expect(view.getByRole('button', { name: 'Eating out' }).props.accessibilityState).toMatchObject({
      selected: false,
    });
  });

  it('scrolls back to the top for each new card, so its details are on screen', async () => {
    // Regression: the next card kept the old scroll position and its payee/date were hidden above.
    // Jest's ScrollView is a stub without scrollTo, so give it one we can watch.
    const scrollTo = jest.fn();
    const proto = ScrollView.prototype as unknown as { scrollTo?: unknown };
    proto.scrollTo = scrollTo;
    try {
      const view = await render(<ReviewScreen />);
      scrollTo.mockClear();
      await tagOurs(view);
      expect(view.getByText('Ramesh Kumar')).toBeTruthy();
      expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
      scrollTo.mockClear();
      await fireEvent.press(view.getByText('Show bank text'));
      expect(scrollTo).not.toHaveBeenCalled(); // same card: don't jump while reading it
    } finally {
      delete proto.scrollTo;
    }
  });

  it('confirms every tap in the action bar: payee, Mine/Ours and category', async () => {
    // Regression: tapping Mine/Ours gave no feedback.
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getByRole('button', { name: 'Eating out' }));
    await fireEvent.press(view.getByRole('button', { name: 'Mine' }));
    expect(view.getByTestId('review-notice')).toHaveTextContent('✓ Green Leaf Cafe → Mine · Eating out');
    expect(within(scrollArea(view)).queryByTestId('review-notice')).toBeNull(); // in the fixed bar
    await fireEvent.press(view.getByRole('button', { name: 'Ignore' }));
    expect(view.getByTestId('review-notice')).toHaveTextContent('✓ Ramesh Kumar ignored');
    await fireEvent.press(view.getByRole('button', { name: '← Undo' }));
    expect(view.getByTestId('review-notice')).toHaveTextContent('↩ Undone');
  });

  it('warns when no category is picked, and a second tap saves it as Other', async () => {
    // Regression: spends were saved with no category and no warning.
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getByRole('button', { name: 'Mine' }));
    expect(db.commitReview).not.toHaveBeenCalled();
    expect(view.getByTestId('review-notice')).toHaveTextContent(NO_CATEGORY_WARNING);
    expect(view.getByText('Green Leaf Cafe')).toBeTruthy(); // still on the same card
    await fireEvent.press(view.getByRole('button', { name: 'Mine' }));
    expect(db.commitReview).toHaveBeenLastCalledWith([1], 'mine', null, [], { remember: true, fundKey: null });
    expect(view.getByTestId('review-notice')).toHaveTextContent('✓ Green Leaf Cafe → Mine · Other');
  });

  it('picking a category after the warning clears it and saves with that category', async () => {
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
    await fireEvent.press(view.getByRole('button', { name: 'Groceries' }));
    expect(view.queryByText(NO_CATEGORY_WARNING)).toBeNull();
    await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
    expect(db.commitReview).toHaveBeenLastCalledWith([1], 'ours', 1, [], { remember: true, fundKey: null });
  });

  it('the batch never warns: it always has a category', async () => {
    const view = await render(<ReviewScreen />);
    await tagOurs(view);
    await tagOurs(view);
    db.commitReview.mockClear();
    await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
    expect(db.commitReview).toHaveBeenCalledTimes(1);
    expect(view.getByTestId('review-notice')).toHaveTextContent('✓ 6 tagged as Ours · Daily spends');
  });

  it('a save gives a light tap; the no-category warning gives a warning buzz', async () => {
    // Owner asked for haptic feedback on Mine/Ours (6 Dec 2026).
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getByRole('button', { name: 'Mine' }));
    expect(haptics.notificationAsync).toHaveBeenCalledWith('warning');
    expect(haptics.impactAsync).not.toHaveBeenCalled();
    await fireEvent.press(view.getByRole('button', { name: 'Mine' }));
    expect(haptics.impactAsync).toHaveBeenCalledWith('light');
  });

  it('a device without haptics still saves the spend', async () => {
    haptics.impactAsync.mockImplementationOnce(() => Promise.reject(new Error('not available')));
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getByRole('button', { name: 'Ignore' }));
    expect(db.commitReview).toHaveBeenCalledWith([1], 'ignore', null, [], { remember: true, fundKey: null });
    expect(view.getByText('Ramesh Kumar')).toBeTruthy();
  });

  describe('fixing a typo: hold a chip to rename or delete', () => {
    // Regression: a new category or label with a typo couldn't be changed (6 Dec 2026).
    beforeEach(() => {
      fake.categories.push({ id: 50, name: 'Kidz school' });
      fake.labels = [{ id: 60, name: 'Goa trp' }];
    });

    it('tells you how: a visible hint under each list', async () => {
      const view = await render(<ReviewScreen />);
      expect(view.getByText('Hold a category to rename or delete it.')).toBeTruthy();
      expect(view.getByText('Hold a label to rename or delete it.')).toBeTruthy();
    });

    it('renames a category and keeps it selected', async () => {
      const view = await render(<ReviewScreen />);
      await fireEvent.press(view.getByRole('button', { name: 'Kidz school' }));
      await fireEvent(view.getByRole('button', { name: 'Kidz school' }), 'longPress');
      await fireEvent.changeText(view.getByLabelText('Rename category'), 'kids school');
      await fireEvent.press(view.getByText('Save'));
      expect(db.renameCategory).toHaveBeenCalledWith(50, 'Kids school');
      expect(view.queryByText('Kidz school')).toBeNull();
      expect(view.getByRole('button', { name: 'Kids school' }).props.accessibilityState).toMatchObject({
        selected: true,
      });
      await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
      expect(db.commitReview).toHaveBeenLastCalledWith([1], 'ours', 50, [], { remember: true, fundKey: null });
    });

    it("won't rename onto another category's name", async () => {
      const view = await render(<ReviewScreen />);
      await fireEvent(view.getByRole('button', { name: 'Kidz school' }), 'longPress');
      await fireEvent.changeText(view.getByLabelText('Rename category'), 'groceries');
      await fireEvent.press(view.getByText('Save'));
      expect(db.renameCategory).not.toHaveBeenCalled();
      expect(view.getByText('“Groceries” already exists.')).toBeTruthy();
    });

    it('deletes a category only after a second confirming tap, and clears the selection', async () => {
      const view = await render(<ReviewScreen />);
      await fireEvent.press(view.getByRole('button', { name: 'Kidz school' }));
      await fireEvent(view.getByRole('button', { name: 'Kidz school' }), 'longPress');
      await fireEvent.press(view.getByText('Delete'));
      expect(db.deleteCategory).not.toHaveBeenCalled();
      expect(view.getByText('Delete “Kidz school”? Spends in it move to Other.')).toBeTruthy();
      await fireEvent.press(view.getByText('Yes, delete'));
      expect(db.deleteCategory).toHaveBeenCalledWith(50);
      expect(view.queryByRole('button', { name: 'Kidz school' })).toBeNull();
      await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
      expect(view.getByText(NO_CATEGORY_WARNING)).toBeTruthy(); // nothing selected any more
    });

    it('"Other" has no edit panel: it is the fallback for everything', async () => {
      const view = await render(<ReviewScreen />);
      await fireEvent(view.getByRole('button', { name: 'Other' }), 'longPress');
      expect(view.queryByLabelText('Rename category')).toBeNull();
    });

    it('Cancel closes the panel without changes', async () => {
      const view = await render(<ReviewScreen />);
      await fireEvent(view.getByRole('button', { name: 'Kidz school' }), 'longPress');
      await fireEvent.press(view.getByText('Cancel'));
      expect(view.queryByLabelText('Rename category')).toBeNull();
      expect(db.renameCategory).not.toHaveBeenCalled();
    });

    it('renames a selected label and still saves it with the spend', async () => {
      const view = await render(<ReviewScreen />);
      await fireEvent.press(view.getByRole('button', { name: 'Goa trp' }));
      await fireEvent(view.getByRole('button', { name: 'Goa trp' }), 'longPress');
      await fireEvent.changeText(view.getByLabelText('Rename label'), 'Goa trip');
      await fireEvent.press(view.getByText('Save'));
      expect(db.renameLabel).toHaveBeenCalledWith(60, 'Goa trip');
      await fireEvent.press(view.getByRole('button', { name: 'Groceries' }));
      await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
      expect(db.commitReview).toHaveBeenLastCalledWith([1], 'ours', 1, [60], { remember: true, fundKey: null });
    });

    it('deletes a label and takes it off the spend being reviewed', async () => {
      const view = await render(<ReviewScreen />);
      await fireEvent.press(view.getByRole('button', { name: 'Goa trp' }));
      await fireEvent(view.getByRole('button', { name: 'Goa trp' }), 'longPress');
      await fireEvent.press(view.getByText('Delete'));
      expect(view.getByText('Delete “Goa trp”? It comes off every spend.')).toBeTruthy();
      await fireEvent.press(view.getByText('Yes, delete'));
      expect(db.deleteLabel).toHaveBeenCalledWith(60);
      await fireEvent.press(view.getByRole('button', { name: 'Groceries' }));
      await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
      expect(db.commitReview).toHaveBeenLastCalledWith([1], 'ours', 1, [], { remember: true, fundKey: null });
    });

    it('screen readers get the same action without a long press', async () => {
      const view = await render(<ReviewScreen />);
      const chip = view.getByRole('button', { name: 'Kidz school' });
      expect(chip.props.accessibilityHint).toBe('Hold to rename or delete');
      await fireEvent(chip, 'accessibilityAction', { nativeEvent: { actionName: 'longpress' } });
      expect(view.getByLabelText('Rename category')).toBeTruthy();
    });
  });

  describe('typing in a text box: the keyboard must not cover it', () => {
    // Regression (6 Dec 2026): on iPhone the keyboard hid the "Edit label" box.
    const keyboard = (Keyboard as unknown as { _emitter: { emit: (e: string, p: object) => void } })._emitter;

    it('the scroll area moves a focused box above the keyboard', async () => {
      const view = await render(<ReviewScreen />);
      expect(scrollArea(view).props).toMatchObject({
        automaticallyAdjustKeyboardInsets: true,
        keyboardShouldPersistTaps: 'handled',
      });
    });

    // Regression, second report: even with keyboard insets the inline box stayed under the
    // iPhone keyboard. The box now lives in a sheet pinned to the top of the screen, in its own
    // Modal window, so the keyboard (which rises from the bottom) can't reach it.
    const ancestors = (el: unknown) => {
      const types: string[] = [];
      for (let n = el as { type: unknown; parent: unknown } | null; n; n = n.parent as never) types.push(String(n.type));
      return types;
    };

    it.each([
      ['rename', 'Rename label'],
      ['+ New', 'New label, e.g. Goa trip'],
    ])('the %s box opens in a top-pinned sheet, not in the scrolling card', async (how, inputLabel) => {
      fake.labels = [{ id: 60, name: 'School van fees' }];
      const view = await render(<ReviewScreen />);
      if (how === 'rename') await fireEvent(view.getByRole('button', { name: 'School van fees' }), 'longPress');
      else await fireEvent.press(view.getAllByText('+ New')[1]);

      const box = view.getByLabelText(inputLabel);
      const types = ancestors(box);
      expect(types.indexOf('Modal')).toBeGreaterThan(-1);
      expect(types.indexOf('Modal')).toBeLessThan(types.indexOf('RCTScrollView')); // Modal is the nearer one

      const backdrop = StyleSheet.flatten(view.getByTestId('name-sheet-backdrop').props.style);
      expect([undefined, 'flex-start']).toContain(backdrop.justifyContent); // stacks from the top
      const sheet = StyleSheet.flatten(view.getByTestId('name-sheet').props.style);
      expect(sheet.marginTop).not.toBe('auto');
      expect(sheet.position).not.toBe('absolute');
    });

    it('the sheet stays open and usable while the keyboard is up', async () => {
      fake.labels = [{ id: 60, name: 'School van fees' }];
      const view = await render(<ReviewScreen />);
      await fireEvent(view.getByRole('button', { name: 'School van fees' }), 'longPress');
      await act(async () => keyboard.emit('keyboardWillShow', { endCoordinates: { height: 336, screenY: 508 } }));
      await fireEvent.changeText(view.getByLabelText('Rename label'), 'School van');
      await fireEvent.press(view.getByText('Save'));
      expect(db.renameLabel).toHaveBeenCalledWith(60, 'School van');
      expect(view.queryByTestId('name-sheet')).toBeNull();
    });

    it('tapping outside the sheet closes it without saving', async () => {
      const view = await render(<ReviewScreen />);
      await fireEvent.press(view.getAllByText('+ New')[0]);
      await fireEvent.press(view.getByRole('button', { name: 'Close' }));
      expect(view.queryByTestId('name-sheet')).toBeNull();
      expect(db.addCategory).not.toHaveBeenCalled();
    });

    it('the action bar steps aside while the keyboard is open, and comes back after', async () => {
      const view = await render(<ReviewScreen />);
      expect(view.getByTestId('screen-footer')).toBeTruthy();
      await act(async () => keyboard.emit('keyboardWillShow', { endCoordinates: { height: 300, screenY: 500 } }));
      expect(view.queryByTestId('screen-footer')).toBeNull();
      await act(async () => keyboard.emit('keyboardWillHide', {}));
      expect(view.getByTestId('screen-footer')).toBeTruthy();
    });
  });

  it('empty state points to Import', async () => {
    fake.rows = [];
    const view = await render(<ReviewScreen />);
    expect(view.getByText("Nothing to review yet. Import last month's statements first.")).toBeTruthy();
  });
});

// ---- M3: merchant memory, pre-filled list, sorted for you ----------------

describe('Review screen: M3 merchant memory', () => {
  const remembered = (scope: 'mine' | 'ours', categoryName: string) => ({
    scope,
    categoryId: fake.categories.find((c) => c.name === categoryName)!.id,
    categoryName,
  });

  it('shows Pre-filled from last time first, and Accept all keeps each row’s tags', async () => {
    fake.rows[0].remembered = remembered('mine', 'Eating out');
    fake.rows[1].remembered = remembered('ours', 'Groceries');
    const view = await render(<ReviewScreen />);
    expect(view.getByText('Pre-filled from last time · 2')).toBeTruthy();
    expect(view.getByText('Wed 2 Sep · Eating out')).toBeTruthy();

    await fireEvent.press(view.getByRole('button', { name: 'Accept all 2' }));
    expect(db.acceptPrefilled).toHaveBeenCalledWith([
      { id: 1, scope: 'mine', categoryId: 3, fundKey: null, flipped: false },
      { id: 2, scope: 'ours', categoryId: 1, fundKey: null, flipped: false },
    ]);
  });

  it('tapping a pill flips Mine ↔ Ours before accepting, and only that row updates memory', async () => {
    fake.rows[0].remembered = remembered('mine', 'Eating out');
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getByRole('button', { name: 'Green Leaf Cafe: Mine. Tap to switch to Ours' }));
    expect(view.getByRole('button', { name: 'Green Leaf Cafe: Ours. Tap to switch to Mine' })).toBeTruthy();
    await fireEvent.press(view.getByRole('button', { name: 'Accept all 1' }));
    expect(db.acceptPrefilled).toHaveBeenCalledWith([{ id: 1, scope: 'ours', categoryId: 3, fundKey: null, flipped: true }]);
  });

  it('a single card remembers its merchant; the small batch does not', async () => {
    fake.rows = fake.rows.filter((r) => r.id === 1 || r.id >= 11);
    const view = await render(<ReviewScreen />);
    await tagOurs(view);
    expect(db.commitReview).toHaveBeenLastCalledWith([1], 'ours', null, [], { remember: true, fundKey: null });

    await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
    expect(db.commitReview).toHaveBeenLastCalledWith([11, 12, 13, 14, 15, 16], 'ours', 2, [], { remember: false, fundKey: null });
  });

  it('a category the classifier pre-set (Fees) is already selected, so no warning', async () => {
    fake.categories.push({ id: 9, name: 'Fees' });
    fake.rows = [{ ...row(1, 7421, 'IGST-VPS0000000001-RATE 18.0 -27 (Ref# ST000000000000000000001)'), categoryName: 'Fees' }];
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getByRole('button', { name: 'Mine' }));
    expect(view.queryByText(NO_CATEGORY_WARNING)).toBeNull();
    expect(db.commitReview).toHaveBeenCalledWith([1], 'mine', 9, [], { remember: true, fundKey: null });
  });

  it('a payment to a phone-number VPA gets the "payment to a person" hint', async () => {
    fake.rows = [{ ...row(1, 140000, 'UPI-RAMESH KUMAR-9800011122@ybl-HDFC0000001-472646369774-UPI'), merchantKey: '9800011122@ybl' }];
    const view = await render(<ReviewScreen />);
    expect(view.getByText('Payment to a person. Could be a vendor or a friend.')).toBeTruthy();
  });
});

describe('Review screen: sorted for you', () => {
  beforeEach(() => {
    fake.sorted = [
      {
        id: 90,
        date: '2026-09-20',
        amountPaise: 3825050,
        direction: 'debit',
        description: 'IB BILLPAY DR-HDFCXX-438898XXXXXX0001',
        kind: 'transfer',
        linkedTxnId: null,
        accountName: 'HDFC savings',
        loanName: null,
      },
      {
        id: 91,
        date: '2026-09-01',
        amountPaise: 12000000,
        direction: 'credit',
        description: 'NEFT CR-ACME0000001-ACME SOFTWARE PVT LTD-SALARY SEP',
        kind: 'income',
        linkedTxnId: null,
        accountName: 'HDFC savings',
        loanName: null,
      },
    ];
  });

  it('says how many rows were sorted, and lists them by kind', async () => {
    const view = await render(<ReviewScreen />);
    expect(view.getByText('✓ 2 sorted for you, no action needed · see what')).toBeTruthy();
    await fireEvent.press(view.getByText('✓ 2 sorted for you, no action needed · see what'));
    expect(view.getByText('1 credit card bill payment (not spend)')).toBeTruthy();
    expect(view.getByText('1 income credit')).toBeTruthy();
  });

  it('"Review it" sends a wrongly sorted row back to review', async () => {
    const view = await render(<ReviewScreen />);
    await fireEvent.press(view.getByText('✓ 2 sorted for you, no action needed · see what'));
    await fireEvent.press(view.getByText('1 credit card bill payment (not spend)'));
    await fireEvent.press(view.getByRole('button', { name: 'Review Credit card bill myself' }));
    expect(db.sendToReview).toHaveBeenCalledWith(90);
    expect(view.getByText('✓ 1 sorted for you, no action needed · hide')).toBeTruthy();
  });
});

describe('Review screen: Paid from a fund? (M5)', () => {
  beforeEach(() => {
    fake.funds = [
      { id: 'doctor', data: { name: 'Doctor', kind: 'normal', ownerId: null } },
      { id: 'gf-me', data: { name: 'Guilt-free money · You', kind: 'guilt_free', ownerId: 'me' } },
      { id: 'gf-them', data: { name: 'Guilt-free money · Partner', kind: 'guilt_free', ownerId: 'them' } },
    ];
  });

  it("offers shared funds and my own guilt-free fund, never the partner's", async () => {
    const view = await render(<ReviewScreen />);
    expect(await view.findByText('Paid from a fund?')).toBeTruthy();
    expect(view.getByText('No, regular spend')).toBeTruthy();
    expect(view.getByText('Doctor')).toBeTruthy();
    expect(view.getByText('Guilt-free money · You')).toBeTruthy();
    expect(view.queryByText('Guilt-free money · Partner')).toBeNull();
  });

  it('a shared fund saves with Ours and passes the fund', async () => {
    const view = await render(<ReviewScreen />);
    await fireEvent.press(await view.findByText('Doctor'));
    await fireEvent.press(view.getByText('Groceries'));
    await fireEvent.press(view.getByRole('button', { name: 'Mine' }));
    expect(view.getByText(FUND_NEEDS_OURS)).toBeTruthy();
    expect(db.commitReview).not.toHaveBeenCalled();
    await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
    expect(db.commitReview).toHaveBeenCalledWith([1], 'ours', 1, [], { remember: true, fundKey: 'doctor' });
  });

  it('a guilt-free fund only saves as Mine', async () => {
    const view = await render(<ReviewScreen />);
    await fireEvent.press(await view.findByText('Guilt-free money · You'));
    await fireEvent.press(view.getByText('Groceries'));
    await fireEvent.press(view.getByRole('button', { name: 'Ours' }));
    expect(view.getByText(FUND_NEEDS_MINE)).toBeTruthy();
    await fireEvent.press(view.getByRole('button', { name: 'Mine' }));
    expect(db.commitReview).toHaveBeenCalledWith([1], 'mine', 1, [], { remember: true, fundKey: 'gf-me' });
  });
});
