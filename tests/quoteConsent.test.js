import test from 'node:test';
import assert from 'node:assert/strict';
import { assertReviewedQuote } from '../src/domain/quoteConsent.js';

const reviewed = { eventId: 'event', outcome: 'home', marketId: 'result', selectionId: 'home', odds: '2.5' };
const now = Date.parse('2026-10-18T12:00:00Z');
const quote = { ...reviewed, id: 'quote', odds: 2.5, expiresAt: new Date(now + 1000).toISOString() };

test('exact reviewed price permits submission; any changed price requires new consent', () => {
  assert.equal(assertReviewedQuote(quote, reviewed, now), quote);
  for (const odds of [2.4, 2.6]) {
    let submissions = 0;
    assert.throws(() => { assertReviewedQuote({ ...quote, odds }, reviewed, now); submissions++; }, error => error.code === 'PRICE_REVIEW_REQUIRED' && error.offeredOdds === String(odds));
    assert.equal(submissions, 0);
    assertReviewedQuote({ ...quote, odds }, { ...reviewed, odds }, now);
  }
});

test('expiry boundary, invalid expiry, suspension and identity mismatch block submission', () => {
  for (const patch of [
    { expiresAt: new Date(now).toISOString() }, { expiresAt: 'invalid' },
    { status: 'suspended' }, { status: 'closed' }, { available: false },
    { eventId: 'other' }, { outcome: 'away' }, { marketId: 'total' }, { selectionId: 'away' },
    { odds: NaN }, { id: '' },
  ]) assert.throws(() => assertReviewedQuote({ ...quote, ...patch }, reviewed, now));
});
