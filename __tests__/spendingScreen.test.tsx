// M5 Spending screen (screens.md §5): Mine | Ours never mixed, waiting banner,
// who paid what, settle-up footer (logic §6 worked example).

import { fireEvent, render, screen } from '@testing-library/react-native';

import SpendingScreen from '../app/(tabs)/spending';
import { settleUp } from '../src/domain/settle';

const mockR = (r: number) => r * 100;

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
    useRouter: () => ({ back: jest.fn() }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/sync/household', () => ({ getDeviceId: jest.fn(async () => 'me'), getHousehold: jest.fn(async () => ({ householdId: 'h' })) }));
jest.mock('../src/sync/runtime', () => ({ onSyncChange: () => () => {}, lastSynced: () => null }));

const mockPrefs = new Map<string, string>();
jest.mock('../src/db/prefs', () => ({ getPref: (k: string) => mockPrefs.get(k) ?? null, setPref: (k: string, v: string) => mockPrefs.set(k, v) }));

const mockOurs = {
  totalPaise: mockR(74300),
  youPaise: mockR(60930),
  partnerPaise: mockR(13370),
  categories: [
    { category: 'Groceries', paise: mockR(40000) },
    { category: 'Utilities', paise: mockR(34300) },
  ],
  loans: [{ name: 'Home loan', emiPaise: mockR(42000), endDate: null }],
  fromFunds: [{ fund: 'Doctor', payee: 'Apollo Pharmacy', amountPaise: mockR(1220) }],
  partnerContribution: undefined as number | undefined,
  hasPartnerData: true,
  ratio: 0.6 as number | null,
  settle: { kind: 'partner_owes', amountPaise: mockR(16350) },
};
jest.mock('../src/db/savings', () => ({ householdMonths: () => ['2026-11'] }));
jest.mock('../src/db/spending', () => ({
  mineView: () => ({ totalPaise: mockR(14230), lastMonthPaise: mockR(15350), categories: [{ category: 'Shopping', paise: mockR(14230) }], guiltFree: null }),
  oursView: () => mockOurs,
}));

beforeEach(() => mockPrefs.clear());

it('opens on Ours: household total, who paid, loans, paid from funds, the 60/40 footer, waiting banner', async () => {
  await render(<SpendingScreen />);
  expect(await screen.findByText('Household spending')).toBeTruthy();
  expect(screen.getByText('₹74,300')).toBeTruthy();
  expect(screen.getByText('Waiting for Partner to import November. Totals will update when they do.')).toBeTruthy();
  expect(screen.getByText('Not in spending above. Taken off before savings.')).toBeTruthy();
  expect(screen.getByText('Doctor · Apollo Pharmacy')).toBeTruthy();
  expect(screen.getByText('With your 60/40 split, Partner owes you ₹16,350.')).toBeTruthy();
  expect(screen.queryByText('My spending')).toBeNull();
});

it('Mine shows only Mine numbers and remembers the choice', async () => {
  await render(<SpendingScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Mine' }));
  expect(screen.getByText('My spending')).toBeTruthy();
  expect(screen.getAllByText('₹14,230').length).toBeGreaterThan(0);
  expect(screen.getByText('₹1,120 less than October')).toBeTruthy();
  expect(screen.queryByText('Household spending')).toBeNull();
  expect(screen.queryByText('₹74,300')).toBeNull();
  expect(mockPrefs.get('spendingTab')).toBe('mine');
});

it('the worked example settles as in logic §6', () => {
  expect(settleUp(mockR(60930), mockR(74300), 0.6)).toEqual(mockOurs.settle);
});
