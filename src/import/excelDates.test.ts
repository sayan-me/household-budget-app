import * as XLSX from 'xlsx';

import { parseExcel } from './excel';
import { applyMapping } from './importStatement';
import { parseDateCell } from './normalise';

function serial(year: number, month: number, day: number): number {
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / 86400000);
}

describe('Excel files with real date cells', () => {
  it('keeps every row and returns the right ISO dates', () => {
    const header = ['Date', 'Narration', 'Withdrawal Amt.', 'Deposit Amt.'];
    const data = [
      [serial(2026, 8, 1), 'NEFT CR SALARY', '', 120000],
      [serial(2026, 8, 2), 'UPI-SHOP-q123@ybl-HDFC0000001-111111111111-UPI', 240, ''],
      [serial(2026, 8, 3), 'UPI-OTHER-q456@ybl-HDFC0000001-222222222222-UPI', 100, ''],
    ];

    const ws = XLSX.utils.aoa_to_sheet([header, ...data]);
    for (let r = 1; r <= 3; r++) {
      const addr = XLSX.utils.encode_cell({ c: 0, r });
      if (ws[addr]) {
        ws[addr].t = 'n';
        ws[addr].z = 'dd/mm/yy';
      }
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet 1');
    const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

    const parsed = parseExcel(new Uint8Array(out), 'xlsx');
    expect(parsed.table.rows).toHaveLength(3);

    const rows = applyMapping(parsed, parsed.suggestedMapping, 1);
    expect(rows).toHaveLength(3);
    expect(rows.map((r) => r.date)).toEqual(['2026-08-01', '2026-08-02', '2026-08-03']);
  });

  it('decodes serial dates without timezone arithmetic', () => {
    expect(parseDateCell(serial(2026, 8, 1))).toBe('2026-08-01');
    expect(parseDateCell(serial(2026, 12, 31))).toBe('2026-12-31');
  });
});
