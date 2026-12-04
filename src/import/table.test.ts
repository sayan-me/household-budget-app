import {
  cleanTable,
  findHeaderRow,
  guessColumnMapping,
  isMappingValid,
} from './table';
import { parseAmountCell, parseDateCell } from './normalise';

const HDFC_HEADERS = [
  'Date',
  'Narration',
  'Chq./Ref.No.',
  'Value Dt',
  'Withdrawal Amt.',
  'Deposit Amt.',
  'Closing Balance',
];

describe('header detection and cleanup', () => {
  it('finds the header row below the preamble', () => {
    const rows = [
      ['HDFC BANK Ltd.'],
      [],
      ['MR. TEST USER'],
      ['Statement From  :  01/08/2026'],
      HDFC_HEADERS,
      ['01/08/26', 'NEFT CR SALARY', '', '01/08/26', '', '120000', '205000'],
    ];
    expect(findHeaderRow(rows)).toBe(4);
  });

  it('skips asterisk rows and stops at the footer', () => {
    const rows = [
      HDFC_HEADERS,
      ['********', '********', '', '', '', '', ''],
      ['01/08/26', 'NEFT CR SALARY', '', '01/08/26', '', '120000', '205000'],
      [],
      ['', '', '', '', 'Dr Count', 'Cr Count'],
      ['---  End Of Statement ---'],
    ];
    const table = cleanTable(rows);
    expect(table.headers).toEqual(HDFC_HEADERS);
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0][1]).toBe('NEFT CR SALARY');
  });

  it('guesses the HDFC savings column mapping', () => {
    expect(guessColumnMapping(HDFC_HEADERS)).toEqual([
      'date',
      'description',
      'skip',
      'skip',
      'debit',
      'credit',
      'skip',
    ]);
  });

  it('validates mappings', () => {
    expect(isMappingValid(['date', 'description', 'debit', 'credit'])).toBe(true);
    expect(isMappingValid(['date', 'description', 'amount', 'drcr'])).toBe(true);
    expect(isMappingValid(['date', 'description', 'amount'])).toBe(false);
    expect(isMappingValid(['description', 'debit', 'credit'])).toBe(false);
  });
});

describe('cell parsing', () => {
  it('parses Indian statement dates', () => {
    expect(parseDateCell('01/08/26')).toBe('2026-08-01');
    expect(parseDateCell('02/10/2026')).toBe('2026-10-02');
    expect(parseDateCell('2026-08-01')).toBe('2026-08-01');
    expect(parseDateCell(new Date(2026, 7, 1))).toBe('2026-08-01');
    expect(parseDateCell('not a date')).toBeNull();
  });

  it('parses amounts to paise', () => {
    expect(parseAmountCell('1,240.00')).toBe(124000);
    expect(parseAmountCell(120000.5)).toBe(12000050);
    expect(parseAmountCell('(500)')).toBe(-50000);
    expect(parseAmountCell('₹ 38,250.50')).toBe(3825050);
    expect(parseAmountCell('')).toBeNull();
  });
});
