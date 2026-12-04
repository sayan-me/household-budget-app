import * as XLSX from 'xlsx';

import { cleanTable, guessColumnMapping } from './table';
import type { Cell, ParsedStatement, Row } from './types';

export function parseExcel(data: ArrayBuffer | Uint8Array | string, format: 'xls' | 'xlsx'): ParsedStatement {
  const workbook = XLSX.read(data, {
    type: typeof data === 'string' ? 'base64' : 'array',
    // Keep dates as serial numbers; converting them with cellDates:true uses
    // local-time Date objects and can shift the day in timezones like IST.
    cellDates: false,
  });

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<Cell[]>(sheet, {
      header: 1,
      raw: true,
      defval: '',
    }) as Row[];

    const table = cleanTable(rows);
    if (table.headers.length > 0) {
      return {
        format,
        table,
        suggestedMapping: guessColumnMapping(table.headers),
      };
    }
  }

  return { format, table: { headers: [], rows: [] }, suggestedMapping: [] };
}
