import type { ParsedStatement, Row } from './types';

const DATE_LINE = /^(\d{2}\/\d{2}\/\d{4})\s*\|\s*(\d{2}:\d{2})\s+(.*)$/;
const AMOUNT = /C\s+([\d,]+\.\d{2})\s*l?\s*$/;

interface RecordLines {
  prefix: string[];
  dateLine: string;
  suffix: string[];
}

export function parseHdfcCardLines(lines: string[]): ParsedStatement {
  const records = groupTransactionLines(lines);
  const rows: Row[] = [];

  for (const record of records) {
    const parsed = parseRecord(record);
    if (parsed) rows.push(parsed);
  }

  return {
    format: 'pdf',
    table: {
      headers: ['Date', 'Description', 'Amount', 'Dr / Cr', 'Time'],
      rows,
    },
    suggestedMapping: ['date', 'description', 'amount', 'drcr', 'time'],
    statementLast4: findStatementLast4(lines),
  };
}

// HDFC card statements print "Credit Card No. 438898XXXXXX0001".
function findStatementLast4(lines: string[]): string | undefined {
  for (const line of lines) {
    const match = line.match(/XXXXXX(\d{4})/);
    if (match) return match[1];
  }
  return undefined;
}

function groupTransactionLines(lines: string[]): RecordLines[] {
  const significant = lines
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .filter((l) => !isNoiseLine(l));

  const records: RecordLines[] = [];
  let current: RecordLines | null = null;
  let pendingPrefix: string[] = [];

  for (let i = 0; i < significant.length; i++) {
    const line = significant[i];
    if (DATE_LINE.test(line)) {
      current = { prefix: pendingPrefix, dateLine: line, suffix: [] };
      records.push(current);
      pendingPrefix = [];
      continue;
    }

    const next = significant[i + 1];
    if (current && hasUnclosedRef(current)) {
      current.suffix.push(line);
    } else if (next && DATE_LINE.test(next)) {
      pendingPrefix.push(line);
    } else if (current) {
      current.suffix.push(line);
    } else {
      pendingPrefix.push(line);
    }
  }

  return records;
}

function parseRecord(record: RecordLines): Row | null {
  const match = record.dateLine.match(DATE_LINE);
  if (!match) return null;

  const [, date, time, rest] = match;
  const amountMatch = rest.match(AMOUNT);
  if (!amountMatch || amountMatch.index === undefined) return null;

  const amount = amountMatch[1];
  const beforeC = rest.slice(0, amountMatch.index).trim();

  let direction: 'Dr' | 'Cr' = 'Dr';
  let description = beforeC;

  if (/\+\s*$/.test(beforeC)) {
    direction = 'Cr';
    description = beforeC.replace(/\+\s*$/, '').trim();
  } else if (/\+\s+\d+\s*$/.test(beforeC)) {
    description = beforeC.replace(/\+\s+\d+\s*$/, '').trim();
  }

  const fullDescription = [...record.prefix, description, ...record.suffix]
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!fullDescription) return null;

  return [date, fullDescription, amount, direction, time];
}

function hasUnclosedRef(record: RecordLines): boolean {
  const text = [...record.prefix, record.dateLine, ...record.suffix].join(' ');
  return text.includes('(Ref#') && !text.includes(')');
}

function isNoiseLine(line: string): boolean {
  if (/^(Domestic|International) Transactions$/i.test(line)) return true;
  if (/^DATE & TIME/i.test(line)) return true;
  if (/^Page \d+/i.test(line)) return true;
  if (/Credit Card Statement/i.test(line)) return true;
  if (/Credit Card No\./i.test(line)) return true;
  if (/^Statement Date/i.test(line)) return true;
  if (/^Billing Period/i.test(line)) return true;
  if (/^TOTAL AMOUNT DUE/i.test(line)) return true;
  // Cardholder name lines (e.g. "TEST USER") contain no digits.
  if (/^[A-Z .&'-]+$/.test(line) && !/\d/.test(line)) return true;
  return false;
}
