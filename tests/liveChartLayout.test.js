import test from 'node:test';
import assert from 'node:assert/strict';
import { liveProbabilityVisibleRange } from '../src/domain/liveChartLayout.js';

test('live chart leaves one quarter of its width for endpoint labels', () => {
  const range = liveProbabilityVisibleRange(301);
  const visibleDuration = range.to - range.from;
  assert.equal(range.from, 0);
  assert.equal(range.to, 400);
  assert.equal((300 - range.from) / visibleDuration, 0.75);
});

test('live chart keeps its previous zoom while retaining a 25 percent right gutter', () => {
  const range = liveProbabilityVisibleRange(301, 600);
  assert.equal(range.from, -150);
  assert.equal(range.to, 450);
  assert.equal((300 - range.from) / (range.to - range.from), 0.75);
});

test('invalid or single-time history does not create a live chart range', () => {
  assert.equal(liveProbabilityVisibleRange(1), null);
  assert.equal(liveProbabilityVisibleRange('bad'), null);
});
