// M6 Home (screens.md §2): step statuses, the shortfall banner, the
// nothing-imported and all-done states.

import { fireEvent, render, screen } from '@testing-library/react-native';

import HomeScreen from '../app/(tabs)/index';
import type { HomeState } from '../src/db/home';

const mockPush = jest.fn();
jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: (...a: unknown[]) => mockPush(...a), replace: jest.fn(), back: jest.fn() },
    useRouter: () => ({ back: jest.fn() }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/sync/household', () => ({ getDeviceId: jest.fn(async () => 'me'), getHousehold: jest.fn(async () => ({ id: 'h' })) }));
jest.mock('../src/sync/runtime', () => ({ onSyncChange: () => () => {} }));
jest.mock('../src/db/savings', () => ({ householdMonths: () => ['2026-12'] }));
jest.mock('../src/db/household', () => ({ getSettings: () => ({ splitRatio: null, ratioOwner: null, reminder: { rule: 'first_sunday', hour: 20 } }) }));

const mockState: { value: HomeState } = { value: null as unknown as HomeState };
jest.mock('../src/db/home', () => ({ homeState: () => mockState.value }));

const base: HomeState = {
  month: '2026-12',
  hasAccounts: true,
  importedAccounts: 0,
  totalAccounts: 3,
  partnerImported: false,
  needYou: 0,
  sortedCount: 0,
  suggestionPaise: null,
  fundCount: 6,
  allocationPaise: null,
  agendaDone: false,
  statuses: ['current', 'todo', 'todo', 'todo'],
  shortfall: null,
  youPaise: 0,
  partnerPaise: 0,
};

beforeEach(() => mockPush.mockClear());

it('nothing imported: step 1 is current and steps 2–4 are not tappable', async () => {
  mockState.value = base;
  await render(<HomeScreen />);
  expect(await screen.findByText("Tonight's plan · about 15 min")).toBeTruthy();
  expect(screen.getByText('You: 0 of 3 accounts · Partner: not yet')).toBeTruthy();
  await fireEvent.press(screen.getByText('Review spends'));
  expect(mockPush).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Import statements'));
  expect(mockPush).toHaveBeenCalledWith('/import');
});

it('shows the shortfall banner and the household spend card', async () => {
  mockState.value = {
    ...base,
    importedAccounts: 3,
    needYou: 6,
    sortedCount: 35,
    statuses: ['done', 'current', 'todo', 'todo'],
    shortfall: { fund: 'Vehicle maintenance', shortPaise: 600000, cost: 'Car insurance', dueMonth: '2027-03' },
    youPaise: 6093000,
    partnerPaise: 7430000,
  };
  await render(<HomeScreen />);
  expect(await screen.findByText('Vehicle maintenance will be ₹6,000 short')).toBeTruthy();
  expect(screen.getByText('Car insurance is due in March. See fixes')).toBeTruthy();
  expect(screen.getByText('6 need you · 35 sorted automatically')).toBeTruthy();
  expect(screen.getByText('You paid 45% · Partner paid 55%')).toBeTruthy();
});

it('all four done collapses into one done card', async () => {
  mockState.value = { ...base, importedAccounts: 3, allocationPaise: 2245000, agendaDone: true, statuses: ['done', 'done', 'done', 'done'] };
  await render(<HomeScreen />);
  expect(await screen.findByText(/December's Money Date is done\. Next one: /)).toBeTruthy();
  expect(screen.queryByText("Tonight's plan · about 15 min")).toBeNull();
});

it('first run with no accounts asks to add them', async () => {
  mockState.value = { ...base, hasAccounts: false, totalAccounts: 0 };
  await render(<HomeScreen />);
  await fireEvent.press(await screen.findByText('Add accounts'));
  expect(mockPush).toHaveBeenCalledWith('/settings/accounts/new');
});
