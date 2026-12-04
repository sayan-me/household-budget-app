import { sha256 } from 'js-sha256';
import { SSF } from 'xlsx';

import type { Cell, ColumnMapping, NormalisedRow, Row } from './types';
import { cellToString } from './table';

export function parseDateCell(cell: Cell): string | null {
  if (cell === null || cell === undefined || cell === '') return null;

  if (cell instanceof Date) {
    // Excel files are read with cellDates:false, so Date objects only come
    // from parsers that construct local-midnight dates. Local getters keep
    // the intended calendar day in every timezone.
    return toIso(cell.getFullYear(), cell.getMonth() + 1, cell.getDate());
  }

  if (typeof cell === 'number') {
    // Excel serial date, decoded without any timezone arithmetic.
    const parsed = SSF.parse_date_code(cell);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      return toIso(parsed.y, parsed.m, parsed.d);
    }
    return null;
  }

  const s = String(cell).trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return toIso(Number(m[1]), Number(m[2]), Number(m[3]));

  m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    let year = Number(m[3]);
    if (year < 100) year += 2000;
    return toIso(year, month, day);
  }

  return null;
}

export function parseAmountCell(cell: Cell): number | null {
  if (cell === null || cell === undefined || cell === '') return null;
  if (typeof cell === 'number') return Math.round(cell * 100);

  let s = String(cell).trim();
  if (!s) return null;

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }

  s = s.replace(/[₹,\s]/g, '').replace(/(dr|cr)$/i, '');
  const value = Number(s);
  if (Number.isNaN(value)) return null;
  const paise = Math.round(value * 100);
  return negative ? -paise : paise;
}

export function normaliseRows(
  rows: Row[],
  mapping: ColumnMapping,
  accountId: number
): NormalisedRow[] {
  const out: NormalisedRow[] = [];

  for (const row of rows) {
    const date = parseDateCell(getCell(row, mapping, 'date'));
    const description = cellToString(getCell(row, mapping, 'description'));
    if (!date || !description) continue;

    let amountPaise = 0;
    let direction: 'debit' | 'credit' | null = null;

    if (mapping.includes('debit') || mapping.includes('credit')) {
      const debit = parseAmountCell(getCell(row, mapping, 'debit')) ?? 0;
      const credit = parseAmountCell(getCell(row, mapping, 'credit')) ?? 0;
      if (debit > 0) {
        amountPaise = debit;
        direction = 'debit';
      } else if (credit > 0) {
        amountPaise = credit;
        direction = 'credit';
      }
    } else {
      const amount = parseAmountCell(getCell(row, mapping, 'amount'));
      if (amount !== null && amount !== 0) {
        amountPaise = Math.abs(amount);
        const drcr = cellToString(getCell(row, mapping, 'drcr')).toLowerCase();
        if (drcr.startsWith('d')) direction = 'debit';
        else if (drcr.startsWith('c')) direction = 'credit';
        else direction = amount < 0 ? 'debit' : 'credit';
      }
    }

    if (!direction || amountPaise <= 0) continue;
    const time = cellToString(getCell(row, mapping, 'time'));
    out.push({ date, description, amountPaise, direction, ...(time ? { time } : {}) });
  }

  return out;
}

export function dedupeHash(accountId: number, row: NormalisedRow, occurrence = 1): string {
  return sha256(
    `${accountId}|${row.date}|${row.amountPaise}|${row.direction}|${row.time ?? ''}|${normaliseDescription(row.description)}|${occurrence}`
  );
}

function normaliseDescription(description: string): string {
  return description.toLowerCase().replace(/\s+/g, ' ').trim();
}

export function dedupeRows(
  accountId: number,
  rows: NormalisedRow[],
  existingHashes: Set<string>
): { fresh: (NormalisedRow & { dedupeHash: string })[]; skipped: number } {
  const fresh: (NormalisedRow & { dedupeHash: string })[] = [];
  const occurrences = new Map<string, number>();
  let skipped = 0;

  for (const row of rows) {
    // The nth identical row in this file gets occurrence n, so two genuinely
    // separate identical payments are both kept, while re-importing the same
    // file reproduces the same hashes and adds 0 rows.
    const base = `${row.date}|${row.amountPaise}|${row.direction}|${row.time ?? ''}|${normaliseDescription(row.description)}`;
    const occurrence = (occurrences.get(base) ?? 0) + 1;
    occurrences.set(base, occurrence);

    const hash = dedupeHash(accountId, row, occurrence);
    if (existingHashes.has(hash)) {
      skipped++;
      continue;
    }
    existingHashes.add(hash);
    fresh.push({ ...row, dedupeHash: hash });
  }

  return { fresh, skipped };
}

function getCell(row: Row, mapping: ColumnMapping, role: ColumnMapping[number]): Cell {
  const index = mapping.indexOf(role);
  return index >= 0 ? row[index] : undefined;
}

function toIso(year: number, month: number, day: number): string {
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day
    .toString()
    .padStart(2, '0')}`;
}
