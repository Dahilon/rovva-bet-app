import test from 'node:test';
import assert from 'node:assert/strict';
import { eventMarketSelectionState } from '../src/domain/eventMarket.js';

test('active event selection renders its price and remains selectable', () => {
  assert.deepEqual(eventMarketSelectionState({
    settlement: null,
    isWinner: false,
    unavailable: false,
    label: 'Manchester City',
    odds: 1.192,
  }), { disabled: false, buttonLabel: 'Manchester City 1.19' });
});

test('unavailable event selection is labeled and disabled', () => {
  assert.deepEqual(eventMarketSelectionState({
    settlement: null,
    isWinner: false,
    unavailable: true,
    label: 'Manchester City',
    odds: 1.192,
  }), { disabled: true, buttonLabel: 'Unavailable' });
});

test('settled selections show the result and cannot be selected', () => {
  const settlement = { status: 'settled', outcome: 'home' };
  assert.deepEqual(eventMarketSelectionState({ settlement, isWinner: true, label: 'Manchester City', odds: 1.19 }), {
    disabled: true,
    buttonLabel: '✓ Winner',
  });
  assert.deepEqual(eventMarketSelectionState({ settlement, isWinner: false, label: 'Sunderland AFC', odds: 9 }), {
    disabled: true,
    buttonLabel: 'Closed',
  });
});

test('void selections show Void and cannot be selected', () => {
  assert.deepEqual(eventMarketSelectionState({
    settlement: { status: 'void' },
    isWinner: false,
    label: 'Manchester City',
    odds: 1.19,
  }), { disabled: true, buttonLabel: 'Void' });
});
