import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMatchScore } from '../src/domain/scoreDisplay.js';

test('match scores have readable spacing around common score separators', () => {
  assert.equal(formatMatchScore('5–3'), '5 – 3');
  assert.equal(formatMatchScore('2 - 0'), '2 - 0');
  assert.equal(formatMatchScore('1—1'), '1 — 1');
});

test('empty scores stay empty and compound scores retain their structure', () => {
  assert.equal(formatMatchScore(''), '');
  assert.equal(formatMatchScore(null), '');
  assert.equal(formatMatchScore('6-4, 7-5'), '6 - 4, 7 - 5');
});
