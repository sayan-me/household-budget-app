// The household code shown as a QR (screens.md §1):
//   moneydate:v1:<household_id>:<base64url key>
// It carries the secret key, so it is never logged or sent to the server.
import { KEY_BYTES, keyFromBase64, keyToBase64 } from './crypto';

const PREFIX = 'moneydate:v1:';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const NOT_A_CODE = "That isn't a Money Date code.";

export function householdCode(householdId: string, key: Uint8Array): string {
  const b64url = keyToBase64(key).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${PREFIX}${householdId}:${b64url}`;
}

export function parseHouseholdCode(text: string): { householdId: string; key: Uint8Array } | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith(PREFIX)) return null;
  const [householdId, b64url] = trimmed.slice(PREFIX.length).split(':');
  if (!householdId || !b64url || !UUID.test(householdId)) return null;
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4);
  let key: Uint8Array;
  try {
    key = keyFromBase64(padded);
  } catch {
    return null;
  }
  return key.length === KEY_BYTES ? { householdId: householdId.toLowerCase(), key } : null;
}
