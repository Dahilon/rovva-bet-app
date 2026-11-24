import test from 'node:test';
import assert from 'node:assert/strict';
import { ticketView } from './ticketView.js';

test('a final event remains an open ticket until the bet result is recorded', () => {
  assert.deepEqual(ticketView({ status: 'accepted' }, { status: 'final' }), {
    bucket: 'open', phase: 'awaiting_result', label: 'Awaiting result', final: false,
  });
});

test('event progress may make an accepted ticket live without changing its accepted odds', () => {
  assert.equal(ticketView({ status: 'accepted' }, { status: 'live' }).phase, 'live');
  assert.equal(ticketView({ status: 'accepted' }, { status: 'scheduled' }).phase, 'open');
});

test('corrections remain visible in history and review is still open', () => {
  assert.equal(ticketView({ status: 'corrected' }).bucket, 'settled');
  assert.equal(ticketView({ status: 'under_review' }).bucket, 'open');
  assert.equal(ticketView({ status: 'pending' }).bucket, 'attention');
});
