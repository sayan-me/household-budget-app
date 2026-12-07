// Importing the owner's existing funds from their Google Sheet (CSV export).
import { guessFundColumns, parseFundSheet } from './fundSheet';

describe('guessFundColumns', () => {
  it('finds Name / Weight / Target / Balance by header words', () => {
    expect(guessFundColumns(['Fund', 'Priority', 'Monthly target (₹)', 'Current balance'])).toEqual({ name: 0, weight: 1, target: 2, balance: 3 });
    expect(guessFundColumns(['Name', 'Balance'])).toEqual({ name: 0, weight: null, target: null, balance: 1 });
  });
});

describe('parseFundSheet', () => {
  const rows = [
    ['Fund', 'Weight', 'Target', 'Balance'],
    ['Vacation', '3', '', '₹12,400'],
    ['Doctor', '2', '2,500', '8000.50'],
    ['Misc', '', '', '0'],
    ['', '', '', ''],
    ['Total', '', '', '20,400.50'],
    ['Parents', '5', 'abc', '-1,200'],
  ];
  it('reads funds in paise, defaults weight 1, clamps weight to 1–3, skips blanks and totals', () => {
    const { funds, skipped } = parseFundSheet(rows, { name: 0, weight: 1, target: 2, balance: 3 });
    expect(funds).toEqual([
      { name: 'Vacation', weight: 3, monthlyTargetPaise: null, openingPaise: 12400_00, problem: null },
      { name: 'Doctor', weight: 2, monthlyTargetPaise: 2500_00, openingPaise: 8000_50, problem: null },
      { name: 'Misc', weight: 1, monthlyTargetPaise: null, openingPaise: 0, problem: null },
      { name: 'Parents', weight: 3, monthlyTargetPaise: null, openingPaise: -1200_00, problem: 'Can\'t read the target “abc”. Not imported.' },
    ]);
    expect(skipped).toEqual(['Total']);
  });
  // Graphify review on PR 6: an unreadable balance was imported as ₹0.
  it('flags an unreadable balance instead of reading it as zero', () => {
    const [f] = parseFundSheet([['Vacation', '3', '', '12,4OO']], { name: 0, weight: 1, target: 2, balance: 3 }, { hasHeader: false }).funds;
    expect(f.problem).toBe('Can\'t read the balance “12,4OO”. Not imported.');
  });
  it('a sheet with no header row still works when columns are given', () => {
    expect(parseFundSheet([['Vacation', '3', '', '100']], { name: 0, weight: 1, target: 2, balance: 3 }, { hasHeader: false }).funds).toHaveLength(1);
  });
});
