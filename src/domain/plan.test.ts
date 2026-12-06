import { comingUpSubtitle, coveredLine, raisedCard, savedTogetherLine, shortfallBody, shortfallTitle, topUpCard } from './plan';

const R = (r: number) => r * 100;

it('shortfall card copy (logic §5 worked example)', () => {
  expect(shortfallTitle('Vehicle maintenance', R(6000))).toBe('Vehicle maintenance will be ₹6,000 short');
  expect(shortfallBody('Car insurance', R(24000), '2027-03', R(18000))).toBe(
    'Car insurance (₹24,000) is due in March. At the current pace the fund reaches ₹18,000 by then.'
  );
});

it('after-fix cards', () => {
  expect(raisedCard('Vehicle maintenance', 3, 0, '2027-03', R(73))).toEqual({
    title: 'Vehicle maintenance weight is now 3',
    body: 'Covered by March. Other funds get about ₹70 less each month.',
  });
  expect(raisedCard('Vehicle maintenance', 3, R(2700), '2027-03', R(73)).body).toBe(
    'Still ₹2,700 short by March. Other funds get about ₹70 less each month.'
  );
  expect(topUpCard(R(6000), 'Car insurance')).toEqual({
    title: '₹6,000 extra top-up added',
    body: 'Counted in next month’s split. Car insurance is covered.',
  });
});

it('coming up and agenda lines', () => {
  expect(comingUpSubtitle('2027-03', 'yearly', 'Vehicle maintenance')).toBe('Mar · yearly · Vehicle maintenance');
  expect(coveredLine(2, 1)).toBe('2 costs are covered. 1 cost needs a plan.');
  expect(coveredLine(0, 0)).toBe('Nothing due in the next 60 days.');
  expect(savedTogetherLine(R(22450), R(20000), '2026-10')).toBe('You saved ₹22,450 together, ₹2,450 more than October.');
  expect(savedTogetherLine(R(22450), null, '2026-10')).toBe('You saved ₹22,450 together.');
});
