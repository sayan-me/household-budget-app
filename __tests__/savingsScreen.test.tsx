// M5 Savings screen (screens.md §6). "Done when": the logic §3 worked example
// renders exactly; editing the amount updates all rows; confirm creates one
// allocation; undo removes it.

import { fireEvent, render, screen } from '@testing-library/react-native';

import SavingsScreen from '../app/savings';
import type { SavingsState } from '../src/db/savings';

const mockR = (r: number) => r * 100;
const mockReplace = jest.fn();

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    router: { replace: (...a: unknown[]) => mockReplace(...a), push: jest.fn(), back: jest.fn() },
    useRouter: () => ({ back: jest.fn() }),
    useLocalSearchParams: () => ({ month: '2026-11' }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/sync/household', () => ({ getDeviceId: jest.fn(async () => 'me') }));
jest.mock('../src/sync/runtime', () => ({ onSyncChange: () => () => {}, syncNow: jest.fn(async () => {}), takeAllocationConflict: () => false }));


const mockStore: { allocation: SavingsState['allocation'] } = { allocation: null };
jest.mock('../src/db/household', () => {
  class AllocationExistsError extends Error {}
  return {
    AllocationExistsError,
    addAllocation: jest.fn((data) => {
      mockStore.allocation = { id: 'alloc-1', updatedAt: '', authorId: 'local', data };
      return 'alloc-1';
    }),
    deleteItem: jest.fn(() => {
      mockStore.allocation = null;
    }),
  };
});

const mockFund = (id: string, name: string, weight: 1 | 2 | 3, extra: Record<string, unknown> = {}) => ({
  id,
  updatedAt: '',
  authorId: 'local',
  data: { name, weight, monthlyTargetPaise: null, openingPaise: 0, kind: 'normal', ownerId: null, archived: false, sortOrder: 0, ...extra },
});
const mockFunds = [
  mockFund('vacation', 'Vacation', 3),
  mockFund('vehicle', 'Vehicle maintenance', 2),
  mockFund('doctor', 'Doctor', 2, { monthlyTargetPaise: mockR(2500) }),
  mockFund('parents', 'Parents', 2),
  mockFund('hometown', 'Home-town travel', 2),
  mockFund('electronics', 'Electronics', 1),
  mockFund('furniture', 'Furniture', 1),
  mockFund('apparel', 'Apparel', 1),
  mockFund('gf-you', 'Guilt-free money · You', 1, { kind: 'guilt_free', ownerId: 'me' }),
  mockFund('gf-partner', 'Guilt-free money · Partner', 1, { kind: 'guilt_free', ownerId: 'them' }),
  mockFund('misc', 'Misc', 1),
];

const mockTopUps: { fundId: string; amountPaise: number; month: string }[] = [];
jest.mock('../src/db/upcoming', () => ({ topUpsFor: () => mockTopUps }));
jest.mock('../src/db/savings', () => ({
  householdMonths: () => ['2026-11'],
  savingsState: jest.fn(
    (): SavingsState => ({
      month: '2026-11',
      breakdown: { incomePaise: mockR(120000), incomeCredits: 1, minePaise: mockR(14230), oursPaidPaise: mockR(60930), emis: [{ name: 'Home loan', paise: mockR(42000) }], emiPaise: mockR(42000) },
      mine: mockR(2840),
      partner: mockR(19610),
      suggestion: { state: 'suggested', amountPaise: mockR(22450) },
      funds: mockFunds as never,
      allocation: mockStore.allocation,
    })
  ),
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const household = require('../src/db/household') as Record<string, jest.Mock>;

beforeEach(() => {
  mockStore.allocation = null;
  mockTopUps.length = 0;
  jest.clearAllMocks();
});

const shareOf = (name: string) => {
  const row = screen.getByText(name).parent!.parent!;
  return row;
};

it('renders the ₹22,450 worked example exactly (logic §3)', async () => {
  await render(<SavingsScreen />);
  expect(screen.getByText("Split November's savings")).toBeTruthy();
  expect(screen.getByDisplayValue('22,450')).toBeTruthy();
  expect(screen.getByText('Suggested from your statements')).toBeTruthy();
  const expected: [string, string][] = [
    ['Vacation', '₹3,990'],
    ['Vehicle maintenance', '₹2,660'],
    ['Doctor', '₹2,500'],
    ['Parents', '₹2,660'],
    ['Home-town travel', '₹2,660'],
    ['Electronics', '₹1,330'],
    ['Misc', '₹1,330'],
    ['Guilt-free money · You', '₹1,330'],
  ];
  for (const [name, amount] of expected) {
    expect(shareOf(name)).toHaveTextContent(new RegExp(amount));
  }
  expect(screen.getByText('Hit its ₹2,500 monthly target, extra shared out')).toBeTruthy();
  expect(screen.getAllByText('Spends stay private')).toHaveLength(2);
  expect(screen.getByText('Add ₹22,450 to funds')).toBeTruthy();
});

it('shows how the number was worked out', async () => {
  await render(<SavingsScreen />);
  await fireEvent.press(screen.getByText('How we got this number'));
  expect(screen.getByText('You · worked out on your phone')).toBeTruthy();
  expect(screen.getByText('Home loan')).toBeTruthy();
  expect(shareOf('Your contribution')).toHaveTextContent(/₹2,840/);
  expect(shareOf("Partner's contribution")).toHaveTextContent(/₹19,610/);
});

it('editing the amount updates every row and the status line', async () => {
  await render(<SavingsScreen />);
  await fireEvent.changeText(screen.getByLabelText('Amount saved this month in rupees'), '17000');
  expect(screen.getByDisplayValue('17,000')).toBeTruthy();
  expect(screen.getByText('Your number (suggested ₹22,450)')).toBeTruthy();
  expect(screen.getByText('Add ₹17,000 to funds')).toBeTruthy();
  expect(shareOf('Vacation')).toHaveTextContent(/₹3,000/);
  await fireEvent.press(screen.getByText('Use suggested ₹22,450'));
  expect(screen.getByDisplayValue('22,450')).toBeTruthy();
});

it('confirm writes one allocation, then Undo removes it', async () => {
  await render(<SavingsScreen />);
  await fireEvent.press(screen.getByText('Add ₹22,450 to funds'));
  expect(household.addAllocation).toHaveBeenCalledTimes(1);
  const data = household.addAllocation.mock.calls[0][0];
  expect(data.month).toBe('2026-11');
  expect(data.amountPaise).toBe(mockR(22450));
  expect(data.shares.reduce((t: number, s: { sharePaise: number }) => t + s.sharePaise, 0)).toBe(mockR(22450));
  expect(await screen.findByText('₹22,450 added to 11 funds')).toBeTruthy();
  await fireEvent.press(screen.getByText('Undo'));
  expect(household.deleteItem).toHaveBeenCalledWith('alloc-1');
  expect(await screen.findByText('Add ₹22,450 to funds')).toBeTruthy();
});

it('an extra top-up comes off the top before the split (M6 fix 2)', async () => {
  mockTopUps.push({ fundId: 'vehicle', amountPaise: mockR(6000), month: '2026-11' });
  await render(<SavingsScreen />);
  expect(screen.getByText(/Includes the ₹6,000 extra top-up for Vehicle maintenance/)).toBeTruthy();
  // ₹16,450 split by weight: Vacation 3/17 → ₹2,903 + remainder.
  expect(shareOf('Total')).toHaveTextContent(/₹22,450/);
  await fireEvent.press(screen.getByText('Add ₹22,450 to funds'));
  const data = household.addAllocation.mock.calls[0][0];
  expect(data.shares.reduce((t: number, s: { sharePaise: number }) => t + s.sharePaise, 0)).toBe(mockR(16450));
});
