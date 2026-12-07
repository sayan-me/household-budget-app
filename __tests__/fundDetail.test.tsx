// Fund detail "Add money" (asked by Sayan, 7 Dec 2026): put money straight
// into one fund, not split by weight. Guilt-free funds don't offer it.

import { fireEvent, render, screen } from '@testing-library/react-native';

import FundDetailScreen from '../app/funds/[fundId]';

const mockAddTopUp = jest.fn((..._a: unknown[]) => () => {});
let mockKind: 'normal' | 'guilt_free' = 'normal';

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
    useRouter: () => ({ back: jest.fn() }),
    useLocalSearchParams: () => ({ fundId: 'school' }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/sync/household', () => ({ getDeviceId: jest.fn(async () => 'me') }));
jest.mock('../src/db/household', () => ({ getPrivateOpening: () => 0, setPrivateOpening: jest.fn(), updateFund: jest.fn() }));
jest.mock('../src/db/savings', () => ({ nextSplitMonth: () => '2026-11' }));
jest.mock('../src/db/upcoming', () => ({ addTopUp: (...a: unknown[]) => mockAddTopUp(...a) }));
jest.mock('../src/db/funds', () => ({
  listWithdrawals: () => [],
  fundViews: () => [
    {
      fund: { id: 'school', updatedAt: '', authorId: 'local', data: { name: 'School fees', weight: 2, monthlyTargetPaise: null, openingPaise: 0, kind: mockKind, ownerId: 'me', archived: false, sortOrder: 0 } },
      balancePaise: 1000000,
      overdrawn: false,
      allocations: [],
      lastWithdrawal: null,
      topUps: [],
    },
  ],
}));

beforeEach(() => {
  mockAddTopUp.mockClear();
  mockKind = 'normal';
});

it('adds money to one fund without splitting it', async () => {
  await render(<FundDetailScreen />);
  await fireEvent.press(await screen.findByText('Add money'));
  expect(screen.getByText("Goes straight into School fees, not split by weight. It comes out of November's savings before the rest is split.")).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Amount to add in rupees'), '15000');
  await fireEvent.press(screen.getByText('Add ₹15,000'));
  expect(mockAddTopUp).toHaveBeenCalledWith('school', 1500000, null, expect.any(Date));
  expect(screen.getByText('₹15,000 added to School fees')).toBeTruthy();
});

it('a guilt-free fund has no Add money (it would share the amount)', async () => {
  mockKind = 'guilt_free';
  await render(<FundDetailScreen />);
  await screen.findByText('Balance');
  expect(screen.queryByText('Add money')).toBeNull();
});
