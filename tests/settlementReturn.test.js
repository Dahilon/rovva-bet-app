import test from 'node:test';
import assert from 'node:assert/strict';
import { isSettledBetStatus, settlementReturn } from '../src/domain/settlementReturn.js';

test('customer history distinguishes gross wins, zero-return losses and returned void/cancelled stakes', () => {
  const accepted = { stake: 100, potentialReturn: 250, currentOdds: 9 };
  for (const [status, gross, pnl] of [['won', 250, 150], ['lost', 0, -100], ['void', 100, 0], ['cancelled', 100, 0]]) {
    const value = settlementReturn({ ...accepted, status });
    assert.equal(isSettledBetStatus(status), true);
    assert.equal(value, gross);
    assert.equal(value - accepted.stake, pnl);
  }
  assert.equal(settlementReturn({ ...accepted, status: 'cashed_out', returnedAmount: 80 }), 80);
});
