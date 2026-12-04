// Pure money formatting. No React, no DB.
// Source of truth: docs/design/logic.md §1

export type SignMode = 'auto' | 'always' | 'never';

export interface FormatINROptions {
  sign?: SignMode;
  decimals?: 0 | 2;
}

const MINUS = '\u2212';
const RUPEE = '\u20B9';

function formatGroupRupee(amount: number, decimals: 0 | 2): string {
  // Indian grouping: 1,20,000. Use Intl when available (Hermes + modern RN).
  const rupees = decimals === 2 ? amount / 100 : Math.round(amount / 100);
  if (typeof Intl !== 'undefined' && Intl.NumberFormat) {
    return new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(rupees);
  }

  // Fallback manual grouping for three-digit thousands then two-digit groups.
  const [whole, frac] = (decimals === 2 ? (amount / 100).toFixed(2) : String(Math.round(amount / 100))).split('.');
  const last3 = whole.slice(-3);
  const rest = whole.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const groupedWhole = (rest ? `${groupedRest},` : '') + last3;
  return frac ? `${groupedWhole}.${frac}` : groupedWhole;
}

export function formatINR(paise: number, opts: FormatINROptions = {}): string {
  const { sign = 'auto', decimals = 0 } = opts;
  const isNegative = paise < 0;
  const absPaise = Math.abs(paise);
  const core = `${RUPEE}${formatGroupRupee(absPaise, decimals)}`;

  if (sign === 'always') {
    return `${isNegative ? MINUS : '+'}${core}`;
  }
  if (sign === 'never') {
    return core;
  }
  return isNegative ? `${MINUS}${core}` : core;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}
