import Papa from 'papaparse';

import { cleanTable, guessColumnMapping } from './table';
import type { ParsedStatement } from './types';

export function parseCsv(text: string): ParsedStatement {
  const result = Papa.parse<string[]>(text, {
    header: false,
    skipEmptyLines: false,
  });

  const table = cleanTable(result.data);
  return {
    format: 'csv',
    table,
    suggestedMapping: guessColumnMapping(table.headers),
  };
}
