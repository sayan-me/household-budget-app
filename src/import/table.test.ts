import {
  cleanTable,
  findHeaderRow,
  guessColumnMapping,
  isMappingValid,
  mappingProblems,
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

describe('mappingProblems', () => {
  const rows = [
    ['01/09/26', 'UPI-SHOP-SHOP@YBL-YESB0YBLUPI-123456789012-REMARK', '0000123456789012', 90, null],
    ['02/09/26', 'ACH D- SOME BANK LTD-123456789', '0000002146135248', 2000, null],
  ];

  it('a good mapping has no problems', () => {
    expect(mappingProblems(['date', 'description', 'skip', 'debit', 'credit'], rows)).toEqual({
      blocking: [],
      warnings: [],
    });
  });

  it('names the missing Description column, and isMappingValid agrees', () => {
    const mapping = ['date', 'skip', 'skip', 'debit', 'credit'] as const;
    const { blocking } = mappingProblems([...mapping], rows);
    expect(blocking).toHaveLength(1);
    expect(blocking[0]).toMatch(/^Pick the Description column/);
    expect(isMappingValid([...mapping])).toBe(false);
  });

  it('names the missing Date and amount columns', () => {
    const { blocking } = mappingProblems(['skip', 'description', 'skip', 'skip', 'skip'], rows);
    expect(blocking).toEqual([
      'Pick the Date column. Each spend needs its date.',
      'Pick an Amount and a Dr / Cr column, or separate Debit and Credit columns.',
    ]);
  });

  it('warns when Description points at the reference-number column', () => {
    const { blocking, warnings } = mappingProblems(['date', 'skip', 'description', 'debit', 'credit'], rows);
    expect(blocking).toEqual([]);
    expect(warnings[0]).toMatch(/looks like numbers/);
  });

  it('warns when one role is on two columns', () => {
    const { warnings } = mappingProblems(['date', 'description', 'skip', 'debit', 'credit', 'date'], rows);
    expect(warnings).toContain('Date is picked for 2 columns. Keep it on one.');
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
