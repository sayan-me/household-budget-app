import { loanSubtitle, monthsLeft, parseEndMonth, parseRupees } from './loans';

describe('loans helpers', () => {
  it('parseRupees accepts ₹, commas and paise; rejects junk and zero', () => {
    expect(parseRupees('42,000')).toBe(42000_00);
    expect(parseRupees('₹ 8500.50')).toBe(8500_50);
    expect(parseRupees('0')).toBeNull();
    expect(parseRupees('abc')).toBeNull();
    expect(parseRupees('1.234')).toBeNull();
  });

  it('parseEndMonth: MM/YYYY, empty means no end date, junk is invalid', () => {
    expect(parseEndMonth('03/2031')).toBe('2031-03');
    expect(parseEndMonth('3/2031')).toBe('2031-03');
    expect(parseEndMonth('')).toBeNull();
    expect(parseEndMonth('13/2031')).toBeUndefined();
    expect(parseEndMonth('March 2031')).toBeUndefined();
  });

  it('monthsLeft counts the end month and never goes negative', () => {
    expect(monthsLeft('2026-12', new Date(2026, 11, 6))).toBe(1);
    expect(monthsLeft('2027-12', new Date(2026, 11, 6))).toBe(13);
    expect(monthsLeft('2026-01', new Date(2026, 11, 6))).toBe(0);
  });

  it('loanSubtitle follows screens.md §9', () => {
    expect(loanSubtitle({ scope: 'ours', endDate: '2031-03' }, new Date(2026, 11, 6))).toBe(
      'Ours · ends Mar 2031 · 52 months left'
    );
    expect(loanSubtitle({ scope: 'mine', endDate: null }, new Date(2026, 11, 6))).toBe('Mine');
  });
});
