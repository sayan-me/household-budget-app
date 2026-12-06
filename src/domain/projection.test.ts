// logic.md §5: upcoming-cost projection, shortfall, the two fixes, mark as paid.
import {
  scaleToWeight,
  isPaidBy,
  monthlyEstimate,
  monthsUntil,
  nextDue,
  projectCosts,
  raiseWeightEffect,
  roundAbout,
  type ProjectionFund,
  type UpcomingCost,
} from './projection';

const R = (r: number) => r * 100;

const vehicle: ProjectionFund = { id: 'vehicle', weight: 2, balancePaise: R(10080), recentAllocations: [R(2640), R(2640), R(2640)] };
const insurance: UpcomingCost = { id: 'ins', name: 'Car insurance', amountPaise: R(24000), dueMonth: '2027-03', repeat: 'yearly', fundId: 'vehicle', paid: false };

describe('monthsUntil / monthlyEstimate', () => {
  it('Dec → Mar is 3', () => {
    expect(monthsUntil('2026-12', '2027-03')).toBe(3);
    expect(monthsUntil('2026-12', '2026-12')).toBe(0);
  });
  it('averages the last 3 allocations, fewer if that is all there is, else the weight share', () => {
    expect(monthlyEstimate([R(2640), R(2600), R(2680), R(9999)], 0)).toBe(R(2640));
    expect(monthlyEstimate([R(1000)], 0)).toBe(R(1000));
    expect(monthlyEstimate([], R(1320))).toBe(R(1320));
  });
});

describe('projectCosts (worked example)', () => {
  it('Vehicle maintenance: ₹10,080 + ₹2,640 × 3 = ₹18,000 → ₹6,000 short for car insurance in March', () => {
    const [p] = projectCosts([insurance], [vehicle], { currentMonth: '2026-12', totalWeight: 17, lastNetSavingsPaise: R(22450) });
    expect(p).toMatchObject({ costId: 'ins', projectedPaise: R(18000), shortfallPaise: R(6000) });
  });

  it('an earlier unpaid cost on the same fund comes off first', () => {
    const service = { ...insurance, id: 'svc', name: 'Vehicle service', amountPaise: R(5000), dueMonth: '2027-01', repeat: 'once' as const };
    const out = projectCosts([insurance, service], [vehicle], { currentMonth: '2026-12', totalWeight: 17, lastNetSavingsPaise: R(22450) });
    expect(out.find((p) => p.costId === 'svc')).toMatchObject({ shortfallPaise: 0 });
    expect(out.find((p) => p.costId === 'ins')).toMatchObject({ projectedPaise: R(13000), shortfallPaise: R(11000) });
  });

  it('an extra top-up of the shortfall covers it (fix 2)', () => {
    const topped = { ...vehicle, balancePaise: vehicle.balancePaise + R(6000) };
    const [p] = projectCosts([insurance], [topped], { currentMonth: '2026-12', totalWeight: 17, lastNetSavingsPaise: R(22450) });
    expect(p.shortfallPaise).toBe(0);
  });

  it('no linked fund → no projection; paid costs are skipped', () => {
    const out = projectCosts([{ ...insurance, fundId: null }, { ...insurance, id: 'p', paid: true }], [vehicle], {
      currentMonth: '2026-12',
      totalWeight: 17,
      lastNetSavingsPaise: R(22450),
    });
    expect(out).toEqual([{ costId: 'ins', fundId: null, projectedPaise: null, shortfallPaise: 0, monthsUntilDue: 3 }]);
  });
});

describe('raise weight (fix 1)', () => {
  it('weight 2 → 3 of 17: projection goes up, others get about ₹70 less a month', () => {
    const effect = raiseWeightEffect(insurance, vehicle, { currentMonth: '2026-12', totalWeight: 17, lastNetSavingsPaise: R(22450) });
    // Estimate scales with the fund's share of the split: 2640 × (3/18) / (2/17) = 3740.
    expect(effect.newEstimatePaise).toBe(R(3740));
    expect(effect.shortfallPaise).toBe(R(24000) - (R(10080) + R(3740) * 3));
    expect(roundAbout(effect.othersLessPaise)).toBe(R(70));
  });
});

describe('mark as paid', () => {
  it('a spend from the fund within ±10% and the due month ±1', () => {
    expect(isPaidBy(insurance, { fundId: 'vehicle', amountPaise: R(23000), date: '2027-02-27' })).toBe(true);
    expect(isPaidBy(insurance, { fundId: 'vehicle', amountPaise: R(20000), date: '2027-03-05' })).toBe(false);
    expect(isPaidBy(insurance, { fundId: 'vehicle', amountPaise: R(24000), date: '2027-05-01' })).toBe(false);
    expect(isPaidBy(insurance, { fundId: 'doctor', amountPaise: R(24000), date: '2027-03-01' })).toBe(false);
  });
  it('yearly costs roll forward 12 months', () => {
    expect(nextDue(insurance)).toEqual({ dueMonth: '2028-03', paid: false });
    expect(nextDue({ ...insurance, repeat: 'once' })).toEqual({ dueMonth: '2027-03', paid: true });
  });
});

describe('scaleToWeight', () => {
  it('scales a past share to the weight share now (2/17 → 3/18)', () => {
    expect(scaleToWeight(264000, { weight: 2, totalWeight: 17 }, { weight: 3, totalWeight: 18 })).toBe(374000);
  });
  it('leaves older allocations without weights as they are', () => {
    expect(scaleToWeight(264000, {}, { weight: 3, totalWeight: 18 })).toBe(264000);
  });
});
