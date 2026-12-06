// M6 Agenda (screens.md §8): steps, Save and finish, empty decision.

import { fireEvent, render, screen } from '@testing-library/react-native';

import AgendaScreen from '../app/agenda';
import type { AgendaState } from '../src/db/agenda';

jest.mock('expo-router', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
    useRouter: () => ({ back: jest.fn() }),
    useFocusEffect: (cb: () => void) => React.useEffect(cb, [cb]),
  };
});
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('../src/sync/household', () => ({ getDeviceId: jest.fn(async () => 'me') }));
jest.mock('../src/sync/runtime', () => ({ onSyncChange: () => () => {} }));
jest.mock('../src/db/savings', () => ({ householdMonths: () => ['2026-12'] }));
jest.mock('../src/db/household', () => ({ getSettings: () => ({ splitRatio: null, ratioOwner: null, reminder: null }) }));

const R = (r: number) => r * 100;
const mockSave = jest.fn();
const mockState: AgendaState = {
  month: '2026-12',
  prevMonth: '2026-11',
  savedPaise: R(25000),
  prevSavedPaise: R(22450),
  fundsToppedUp: 6,
  fundCount: 6,
  spendPaise: R(120000),
  prevSpendPaise: R(135230),
  fromFundsPaise: R(4500),
  totalSavedPaise: R(80000),
  topFunds: [{ id: 'v', name: 'Vehicle maintenance', balancePaise: R(10080), low: true }],
  comingUp: [{ id: 'c', name: 'Car insurance', dueMonth: '2027-01', amountPaise: R(24000), shortPaise: R(6000) }],
  note: null,
  lastNote: { month: '2026-11', text: 'Cook at home on weekdays', editedBy: 'them', done: true },
};
jest.mock('../src/db/agenda', () => ({ agendaState: () => mockState, saveNote: (...a: unknown[]) => mockSave(...a) }));

it('walks the four steps and saves an empty decision', async () => {
  await render(<AgendaScreen />);
  expect(await screen.findByText('You saved ₹25,000 together, ₹2,550 more than November.')).toBeTruthy();
  expect(screen.getByText('Step 1 of 4')).toBeTruthy();
  await fireEvent.press(screen.getByText('Next'));
  expect(screen.getByText('₹80,000 saved across 6 funds.')).toBeTruthy();
  expect(screen.getByText('Vehicle maintenance · low')).toBeTruthy();
  await fireEvent.press(screen.getByText('Next'));
  expect(screen.getByText('1 cost needs a plan.')).toBeTruthy();
  expect(screen.getByText('₹6,000 short')).toBeTruthy();
  await fireEvent.press(screen.getByText('Next'));
  expect(screen.getByText("What's one thing you'll do differently in January?")).toBeTruthy();
  expect(screen.getByText('Last month: “Cook at home on weekdays”')).toBeTruthy();
  await fireEvent.press(screen.getByText('Save and finish'));
  expect(mockSave).toHaveBeenCalledWith('2026-12', '', 'me');
  expect(screen.getByText("December's Money Date is done.")).toBeTruthy();
});
