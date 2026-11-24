import { getSupabase } from '../auth/supabase.js';

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8787').replace(/\/$/, '');
let developmentUserId = null;

// The skip-login identity is a local-only test session. Keep it in sessionStorage
// so a refresh preserves the same demo account, while closing the tab or signing
// out clears it. Never persist or restore this bypass in production.
try {
  const savedDevelopmentUser = import.meta.env.DEV ? sessionStorage.getItem('rovva-dev-user') : null;
  developmentUserId = typeof savedDevelopmentUser === 'string' && /^dev:[0-9a-f-]{36}$/.test(savedDevelopmentUser) ? savedDevelopmentUser : null;
  if (savedDevelopmentUser && !developmentUserId) sessionStorage.removeItem('rovva-dev-user');
} catch {}

export function getOrCreateDevelopmentUserId() {
  if (!import.meta.env.DEV) return null;
  if (developmentUserId) return developmentUserId;
  try {
    developmentUserId = `dev:${crypto.randomUUID()}`;
    sessionStorage.setItem('rovva-dev-user', developmentUserId);
    return developmentUserId;
  } catch { return null; }
}

export function setDevelopmentUserId(userId) {
  developmentUserId = import.meta.env.DEV && typeof userId === 'string' && /^dev:[0-9a-f-]{36}$/.test(userId) ? userId : null;
  try {
    if (developmentUserId) sessionStorage.setItem('rovva-dev-user', developmentUserId);
    else sessionStorage.removeItem('rovva-dev-user');
  } catch {}
}

async function request(path, options = {}) {
  const supabase = await getSupabase();
  const session = supabase ? (await supabase.auth.getSession()).data.session : null;
  const authorization = session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {};
  const developmentUser = developmentUserId;
  const developmentHeaders = developmentUser ? { 'X-Rovva-Dev-User': developmentUser } : {};
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    signal: options.signal || AbortSignal.timeout(15000),
    headers: { Accept: 'application/json', ...authorization, ...developmentHeaders, ...(options.headers || {}) },
  });
  let payload = null;
  try { payload = await response.json(); } catch {}
  if (!response.ok) {
    const error = new Error(payload?.error || `Backend request failed (${response.status}).`);
    error.status = response.status;
    error.code = payload?.code;
    error.operation = payload?.operation;
    throw error;
  }
  return payload;
}

export const apiBaseUrl = API_BASE_URL;
export const getAccountProfile = () => request('/api/auth/me').then(payload => payload.user);
export const updateAccountProfile = name => request('/api/auth/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }).then(payload => payload.user);
export const getReconciliationQueue = (params, signal) => request(`/api/operator/reconciliation/queue?${params}`, { signal, cache: 'no-store' });
export const getPaymentInvestigation = (reference, signal) => request(`/api/operator/payments/investigation?reference=${encodeURIComponent(reference)}`, { signal, cache: 'no-store' });
export const submitReconciliationCaseAction = (caseId, type, body, key, signal) => request(`/api/operator/reconciliation/${encodeURIComponent(caseId)}/${type}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(body), signal, cache: 'no-store' });
export const getSupportQueue = (params, signal) => request(`/api/operator/support/queue?${params}`, { signal, cache: 'no-store' });
export const getSquadReports = (status = 'open') => request(`/api/operator/squads/reports?status=${encodeURIComponent(status)}`, { cache: 'no-store' });
export const reviewSquadReport = (id, decision) => request(`/api/operator/squads/reports/${encodeURIComponent(id)}/review`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision }), cache: 'no-store' });
export const getSupportCase = (id, signal) => request(`/api/operator/support/requests/${encodeURIComponent(id)}`, { signal, cache: 'no-store' });
export const submitSupportCaseAction = (id, type, body, key, signal) => request(`/api/operator/support/requests/${encodeURIComponent(id)}/${type}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key }, body: JSON.stringify(body), signal, cache: 'no-store' });
export const submitSupportStaffReply = (id, body, signal) => request(`/api/operator/support/requests/${encodeURIComponent(id)}/reply`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }), signal, cache: 'no-store' });
export const getBetOperation = key => request(`/api/bet-operations/${encodeURIComponent(key)}`).then(payload => payload.operation);
export const cancelBetOperation = key => request(`/api/bet-operations/${encodeURIComponent(key)}/cancel`, { method: 'POST' }).then(payload => payload.operation);
export const listSimulatedPayments = () => request('/api/wallet/simulation/payments');
export const createSimulatedPayment = body => request('/api/wallet/simulation/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const resolveSimulatedPayment = (id, outcome) => request(`/api/wallet/simulation/payments/${encodeURIComponent(id)}/resolve`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ outcome }) });

export const getReplay = () => request('/api/replay');
export const controlReplay = body => request('/api/replay/control', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
export const getSportsbookCoverage = () => request('/api/sportsbook-feed/coverage');

// The list is polled often, so it asks for the slim card view; a single match's full history and markets come from getEvent.
export async function getEvents() {
  const payload = await request('/api/events?view=list');
  if (!Array.isArray(payload?.events)) throw new Error('Backend returned an invalid events response.');
  return payload.events;
}

export async function getEvent(eventId) {
  const payload = await request(`/api/events/${encodeURIComponent(eventId)}`);
  if (!payload?.event?.id) throw new Error('Backend returned an invalid event response.');
  return payload.event;
}

export async function getMarkets(eventId) {
  const payload = await request(`/api/events/${encodeURIComponent(eventId)}/markets`);
  if (!Array.isArray(payload?.markets)) throw new Error('Backend returned an invalid markets response.');
  return payload.markets;
}

export async function createQuote({ eventId, outcome, marketId, selectionId, clientAttemptId, displayedSelection, displayedOdds }) {
  const payload = await request('/api/quotes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventId, outcome, marketId, selectionId, clientAttemptId, displayedSelection, displayedOdds }),
  });
  if (!payload?.quote?.id) throw new Error('Backend returned an invalid quote response.');
  return payload.quote;
}

export async function placeBet({ eventId, outcome, marketId, selectionId, quoteId, stake, idempotencyKey, clientAttemptId, displayedSelection, displayedOdds }) {
  const payload = await request('/api/bets', {
    method: 'POST',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ eventId, outcome, marketId, selectionId, quoteId, stake, idempotencyKey, clientAttemptId, displayedSelection, displayedOdds }),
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

export async function createSupportRequest(body) {
  const payload = await request('/api/support/requests', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!payload?.request?.id) throw new Error('Backend returned an invalid support request response.');
  return payload.request;
}

export async function getSupportRequests() {
  const payload = await request('/api/support/requests');
  if (!Array.isArray(payload?.requests)) throw new Error('Backend returned an invalid support requests response.');
  return payload.requests;
}

export async function getSupportRequest(id) {
  const payload = await request(`/api/support/requests/${encodeURIComponent(id)}`);
  if (!payload?.request?.id) throw new Error('Backend returned an invalid support request response.');
  return { ...payload.request, messages: Array.isArray(payload.messages) ? payload.messages : payload.request.messages || [] };
}

export async function postSupportRequestMessage(id, body) {
  const payload = await request(`/api/support/requests/${encodeURIComponent(id)}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }) });
  if (!payload?.message?.id) throw new Error('Backend returned an invalid support message response.');
  return payload.message;
}

export async function getNotifications() {
  const payload = await request('/api/notifications');
  if (!Array.isArray(payload?.notifications)) throw new Error('Backend returned an invalid notifications response.');
  return payload.notifications;
}

export async function markNotificationRead(id) {
  const payload = await request(`/api/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' });
  if (!payload?.notification?.id) throw new Error('Backend returned an invalid notification response.');
  return payload.notification;
}

export async function createChapaDeposit({ amount, phoneNumber, idempotencyKey }) {
  const payload = await request('/api/wallet/chapa/deposits', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ amount, phoneNumber }),
  });
  if (!payload?.intent?.txRef) throw new Error('Backend returned an invalid Chapa test deposit.');
  return payload;
}

export async function getChapaDepositStatus(txRef) {
  return request(`/api/wallet/chapa/deposits/${encodeURIComponent(txRef)}`);
}

export async function getChapaBanks() {
  const payload = await request('/api/wallet/chapa/banks');
  if (!Array.isArray(payload?.banks)) throw new Error('Backend returned an invalid Chapa banks response.');
  return payload.banks;
}

export async function createChapaTestWithdrawal({ amount, bankSlug, accountName, accountNumber, idempotencyKey }) {
  const payload = await request('/api/wallet/chapa/withdrawals', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
    body: JSON.stringify({ amount, bankSlug, accountName, accountNumber }),
  });
  if (!payload?.intent?.txRef) throw new Error('Backend returned an invalid Chapa test withdrawal.');
  return payload;
}

export async function getChapaWithdrawalStatus(txRef) {
  return request(`/api/wallet/chapa/withdrawals/${encodeURIComponent(txRef)}`);
}

export async function getSquads() {
  const payload = await request('/api/squads');
  if (!Array.isArray(payload?.squads)) throw new Error('Backend returned an invalid squads response.');
  return payload.squads;
}

export async function createSquad({ name, description, visibility, avatarUrl, positionSharingMode }) {
  const payload = await request('/api/squads', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, description, visibility, avatarUrl, positionSharingMode }),
  });
  if (!payload?.squad?.id) throw new Error('Backend returned an invalid squad response.');
  return payload.squad;
}

export async function updateSquad(squadId, changes) {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(changes) });
  if (!payload?.squad?.id) throw new Error('Backend returned an invalid squad response.');
  return payload.squad;
}

export async function deleteSquad(squadId) {
  await request(`/api/squads/${encodeURIComponent(squadId)}`, { method: 'DELETE' });
}

export async function updateSquadMemberRole(squadId, userId, role) {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/members/${encodeURIComponent(userId)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role }) });
  if (!payload?.member?.userId) throw new Error('Backend returned an invalid member response.');
  return payload.member;
}

export async function removeSquadMember(squadId, userId) {
  await request(`/api/squads/${encodeURIComponent(squadId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}

export async function getSquadMembers(squadId) {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/members`);
  if (!Array.isArray(payload?.members)) throw new Error('Backend returned an invalid squad members response.');
  return payload.members;
}

export async function getSquadChat(squadId) {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/chat`);
  if (!Array.isArray(payload?.messages)) throw new Error('Backend returned an invalid squad chat response.');
  return payload.messages;
}

// Squad chat page: the latest messages, or only those newer than `after` (the cursor from the previous call).
export async function getSquadChatPage(squadId, after = 0, lang = '') {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/chat?after=${Number(after) || 0}${lang ? `&lang=${lang}` : ''}`);
  if (!Array.isArray(payload?.messages)) throw new Error('Backend returned an invalid squad chat response.');
  return payload;
}

export async function getSquadControls(squadId) {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/controls`);
  if (!Array.isArray(payload?.controls)) throw new Error('Backend returned invalid chat controls.');
  return payload.controls;
}

export async function setSquadControl(squadId, userId, kind, enabled) {
  return request(`/api/squads/${encodeURIComponent(squadId)}/controls/${encodeURIComponent(userId)}/${kind}`, { method: enabled ? 'POST' : 'DELETE' });
}

export async function reportSquadMessage(squadId, postId, reason) {
  return request(`/api/squads/${encodeURIComponent(squadId)}/chat/${encodeURIComponent(postId)}/reports`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }),
  });
}

export async function postSquadChat(squadId, { body, betId } = {}) {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body, betId }),
  });
  if (!payload?.message?.id) throw new Error('Backend returned an invalid squad message response.');
  return payload.message;
}

export async function getSquadPositions(squadId) {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/positions`);
  if (!Array.isArray(payload?.positions)) throw new Error('Backend returned an invalid squad positions response.');
  return payload.positions;
}

export async function shareSquadPosition(squadId, betId, body = 'Shared a position with the squad.') {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/positions/${encodeURIComponent(betId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body }),
  });
  if (!payload?.message?.id) throw new Error('Backend returned an invalid shared position response.');
  return payload.message;
}

export async function createSquadInvite(squadId) {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/invites`, { method: 'POST' });
  if (!payload?.invite?.code) throw new Error('Backend returned an invalid invite response.');
  return payload.invite;
}

export async function getSquadInvites(squadId) {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/invites`);
  if (!Array.isArray(payload?.invites)) throw new Error('Backend returned an invalid invites response.');
  return payload.invites;
}

export async function revokeSquadInvite(squadId, inviteId) {
  const payload = await request(`/api/squads/${encodeURIComponent(squadId)}/invites/${encodeURIComponent(inviteId)}`, { method: 'DELETE' });
  if (!payload?.invite?.id) throw new Error('Backend returned an invalid invite response.');
  return payload.invite;
}

export async function joinSquad(code) {
  const payload = await request('/api/squads/join', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  if (!payload?.squad?.id) throw new Error('Backend returned an invalid squad response.');
  return payload.squad;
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

export async function requestCashOutOffer(betId) {
  const payload = await request(`/api/bets/${encodeURIComponent(betId)}/cashout/quote`, { method: 'POST' });
  if (!payload?.offer?.id || payload.offer.betId !== betId) throw new Error('Backend returned an invalid demo cash-out offer.');
  return payload.offer;
}

export async function acceptCashOutOffer({ betId, quoteId }) {
  const payload = await request(`/api/bets/${encodeURIComponent(betId)}/cashout`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quoteId }),
  });
  if (!payload?.bet?.id || !payload?.wallet || payload.bet.status !== 'cashed_out') throw new Error('Backend returned an invalid demo cash-out response.');
  return payload;
}

// Match chat: reads are public and only return messages newer than the cursor; posting needs the user's session.
export async function getMatchChat(eventId, after = 0, lang = '') {
  const payload = await request(`/api/events/${encodeURIComponent(eventId)}/chat?after=${Number(after) || 0}&limit=${after ? 50 : 60}${lang ? `&lang=${lang}` : ''}`);
  if (!Array.isArray(payload?.messages)) throw new Error('Backend returned an invalid chat response.');
  return payload;
}

export async function postMatchChat(eventId, { body, displayName, betId } = {}) {
  const payload = await request(`/api/events/${encodeURIComponent(eventId)}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ body, displayName, betId }),
  });
  if (!payload?.message?.id) throw new Error('Backend returned an invalid chat response.');
  return payload.message;
}

// The latest messages for several matches in one request (home featured card).
export async function getChatPreviews(eventIds, limit = 12, lang = '') {
  const payload = await request(`/api/chat/previews?eventIds=${encodeURIComponent(eventIds.join(','))}&limit=${Number(limit) || 12}${lang ? `&lang=${lang}` : ''}`);
  if (!payload?.previews || typeof payload.previews !== 'object') throw new Error('Backend returned an invalid chat preview response.');
  return payload.previews;
}

// Anonymous recent bets (outcome + stake) for the odds-chart reel; `since` is the cursor returned by the previous call.
export async function getRecentBets(eventId, since = '', limit = 40) {
  const payload = await request(`/api/events/${encodeURIComponent(eventId)}/bets/recent?limit=${Number(limit) || 40}${since ? `&since=${encodeURIComponent(since)}` : ''}`);
  if (!Array.isArray(payload?.bets)) throw new Error('Backend returned an invalid bet feed response.');
  return { bets: payload.bets, cursor: payload.cursor || null };
}

// Tells the room "I am typing"; the server shows it to everyone for a few seconds.
export async function pingMatchChatTyping(eventId, displayName) {
  try {
    await fetch(`${API_BASE_URL}/api/events/${encodeURIComponent(eventId)}/chat/typing`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ displayName }) });
  } catch { /* a missed ping only means the indicator does not show */ }
}
