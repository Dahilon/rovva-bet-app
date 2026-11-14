import test from 'node:test';
import assert from 'node:assert/strict';
import { queueMarkup } from '../src/staff/reconciliationQueueView.js';
test('queue renders safe links, unknown amounts and visible orphan or ambiguous cases', () => {
  const item = { id: '<script>bad</script>', kind: 'manual_review', openedAt: '2026-10-25T12:00:00Z', assignedTo: '<img>', linkStatus: 'missing' };
  const html = queueMarkup({ capturedAt: '2026-10-26T12:00:00Z', items: [item, { ...item, linkStatus: 'ambiguous' }, { ...item, linkStatus: 'available', investigationReference: 'ref?&<', amountMinor: 105, currency: 'ETB' }] });
  assert.ok(!html.includes('<script>')); assert.ok(!html.includes('<img>'));
  assert.ok(html.includes('Amount unknown')); assert.ok(html.includes('Multiple payment links'));
  assert.ok(html.includes('No linked payment evidence')); assert.ok(html.includes('ETB 1.05'));
  assert.ok(html.includes('reference=ref%3F%26%3C')); assert.ok(html.includes('24h old'));
});
