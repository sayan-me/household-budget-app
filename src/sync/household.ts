// Creating and joining a household (screens.md §1). The key is made on the
// phone and only ever travels inside the code/QR, never to the server.
import { generateHouseholdKey, keyFromBase64, keyToBase64 } from './crypto';
import { householdCode, parseHouseholdCode } from './code';
import { randomId } from './random';
import { deleteSecret, getSecret, setSecret } from './secrets';
import type { Transport } from './transport';

const KEY = 'household.key';
const ID = 'household.id';
const DEVICE = 'device.id';

export interface Household {
  householdId: string;
  key: Uint8Array;
  deviceId: string;
}

export async function getDeviceId(): Promise<string> {
  const existing = await getSecret(DEVICE);
  if (existing) return existing;
  const id = randomId();
  await setSecret(DEVICE, id);
  return id;
}

export async function getHousehold(): Promise<Household | null> {
  const [householdId, key] = await Promise.all([getSecret(ID), getSecret(KEY)]);
  if (!householdId || !key) return null;
  return { householdId, key: keyFromBase64(key), deviceId: await getDeviceId() };
}

async function save(householdId: string, key: Uint8Array) {
  await setSecret(ID, householdId);
  await setSecret(KEY, keyToBase64(key));
}

/** Makes a new household and returns the code to show the partner. */
export async function createHousehold(transport: Transport, displayName: string): Promise<string> {
  const householdId = randomId();
  const key = generateHouseholdKey();
  await transport.join(householdId, await getDeviceId(), displayName);
  await save(householdId, key);
  return householdCode(householdId, key);
}

/** The code again, for "Show household code again". */
export async function currentCode(): Promise<string | null> {
  const h = await getHousehold();
  return h ? householdCode(h.householdId, h.key) : null;
}

export type JoinOutcome = 'ok' | 'not_a_code' | 'full';

export async function joinHousehold(transport: Transport, code: string, displayName: string): Promise<JoinOutcome> {
  const parsed = parseHouseholdCode(code);
  if (!parsed) return 'not_a_code';
  const result = await transport.join(parsed.householdId, await getDeviceId(), displayName);
  if (result === 'full') return 'full';
  await save(parsed.householdId, parsed.key);
  return 'ok';
}

export async function leaveHousehold(): Promise<void> {
  await deleteSecret(ID);
  await deleteSecret(KEY);
}
