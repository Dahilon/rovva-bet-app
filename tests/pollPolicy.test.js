import test from 'node:test';
import assert from 'node:assert/strict';
import { pollDelayMs } from '../src/domain/pollPolicy.js';

test('no polling while hidden or offline', () => {
  assert.equal(pollDelayMs({ hidden: true }), null);
  assert.equal(pollDelayMs({ online: false }), null);
});

test('weak or data-saving connections poll less often', () => {
  assert.equal(pollDelayMs({}), 10_000);
  assert.equal(pollDelayMs({ effectiveType: '3g' }), 15_000);
  assert.equal(pollDelayMs({ effectiveType: '2g' }), 30_000);
  assert.equal(pollDelayMs({ saveData: true }), 30_000);
});

test('backs off only when quiet, and never past one minute', () => {
  assert.equal(pollDelayMs({ quiet: true, unchangedPolls: 2 }), 10_000);
  assert.equal(pollDelayMs({ quiet: true, unchangedPolls: 3 }), 20_000);
  assert.equal(pollDelayMs({ quiet: true, unchangedPolls: 6 }), 30_000);
  assert.equal(pollDelayMs({ quiet: true, unchangedPolls: 9, saveData: true }), 60_000);
  assert.equal(pollDelayMs({ quiet: false, unchangedPolls: 20 }), 10_000, 'live or open-match views keep full freshness');
});

test('replay tooling keeps its fast cadence', () => {
  assert.equal(pollDelayMs({ replay: true }), 1_000);
});

test('a faster base interval scales with connection quality', () => {
  assert.equal(pollDelayMs({ baseMs: 5_000 }), 5_000);
  assert.equal(pollDelayMs({ baseMs: 5_000, effectiveType: '3g' }), 7_500);
  assert.equal(pollDelayMs({ baseMs: 5_000, effectiveType: '2g' }), 15_000);
  assert.equal(pollDelayMs({ baseMs: 5_000, hidden: true }), null);
});
