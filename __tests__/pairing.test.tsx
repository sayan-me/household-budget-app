// M4 pairing screens (screens.md §1): join by code, edge-case copy, and the
// creator's screen moving on when the partner joins. Uses the in-memory server.

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import ScanScreen from '../app/(onboarding)/scan';
import ShowCodeScreen from '../app/(onboarding)/show-code';
import { householdCode } from '../src/sync/code';
import { generateHouseholdKey } from '../src/sync/crypto';
import { createHousehold, getHousehold } from '../src/sync/household';
import { MemoryServer } from '../src/sync/transport';

const mockServer = new MemoryServer();
const mockSecrets = new Map<string, string>();
const mockReplace = jest.fn();
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  router: { replace: (...a: unknown[]) => mockReplace(...a), push: (...a: unknown[]) => mockPush(...a), back: jest.fn() },
  useRouter: () => ({ back: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-camera', () => ({
  CameraView: () => null,
  useCameraPermissions: () => [{ granted: false, canAskAgain: false }, jest.fn()],
}));
jest.mock('../src/sync/secrets', () => ({
  getSecret: async (k: string) => mockSecrets.get(k) ?? null,
  setSecret: async (k: string, v: string) => void mockSecrets.set(k, v),
  deleteSecret: async (k: string) => void mockSecrets.delete(k),
}));
jest.mock('../src/sync/runtime', () => ({
  getTransport: () => mockServer.transport(),
  startSync: jest.fn(async () => true),
}));

beforeEach(() => {
  mockSecrets.clear();
  mockServer.members.clear();
  mockReplace.mockClear();
});

async function paste(code: string) {
  await render(<ScanScreen />);
  await fireEvent.changeText(screen.getByLabelText('Household code'), code);
  await fireEvent.press(screen.getByText('Join'));
}

it('rejects something that is not a Money Date code', async () => {
  await paste('https://example.com/not-ours');
  expect(await screen.findByText("That isn't a Money Date code.")).toBeTruthy();
  expect(await getHousehold()).toBeNull();
});

const FULL = '5b9e2c1a-0000-4000-8000-000000000001';

it('refuses a third person', async () => {
  const code = householdCode(FULL, generateHouseholdKey());
  await mockServer.transport().join(FULL, 'a', 'A');
  await mockServer.transport().join(FULL, 'b', 'B');
  await paste(code);
  expect(await screen.findByText('This household already has two people.')).toBeTruthy();
  expect(await getHousehold()).toBeNull();
});

it('a good code saves the key and goes to "You\'re paired"', async () => {
  const key = generateHouseholdKey();
  await paste(householdCode('5b9e2c1a-0000-4000-8000-000000000002', key));
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(onboarding)/paired'));
  expect((await getHousehold())?.key).toEqual(key);
});

it('the code screen moves on by itself once the partner joins', async () => {
  jest.useFakeTimers();
  try {
    const code = await createHousehold(mockServer.transport(), 'A');
    await render(<ShowCodeScreen />);
    await act(async () => {});
    expect(screen.getByText(code)).toBeTruthy();
    await mockServer.transport().join((await getHousehold())!.householdId, 'partner-phone', 'B');
    await act(async () => {
      jest.advanceTimersByTime(2100);
    });
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/(onboarding)/paired'));
  } finally {
    jest.useRealTimers();
  }
});
