import type { Cell, ColumnMapping, ColumnRole, Row, Table } from './types';

const HEADER_KEYWORDS: { role: ColumnRole; pattern: RegExp }[] = [
  { role: 'date', pattern: /^(txn\s*date|transaction\s*date|date)$/i },
  { role: 'description', pattern: /narration|description|details|particulars/i },
  { role: 'debit', pattern: /withdrawal|debit|dr\s*amount/i },
  { role: 'credit', pattern: /deposit|credit|cr\s*amount/i },
  { role: 'amount', pattern: /^amount(\s*\(inr\))?$/i },
  { role: 'drcr', pattern: /dr\s*\/?\s*cr|type/i },
];

const DATE_CELL = /^\d{1,2}[/-]\d{1,2}[/-]\d{2,4}$/;
const ISO_DATE_CELL = /^\d{4}-\d{2}-\d{2}$/;

// A first-column cell counts as a data row date whether the statement stores
// dates as text, real Excel date cells (serial numbers) or Date objects.
export function isDateLikeCell(cell: Cell): boolean {
  if (cell === null || cell === undefined || cell === '') return false;
  if (cell instanceof Date) return !Number.isNaN(cell.getTime());
  if (typeof cell === 'number') {
    // Excel serial dates for plausible statement years (1954–2118).
    return cell >= 10000 && cell <= 100000;
  }
  const s = String(cell).trim();
  return DATE_CELL.test(s) || ISO_DATE_CELL.test(s);
}

export function findHeaderRow(rows: Row[]): number {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const matches = row.filter((cell) =>
      HEADER_KEYWORDS.some((h) => h.pattern.test(String(cell ?? '').trim()))
    ).length;
    if (matches >= 2) return i;
  }
  return -1;
}

export function cleanTable(rows: Row[]): Table {
  const headerIndex = findHeaderRow(rows);
  if (headerIndex < 0) {
    return { headers: [], rows: [] };
  }

  const headers = rows[headerIndex].map((c) => String(c ?? '').trim());
  const dataRows: Row[] = [];
  let seenData = false;

  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (isAsteriskRow(row)) continue;
    if (isEmptyRow(row)) {
      if (seenData) break;
      continue;
    }

    if (seenData && !isDateLikeCell(row[0])) {
      // Footer such as "Dr Count", "Generated On", "End Of Statement".
      break;
    }

    dataRows.push(row);
    seenData = true;
  }

  return { headers, rows: dataRows };
}

export function guessColumnMapping(headers: string[]): ColumnMapping {
  const mapping: ColumnMapping = headers.map(() => 'skip');
  const used = new Set<ColumnRole>();

  headers.forEach((header, index) => {
    const h = header.trim();
    if (!h) return;

    // Value date is never the transaction date when a real Date column exists.
    if (/value\s*(dt|date)/i.test(h)) {
      mapping[index] = 'skip';
      return;
    }

    for (const { role, pattern } of HEADER_KEYWORDS) {
      if (!pattern.test(h)) continue;
      if (role === 'date' && used.has('date')) {
        mapping[index] = 'skip';
        return;
      }
      if ((role === 'debit' || role === 'credit') && used.has('amount')) {
        mapping[index] = 'skip';
        return;
      }
      if (role === 'amount' && (used.has('debit') || used.has('credit'))) {
        mapping[index] = 'skip';
        return;
      }
      if (used.has(role)) {
        mapping[index] = 'skip';
        return;
      }
      mapping[index] = role;
      used.add(role);
      return;
    }
  });

  return mapping;
}

export function isMappingValid(mapping: ColumnMapping): boolean {
  const hasDate = mapping.includes('date');
  const hasDescription = mapping.includes('description');
  const hasAmount = mapping.includes('amount') && mapping.includes('drcr');
  const hasDebitCredit = mapping.includes('debit') && mapping.includes('credit');
  return hasDate && hasDescription && (hasAmount || hasDebitCredit);
}

export interface MappingProblems {
  /** Missing columns: import stays disabled until these are fixed. */
  blocking: string[];
  /** Looks wrong but could be right: shown, import still allowed. */
  warnings: string[];
}

const ROLE_NAMES: Partial<Record<ColumnRole, string>> = {
  date: 'Date',
  description: 'Description',
  amount: 'Amount',
  debit: 'Debit',
  credit: 'Credit',
  drcr: 'Dr / Cr',
};

/**
 * Says, in plain words, what's wrong with a column mapping. Review needs the
 * date and the description (who was paid) to decide Mine or Ours, so a
 * missing one is called out by name instead of one generic line.
 */
export function mappingProblems(mapping: ColumnMapping, sampleRows: Row[] = []): MappingProblems {
  const blocking: string[] = [];
  const warnings: string[] = [];

  if (!mapping.includes('date')) {
    blocking.push('Pick the Date column. Each spend needs its date.');
  }
  if (!mapping.includes('description')) {
    blocking.push(
      'Pick the Description column (often called Narration or Details). Without it you won’t see who was paid when you sort Mine and Ours.'
    );
  }
  const hasAmount = mapping.includes('amount') && mapping.includes('drcr');
  const hasDebitCredit = mapping.includes('debit') && mapping.includes('credit');
  if (!hasAmount && !hasDebitCredit) {
    blocking.push('Pick an Amount and a Dr / Cr column, or separate Debit and Credit columns.');
  }

  for (const [role, name] of Object.entries(ROLE_NAMES)) {
    const count = mapping.filter((r) => r === role).length;
    if (count > 1) warnings.push(`${name} is picked for ${count} columns. Keep it on one.`);
  }

  const descIndex = mapping.indexOf('description');
  if (descIndex >= 0 && sampleRows.length > 0) {
    const cells = sampleRows.map((row) => cellToString(row[descIndex]).trim());
    const empty = cells.filter((c) => c === '').length;
    const numeric = cells.filter((c) => c !== '' && !/[a-z]{2}/i.test(c)).length;
    if (empty === cells.length) {
      warnings.push('The Description column is empty in the preview. Pick the column with payee names.');
    } else if (numeric * 2 >= cells.length) {
      warnings.push(
        'The Description column looks like numbers, not names. Pick the column with payee names (often called Narration).'
      );
    }
  }

  return { blocking, warnings };
}

function isAsteriskRow(row: Row): boolean {
  return row.every((cell) => {
    const s = String(cell ?? '').trim();
    return s === '' || /^\*+$/.test(s);
  });
}

function isEmptyRow(row: Row): boolean {
  return row.every((cell) => String(cell ?? '').trim() === '');
}

export function cellToString(cell: Cell): string {
  if (cell === null || cell === undefined) return '';
  return String(cell).trim();
}
