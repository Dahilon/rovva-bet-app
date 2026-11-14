import test from 'node:test';
import assert from 'node:assert/strict';
import { investigationMarkup, money } from '../src/staff/paymentInvestigationView.js';

test('investigation renders escaped evidence, exact cents, missing evidence and filtered chronology', () => {
  const data = { payment: { amountMinor: 105, direction: 'deposit', reference: '<script>bad</script>', accountReference: 'masked', financialState: 'reconciliation_required' }, role: 'support', capturedAt: '2026-10-25T12:00:00Z', accessId: 'a', warnings: ['Provider evidence unavailable'], movements: [], reviews: [], timeline: [{ id: 'a', kind: 'request', source: 'intent', at: '2026-10-25T12:00:00Z', label: '<img onerror=bad>' }] };
  const html = investigationMarkup(data);
  assert.equal(money(105), 'ETB 1.05');
  assert.ok(!html.includes('<script>')); assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;script&gt;')); assert.ok(html.includes('Provider evidence unavailable'));
  assert.ok(html.includes('No postings recorded.'));
  assert.ok(investigationMarkup(data, 'webhook').includes('No events in this filter.'));
  data.timeline.push({ id: 'v', kind: 'verification', source: 'fixture', at: '2026-10-25T12:00:00Z', label: 'Verification recorded', amountMinor: null, currency: null, status: 'success', mode: 'unknown', channel: 'deposit_status', issues: ['amount_missing_or_invalid'], evidenceDigest: 'digest' });
  const verification = investigationMarkup(data, 'verification');
  assert.ok(verification.includes('Amount not supplied'));
  assert.ok(!verification.includes('ETB 0.00'));
  assert.ok(verification.includes('amount missing or invalid'));
  assert.equal(money(125, 'USD'), 'USD 1.25');
});

test('case history escapes notes, preserves corrections and shows only permitted controls', () => {
  const data = { payment: { amountMinor: 500, direction: 'withdrawal', reference: 'r', financialState: 'reconciliation_required' }, role: 'auditor', capturedAt: '2026-10-26T12:00:00Z', accessId: 'a', warnings: [], movements: [], timeline: [], reviews: [{ id: 'case', kind: 'manual_review', status: 'open', version: 2, assignedTo: 'support', actions: [{ id: 'note1', kind: 'note', body: '<script>private</script>', actorId: 'support', createdAt: '2026-10-26T12:00:00Z' }, { id: 'note2', kind: 'note', body: 'Correction', correctsActionId: 'note1', actorId: 'support', createdAt: '2026-10-26T12:00:01Z' }] }] };
  const readOnly = investigationMarkup(data);
  assert.ok(readOnly.includes('&lt;script&gt;')); assert.ok(!readOnly.includes('<script>'));
  assert.ok(readOnly.includes('Corrects note1')); assert.ok(!readOnly.includes('data-case-action='));
  data.permissions = { comment: true, assign: false };
  const support = investigationMarkup(data);
  assert.ok(support.includes('data-case-action="notes"')); assert.ok(!support.includes('data-case-action="assignment"'));
  data.permissions.assign = true; data.assignees = [{ id: 'support', role: 'support' }];
  assert.ok(investigationMarkup(data).includes('data-case-action="assignment"'));
  assert.ok(!investigationMarkup(data).includes('data-case-action="resolve"'));
  data.permissions.resolve = true;
  const resolver = investigationMarkup(data);
  assert.ok(resolver.includes('data-case-action="resolve"'));
  assert.ok(resolver.includes('name="evidenceReferences" multiple required'));
  assert.ok(resolver.includes('does not settle payments or release funds'));
  data.reviews[0].status = 'resolved';
  data.reviews[0].actions.push({ id: 'resolution', kind: 'resolution', resolution: 'resolved', body: '<unsafe>', evidenceReferences: ['note1'], actorId: 'finance', createdAt: '2026-10-26T12:01:00Z' });
  assert.ok(investigationMarkup(data).includes('Decision: resolved · Evidence: note1'));
  assert.ok(investigationMarkup(data).includes('&lt;unsafe&gt;'));
  assert.ok(!investigationMarkup(data).includes('data-case-action='));
});
