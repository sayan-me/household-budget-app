// The household code as a QR grid. Pure: the screen draws it with SVG.
import qrcodeGenerator from 'qrcode-generator';

/** true = dark module. Error correction M, size picked to fit the text. */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcodeGenerator(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

/** "✓ Synced 3 min ago" (screens.md §9). */
export function syncedLabel(lastSyncedIso: string | null, now: Date): string {
  if (!lastSyncedIso) return 'Not synced yet';
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(lastSyncedIso).getTime()) / 60000));
  return `✓ Synced ${minutes} min ago`;
}
