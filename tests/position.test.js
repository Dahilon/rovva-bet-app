import test from 'node:test';
import assert from 'node:assert/strict';
import { positionValuation } from '../src/domain/position.js';

const bet = { odds: 4, outcome: 'away', stake: 115, potentialReturn: 460 };
test('entry stays fixed while current odds update valuation and gain', () => {
  const initial = positionValuation(bet, { odds: { away: 4 } });
  assert.equal(initial.current, 115);
  const updated = positionValuation(bet, { odds: { away: 2 } });
  assert.equal(updated.entry, 0.25);
  assert.equal(updated.now, 0.5);
  assert.equal(updated.current, 230);
  assert.equal(updated.profit, 115);
  assert.equal(updated.percent, 100);
});
test('falling implied price shows a loss', () => {
  assert.equal(positionValuation(bet, { odds: { away: 5 } }).profit, -23);
});
test('missing, invalid or suspended markets do not invent prices', () => {
  for (const event of [undefined, { odds: {} }, { odds: { away: 0 } }, { odds: { away: Infinity } }, { status: 'suspended', odds: { away: 4 } }]) {
    assert.equal(positionValuation(bet, event).current, null);
  }
});
test('zero cost has no percentage and values round to cents', () => {
  const result = positionValuation({ ...bet, stake: 0, potentialReturn: 10 }, { odds: { away: 3 } });
  assert.equal(result.current, 3.33);
  assert.equal(result.percent, null);
});
