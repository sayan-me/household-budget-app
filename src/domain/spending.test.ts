import { settleUp } from './settle';
import { deltaText, myRatio, ratioLabel, settleFooter, settleSettingsLine } from './spending';

const R = (r: number) => r * 100;

it('delta vs last month', () => {
  expect(deltaText(R(14230), R(15350), '2026-10')).toBe('₹1,120 less than October');
  expect(deltaText(R(16000), R(15350), '2026-10')).toBe('₹650 more than October');
  expect(deltaText(R(100), null, '2026-10')).toBeNull();
});

it('the ratio is stored for whoever set it', () => {
  expect(myRatio({ splitRatio: 0.6, ratioOwner: 'a' }, 'a')).toBe(0.6);
  expect(myRatio({ splitRatio: 0.6, ratioOwner: 'a' }, 'b')).toBeCloseTo(0.4);
  expect(myRatio({ splitRatio: null, ratioOwner: null }, 'a')).toBeNull();
  expect(ratioLabel(0.6)).toBe('60/40');
});

it('footer copy (logic §6 worked example)', () => {
  expect(settleFooter(settleUp(R(60930), R(74300), 0.6), 0.6)).toBe('With your 60/40 split, Partner owes you ₹16,350.');
  expect(settleFooter(settleUp(R(60930), R(74300), null), null)).toBe(
    'No split ratio set, so nobody owes anybody. You can set one (e.g. 60/40) in Settings.'
  );
  expect(settleSettingsLine(settleUp(R(60930), R(74300), 0.5), '2026-11')).toBe('For November: Partner owes you ₹23,780');
});
