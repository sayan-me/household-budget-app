// logic.md §6 worked example.
import { settleUp, whoPaid } from './settle';

const R = (r: number) => r * 100;

describe('settleUp (logic §6)', () => {
  const total = R(74300);
  const you = R(60930);
  it.each([
    [0.5, R(23780)],
    [0.6, R(16350)],
    [0.7, R(8920)],
  ])('split %s → Partner owes you', (ratio, owed) => {
    expect(settleUp(you, total, ratio)).toEqual({ kind: 'partner_owes', amountPaise: owed });
  });
  it('you owe Partner when you paid less than your share', () => {
    expect(settleUp(R(20000), R(74300), 0.5)).toEqual({ kind: 'you_owe', amountPaise: R(17150) });
  });
  it("under ₹100 either way is square", () => {
    expect(settleUp(R(50050), R(100000), 0.5)).toEqual({ kind: 'square', amountPaise: 0 });
    expect(settleUp(R(49901), R(100000), 0.5)).toEqual({ kind: 'square', amountPaise: 0 });
  });
  it('no ratio → nobody owes anybody', () => {
    expect(settleUp(you, total, null)).toEqual({ kind: 'none', amountPaise: 0 });
  });
});

describe('whoPaid', () => {
  it('sums each side', () => {
    expect(whoPaid([R(100), R(250)], [R(50)])).toEqual({ youPaise: R(350), partnerPaise: R(50), totalPaise: R(400) });
  });
});
