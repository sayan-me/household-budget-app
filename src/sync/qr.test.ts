import { householdCode } from './code';
import { generateHouseholdKey } from './crypto';
import { qrMatrix, syncedLabel } from './qr';

describe('qrMatrix', () => {
  it('draws a square grid with the three finder patterns', () => {
    const m = qrMatrix(householdCode('3f1c0a4e-0000-4000-8000-000000000001', generateHouseholdKey()));
    const n = m.length;
    expect(n).toBeGreaterThanOrEqual(21);
    expect(m.every((row) => row.length === n)).toBe(true);
    // Finder corners: top-left, top-right, bottom-left are dark.
    expect([m[0][0], m[0][n - 1], m[n - 1][0]]).toEqual([true, true, true]);
    // Bottom-right has no finder: the 7x7 block there isn't solid dark on its edge.
    expect(m[n - 1].slice(n - 7).every(Boolean)).toBe(false);
  });
});

describe('syncedLabel', () => {
  const now = new Date('2026-09-05T10:30:00Z');
  it('counts whole minutes', () => {
    expect(syncedLabel('2026-09-05T10:27:10Z', now)).toBe('✓ Synced 2 min ago');
    expect(syncedLabel('2026-09-05T10:30:00Z', now)).toBe('✓ Synced 0 min ago');
  });
  it('says so before the first sync', () => {
    expect(syncedLabel(null, now)).toBe('Not synced yet');
  });
});
