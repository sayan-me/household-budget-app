import type { StatementFormat } from './types';

const OLE_MAGIC = [0xd0, 0xcf, 0x11, 0xe0];

export function detectFormat(fileName: string, bytes?: Uint8Array): StatementFormat | null {
  const ext = fileName.toLowerCase().split('.').pop();
  if (ext === 'csv') return 'csv';
  if (ext === 'xls') return 'xls';
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'pdf') return 'pdf';

  if (bytes && bytes.length >= 4) {
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) return 'xlsx'; // PK zip
    if (matchesMagic(bytes, OLE_MAGIC)) return 'xls';
    if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
      return 'pdf'; // %PDF
    }
  }
  return null;
}

export function isEncryptedXlsx(bytes: Uint8Array): boolean {
  // Modern encrypted .xls/.xlsx files are OLE/CFB containers, not ZIPs.
  // The EncryptionInfo directory entry is stored as UTF-16LE on some writers.
  return (
    matchesMagic(bytes, OLE_MAGIC) &&
    (containsAscii(bytes, 'EncryptionInfo') || containsUtf16Le(bytes, 'EncryptionInfo'))
  );
}

export function isEncryptedPdf(bytes: Uint8Array): boolean {
  return containsAscii(bytes, '/Encrypt');
}

function matchesMagic(bytes: Uint8Array, magic: number[]): boolean {
  if (bytes.length < magic.length) return false;
  return magic.every((b, i) => bytes[i] === b);
}

function containsAscii(bytes: Uint8Array, needle: string): boolean {
  const pattern = Array.from(needle, (c) => c.charCodeAt(0) & 0xff);
  return containsPattern(bytes, pattern);
}

function containsUtf16Le(bytes: Uint8Array, needle: string): boolean {
  const pattern: number[] = [];
  for (const c of needle) {
    const code = c.charCodeAt(0);
    pattern.push(code & 0xff, (code >> 8) & 0xff);
  }
  return containsPattern(bytes, pattern);
}

function containsPattern(bytes: Uint8Array, pattern: number[]): boolean {
  outer: for (let i = 0; i + pattern.length <= bytes.length; i++) {
    for (let j = 0; j < pattern.length; j++) {
      if (bytes[i + j] !== pattern[j]) continue outer;
    }
    return true;
  }
  return false;
}
