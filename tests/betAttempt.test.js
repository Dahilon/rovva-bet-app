import test from 'node:test';
import assert from 'node:assert/strict';
import { assertBetAttemptAction, canRecoverAcceptedAttempt, classifyBetOperation, createBetAttemptStore, resumeBetAttempt } from '../src/domain/betAttempt.js';

function setup() {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  return { storage, store: createBetAttemptStore(storage, 'local-api') };
}
const body = { idempotencyKey: 'attempt-1', quoteId: 'original-quote', stake: 10, displayedOdds: '2.5' };

test('ordinary Buy cannot retry a pending selection; recovery cannot become a new purchase', async () => {
  const { store } = setup();
  const pending = store.save('alice', body, { eventId: 'old-event' });
  let submissions = 0;
  assert.throws(() => {
    assertBetAttemptAction(pending);
    submissions++;
  }, /current slip has not been submitted/);
  assert.equal(submissions, 0);
  assert.deepEqual(store.read('alice'), pending);
  assertBetAttemptAction(pending, { recover: true });
  await resumeBetAttempt(pending, {
    getOperation: async () => ({ operationKey: body.idempotencyKey, state: 'not_seen', terminal: false }),
    submit: async input => { submissions++; assert.equal(input.quoteId, 'original-quote'); return {}; },
  });
  assert.equal(submissions, 1);
  store.clear('alice');
  assert.throws(() => assertBetAttemptAction(store.read('alice'), { recover: true }), /No pending bet/);
  assertBetAttemptAction(null);
});

test('account refresh completing during submit cannot consume the pending attempt', async () => {
  const { store } = setup();
  store.save('alice', body, {});
  let release;
  const response = new Promise(resolve => { release = resolve; });
  let submitting = true;
  const refresh = async () => {
    const bets = await response;
    if (canRecoverAcceptedAttempt({ owner: 'alice', currentOwner: 'alice', submitting, pending: store.read('alice'), bets })) store.clear('alice');
  };
  const inFlightRefresh = refresh();
  const bets = [{ id: 'accepted-ticket', idempotencyKey: body.idempotencyKey }];
  release(bets);
  await inFlightRefresh;
  assert.ok(store.read('alice'));
  submitting = false;
  assert.equal(canRecoverAcceptedAttempt({ owner: 'alice', currentOwner: 'bob', submitting, pending: store.read('alice'), bets }), false);
  assert.equal(canRecoverAcceptedAttempt({ owner: 'alice', currentOwner: 'alice', submitting, pending: store.read('alice'), bets: [] }), false);
  assert.equal(canRecoverAcceptedAttempt({ owner: 'alice', currentOwner: 'alice', submitting, pending: store.read('alice'), bets }), true);
});

test('operation endpoint recovery confirms matching tickets and fails closed on uncertain decisions', async () => {
  const record = { body };
  let submissions = 0;
  const deps = { getWallet: async () => ({ balance: 990 }), submit: async input => { submissions++; assert.deepEqual(input, body); return {}; } };
  const accepted = await resumeBetAttempt(record, { ...deps, getOperation: async () => ({ operationKey: body.idempotencyKey, state: 'accepted', terminal: true, bet: { id: 'ticket', idempotencyKey: body.idempotencyKey } }) });
  assert.equal(accepted.bet.id, 'ticket');
  assert.equal(submissions, 0);
  for (const operation of [
    { operationKey: 'other', state: 'not_seen', terminal: false },
    { operationKey: body.idempotencyKey, state: 'processing', terminal: false },
    { operationKey: body.idempotencyKey, state: 'rejected', terminal: true },
  ]) await assert.rejects(resumeBetAttempt(record, { ...deps, getOperation: async () => operation }));
  assert.equal(submissions, 0);
  await resumeBetAttempt(record, { ...deps, getOperation: async () => ({ operationKey: body.idempotencyKey, state: 'not_seen', terminal: false }) });
  assert.equal(submissions, 1);
});

test('durable rejected and cancelled decisions resolve without resubmitting; unknown stays pending', async () => {
  const { store } = setup();
  const record = store.save('alice', body, { eventId: 'event' });
  let submissions = 0;
  const submit = async () => { submissions++; };
  const rejected = { operationKey: body.idempotencyKey, state: 'rejected', terminal: true, reasonCode: 'quote_expired', message: 'Quote expired. Refresh the odds and review the bet.' };
  const rejectedResult = await resumeBetAttempt(record, { getOperation: async () => rejected, submit });
  assert.equal(rejectedResult.outcome, 'rejected');
  assert.equal(rejectedResult.operation.message, rejected.message);
  assert.ok(store.read('alice')); // UI must apply the terminal message before clearing
  const cancelled = { operationKey: body.idempotencyKey, state: 'cancelled', terminal: true, reasonCode: 'cancelled_by_customer' };
  assert.equal((await resumeBetAttempt(record, { getOperation: async () => cancelled, submit })).outcome, 'cancelled');
  assert.equal(classifyBetOperation(record, { operationKey: body.idempotencyKey, state: 'not_seen', terminal: false }), 'not_seen');
  assert.throws(() => classifyBetOperation(record, { ...rejected, operationKey: 'another-key' }), /mismatched/);
  assert.throws(() => classifyBetOperation(record, { ...rejected, terminal: false }), /needs review/);
  assert.equal(submissions, 0);
});

test('response lost after commit: reload recovers one ticket without a second submit', async () => {
  const { storage, store } = setup();
  const record = store.save('alice', body, { eventId: 'event' });
  const tickets = [];
  let debits = 0;
  const deps = {
    getBets: async () => tickets,
    getWallet: async () => ({ balance: 990 }),
    submit: async input => {
      tickets.push({ id: 'ticket-1', idempotencyKey: input.idempotencyKey });
      debits++;
      throw new Error('Response lost after commit');
    },
  };
  await assert.rejects(resumeBetAttempt(record, deps), /Response lost/);
  const reloaded = createBetAttemptStore(storage, 'local-api');
  const result = await resumeBetAttempt(reloaded.read('alice'), deps);
  assert.equal(result.bet.id, 'ticket-1');
  assert.equal(result.duplicate, true);
  assert.equal(debits, 1);
  assert.equal(tickets.length, 1);
  assert.ok(reloaded.read('alice')); // caller clears only after applying receipt
  reloaded.clear('alice');
  assert.equal(reloaded.read('alice'), null);
});

test('retry retains exact terms and survives transport/read failures', async () => {
  const { store } = setup();
  const record = store.save('alice', body, {});
  body.stake = 20;
  await resumeBetAttempt(record, {
    getBets: async () => [], getWallet: async () => ({}),
    submit: async input => { assert.equal(input.stake, 10); assert.equal(input.quoteId, 'original-quote'); return {}; },
  });
  await assert.rejects(resumeBetAttempt(record, { getBets: async () => { throw new Error('Offline'); } }), /Offline/);
  assert.equal(store.read('alice').body.stake, 10);
  body.stake = 10;
});

test('account/API isolation, unresolved replacement and unavailable persistence fail closed', () => {
  const { storage, store } = setup();
  store.save('alice', body, {});
  assert.equal(store.read('bob'), null);
  assert.equal(createBetAttemptStore(storage, 'other-api').read('alice'), null);
  assert.throws(() => store.save('alice', body, {}), /Resolve/);
  store.save('bob', { ...body, idempotencyKey: 'bob-key' }, {});
  store.clear('bob');
  assert.ok(store.read('alice'));
  const unavailable = createBetAttemptStore({ getItem: () => null, setItem: () => { throw new Error('Storage unavailable'); } }, 'local');
  assert.throws(() => unavailable.save('alice', body, {}), /Storage unavailable/);
});
