// logic.md §4 fund balance + the guilt-free privacy rule.
import { fundBalance, fundDisplayName, visibleBalance } from './funds';

const R = (r: number) => r * 100;

describe('fundBalance (logic §4)', () => {
  it('opening + allocations + top-ups − withdrawals', () => {
    expect(fundBalance({ openingPaise: R(5000), allocations: [R(2640), R(2660)], topUps: [R(1000)], withdrawals: [R(1220)] })).toEqual({
      balancePaise: R(10080),
      overdrawn: false,
    });
  });
  it('can go negative → overdrawn', () => {
    expect(fundBalance({ openingPaise: 0, allocations: [R(100)], topUps: [], withdrawals: [R(300)] })).toEqual({
      balancePaise: R(-200),
      overdrawn: true,
    });
  });
});

describe('visibleBalance (guilt-free privacy)', () => {
  it('the owner sees their own guilt-free balance', () => {
    expect(visibleBalance({ kind: 'guilt_free', ownerId: 'me' }, 'me', R(900))).toEqual({ show: 'balance', balancePaise: R(900) });
  });
  it("the partner sees 'Private'", () => {
    expect(visibleBalance({ kind: 'guilt_free', ownerId: 'them' }, 'me', R(900))).toEqual({ show: 'private' });
  });
  it('ordinary funds are visible to both', () => {
    expect(visibleBalance({ kind: 'normal', ownerId: null }, 'me', R(10))).toEqual({ show: 'balance', balancePaise: R(10) });
  });
});

describe('fundDisplayName', () => {
  // Bug (browser test, 6 Dec 2026): a guilt-free fund named "· You" on its
  // owner's phone also said "· You" on the partner's phone.
  it('says You on the owner phone and Partner on the other', () => {
    const gf = { name: 'Guilt-free money · You', kind: 'guilt_free' as const, ownerId: 'a' };
    expect(fundDisplayName(gf, 'a')).toBe('Guilt-free money · You');
    expect(fundDisplayName(gf, 'b')).toBe('Guilt-free money · Partner');
    expect(fundDisplayName({ name: 'Doctor', kind: 'normal', ownerId: null }, 'b')).toBe('Doctor');
  });
});
