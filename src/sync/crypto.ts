// End-to-end encryption of shared items (AGENTS.md: tweetnacl secretbox with
// the household key). The server only ever sees `ciphertext` and `nonce`.
import nacl from 'tweetnacl';
import { decode, encode } from 'base64-arraybuffer';

import { randomBytes } from './random';

export const KEY_BYTES = nacl.secretbox.keyLength; // 32

export function generateHouseholdKey(): Uint8Array {
  return randomBytes(KEY_BYTES);
}

export interface Sealed {
  ciphertext: string; // base64
  nonce: string; // base64
}

export class DecryptError extends Error {
  constructor() {
    super("Couldn't unlock a shared item. Was it made with a different household key?");
    this.name = 'DecryptError';
  }
}

function utf8Encode(text: string): Uint8Array {
  const out: number[] = [];
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(out);
}

function utf8Decode(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i++];
    let c: number;
    if (b < 0x80) c = b;
    else if (b < 0xe0) c = ((b & 31) << 6) | (bytes[i++] & 63);
    else if (b < 0xf0) c = ((b & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    else c = ((b & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63);
    out += String.fromCodePoint(c);
  }
  return out;
}

const toBase64 = (bytes: Uint8Array) => encode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
const fromBase64 = (text: string) => new Uint8Array(decode(text));

/**
 * An opaque, per-household label for "the allocation for this month", so the
 * server can refuse a second one without learning the month: a hash of the
 * household key and the name. Hex, 32 chars.
 */
export function slotFor(key: Uint8Array, name: string): string {
  const name8 = utf8Encode(name);
  const input = new Uint8Array(key.length + name8.length);
  input.set(key);
  input.set(name8, key.length);
  return Array.from(nacl.hash(input).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function seal(value: unknown, key: Uint8Array): Sealed {
  const nonce = randomBytes(nacl.secretbox.nonceLength);
  const box = nacl.secretbox(utf8Encode(JSON.stringify(value)), nonce, key);
  return { ciphertext: toBase64(box), nonce: toBase64(nonce) };
}

export function open<T = unknown>(sealed: Sealed, key: Uint8Array): T {
  const plain = nacl.secretbox.open(fromBase64(sealed.ciphertext), fromBase64(sealed.nonce), key);
  if (!plain) throw new DecryptError();
  return JSON.parse(utf8Decode(plain)) as T;
}

export const keyToBase64 = toBase64;
export const keyFromBase64 = fromBase64;
