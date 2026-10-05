import test from 'node:test';
import assert from 'node:assert/strict';
import { outcomeKeysFor, impliedProbabilities, participantAsset } from '../src/domain/historicalView.js';
test('two-way markets have no invented draw; missing odds have no invented probability', () => {
  const event = { odds: { home: 2, away: 2 }, outcomeKeys: ['home', 'away'] };
  assert.deepEqual(outcomeKeysFor(event), ['home', 'away']);
  assert.deepEqual(impliedProbabilities(event), [50, null, 50]);
  assert.deepEqual(impliedProbabilities({ odds: {} }), [null, null, null]);
});
test('only verified HTTPS participant assets are shown', () => {
  const event = { participants: [{ side: 'home', asset: { verified: true, url: 'https://example.com/badge.png' } }] };
  assert.equal(participantAsset(event, 'home'), 'https://example.com/badge.png');
  event.participants[0].asset.verified = false;
  assert.equal(participantAsset(event, 'home'), null);
});
test('local cached logos are allowed but arbitrary relative paths are rejected', () => {
  const asset = { verified: true, url: `/api/team-assets/${'a'.repeat(64)}.png` };
  const event = { participants: [{ side: 'home', asset }] };
  assert.equal(participantAsset(event, 'home'), asset.url);
  for (const url of ['/api/team-assets/../../.env', '//evil.test/logo.png', '/uploads/anything.svg', 'javascript:alert(1)']) {
    asset.url = url; assert.equal(participantAsset(event, 'home'), null);
  }
});
