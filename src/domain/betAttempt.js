// No credentials are stored. One unresolved operation per account and API origin.
export function assertBetAttemptAction(pending, { recover = false } = {}) {
  if (pending && !recover) throw new Error('A previous bet is awaiting confirmation. Use Check pending bet to recover it; your current slip has not been submitted.');
  if (!pending && recover) throw new Error('No pending bet remains. Review your current slip before buying.');
}

export function canRecoverAcceptedAttempt({ owner, currentOwner, submitting, pending, bets }) {
  return Boolean(owner && owner === currentOwner && !submitting && pending
    && bets.some(bet => bet.idempotencyKey === pending.body.idempotencyKey));
}

export function createBetAttemptStore(storage, scope) {
  const key = owner => `rovva-bet-attempt:v1:${encodeURIComponent(scope)}:${encodeURIComponent(owner)}`;
  return {
    read(owner) {
      if (!owner) return null;
      const raw = storage.getItem(key(owner));
      if (!raw) return null;
      const record = JSON.parse(raw);
      if (record.version !== 1 || record.owner !== owner || !record.body?.idempotencyKey || !record.selection) throw new Error('Saved bet attempt needs review. Do not submit another bet.');
      return record;
    },
    save(owner, body, selection) {
      if (!owner || this.read(owner)) throw new Error('Resolve the previous bet attempt first.');
      const record = JSON.parse(JSON.stringify({ version: 1, owner, body, selection, createdAt: new Date().toISOString() }));
      storage.setItem(key(owner), JSON.stringify(record));
      return record;
    },
    clear(owner) { storage.removeItem(key(owner)); },
  };
}

export function classifyBetOperation(record, operation) {
  if (operation?.operationKey !== record?.body?.idempotencyKey) throw new Error('Operation recovery returned a mismatched reference.');
  if (operation.state === 'accepted' && operation.terminal === true && operation.bet?.id
    && operation.bet.idempotencyKey === record.body.idempotencyKey) return 'accepted';
  if (operation.state === 'rejected' && operation.terminal === true && operation.reasonCode && operation.message) return 'rejected';
  if (operation.state === 'cancelled' && operation.terminal === true) return 'cancelled';
  if (operation.state === 'not_seen' && operation.terminal === false) return 'not_seen';
  throw new Error('Bet operation needs review before retrying.');
}

export async function resumeBetAttempt(record, { getBets, getOperation, getWallet, submit }) {
  if (getOperation) {
    const operation = await getOperation(record.body.idempotencyKey);
    const outcome = classifyBetOperation(record, operation);
    if (outcome === 'accepted') {
      return { duplicate: true, bet: operation.bet, wallet: await getWallet() };
    }
    if (outcome === 'rejected' || outcome === 'cancelled') return { outcome, operation };
    return submit(JSON.parse(JSON.stringify(record.body)));
  }
  // A missing list item is not a rejection: the original request may be in flight.
  const bets = await getBets();
  const accepted = bets.find(bet => bet.idempotencyKey === record.body.idempotencyKey);
  if (accepted) return { duplicate: true, bet: accepted, wallet: await getWallet() };
  // Same immutable payload, including original quote, never a fresh-price retry.
  return submit(JSON.parse(JSON.stringify(record.body)));
}
