export type StatementFormat = 'csv' | 'xls' | 'xlsx' | 'pdf';

export type Cell = string | number | boolean | Date | null | undefined;
export type Row = Cell[];

export interface Table {
  headers: string[];
  rows: Row[];
}

export type ColumnRole =
  | 'date'
  | 'description'
  | 'amount'
  | 'debit'
  | 'credit'
  | 'drcr'
  | 'time'
  | 'skip';

export type ColumnMapping = ColumnRole[];

export interface NormalisedRow {
  date: string; // ISO yyyy-mm-dd
  description: string;
  amountPaise: number;
  direction: 'debit' | 'credit';
  time?: string; // hh:mm when the statement has it (card PDFs)
}

export interface ParsedStatement {
  format: StatementFormat;
  table: Table;
  suggestedMapping: ColumnMapping;
  statementLast4?: string;
}

export interface ImportPreview {
  accountId: number;
  fileName: string;
  format: StatementFormat;
  table: Table;
  suggestedMapping: ColumnMapping;
  rows: NormalisedRow[];
}

export type ImportResult =
  | { status: 'needsPassword'; format: StatementFormat }
  | { status: 'needsMapping'; preview: ImportPreview }
  | { status: 'ready'; rows: NormalisedRow[]; format: StatementFormat };
