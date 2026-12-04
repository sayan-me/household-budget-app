import { detectFormat, isEncryptedPdf, isEncryptedXlsx } from './detect';
import { parseCsv } from './csv';
import { parseExcel } from './excel';
import { parseHdfcCardLines } from './pdf';
import { extractPdfTextLines } from './pdfExtract';
import { normaliseRows } from './normalise';
import type { ColumnMapping, NormalisedRow, ParsedStatement } from './types';

export class PasswordRequiredError extends Error {
  constructor(public format: 'xlsx' | 'pdf') {
    super('This statement is password-protected');
    this.name = 'PasswordRequiredError';
  }
}

export class UnsupportedFormatError extends Error {
  constructor(fileName: string) {
    super(`We can read CSV, Excel and PDF statements. (${fileName})`);
    this.name = 'UnsupportedFormatError';
  }
}

export async function parseStatement(
  fileName: string,
  bytes: Uint8Array,
  password?: string
): Promise<ParsedStatement> {
  const format = detectFormat(fileName, bytes);
  if (!format) throw new UnsupportedFormatError(fileName);

  if (format === 'xlsx' && isEncryptedXlsx(bytes) && !password) {
    throw new PasswordRequiredError('xlsx');
  }
  if (format === 'pdf' && isEncryptedPdf(bytes) && !password) {
    throw new PasswordRequiredError('pdf');
  }

  switch (format) {
    case 'csv': {
      const text = new TextDecoder('utf-8').decode(bytes);
      return parseCsv(text);
    }
    case 'xls':
    case 'xlsx':
      return parseExcel(bytes, format);
    case 'pdf': {
      const lines = await extractPdfTextLines(bytes, password);
      return parseHdfcCardLines(lines);
    }
  }
}

export function applyMapping(
  parsed: ParsedStatement,
  mapping: ColumnMapping,
  accountId: number
): NormalisedRow[] {
  return normaliseRows(parsed.table.rows, mapping, accountId);
}
