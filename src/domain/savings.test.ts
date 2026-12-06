// logic.md §2 and §3 worked examples. Numbers match the Savings wireframe.
import {
  contribution,
  groupTyped,
  householdSuggestion,
  looksTooHigh,
  parseTypedAmount,
  savingsStatus,
  splitSavings,
  type SplitFund,
} from './savings';

const R = (rupees: number) => rupees * 100;

describe('contribution (logic §2)', () => {
  it('November: income − Mine − Ours I paid − EMIs = ₹2,840', () => {
    expect(
      contribution({ incomePaise: R(120000), minePaise: R(14230), oursPaidPaise: R(60930), emiPaise: R(42000), incomeCredits: 2 })
    ).toBe(R(2840));
  });
  it('can be negative', () => {
    expect(contribution({ incomePaise: R(10000), minePaise: R(12000), oursPaidPaise: 0, emiPaise: 0, incomeCredits: 1 })).toBe(R(-2000));
  });
  it('is null (not confident) without any income credit', () => {
    expect(contribution({ incomePaise: 0, minePaise: R(100), oursPaidPaise: 0, emiPaise: 0, incomeCredits: 0 })).toBeNull();
  });
});

describe('householdSuggestion', () => {
  it('sums both: ₹2,840 + ₹19,610 = ₹22,450', () => {
    expect(householdSuggestion(R(2840), R(19610))).toEqual({ state: 'suggested', amountPaise: R(22450) });
  });
  it('partner not imported yet → your part only', () => {
    expect(householdSuggestion(R(2840), undefined)).toEqual({ state: 'partner_missing', amountPaise: R(2840) });
  });
  it('any null contribution → blank', () => {
    expect(householdSuggestion(null, R(19610))).toEqual({ state: 'blank', amountPaise: null });
    expect(householdSuggestion(R(2840), null)).toEqual({ state: 'blank', amountPaise: null });
  });
});

const FUNDS: SplitFund[] = [
  { id: 'vacation', weight: 3 },
  { id: 'vehicle', weight: 2 },
  { id: 'doctor', weight: 2, monthlyTargetPaise: R(2500) },
  { id: 'parents', weight: 2 },
  { id: 'hometown', weight: 2 },
  { id: 'electronics', weight: 1 },
  { id: 'furniture', weight: 1 },
  { id: 'apparel', weight: 1 },
  { id: 'gf-you', weight: 1 },
  { id: 'gf-partner', weight: 1 },
  { id: 'misc', weight: 1 },
];

describe('splitSavings (logic §3)', () => {
  it('₹22,450 across 11 funds, Doctor capped at ₹2,500', () => {
    const shares = Object.fromEntries(splitSavings(R(22450), FUNDS).map((s) => [s.fundId, s]));
    expect(shares.vacation.sharePaise).toBe(R(3990));
    expect(shares.vehicle.sharePaise).toBe(R(2660));
    expect(shares.doctor).toEqual({ fundId: 'doctor', sharePaise: R(2500), capped: true });
    expect(shares.parents.sharePaise).toBe(R(2660));
    expect(shares.hometown.sharePaise).toBe(R(2660));
    for (const id of ['electronics', 'furniture', 'apparel', 'gf-you', 'gf-partner', 'misc']) {
      expect(shares[id].sharePaise).toBe(R(1330));
    }
    expect(Object.values(shares).reduce((t, s) => t + s.sharePaise, 0)).toBe(R(22450));
  });

  it('shares always add up exactly, in whole rupees', () => {
    for (const amount of [R(1), R(999), 12345, R(100001)]) {
      const shares = splitSavings(amount, FUNDS);
      expect(shares.reduce((t, s) => t + s.sharePaise, 0)).toBe(amount);
      // All but the remainder fund are whole rupees.
      expect(shares.filter((s) => s.sharePaise % 100 !== 0).length).toBeLessThanOrEqual(1);
    }
  });

  it('one overflow pass only: a second fund crossing its target in the re-split keeps it', () => {
    const shares = splitSavings(R(900), [
      { id: 'a', weight: 1, monthlyTargetPaise: R(100) },
      { id: 'b', weight: 1, monthlyTargetPaise: R(350) },
      { id: 'c', weight: 1 },
    ]);
    // raw 300 each → a capped at 100, pool 200 → b and c get 100 more each = 400 (b over its 350, allowed).
    expect(shares.map((s) => [s.fundId, s.sharePaise, s.capped])).toEqual([
      ['a', R(100), true],
      ['b', R(400), false],
      ['c', R(400), false],
    ]);
  });

  it('remainder goes to the highest weight, first in order on ties', () => {
    const shares = splitSavings(R(10), [
      { id: 'x', weight: 2 },
      { id: 'y', weight: 2 },
      { id: 'z', weight: 1 },
    ]);
    // raw 4, 4, 2 → no remainder. With ₹11: 4.4, 4.4, 2.2 → floors 4, 4, 2; remainder ₹1 → x.
    expect(shares.map((s) => s.sharePaise)).toEqual([R(4), R(4), R(2)]);
    expect(splitSavings(R(11), [{ id: 'x', weight: 2 }, { id: 'y', weight: 2 }, { id: 'z', weight: 1 }]).map((s) => s.sharePaise)).toEqual([
      R(5),
      R(4),
      R(2),
    ]);
  });

  it('nothing to split → all zero; no funds → empty', () => {
    expect(splitSavings(0, FUNDS).every((s) => s.sharePaise === 0)).toBe(true);
    expect(splitSavings(R(100), [])).toEqual([]);
  });
});


describe('Savings input and status copy (screens.md §6)', () => {
  it('parses and groups the typed amount', () => {
    expect(parseTypedAmount('22,450')).toBe(R(22450));
    expect(parseTypedAmount('')).toBeNull();
    expect(groupTyped(R(120000))).toBe('1,20,000');
  });
  const suggested = { state: 'suggested', amountPaise: R(22450) } as const;
  it('suggested / overridden / partner missing / blank', () => {
    expect(savingsStatus(suggested, R(22450))).toEqual([{ tone: 'good', text: 'Suggested from your statements' }]);
    expect(savingsStatus(suggested, R(20000))).toEqual([
      { tone: 'mine', text: 'Your number (suggested ₹22,450)', useSuggested: 'Use suggested ₹22,450' },
    ]);
    expect(savingsStatus({ state: 'partner_missing', amountPaise: R(2840) }, R(2840))[1].text).toBe(
      "Partner hasn't imported yet. This is your part only."
    );
    expect(savingsStatus({ state: 'blank', amountPaise: null }, null)[0].text).toBe(
      "We couldn't find a salary credit this month. Enter the amount you saved."
    );
  });
  it('warns softly above 150% of the suggestion', () => {
    expect(looksTooHigh(R(33676), suggested)).toBe(true);
    expect(looksTooHigh(R(33675), suggested)).toBe(false);
  });
});
