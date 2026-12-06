// tweetnacl needs a secure random source. Browsers and Node have
// crypto.getRandomValues; on a phone, expo-crypto provides it.
import nacl from 'tweetnacl';

let installed = false;

export function ensureRandom(): void {
  if (installed) return;
  installed = true;
  const webCrypto = (globalThis as { crypto?: { getRandomValues?: unknown } }).crypto;
  if (typeof webCrypto?.getRandomValues === 'function') return; // tweetnacl finds it itself
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const ExpoCrypto = require('expo-crypto') as typeof import('expo-crypto');
  nacl.setPRNG((out: Uint8Array, n: number) => {
    const bytes = ExpoCrypto.getRandomBytes(n);
    for (let i = 0; i < n; i++) out[i] = bytes[i];
  });
}

export function randomBytes(n: number): Uint8Array {
  ensureRandom();
  return nacl.randomBytes(n);
}

/** A random id (UUID v4 shape) for households and devices. */
export function randomId(): string {
  const b = randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
