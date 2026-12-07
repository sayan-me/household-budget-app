// The owner's funds sheet → funds (screens.md "Not designed yet": sheet CSV
// import with fields Name / Weight / Target / Balance). Pure; money in paise.

export interface FundColumns {
  name: number;
  weight: number | null;
  target: number | null;
  balance: number | null;
}

export interface SheetFund {
  name: string;
  weight: 1 | 2 | 3;
  monthlyTargetPaise: number | null;
  openingPaise: number;
  /** Set when a number couldn't be read: the row is shown but not imported. */
  problem: string | null;
}

const find = (headers: string[], words: RegExp) => {
  const i = headers.findIndex((h) => words.test(h.toLowerCase()));
  return i === -1 ? null : i;
};

export function guessFundColumns(headers: string[]): FundColumns {
  return {
    name: find(headers, /fund|name|bucket|goal/) ?? 0,
    weight: find(headers, /weight|priority|share/),
    target: find(headers, /target|monthly|cap/),
    balance: find(headers, /balance|saved|amount|current/),
  };
}

/** "₹12,400", "-1,200", "8000.50" → paise; blank → 0; not a number → null. */
export function sheetAmount(text: string | undefined): number | null {
  const clean = (text ?? '').replace(/[₹,\s]|Rs\.?/gi, '').replace(/[−–]/g, '-');
  if (clean === '') return 0;
  if (!/^-?\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

export function parseFundSheet(
  rows: string[][],
  cols: FundColumns,
  opts: { hasHeader?: boolean } = {}
): { funds: SheetFund[]; skipped: string[] } {
  const funds: SheetFund[] = [];
  const skipped: string[] = [];
  for (const row of rows.slice(opts.hasHeader === false ? 0 : 1)) {
    const name = (row[cols.name] ?? '').trim();
    if (!name) continue;
    if (/^(grand )?total$/i.test(name)) {
      skipped.push(name);
      continue;
    }
    const w = cols.weight === null ? 1 : Math.round(Number((row[cols.weight] ?? '').trim()) || 1);
    const target = cols.target === null ? 0 : sheetAmount(row[cols.target]);
    const balance = cols.balance === null ? 0 : sheetAmount(row[cols.balance]);
    // An unreadable number used to import as ₹0 (Graphify review on PR 6).
    const problem =
      balance === null
        ? `Can't read the balance “${(row[cols.balance!] ?? '').trim()}”. Not imported.`
        : target === null
          ? `Can't read the target “${(row[cols.target!] ?? '').trim()}”. Not imported.`
          : null;
    funds.push({
      name,
      weight: Math.min(3, Math.max(1, w)) as 1 | 2 | 3,
      monthlyTargetPaise: target ? target : null,
      openingPaise: balance ?? 0,
      problem,
    });
  }
  return { funds, skipped };
}
