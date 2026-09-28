import { supabase } from '../auth/supabase.js';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');

async function request(path, options = {}) {
  const session = supabase ? (await supabase.auth.getSession()).data.session : null;
  const authorization = session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: { Accept: 'application/json', ...authorization, ...(options.headers || {}) },
  });
  let payload = null;
  try { payload = await response.json(); } catch {}
  if (!response.ok) throw new Error(payload?.error || `Backend request failed (${response.status}).`);
  return payload;
}

export const apiBaseUrl = API_BASE_URL;

export async function getEvents() {
  const payload = await request('/api/events');
  if (!Array.isArray(payload?.events)) throw new Error('Backend returned an invalid events response.');
  return payload.events;
}

export async function getMarkets(eventId) {
  const payload = await request(`/api/events/${encodeURIComponent(eventId)}/markets`);
  if (!Array.isArray(payload?.markets)) throw new Error('Backend returned an invalid markets response.');
  return payload.markets;
}

export async function createQuote({ eventId, outcome }) {
  const payload = await request('/api/quotes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventId, outcome }),
  });
  if (!payload?.quote?.id) throw new Error('Backend returned an invalid quote response.');
  return payload.quote;
}

export async function placeBet({ eventId, outcome, quoteId, stake, idempotencyKey }) {
  const payload = await request('/api/bets', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ eventId, outcome, quoteId, stake, idempotencyKey }),
  });
  if (!payload?.bet?.id || !payload?.wallet) throw new Error('Backend returned an invalid bet response.');
  return payload;
}

export async function getWallet() {
  const payload = await request('/api/wallet');
  if (!payload?.wallet) throw new Error('Backend returned an invalid wallet response.');
  return payload.wallet;
}

export async function getBets() {
  const payload = await request('/api/bets');
  if (!Array.isArray(payload?.bets)) throw new Error('Backend returned an invalid bets response.');
  return payload.bets;
}

export async function getLedger() {
  const payload = await request('/api/wallet/ledger');
  if (!Array.isArray(payload?.ledger)) throw new Error('Backend returned an invalid ledger response.');
  return payload.ledger;
}

export async function settleBet({ betId, result, reason }) {
  const payload = await request(`/api/bets/${encodeURIComponent(betId)}/settle`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ result, reason }),
  });
  if (!payload?.bet?.id || !payload?.wallet) throw new Error('Backend returned an invalid settlement response.');
  return payload;
}
