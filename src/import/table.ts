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

    const first = String(row[0] ?? '').trim();
    if (seenData && !DATE_CELL.test(first)) {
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
