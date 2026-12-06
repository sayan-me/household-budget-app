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

export class EncryptedExcelUnsupportedError extends Error {
  constructor() {
    super(
      "This Excel file is password-protected and we can't open it yet. Download the CSV or unprotected Excel version from your bank app."
    );
    this.name = 'EncryptedExcelUnsupportedError';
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

  // SheetJS (community build) cannot decrypt modern encrypted Excel files, so
  // encrypted .xls/.xlsx go straight to a clear fallback message instead of
  // the unlock screen. Recorded in docs/decisions.md.
  if ((format === 'xls' || format === 'xlsx') && isEncryptedXlsx(bytes)) {
    throw new EncryptedExcelUnsupportedError();
  }
  if (format === 'pdf' && isEncryptedPdf(bytes) && !password) {
    throw new PasswordRequiredError('pdf');
  }

  switch (format) {
    case 'csv': {
      return parseCsv(decodeCsvBytes(bytes));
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

// Bank CSVs are sometimes Windows-1252 rather than UTF-8.
export function decodeCsvBytes(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
