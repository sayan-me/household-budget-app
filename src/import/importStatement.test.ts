/* eslint-disable @typescript-eslint/no-require-imports */
import fs from 'node:fs';
import path from 'node:path';

import { parseStatement, applyMapping, PasswordRequiredError, EncryptedExcelUnsupportedError } from './importStatement';
import { dedupeRows } from './normalise';
import { detectFormat, isEncryptedPdf, isEncryptedXlsx } from './detect';
import type { NormalisedRow } from './types';

// pdf.js is ESM-only; run it in plain Node via a helper script rather than
// through Jest's CommonJS module registry.
jest.mock('./pdfExtract', () => ({
  extractPdfTextLines: async (data: Uint8Array, password?: string) => {
    const { execFileSync } = require('node:child_process');
    const fs = require('node:fs');
    const os = require('node:os');
    const path = require('node:path');
    const script = path.resolve(__dirname, '../../scripts/extract-pdf-lines.mjs');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moneydate-pdf-'));
    const file = path.join(dir, 'statement.pdf');
    fs.writeFileSync(file, data);
    try {
      const args = [script, file];
      if (password) args.push(password);
      const out = execFileSync(process.execPath, args, {
        encoding: 'utf-8',
        maxBuffer: 64 * 1024 * 1024,
      });
      return JSON.parse(out) as string[];
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
}));

function fixtureBytes(name: string): Uint8Array {
  return new Uint8Array(fs.readFileSync(path.resolve(__dirname, '../../fixtures/statements', name)));
}

async function parseFixture(name: string, password?: string) {
  const parsed = await parseStatement(name, fixtureBytes(name), password);
  return { parsed, rows: applyMapping(parsed, parsed.suggestedMapping, 1) };
}

function countDirections(rows: NormalisedRow[]) {
  return {
    debits: rows.filter((r) => r.direction === 'debit').length,
    credits: rows.filter((r) => r.direction === 'credit').length,
  };
}

describe('format detection', () => {
  it('detects by file extension and magic bytes', () => {
    expect(detectFormat('a.csv')).toBe('csv');
    expect(detectFormat('a.xls')).toBe('xls');
    expect(detectFormat('a.xlsx')).toBe('xlsx');
    expect(detectFormat('a.pdf')).toBe('pdf');
    expect(detectFormat('a.txt')).toBeNull();
  });

  it('detects encryption', () => {
    expect(isEncryptedXlsx(fixtureBytes('hdfc_savings_sample.xlsx'))).toBe(false);
    expect(isEncryptedXlsx(fixtureBytes('hdfc_savings_sample_locked.xlsx'))).toBe(true);
    expect(isEncryptedPdf(fixtureBytes('hdfc_card_sample.pdf'))).toBe(false);
    expect(isEncryptedPdf(fixtureBytes('hdfc_card_sample_locked.pdf'))).toBe(true);
  });
});

describe('HDFC savings fixtures (csv / xls / xlsx)', () => {
  it('parses CSV with the right rows and directions', async () => {
    const { parsed, rows } = await parseFixture('hdfc_savings_sample.csv');
    expect(parsed.suggestedMapping).toEqual([
      'date',
      'description',
      'skip',
      'skip',
      'debit',
      'credit',
      'skip',
    ]);

    expect(rows).toHaveLength(395);
    expect(countDirections(rows)).toEqual({ debits: 392, credits: 3 });
    for (const row of rows) {
      expect(row.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(row.amountPaise).toBeGreaterThan(0);
    }

    const salary = rows.find((r) => r.description.startsWith('NEFT CR-ACME0000001'));
    expect(salary).toMatchObject({ date: '2026-08-01', amountPaise: 12000000, direction: 'credit' });

    const emi = rows.find((r) => r.description.startsWith('ACH D- HDFC BANK LTD'));
    expect(emi).toMatchObject({ date: '2026-08-05', amountPaise: 4200000, direction: 'debit' });

    const billpay = rows.find((r) => r.description.startsWith('IB BILLPAY DR'));
    expect(billpay).toMatchObject({ date: '2026-08-20', amountPaise: 3825050, direction: 'debit' });

    const ft = rows.find((r) => r.description.startsWith('FT - DR'));
    expect(ft).toMatchObject({ date: '2026-08-25', amountPaise: 1500000, direction: 'debit' });
  });

  it('parses XLS and XLSX to the same rows as CSV', async () => {
    const csv = await parseFixture('hdfc_savings_sample.csv');
    const xls = await parseFixture('hdfc_savings_sample.xls');
    const xlsx = await parseFixture('hdfc_savings_sample.xlsx');

    expect(xls.rows).toEqual(csv.rows);
    expect(xlsx.rows).toEqual(csv.rows);
    expect(countDirections(xls.rows)).toEqual(countDirections(csv.rows));
    expect(countDirections(xlsx.rows)).toEqual(countDirections(csv.rows));
  });
});

describe('HDFC card PDF fixtures', () => {
  it('parses all 13 rows including wrapped GST and international sections', async () => {
    const { rows } = await parseFixture('hdfc_card_sample.pdf');
    expect(rows).toHaveLength(13);

    const zomato = rows.find((r) => r.description === 'ZOMATOGURGAON');
    expect(zomato).toMatchObject({ date: '2026-10-02', amountPaise: 124000, direction: 'debit' });

    const waiver = rows.find((r) => r.description === 'PETRO SURCHARGE WAIVER');
    expect(waiver).toMatchObject({ amountPaise: 2500, direction: 'credit' });

    const cardPayment = rows.find((r) => r.description.startsWith('CREDIT CARD PAYMENT'));
    expect(cardPayment).toMatchObject({ amountPaise: 3825050, direction: 'credit' });

    const refund = rows.find((r) => r.date === '2026-10-11');
    expect(refund).toMatchObject({ amountPaise: 41230, direction: 'credit' });

    const gst = rows.find((r) => r.date === '2026-10-17');
    expect(gst).toMatchObject({ amountPaise: 7421, direction: 'debit' });
    expect(gst?.description).toContain('IGST-VPS0000000001');
    expect(gst?.description).toContain('ST000000000000000000001');

    const intl = rows.find((r) => r.description.startsWith('ANTHROPIC'));
    expect(intl).toMatchObject({ date: '2026-10-09', amountPaise: 170000, direction: 'debit' });
  });

  it('requires a password for the locked PDF and opens it with test1234', async () => {
    await expect(parseFixture('hdfc_card_sample_locked.pdf')).rejects.toBeInstanceOf(
      PasswordRequiredError
    );

    const locked = await parseFixture('hdfc_card_sample_locked.pdf', 'test1234');
    const unlocked = await parseFixture('hdfc_card_sample.pdf');
    expect(locked.rows).toEqual(unlocked.rows);
  });
});

describe('encrypted Excel', () => {
  it('shows the clear fallback message instead of the unlock screen', async () => {
    await expect(parseFixture('hdfc_savings_sample_locked.xlsx')).rejects.toBeInstanceOf(
      EncryptedExcelUnsupportedError
    );
    // Even with the right password we route to the same honest message.
    await expect(parseFixture('hdfc_savings_sample_locked.xlsx', 'test1234')).rejects.toThrow(
      "This Excel file is password-protected and we can't open it yet. Download the CSV or unprotected Excel version from your bank app."
    );
  });
});

describe('dedupe', () => {
  it('importing the same file twice adds 0 rows the second time', async () => {
    const { rows } = await parseFixture('hdfc_savings_sample.csv');
    const hashes = new Set<string>();

    const first = dedupeRows(1, rows, hashes);
    expect(first.fresh).toHaveLength(rows.length);
    expect(first.skipped).toBe(0);

    const second = dedupeRows(1, rows, hashes);
    expect(second.fresh).toHaveLength(0);
    expect(second.skipped).toBe(rows.length);
  });

  it('does not dedupe across accounts', async () => {
    const { rows } = await parseFixture('hdfc_savings_sample.csv');
    const hashes = new Set<string>();
    dedupeRows(1, rows, hashes);
    const otherAccount = dedupeRows(2, rows, hashes);
    expect(otherAccount.fresh).toHaveLength(rows.length);
  });

  it('keeps genuine duplicate payments in one file, then dedupes on re-import', () => {
    const row = {
      date: '2026-10-02',
      description: 'ZOMATO',
      amountPaise: 24000,
      direction: 'debit' as const,
    };
    const hashes = new Set<string>();
    const first = dedupeRows(1, [row, { ...row }], hashes);
    expect(first.fresh).toHaveLength(2);

    const second = dedupeRows(1, [row, { ...row }], hashes);
    expect(second.fresh).toHaveLength(0);
    expect(second.skipped).toBe(2);
  });

  it('uses card hh:mm to tell same-day same-amount rows apart', () => {
    const a = {
      date: '2026-10-02',
      description: 'ZOMATO',
      amountPaise: 24000,
      direction: 'debit' as const,
      time: '12:10',
    };
    const b = { ...a, time: '20:45' };
    const first = dedupeRows(1, [a, b], new Set<string>());
    expect(first.fresh).toHaveLength(2);
  });
});
