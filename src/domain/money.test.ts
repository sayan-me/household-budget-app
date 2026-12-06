import { formatINR, rupeesToPaise } from './money';

describe('formatINR', () => {
  it('formats zero', () => {
    expect(formatINR(0)).toBe('₹0');
  });

  it('formats simple rupee amounts with no decimals', () => {
    expect(formatINR(rupeesToPaise(120000))).toBe('₹1,20,000');
    expect(formatINR(rupeesToPaise(224801))).toBe('₹2,24,801');
  });

  it('formats two-decimal amounts', () => {
    expect(formatINR(rupeesToPaise(120000.5), { decimals: 2 })).toBe('₹1,20,000.50');
    expect(formatINR(224801, { decimals: 2 })).toBe('₹2,248.01');
  });

  it('uses a real minus sign for negatives', () => {
    expect(formatINR(-rupeesToPaise(6840))).toBe('\u2212₹6,840');
  });

  it('respects sign mode', () => {
    expect(formatINR(rupeesToPaise(100), { sign: 'always' })).toBe('+₹100');
    expect(formatINR(-rupeesToPaise(100), { sign: 'always' })).toBe('\u2212₹100');
    expect(formatINR(-rupeesToPaise(100), { sign: 'never' })).toBe('₹100');
  });

  it('rounds half up to whole rupees by default', () => {
    expect(formatINR(149)).toBe('₹1');
    expect(formatINR(150)).toBe('₹2');
    expect(formatINR(-150)).toBe('\u2212₹2');
  });

  it('handles the logic.md worked examples', () => {
    expect(formatINR(rupeesToPaise(22450))).toBe('₹22,450');
    expect(formatINR(rupeesToPaise(6000))).toBe('₹6,000');
    expect(formatINR(rupeesToPaise(120000))).toBe('₹1,20,000');
  });
});
