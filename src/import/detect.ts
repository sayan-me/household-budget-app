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
  // Modern encrypted .xlsx files are OLE/CFB containers, not ZIPs.
  return matchesMagic(bytes, OLE_MAGIC) && containsAscii(bytes, 'EncryptionInfo');
}

export function isEncryptedPdf(bytes: Uint8Array): boolean {
  return containsAscii(bytes, '/Encrypt');
}

function matchesMagic(bytes: Uint8Array, magic: number[]): boolean {
  if (bytes.length < magic.length) return false;
  return magic.every((b, i) => bytes[i] === b);
}

function containsAscii(bytes: Uint8Array, needle: string): boolean {
  const haystack = new TextDecoder('latin1').decode(bytes);
  return haystack.includes(needle);
}
