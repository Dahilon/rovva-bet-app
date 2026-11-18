import './style.css';
import { isSettledBetStatus, settlementReturn } from './domain/settlementReturn.js';
import { cancelBetOperation, createSupportRequest, getBetOperation, getNotifications, getSupportRequest, getSupportRequests, markNotificationRead, postSupportRequestMessage } from './api/client.js';
import { assertBetAttemptAction, canRecoverAcceptedAttempt, classifyBetOperation, createBetAttemptStore, resumeBetAttempt } from './domain/betAttempt.js';
import { assertReviewedQuote } from './domain/quoteConsent.js';
import { paymentSimulationEnabled, simulationModal, installPaymentSimulation } from './paymentSimulation.js';
import { getReplay, controlReplay, apiBaseUrl, getOrCreateDevelopmentUserId, setDevelopmentUserId } from './api/client.js';
import { outcomeKeysFor, impliedProbabilities, participantAsset } from './domain/historicalView.js';
import { positionValuation } from './domain/position.js';
import { pollDelayMs } from './domain/pollPolicy.js';
import { chatLabel, mergeChatMessages, typingLabel } from './domain/matchChat.js';
import { getChatPreviews, getRecentBets, getMatchChat, getSquadChatPage, pingMatchChatTyping, postMatchChat, createChapaDeposit, getChapaDepositStatus, getChapaBanks, createChapaTestWithdrawal, getChapaWithdrawalStatus, listSimulatedPayments } from './api/client.js';
import { eventMarketSelectionState } from './domain/eventMarket.js';
import { formatMatchScore } from './domain/scoreDisplay.js';
import { walletTransactionStatus } from './domain/walletTransaction.js';
import depositCoin from './assets/deposit.webp';
import tradeCoin from './assets/trade.webp';
import { createQuote, getBets, getEvent, getEvents, getLedger, getWallet, placeBet as placeBetWithBackend, settleBet as settleBetWithBackend, getSquads, getSquadChat, getSquadMembers, getSquadPositions, postSquadChat, shareSquadPosition, createSquad as createSquadWithBackend, createSquadInvite as createSquadInviteWithBackend, joinSquad as joinSquadWithBackend } from './api/client.js';
import { createSelection, eventById, events, normalizeSelection, outcomeColors, outcomeLabel, setEvents, shelves } from './data.js';
let competitionLogoManifest = {};
let competitionLogoAssets = {};
if (import.meta.env.DEV) {
  Promise.all([
    import('./data/competitionLogoManifest.json'),
    import('./data/competitionLogoAssets.dev.js'),
  ]).then(([manifest, assets]) => {
    competitionLogoManifest = manifest.default;
    competitionLogoAssets = assets.default;
    render();
  }).catch(() => {});
}
import { translate } from './i18n.js';
import { fixedMoneyInput, fromMinorUnits, normalizeMoneyInput } from './domain/money.js';
import { resolveRovvaCompetitionId } from './domain/competitionIdentity.js';
import { getAuthSession, signInWithProvider, signOut, subscribeToAuthChanges, supabaseConfigured } from './auth/supabase.js';

const app = document.querySelector('#app');
const betAttempts = createBetAttemptStore({
  getItem: key => sessionStorage.getItem(key),
  setItem: (key, value) => sessionStorage.setItem(key, value),
  removeItem: key => sessionStorage.removeItem(key),
}, apiBaseUrl);

function recoverAcceptedAttempt(owner, bets) {
  if (state.betSubmitting || state.user?.id !== owner) return;
  const pending = betAttempts.read(owner);
  if (!canRecoverAcceptedAttempt({ owner, currentOwner: state.user?.id, submitting: state.betSubmitting, pending, bets })) return;
  state.selected = state.selected.filter(item => !(item.eventId === pending.body.eventId && item.outcome === pending.body.outcome && (item.marketId || null) === (pending.body.marketId || null) && (item.selectionId || null) === (pending.body.selectionId || null)));
  state.betIdempotencyKey = null;
  state.betQuote = null;
  persistTicket();
  betAttempts.clear(owner);
  const accepted = bets.find(bet => bet.idempotencyKey === pending.body.idempotencyKey);
  state.betTab = isSettledBetStatus(mapBackendBet(accepted).status) ? 'settled' : 'open';
  state.betAttemptNotice = { owner, message: 'Your demo bet was accepted. View its ticket in My Bets.', accepted: true };
}

function resolveUnplacedAttempt(owner, pending, operation) {
  const outcome = classifyBetOperation(pending, operation);
  if (!['rejected', 'cancelled'].includes(outcome) || state.user?.id !== owner
    || betAttempts.read(owner)?.body.idempotencyKey !== pending.body.idempotencyKey) return false;
  betAttempts.clear(owner);
  state.betIdempotencyKey = null;
  state.betQuote = null;
  state.betReviewOpen = false;
  state.betAttemptNotice = {
    owner,
    message: outcome === 'rejected' ? `Bet not placed: ${operation.message} Review your slip before trying again.` : 'Placement attempt cancelled before acceptance. No bet was placed.',
    accepted: false,
  };
  return true;
}

async function inspectSavedBetAttempt(owner) {
  if (state.betSubmitting || state.user?.id !== owner) return;
  let pending;
  try { pending = betAttempts.read(owner); } catch { return; }
  if (!pending) return;
  try {
    const operation = await getBetOperation(pending.body.idempotencyKey);
    if (state.betSubmitting || state.user?.id !== owner) return;
    if (resolveUnplacedAttempt(owner, pending, operation)) render();
  } catch { /* A failed lookup leaves the saved attempt available for explicit recovery. */ }
}
installPaymentSimulation(app, { render: () => render(), refreshAccount: () => loadBackendAccount() });
let replayInfo = null;
let replayBusy = false;
app.addEventListener('error', event => {
  if (event.target instanceof HTMLImageElement && event.target.closest('.team-badge')) {
    event.target.parentElement.textContent = event.target.alt.charAt(0) || '?';
  }
  if (event.target instanceof HTMLImageElement && event.target.closest('.competition-brand-mark')) {
    const mark = event.target.parentElement;
    mark.classList.remove('has-logo');
    mark.textContent = event.target.dataset.fallback || '?';
  }
}, true);

function participantBadge(event, outcome = 'home') {
  if (outcome === 'draw') return '<span class="team-badge tie-marker" role="img" aria-label="Tie">=</span>';
  const name = event?.[outcome] || 'Participant';
  const assetUrl = participantAsset(event, outcome);
  const url = assetUrl?.startsWith('/api/team-assets/') ? `${apiBaseUrl}${assetUrl}?w=128` : assetUrl; // small cached WebP; crests display at tens of pixels
  return `<span class="team-badge ${outcome === 'away' ? 'alt' : ''} ${url ? 'has-logo' : ''}">${url ? `<img src="${escapeHtml(url)}" alt="${escapeHtml(name)}" loading="lazy" referrerpolicy="no-referrer">` : escapeHtml(name.charAt(0))}</span>`;
}

function replayControlsTemplate() {
  if (!replayInfo?.enabled) return '<p>Historical replay is available when the backend is started with <code>npm run replay</code>.</p>';
  const currentFixture = replayInfo.fixtures.find(item => item.id === replayInfo.run?.fixtureId);
  const finished = Boolean(currentFixture && Date.parse(replayInfo.run?.timestamp) >= currentFixture.endMs);
  return `<section class="replay-controls"><h2>Historical match replay</h2><p>${escapeHtml(replayTimeLabel(replayInfo.run?.timeMs))} · ${finished ? 'Full time' : replayInfo.run?.playing ? 'Playing' : 'Paused'} · ${replayInfo.run?.speed || 1}× speed</p>
    <label>Fixture <select data-replay-fixture>${replayInfo.fixtures.map(f => `<option value="${escapeHtml(f.id)}" ${f.id === replayInfo.run?.fixtureId ? 'selected' : ''}>${escapeHtml(f.sport)} · ${escapeHtml(f.name)}</option>`).join('')}</select></label>
    ${currentFixture ? replayTimelineControl(currentFixture, replayInfo.run?.timeMs, 'replay-timeline-control') : ''}
    <div class="replay-actions"><label>Playback speed<select data-replay-speed>${[60,600,3600].map(speed => `<option value="${speed}" ${Number(replayInfo.run?.speed || 60) === speed ? 'selected' : ''}>${speed}×</option>`).join('')}</select></label>${[['restart','Start new run'],['play','Play'],['pause','Pause'],['advance','Advance 5 minutes'],['kickoff','Go to kickoff'],['finish','Finish match'],['suspend','Suspend market'],['resume-market','Resume market']].map(([action,label]) => `<button type="button" data-replay-action="${action}" ${replayBusy || finished && action !== 'restart' ? 'disabled' : ''}>${label}</button>`).join('')}</div>
    <p>Recorded odds only change when the archive has a new quote; no prices are interpolated. New runs have separate fake-money wallets. Previous runs are preserved. Match results remain hidden until the recorded finish.</p>
    ${replayInfo.run ? `<a href="/event/${escapeHtml(replayInfo.run.fixtureId)}" data-link>Open selected match →</a>` : ''}
    <p>${replayInfo.coverage.imported} replayable fixtures · ${replayInfo.coverage.participantAssets} verified participant images</p></section>`;
}

function replayTimeLabel(value) {
  const time = Number(value);
  return Number.isFinite(time) ? new Date(time).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Recorded time unavailable';
}

function replayTimelineControl(fixture, value, className = '') {
  const min = Number(fixture.replayStartMs ?? fixture.startMs);
  const max = Number(fixture.endMs);
  const time = Math.min(max, Math.max(min, Number(value) || min));
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) return '';
  return `<label class="replay-timeline-control ${className}"><span>Recorded match time</span><input type="range" min="${min}" max="${max}" step="1000" value="${time}" data-replay-time aria-label="Choose recorded match time" ${replayBusy ? 'disabled' : ''}><output data-replay-time-output>${escapeHtml(replayTimeLabel(time))}</output></label>`;
}

function featuredReplayControlsTemplate(eventId) {
  const event = events.find(item => item.id === eventId && item.replay);
  if (!replayInfo?.enabled || !event || replayInfo.run?.fixtureId !== event.id) return '';
  const playing = Boolean(replayInfo.run?.playing);
  const finished = ['final', 'void'].includes(event.status);
  const speed = Number(replayInfo.run?.speed || 60);
  const playPauseLabel = finished ? 'Full time' : playing ? 'Ⅱ Pause' : `▶ Play ${speed}×`;
  const playPauseAccessibleLabel = finished ? 'Replay finished' : playing ? 'Pause historical replay' : `Play historical replay at ${speed} times speed`;
  const replayControlsDisabled = replayBusy || state.betSubmitting;
  const fixture = replayInfo.fixtures.find(item => item.id === event.id);
  return `<div class="featured-replay-controls" role="region" aria-label="Historical match playback controls">
    <span><i></i>RECORDED MATCH · ${escapeHtml(event.replayMinute || (event.status === 'final' ? 'FULL TIME' : 'PRE-MATCH'))} · ${escapeHtml(event.home)} vs ${escapeHtml(event.away)}</span>
    ${fixture ? replayTimelineControl(fixture, replayInfo.run?.timeMs, 'featured-replay-timeline') : ''}
    <label class="replay-inline-speed">Speed<select data-replay-speed>${[60,600,3600].map(speed => `<option value="${speed}" ${Number(replayInfo.run?.speed || 60) === speed ? 'selected' : ''}>${speed}×</option>`).join('')}</select></label>
    <button type="button" data-replay-action="${playing ? 'pause' : 'play'}" aria-label="${playPauseAccessibleLabel}" ${replayControlsDisabled || finished && !playing ? 'disabled' : ''}>${playPauseLabel}</button>
    <button type="button" data-replay-action="advance" aria-label="Advance replay by five minutes" ${replayControlsDisabled || finished ? 'disabled' : ''}>+5 min</button>
    <button type="button" data-replay-action="finish" aria-label="Finish historical match and settle bets" ${replayControlsDisabled || finished ? 'disabled' : ''}>Full time</button>
    <button class="replay-restart-button" type="button" data-replay-action="restart" data-replay-fixture-id="${escapeHtml(event.id)}" aria-label="Restart this recorded match from its opening point" title="Restart this match from the beginning" ${replayControlsDisabled ? 'disabled' : ''}>↺ Restart</button>
    <a href="/demo/states" data-link>Choose match</a>
  </div>`;
}

function marketUnavailableMessage(event) {
  if (!event || ['final', 'void'].includes(event.status)) return '';
  const reason = event.marketUnavailableReason;
  if (event.marketStatus === 'suspended') return 'Market suspended · betting paused.';
  if (reason === 'match-state-unverified' || event.marketStatus === 'unverified-live') return 'Live match status is not verified · betting paused.';
  if (reason === 'provider-configuration') return 'Odds API key is not configured on the server · betting paused.';
  if (reason === 'provider-quota') return 'Not enough Odds API credits for this refresh · betting paused. Reduce the regions/markets or add credits.';
  if (reason === 'provider-auth') return 'Odds feed rejected its API key · betting paused. Check the server-side key.';
  if (reason === 'provider-access') return 'Odds feed access was denied · betting paused. Check provider plan permissions.';
  if (reason === 'provider-rate-limit') return 'Odds provider rate limit reached · betting paused. Automatic checks continue.';
  if (reason === 'provider-timeout') return 'Odds provider timed out · betting paused. Automatic checks continue.';
  if (reason === 'provider-network') return 'Could not connect to the odds provider · betting paused. Automatic checks continue.';
  if (['provider-upstream', 'provider-error', 'feed-outage'].includes(reason)) return 'Odds provider is unavailable · betting paused. Automatic checks continue.';
  if (reason === 'incomplete-1x2') return 'Complete match odds are unavailable · betting paused.';
  if (event.marketStatus === 'stale' || reason === 'feed-stale') return 'Latest bookmaker quote is stale · betting paused.';
  if (event.marketAvailable === false) return 'Market unavailable · betting paused.';
  return '';
}

function marketUnavailableNotice(event) {
  const message = marketUnavailableMessage(event);
  if (!message) return '';
  const lastCheck = event.feedLastRefreshAttemptAt ? `Last feed check ${relativeTimestamp(event.feedLastRefreshAttemptAt)}` : '';
  return `<p class="market-state-notice" role="status"><i aria-hidden="true"></i><span>${escapeHtml(message)}${lastCheck ? `<small>${escapeHtml(lastCheck)}</small>` : ''}</span></p>`;
}
const demoIdFactory = (prefix) => `${prefix}-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
const safeJson = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const savedTicket = safeJson('rovva-ticket', []);
const savedSession = (() => {
  // Only restore the explicitly selected local development bypass. Real users
  // are restored by the Supabase session listener, not browser storage.
  try {
    const userId = import.meta.env.DEV ? sessionStorage.getItem('rovva-dev-user') : null;
    if (!userId || !/^dev:[0-9a-f-]{36}$/.test(userId)) return null;
    return {
      id: userId,
      name: 'Demo Player',
      provider: 'Development account · fake ETB',
      identity: 'local-development',
      balance: 1000,
      avatarGradient: 'avatar-gradient-0',
    };
  } catch {
    return null;
  }
})();
const savedLocale = localStorage.getItem('rovva-locale');
const detectLocale = () => {
  const browserLocales = [...(navigator.languages || []), navigator.language].filter(Boolean);
  const ethiopiaLocale = browserLocales.some((locale) => /(^am(?:-|$)|[-_]ET$)/i.test(locale));
  let ethiopiaTimeZone = false;
  try {
    ethiopiaTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone === 'Africa/Addis_Ababa';
  } catch {}
  return ethiopiaLocale || ethiopiaTimeZone ? 'am' : 'en';
};

const demoGroups = [
  { id: 'group-city', name: 'City Group', tone: 'orange', visibility: 'public', description: 'Addis-based group backing Ethiopian Premier League favorites.', memberCount: 24, code: 'CITY24', winRate: 64, streak: '7-day streak', joined: true, owner: true,
    profit: { '24h': 1284.6, '7d': 4820.2, '30d': 18640.9, all: 51420.35 },
    members: [
      { id: 'yared', name: 'Yared', handle: '@yared', pnl: 746.8 },
      { id: 'sara', name: 'Sara K', handle: '@sarak', pnl: 267.1 },
      { id: 'nati', name: 'Nati', handle: '@natimekonnen', pnl: 108.5 },
      { id: 'you', name: 'You', handle: '@you', pnl: 0 },
      { id: 'biniam', name: 'Biniam', handle: '@biniamg', pnl: -48.1 },
      { id: 'hana', name: 'Hana', handle: '@hana_h', pnl: -192.9 },
    ] },
  { id: 'group-nairobi', name: 'Nairobi Sharpies', tone: 'blue', visibility: 'public', description: 'Cross-border group tracking CAF and English form.', memberCount: 38, code: 'NRB38', winRate: 58, streak: '4-win run', joined: false, owner: false,
    profit: { '24h': 612.3, '7d': 2110.4, '30d': 7420.8, all: 22340.6 },
    members: [
      { id: 'aisha', name: 'Aisha', handle: '@aisha_b', pnl: 421.7 },
      { id: 'kibet', name: 'Kibet', handle: '@kibet_j', pnl: 190.2 },
      { id: 'wanjiru', name: 'Wanjiru', handle: '@wanjiru', pnl: 64.9 },
      { id: 'otieno', name: 'Otieno', handle: '@otieno', pnl: -64.4 },
    ] },
  { id: 'group-bole', name: 'Bole Bullies', tone: 'green', visibility: 'private', description: 'Small private group for close friends only.', memberCount: 17, code: 'BOLE17', winRate: 66, streak: 'Top local group', joined: true, owner: false,
    profit: { '24h': 388.9, '7d': 1560.3, '30d': 5290.1, all: 14980.25 },
    members: [
      { id: 'meklit', name: 'Meklit', handle: '@meklit_t', pnl: 312.5 },
      { id: 'you', name: 'You', handle: '@you', pnl: 0 },
      { id: 'dawit', name: 'Dawit', handle: '@dawitb', pnl: -21.3 },
    ] },
];
const generatedGroupNames = [
  'Merkato', 'Bole', 'Addis', 'Sheger', 'Abay', 'Awash', 'Lucy', 'Ethio', 'Habesha', 'Kibera', 'Kilimani', 'Mombasa', 'Nile', 'Red Sea', 'Atlas', 'Nairobi', 'Gondar', 'Hawassa', 'Dire',
].flatMap((place) => ['Analysts', 'United', 'Collective'].map((suffix) => `${place} ${suffix}`));
const generatedMemberNames = ['Samson', 'Rahel', 'Tomas', 'Liya', 'Eden', 'Amanuel', 'Saba', 'Miki', 'Noah'];
const generatedGroups = generatedGroupNames.map((name, index) => {
  const number = index + 1;
  const profit24h = Math.round((560 - index * 7.35 + (index % 4) * 12.5) * 100) / 100;
  const members = Array.from({ length: 3 }, (_, memberIndex) => {
    const member = generatedMemberNames[(index + memberIndex) % generatedMemberNames.length];
    return { id: `${member.toLowerCase()}-${number}-${memberIndex}`, name: member, handle: `@${member.toLowerCase()}${number}`, pnl: Math.round((profit24h / (memberIndex + 2)) * (memberIndex === 2 ? -.16 : .45) * 100) / 100 };
  });
  return {
    id: `group-demo-${number}`, name, tone: ['orange', 'blue', 'green', 'purple'][index % 4], visibility: 'public',
    description: 'Community group tracking football picks and weekly form across East Africa.', memberCount: 8 + (index * 7) % 43,
    code: `RV${String(number).padStart(3, '0')}`, winRate: 49 + index % 18, streak: index % 5 === 0 ? 'On a 4-win run' : `${2 + index % 7}-day streak`, joined: false, owner: false,
    profit: { '24h': profit24h, '7d': Math.round(profit24h * (3.1 + index % 4) * 100) / 100, '30d': Math.round(profit24h * (10.5 + index % 6) * 100) / 100, all: Math.round(profit24h * (30 + index * 1.7) * 100) / 100 },
    members,
  };
});
const allDemoGroups = [...demoGroups, ...generatedGroups];
const avatarGradientCount = 8;
const avatarGradientClass = (identity = '') => {
  let hash = 0;
  for (const character of String(identity)) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return `avatar-gradient-${hash % avatarGradientCount}`;
};
const randomAvatarGradientClass = () => `avatar-gradient-${Math.floor(Math.random() * avatarGradientCount)}`;
const userAvatarGradientClass = () => state.user?.avatarGradient || avatarGradientClass(state.user?.id || state.user?.name || 'rovva-user');
const groupPersonAvatarGradientClass = (group, name) => {
  if (name === state.user?.name) return userAvatarGradientClass();
  return avatarGradientClass(group?.members?.find((member) => member.name === name)?.id || `${group?.id || 'group'}-${name}`);
};

const demoGroupPosts = [
  { id: 'RV-YARED1', groupId: 'group-city', user: 'Yared', selection: { eventId: 'st-george-bunna', outcome: 'home', odds: '2.10', home: 'St. George', away: 'Ethiopia Bunna' }, note: 'Strong home edge and better late-game control.', confidence: 'High confidence', reactions: 6, stake: 100, createdAt: '2026-09-27T05:10:00.000Z' },
  { id: 'RV-AISHA1', groupId: 'group-nairobi', user: 'Aisha', selection: { eventId: 'city-arsenal', outcome: 'away', odds: '4.10', home: 'Manchester City', away: 'Arsenal' }, note: 'Form is cleaner and the midfield shape matches up well.', confidence: 'Medium confidence', reactions: 3, stake: 50, createdAt: '2026-09-27T02:40:00.000Z' },
  { id: 'RV-MEKLIT1', groupId: 'group-bole', user: 'Meklit', selection: { eventId: 'al-ahly-esperance', outcome: 'home', odds: '1.95', home: 'Al Ahly', away: 'Esperance' }, note: 'Both teams are pressing early, backing the home side to see it out.', confidence: 'High confidence', reactions: 9, stake: 80, createdAt: '2026-09-26T21:15:00.000Z' },
];
const demoGroupChat = [
  { id: 'CHAT-NAI-1', groupId: 'group-nairobi', user: 'Aisha', message: 'Arsenal’s shape has looked much better away from home. I am staying with the pick.', createdAt: '2026-09-27T05:18:00.000Z' },
  { id: 'CHAT-NAI-2', groupId: 'group-nairobi', user: 'Kibet', message: 'I am watching the first 15 minutes before I take a side.', createdAt: '2026-09-27T05:24:00.000Z' },
  { id: 'CHAT-NAI-3', groupId: 'group-nairobi', user: 'Wanjiru', message: 'Fair. The price is the important part here, not just the team name.', createdAt: '2026-09-27T05:31:00.000Z' },
  { id: 'CHAT-CITY-1', groupId: 'group-city', user: 'Yared', message: 'St. George at home is still the strongest read for me today.', createdAt: '2026-09-27T05:12:00.000Z' },
  { id: 'CHAT-CITY-2', groupId: 'group-city', user: 'Sara K', message: 'The group is leaning the same way. Let’s keep the stakes sensible.', createdAt: '2026-09-27T05:20:00.000Z' },
  { id: 'CHAT-BOLE-1', groupId: 'group-bole', user: 'Meklit', message: 'Early pressure has been real. No reason to chase a new price though.', createdAt: '2026-09-26T21:22:00.000Z' },
];
const savedFollowedMembers = safeJson('rovva-followed-members', null);
const savedGroups = safeJson('rovva-groups', null);
const savedGroupPosts = safeJson('rovva-group-posts', null);
const savedGroupChat = safeJson('rovva-group-chat', null);
const savedChatReadAt = safeJson('rovva-chat-read-at', {});
const savedGroupInvites = safeJson('rovva-group-invites', null);
const savedCampaigns = safeJson('rovva-group-campaigns', null);
const savedFriends = safeJson('rovva-friends', null);
const savedGroupIds = new Set(Array.isArray(savedGroups) ? savedGroups.map((group) => group.id) : []);
const hydratedGroups = Array.isArray(savedGroups) ? [...savedGroups, ...allDemoGroups.filter((group) => !savedGroupIds.has(group.id))] : allDemoGroups;
hydratedGroups.forEach((group) => { if (!group.positionSharing) group.positionSharing = 'all'; });

const state = {
  locale: savedLocale || detectLocale(),
  theme: localStorage.getItem('rovva-theme') === 'light' ? 'light' : 'dark',
  selected: Array.isArray(savedTicket) ? savedTicket.map(normalizeSelection).slice(-1) : [],
  focusedMarket: null,
  stake: Math.max(0, Number(localStorage.getItem('rovva-stake')) || 0),
  featuredIndex: 0,
  featuredDirection: null,
  authModalOpen: false,
  authIntent: 'login',
  authStep: 'providers',
  authNotice: '',
  authPhone: '',
  authError: '',
  user: savedSession?.id ? savedSession : null,
  accountMenuOpen: false,
  notificationsOpen: false,
  notifications: [],
  paymentModalOpen: false,
  paymentMode: 'deposit',
  paymentMethod: 'telebirr',
  paymentAmount: '',
  paymentPhone: '',
  paymentNotice: '',
  paymentError: '',
  paymentBusy: false,
  chapaBanks: [],
  paymentPendingTxRef: '',
  bets: [],
  transactions: [],
  accountWallet: null,
  accountStatus: 'loading',
  accountError: '',
  supportRequests: [],
  supportRequestDetail: null,
  supportRequestsStatus: 'idle',
  supportRequestsError: '',
  supportNotice: '',
  supportSubmitting: false,
  supportMessageSubmitting: false,
  betAttemptNotice: null,
  transactionFilter: 'all',
  transactionDetailId: null,
  casinoPreviewId: null,
  casinoFilterPanelOpen: false,
  betReviewOpen: false,
  recentBetId: null,
  positionDetailBetId: null,
  betIdempotencyKey: null,
  betSubmitting: false,
  betQuote: null,
  receipt: null,
  betException: null,
  betExceptionReturnPath: null,
  shareComposer: null,
  chatAttachment: null,
  betTab: 'open',
  expandedBetId: null,
  betHistoryFilter: 'all',
  betSort: 'newest',
  betFiltersOpen: false,
  menuOpen: false,
  settingsPanel: 'main',
  sportsFilter: 'live',
  sportsFilterPanelOpen: false,
  expandedSports: [],
  eventTab: 'overview',
  chartRange: '1D',
  showEventGraphs: localStorage.getItem('rovva-show-event-graphs') === 'true',
  matchChatOpen: true,
  profileRange: '7d',
  profileMetric: 'balance',
  mobileSearchOpen: false,
  mobileSlipOpen: false,
  toast: '',
  toastVariant: 'default',
  online: navigator.onLine,
  groups: hydratedGroups,
  groupPosts: Array.isArray(savedGroupPosts) ? savedGroupPosts : demoGroupPosts,
  groupChat: Array.isArray(savedGroupChat) ? savedGroupChat : demoGroupChat,
  chatReadAt: savedChatReadAt && typeof savedChatReadAt === 'object' ? savedChatReadAt : {},
  groupInvites: Array.isArray(savedGroupInvites) ? savedGroupInvites : [],
  friends: Array.isArray(savedFriends) ? savedFriends : ['aisha', 'kibet', 'wanjiru'],
  campaigns: Array.isArray(savedCampaigns) ? savedCampaigns : [],
  chatTypingGroupId: null,
  liveRoomReactions: {},
  socialTab: 'mine', // the Discover tab is switched off: squads are private groups of friends (see socialTemplate)
  groupComposerOpen: false,
  groupInviteOpen: null,
  groupCodeError: '',
  groupShareOpen: null,
  groupInviteSheetOpen: null,
  squadNameEditorOpen: null,
  positionSharingPickerOpen: null,
  squadInviteOpen: false,
  squadFriendsOpen: null,
  squadMembersTab: 'all',
  groupPanelTab: 'chat',
  groupPositionFilter: 'all',
  groupProfitPeriod: '24h',
  followedMembers: Array.isArray(savedFollowedMembers) ? savedFollowedMembers : [],
  dataStatus: 'loading',
  dataError: '',
};

let railObserver;
let toastTimer;
let featuredTimer;
let featuredActivityTimer;
let featuredActivityFinishTimer;
const featuredActivitySteps = new Map();
const localMatchChatMessages = new Map();
// The chart library is the largest part of the app, so it loads after the first paint. Until it
// arrives the chart areas stay empty; the render that follows draws them exactly as before.
let chartModule = null;
let chartModuleRequested = false;
function loadChartModule() {
  if (chartModuleRequested) return;
  chartModuleRequested = true;
  import('./eventChart.js').then((module) => { chartModule = module; render(); }).catch(() => { chartModuleRequested = false; });
}
let destroyEventChart = () => {};
let destroyProfileChart = () => {};
let mountedChartRange = null;
let positionRefreshTimer = null;
let lastReplayAccountRefreshAt = 0;

let unchangedPolls = 0;
const bettingExceptionStates = [
  { id: 'odds-changed', label: 'Odds changed', tag: 'Review required', title: 'The odds changed', detail: 'The price moved before acceptance. Your original selection is still safe, but you must review the updated odds before continuing.', primary: 'Accept updated odds', secondary: 'Keep selection and close' },
  { id: 'market-suspended', label: 'Market suspended', tag: 'Temporarily unavailable', title: 'This market is temporarily suspended', detail: 'Live markets can pause while an important moment is being verified. Try again when the market reopens.', primary: 'Choose another market', secondary: 'Keep watching' },
  { id: 'market-closed', label: 'Market closed', tag: 'No new bets', title: 'This market is closed', detail: 'The event has started or the market deadline has passed. New bets cannot be accepted.', primary: 'Browse open markets', secondary: 'Close' },
  { id: 'quote-expired', label: 'Quote expired', tag: 'Refresh required', title: 'Your quote expired', detail: 'The displayed price was held too long to guarantee acceptance. Refresh the market and review the current odds.', primary: 'Refresh quote', secondary: 'Close' },
  { id: 'insufficient-balance', label: 'Insufficient balance', tag: 'Balance check', title: 'You do not have enough balance', detail: 'The requested stake is greater than the available demo balance. Add demo funds or lower the stake to continue.', primary: 'Open deposit methods', secondary: 'Edit stake' },
  { id: 'minimum-stake', label: 'Minimum stake', tag: 'Stake validation', title: 'The stake is below the minimum', detail: 'This market accepts stakes from ETB 10. Increase the amount before reviewing the bet.', primary: 'Use ETB 10', secondary: 'Close' },
  { id: 'maximum-stake', label: 'Maximum stake', tag: 'Risk limit', title: 'The stake exceeds this market’s limit', detail: 'Your bet was not placed. This demo market accepts a maximum stake of ETB 500. Lower the amount and try again.', primary: 'Set stake to ETB 500', secondary: 'Close' },
  { id: 'maximum-payout', label: 'Maximum payout', tag: 'Payout limit', title: 'The potential return is above the limit', detail: 'The market payout cap would be exceeded. Reduce the stake or choose another market.', primary: 'Lower stake', secondary: 'Close' },
  { id: 'bet-rejected', label: 'Bet rejected', tag: 'Not accepted', title: 'The bet was not accepted', detail: 'The market could not accept this wager. No balance was debited. You can review the selection and try again.', primary: 'Try again', secondary: 'Close' },
  { id: 'duplicate-submission', label: 'Duplicate submission', tag: 'Already processed', title: 'This bet was already submitted', detail: 'We found an existing submission for this attempt. Your balance was only affected once.', primary: 'View My Bets', secondary: 'Close' },
  { id: 'pending-acceptance', label: 'Pending acceptance', tag: 'Processing', title: 'Your bet is being confirmed', detail: 'The request is being checked. Do not submit it again while acceptance is pending.', primary: 'Continue', secondary: 'Close' },
  { id: 'invalid-selection', label: 'Invalid selection', tag: 'Selection changed', title: 'That selection is no longer valid', detail: 'The participant or market changed before acceptance. Remove it and choose an available selection.', primary: 'Choose another selection', secondary: 'Close' },
  { id: 'event-postponed', label: 'Event postponed', tag: 'Schedule change', title: 'The event was postponed', detail: 'The match moved from its scheduled time. The bet will remain pending only when the applicable sport rule allows it.', primary: 'Review event rules', secondary: 'Close' },
  { id: 'event-cancelled', label: 'Event cancelled', tag: 'Void and refund', title: 'The event was cancelled', detail: 'No official result can be recorded. The affected stake will be returned as a separate wallet refund.', primary: 'View wallet history', secondary: 'Close' },
  { id: 'event-abandoned', label: 'Event abandoned', tag: 'Awaiting result', title: 'The event did not finish', detail: 'We will only settle a market when the official result is definitive. Otherwise the affected bet is voided and refunded.', primary: 'View My Bets', secondary: 'Close' },
  { id: 'result-under-review', label: 'Result under review', tag: 'Settlement paused', title: 'The result is under review', detail: 'Settlement is paused while the official result or provider data is checked. Your accepted odds remain attached to the bet.', primary: 'View My Bets', secondary: 'Close' },
  { id: 'settlement-corrected', label: 'Settlement corrected', tag: 'Audit record added', title: 'The settlement was corrected', detail: 'An official result update created a separate correction record. Previous wallet entries remain visible for auditability.', primary: 'View wallet history', secondary: 'Close' },
  { id: 'account-restricted', label: 'Account restricted', tag: 'Access check', title: 'Betting is unavailable for this account', detail: 'Verification, location or account controls must be completed before this bet can be placed.', primary: 'Open account help', secondary: 'Close' },
];

const navItems = [
  ['/', 'Home'],
  ['/sports/live', 'Live'],
  ['/sports', 'Sports'],
  ['/sports/football', 'Football'],
  ['/casino', 'Casino'],
  ['/social', 'Squad'],
];


const t = (text) => translate(state.locale, text);
const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
const currency = (value) => `ETB ${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const moneyMarkup = (value) => `<span class="money-currency">ETB</span> <span class="money-value">${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>`;
const currentPath = () => window.location.pathname;
const activePath = (path) => {
  const current = currentPath();
  if (path === '/') return current === '/';
  if (path === '/sports') return current === '/sports';
  return current.startsWith(path);
};

function syncSportsFilterFromRoute(path = `${currentPath()}${window.location.search}`) {
  const url = new URL(path, window.location.origin);
  const route = url.pathname;
  const league = url.searchParams.get('league');
  if (route === '/sports/live' || route === '/live' || route === '/sports') {
    const category = url.searchParams.get('category');
    const supportedCategory = [...sportsFilters, ...africaSportsCatalogue.flatMap((item) => [item, ...(item.children || [])]).map(({ id }) => id)].includes(category);
    state.sportsFilter = route === '/sports' && supportedCategory ? category : 'live';
    state.focusedMarket = null;
  }
  if (route === '/sports/football' || route === '/football') {
    const supportedLeague = ['ethiopia-premier-league', 'caf-champions-league', 'premier-league', 'la-liga'].includes(league);
    state.sportsFilter = supportedLeague ? league : 'football';
    state.focusedMarket = null;
  }
}

function persistTicket() {
  localStorage.setItem('rovva-ticket', JSON.stringify(state.selected));
  localStorage.setItem('rovva-stake', String(state.stake));
}

function navigate(path, { replace = false, keepMobileSlip = false } = {}) {
  state.casinoPreviewId = null;
  state.casinoFilterPanelOpen = false;
  state.authModalOpen = false;
  state.authStep = 'providers';
  state.authError = '';
  state.accountMenuOpen = false;
  state.notificationsOpen = false;
  state.menuOpen = false;
  state.settingsPanel = 'main';
  state.mobileSearchOpen = false;
  state.sportsFilterPanelOpen = false;
  state.groupComposerOpen = false;
  state.groupInviteOpen = null;
  state.groupInviteSheetOpen = null;
  state.squadNameEditorOpen = null;
  state.positionSharingPickerOpen = null;
  state.squadInviteOpen = false;
  state.squadFriendsOpen = null;
  state.shareComposer = null;
  state.groupShareOpen = null;
  state.groupCodeError = '';
  state.supportNotice = '';
  state.supportRequestDetail = null;
  if (!keepMobileSlip) state.mobileSlipOpen = false;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  syncSportsFilterFromRoute(path);
  render(false);
  if (state.user?.id && (path === '/help/requests' || path.startsWith('/help/requests/'))) void loadSupportRequests();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

let supportLoadOwner = null;
async function loadSupportRequests() {
  const owner = state.user?.id;
  if (!owner) return;
  if (supportLoadOwner === owner && state.supportRequestsStatus === 'loading') return;
  supportLoadOwner = owner;
  state.supportRequestsStatus = 'loading';
  state.supportRequestsError = '';
  render();
  try {
    state.supportRequests = await getSupportRequests();
    state.supportRequestsStatus = 'ready';
    const pathParts = currentPath().split('/').filter(Boolean);
    if (pathParts[0] === 'help' && pathParts[1] === 'requests' && pathParts[2]) {
      state.supportRequestDetail = await getSupportRequest(decodeURIComponent(pathParts[2]));
    }
  } catch (error) {
    if (state.user?.id !== owner) return;
    state.supportRequestsStatus = 'error';
    state.supportRequestsError = error.message || 'Support requests could not be loaded.';
  }
  if (state.user?.id === owner && (currentPath() === '/help/requests' || currentPath().startsWith('/help/requests/'))) render();
}

function showToast(message, variant = 'default') {
  state.toast = message;
  state.toastVariant = variant;
  render();
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    state.toast = '';
    state.toastVariant = 'default';
    render();
  }, 3200);
}

function persistSession() {
  if (state.user) localStorage.setItem('rovva-session', JSON.stringify(state.user));
  else localStorage.removeItem('rovva-session');
}

function setTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  if (state.theme === 'light') document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  localStorage.setItem('rovva-theme', state.theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', state.theme === 'light' ? '#f7f8fa' : '#0b0d12');
  render();
}

function persistAccountActivity() {
  persistSession();
}

function persistGroups() {
  localStorage.setItem('rovva-groups', JSON.stringify(state.groups));
  localStorage.setItem('rovva-group-posts', JSON.stringify(state.groupPosts));
  localStorage.setItem('rovva-group-chat', JSON.stringify(state.groupChat));
  localStorage.setItem('rovva-chat-read-at', JSON.stringify(state.chatReadAt));
  localStorage.setItem('rovva-group-invites', JSON.stringify(state.groupInvites));
  localStorage.setItem('rovva-group-campaigns', JSON.stringify(state.campaigns));
}

function persistFriends() {
  localStorage.setItem('rovva-friends', JSON.stringify(state.friends));
}

function persistFollowedMembers() {
  localStorage.setItem('rovva-followed-members', JSON.stringify(state.followedMembers));
}

function dataStateTemplate() {
  if (state.dataStatus === 'loading') return '<div class="data-state-banner loading" role="status" aria-live="polite"><span class="loading-dot"></span>Connecting to Rovva backend…</div>';
  if (state.dataStatus === 'error') return `<div class="data-state-banner error" role="alert"><strong>Backend connection required.</strong><span>${escapeHtml(state.dataError || 'The Rovva backend API is unavailable. No local event data is being used.')}</span><button type="button" data-retry-data>Try again</button></div>`;
  return accountStateTemplate();
}

function hasExternalSportsData() {
  return events.some((event) => event.provider === 'the-odds-api' || event.historyKind === 'recorded');
}

function oddsSourceLabel(event) {
  return event.oddsSource || (event.provider === 'the-odds-api' ? 'Bookmaker odds · The Odds API' : 'Demo odds');
}

function fixtureTimeLabel(event) {
  if (event.status === 'live') return event.startsAt || 'Live';
  const date = new Date(event.scheduledAt || event.startsAt);
  if (Number.isNaN(date.getTime())) return event.startsAt || 'Schedule pending';
  return new Intl.DateTimeFormat(state.locale === 'am' ? 'am-ET' : undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(date);
}

function accountStateTemplate() {
  if (state.accountStatus !== 'error') return '';
  return `<div class="data-state-banner error" role="alert"><strong>Account data unavailable.</strong><span>${escapeHtml(state.accountError || 'Wallet, bets, and ledger data could not be loaded from the backend.')}</span><button type="button" data-retry-account>Retry account sync</button></div>`;
}

function mapBackendBet(bet) {
  const event = eventById(bet.eventId) || bet.eventSnapshot;
  const selectionLabel = bet.selectionLabel || (bet.outcome === 'home' ? event?.home : bet.outcome === 'away' ? event?.away : bet.outcome === 'draw' ? t('Draw') : bet.outcome);
  return {
    ...bet,
    eventSnapshot: bet.eventSnapshot || event,
    home: event?.home || 'Home',
    away: event?.away || 'Away',
    selectionLabel: selectionLabel || bet.outcome,
    marketLabel: event?.availableMarkets?.find(market => market.id === bet.marketId)?.label || bet.marketLabel || bet.marketType || 'Match result',
    stake: Number(bet.stake),
    potentialReturn: Number(bet.potentialReturn),
    status: bet.status === 'accepted' ? 'open' : bet.status,
    domainStatus: bet.status,
  };
}

// Money that is committed but not spendable: stakes on open bets and withdrawals in flight (held), and deposits awaiting confirmation (pending).
function walletHoldNote(wallet) {
  const held = Number(wallet?.held) || 0;
  const pendingIn = Number(wallet?.pendingIn) || 0;
  const parts = [];
  if (held > 0) parts.push(`${currency(held)} in play or on its way out`);
  if (pendingIn > 0) parts.push(`${currency(pendingIn)} deposit awaiting confirmation`);
  return parts.length ? parts.join(' · ') : 'Available for simulated bets';
}

function mapBackendLedgerEntry(entry) {
  const type = entry.type === 'cash_out' || entry.type === 'withdrawal_refund' ? 'refund' : entry.type === 'withdrawal_pending' ? 'withdrawal' : entry.type;
  return {
    ...entry,
    type,
    transactionState: entry.transactionState || entry.state || null,
    amount: Number(entry.amountMinor) / 100,
    amountMinor: Number(entry.amountMinor),
    balanceAfterMinor: Number(entry.balanceAfterMinor),
    createdAt: entry.createdAt || entry.created_at,
    processedAt: entry.createdAt || entry.created_at,
    fee: 0,
    status: entry.type === 'withdrawal_pending' ? 'pending' : 'completed',
    method: entry.description?.startsWith('Internal simulated') ? 'Internal simulation' : ['deposit', 'withdrawal'].includes(type) ? 'Chapa test mode' : 'Rovva wallet',
    providerReference: entry.betId || entry.id,
    label: entry.description || (type === 'bet_stake' ? 'Bet stake' : type === 'winnings' ? 'Bet winnings' : 'Wallet adjustment'),
  };
}

async function loadBackendAccount() {
  const accountOwner = state.user?.id;
  // Replay provides public fixture/market data, not an anonymous shared wallet.
  // Private account endpoints still require Skip Login or a real signed-in user.
  if (!state.user) {
    state.accountWallet = null;
    state.bets = [];
    state.transactions = [];
    state.accountStatus = 'ready';
    state.accountError = '';
    state.betAttemptNotice = null;
    render();
    return;
  }
  state.accountStatus = 'loading';
  state.accountError = '';
  try {
    const [wallet, bets, ledger, simulation, notifications] = await Promise.all([getWallet(), getBets(), getLedger(), paymentSimulationEnabled ? listSimulatedPayments() : Promise.resolve({ payments: [] }), getNotifications()]);
    if (state.user?.id !== accountOwner) return;
    recoverAcceptedAttempt(accountOwner, bets);
    state.accountWallet = wallet;
    state.bets = bets.map(mapBackendBet);
    const postedTransactions = ledger.map(mapBackendLedgerEntry);
    const unpostedSimulatedDeposits = simulation.payments.filter(payment => payment.kind === 'deposit' && ['pending', 'failed', 'cancelled', 'expired', 'reconciliation_required'].includes(payment.state)).map(payment => ({
      id: payment.id, type: 'deposit', amount: 0, requestedAmount: Number(payment.amountMinor) / 100, amountMinor: Number(payment.amountMinor),
      createdAt: payment.createdAt, transactionState: payment.state, status: payment.state === 'reconciliation_required' ? 'reconciliation_required' : payment.state,
      method: 'Internal simulation', providerReference: payment.id, fee: 0, label: 'Simulated deposit · no balance change', unpostedSimulation: true,
    }));
    state.transactions = [...postedTransactions, ...unpostedSimulatedDeposits].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    state.notifications = notifications;
    if (state.user) state.user.balance = Number(wallet.balance);
    state.accountStatus = 'ready';
    void inspectSavedBetAttempt(accountOwner);
    const returnedTxRef = new URLSearchParams(location.search).get('chapa_tx_ref');
    if (returnedTxRef && state.user) {
      let finalPaymentState = false;
      try {
        const payment = await getChapaDepositStatus(returnedTxRef);
        finalPaymentState = ['success', 'failed'].includes(payment.intent?.status);
        if (payment.wallet) {
          state.accountWallet = payment.wallet;
          state.transactions = (await getLedger()).map(mapBackendLedgerEntry);
          state.user.balance = Number(payment.wallet.balance);
        }
        showToast(payment.intent?.status === 'success' ? 'Chapa test deposit verified. Demo wallet updated.' : `Chapa test deposit status: ${payment.intent?.status || 'pending'}. No credit was added.`);
      } catch (error) { showToast(error.message || 'Could not verify the Chapa test deposit yet.'); }
      if (finalPaymentState) {
        const cleanUrl = new URL(location.href);
        cleanUrl.searchParams.delete('chapa_tx_ref');
        history.replaceState(history.state, '', `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`);
      }
    }
  } catch (error) {
    state.accountStatus = 'error';
    state.accountError = error instanceof Error ? error.message : 'The backend account API is unavailable.';
  }
  render();
}

async function loadBackendEvents() {
  state.dataStatus = 'loading';
  state.dataError = '';
  render();
  try {
    replayInfo = await getReplay().catch(() => ({ enabled: false }));
    schedulePositionRefresh();
    const nextEvents = await fetchMarketEvents();
    setEvents(nextEvents);
    syncTicketOddsFromMarkets();
    lastMarketSnapshot = marketSnapshot(nextEvents);
    state.dataStatus = 'ready';
    render();
    await loadBackendAccount();
    return;
  } catch (error) {
    state.dataStatus = 'error';
    state.dataError = error instanceof Error ? error.message : 'The Rovva backend API is unavailable.';
  }
  render();
}

// Slim list events carry no markets and a downsampled history. The match being viewed is upgraded to its full
// detail, merged into the same list so cards, slip and chart always read one consistent set.
const openEventId = () => {
  const match = /^\/event\/([^/]+)/.exec(currentPath());
  if (!match) return null;
  try { return decodeURIComponent(match[1]); } catch { return null; }
};
async function fetchMarketEvents() {
  const detailId = openEventId();
  const [list, detail] = await Promise.all([getEvents(), detailId ? getEvent(detailId).catch(() => null) : null]);
  return detail ? list.map((event) => (event.id === detail.id ? detail : event)) : list;
}
const detailRequests = new Map();
function ensureEventDetail() {
  const id = openEventId();
  if (!id || !eventById(id)?.slim) return;
  const failedAt = detailRequests.get(id);
  if (failedAt === 'pending' || (failedAt && Date.now() - failedAt < 15_000)) return;
  detailRequests.set(id, 'pending');
  getEvent(id)
    .then((detail) => { detailRequests.delete(id); setEvents(events.map((event) => (event.id === id ? detail : event))); render(); })
    .catch(() => { detailRequests.set(id, Date.now()); });
}

function mapBackendSquad(squad) {
  return {
    id: squad.id,
    backendId: squad.id,
    name: squad.name,
    tone: ['blue', 'green', 'purple', 'orange'][Math.abs(squad.id.split('').reduce((sum, char) => sum + char.charCodeAt(0), 0)) % 4],
    visibility: squad.visibility,
    positionSharing: squad.positionSharingMode || 'all',
    description: squad.description || '',
    memberCount: squad.memberCount || 1,
    code: '',
    winRate: 0,
    streak: '',
    joined: squad.viewerRole != null,
    owner: squad.viewerRole === 'owner',
    ownerId: squad.viewerRole === 'owner' ? 'you' : squad.ownerId,
    adminIds: squad.viewerRole === 'owner' ? ['you'] : [],
    profit: { '24h': 0, '7d': 0, '30d': 0, all: 0 },
    members: [],
  };
}

function syncSquadToBackend(group) {
  createSquadWithBackend({ name: group.name, description: group.description, visibility: group.visibility, positionSharingMode: 'all' })
    .then(async (squad) => {
      group.backendId = squad.id;
      try {
        const invite = await createSquadInviteWithBackend(squad.id);
        group.code = invite.code;
      } catch (error) {
        console.error('Could not create a backend invite code', error);
      }
      await loadBackendSquadWorkspace(group);
      persistGroups();
    })
    .catch((error) => console.error('Could not sync squad to the backend', error));
}

async function loadBackendSquads() {
  state.groupsStatus = 'loading';
  state.groupsError = '';
  try {
    const squads = await getSquads();
    const localIds = new Set(state.groups.map((group) => group.id));
    const backendIdSet = new Set(squads.map((squad) => squad.id));
    state.groups = state.groups.filter((group) => !group.backendId || backendIdSet.has(group.backendId));
    squads.forEach((squad) => {
      const existing = state.groups.find((group) => group.backendId === squad.id || (group.name === squad.name && group.owner));
      if (existing) { existing.backendId = squad.id; existing.memberCount = squad.memberCount || existing.memberCount; existing.visibility = squad.visibility; existing.positionSharing = squad.positionSharingMode || existing.positionSharing; return; }
      if (!localIds.has(squad.id)) state.groups.push(mapBackendSquad(squad));
    });
    await Promise.all(state.groups.filter((group) => group.backendId && group.joined).map(loadBackendSquadWorkspace));
    state.groupsStatus = 'ready';
  } catch (error) {
    state.groupsStatus = 'error';
    state.groupsError = error instanceof Error ? error.message : 'The Rovva squads API is unavailable.';
  }
  render();
}

function mapBackendPositions(group, positions) {
  return positions.map((position) => ({
    id: `bet-${position.id}`,
    sourceId: position.id,
    sourceType: 'bet',
    groupId: group.id,
    userId: position.userId,
    user: position.user || 'Rovva player',
    selection: normalizeSelection({ eventId: position.eventId, outcome: position.outcome, home: position.home, away: position.away, odds: position.odds }),
    stake: Number(position.stakeMinor || 0) / 100,
    potentialReturn: Number(position.potentialReturnMinor || 0) / 100,
    currentValue: Number(position.stakeMinor || 0) / 100,
    status: position.status === 'accepted' ? 'open' : position.status,
    createdAt: position.acceptedAt || position.updatedAt || new Date().toISOString(),
  }));
}

// A message that shares a bet shows the position card; everything else is plain text.
function mapBackendChatMessage(group, message) {
  const position = message.betId ? group.backendPositions?.find((item) => item.sourceId === message.betId) : null;
  return { id: message.id, seq: message.seq, groupId: group.id, user: message.name || 'Rovva player', message: message.body, betId: message.betId, kind: position ? 'position' : 'message', pick: position ? { position } : undefined, createdAt: message.createdAt };
}

async function loadBackendSquadWorkspace(group) {
  try {
    const [members, chatPage, positions] = await Promise.all([getSquadMembers(group.backendId), getSquadChatPage(group.backendId, 0, state.locale), getSquadPositions(group.backendId)]);
    group.members = members.map((member) => ({ id: member.userId, name: member.name || 'Rovva player', handle: member.email ? `@${member.email.split('@')[0]}` : '@rovva-user', pnl: 0 }));
    group.memberCount = group.members.length || group.memberCount;
    group.backendPositions = mapBackendPositions(group, positions);
    group.backendChat = chatPage.messages.map((message) => mapBackendChatMessage(group, message));
    group.chatCursor = chatPage.cursor || 0;
    persistGroups();
  } catch (error) {
    console.error('Could not load squad workspace data', error);
  }
}

function memberKey(groupId, memberId) {
  return `${groupId}:${memberId}`;
}

function groupById(id) {
  return state.groups.find((group) => group.id === id);
}

function currentUserId() {
  return state.user?.id || 'you';
}

function canManageGroup(group) {
  return Boolean(group?.owner || group?.ownerId === currentUserId() || group?.adminIds?.includes(currentUserId()));
}

function isGroupOwner(group) {
  return Boolean(group?.owner || group?.ownerId === currentUserId());
}

function isGroupAdmin(group, memberId) {
  return Boolean(memberId && (memberId === (group?.ownerId || 'you') || group?.adminIds?.includes(memberId)));
}

function groupInvitesFor(id) {
  return state.groupInvites.filter((invite) => invite.groupId === id);
}

function campaignsForGroup(id) {
  return state.campaigns.filter((campaign) => campaign.groupId === id).sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
}

function inviteCandidatesFor(group) {
  const existing = new Set((group.members || []).map((member) => member.id));
  const pending = new Set(groupInvitesFor(group.id).filter((invite) => invite.status === 'pending').map((invite) => invite.memberId));
  const candidates = [];
  state.groups.flatMap((item) => item.members || []).forEach((member) => {
    if (!existing.has(member.id) && !pending.has(member.id) && !candidates.some((candidate) => candidate.id === member.id)) candidates.push(member);
  });
  return candidates.slice(0, 12);
}

function groupPostsFor(id) {
  return state.groupPosts.filter((post) => post.groupId === id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function groupChatFor(id) {
  const group = groupById(id);
  if (group?.backendChat) return [...group.backendChat, ...(squadPending.get(id) || [])];
  return state.groupChat.filter((message) => message.groupId === id).sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
}

function groupPulseFor(group) {
  const posts = groupPostsFor(group.id);
  const posted = { home: 0, draw: 0, away: 0 };
  posts.forEach((post) => { if (posted[post.selection.outcome] !== undefined) posted[post.selection.outcome] += 1; });
  const seed = String(group.id).split('').reduce((sum, character) => sum + character.charCodeAt(0), 0);
  const total = Math.max(3, Math.min(Number(group.memberCount) || 3, 99));
  const synthetic = { home: 1 + seed % Math.max(2, Math.floor(total * 0.45)), draw: 1 + (seed * 3) % Math.max(2, Math.floor(total * 0.28)), away: 1 + (seed * 5) % Math.max(2, Math.floor(total * 0.45)) };
  const counts = { home: posted.home + synthetic.home, draw: posted.draw + synthetic.draw, away: posted.away + synthetic.away };
  const eventId = posts[0]?.selection?.eventId || (group.id === 'group-city' ? 'st-george-bunna' : group.id === 'group-bole' ? 'al-ahly-esperance' : 'city-arsenal');
  const event = eventById(eventId) || events[0];
  const totalVotes = Object.values(counts).reduce((sum, value) => sum + value, 0);
  return { event, counts, totalVotes, leader: Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0] };
}

function memberProfileFor(group, member) {
  const seed = String(member.id || member.name).split('').reduce((sum, character) => sum + character.charCodeAt(0), 0);
  const picks = groupPostsFor(group.id).filter((post) => post.user === member.name);
  const wins = 18 + seed % 23;
  const total = wins + 8 + seed % 15;
  return {
    picks,
    total,
    winRate: Math.round((wins / total) * 100),
    roi: `${member.pnl >= 0 ? '+' : '−'}${Math.abs(Math.round((Number(member.pnl || 0) / Math.max(50, seed * 2.4)) * 10) / 10)}%`,
    streak: `${2 + seed % 6}-win streak`,
    specialty: ['Ethiopia Premier League', 'CAF Champions League', 'Premier League'][seed % 3],
  };
}

function generateGroupCode() {
  return `RV-${Date.now().toString(36).toUpperCase()}`;
}

function groupShareLinks(text, url) {
  const message = `${text} ${url}`;
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(message)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`,
  };
}

function formatTimestamp(value) {
  return new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function relativeTimestamp(value) {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000));
  if (seconds < 60) return 'Just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function formatFullTimestamp(value) {
  return value ? new Date(value).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }) : 'Not available';
}

function copyText(value, successMessage, failureMessage) {
  navigator.clipboard.writeText(value).then(() => showToast(successMessage)).catch(() => showToast(failureMessage));
}

async function shareMatchNatively(title, url) {
  if (typeof navigator.share !== 'function' || !window.isSecureContext) return false;
  try {
    await navigator.share({ title: `Rovva · ${title}`, text: `Check out ${title} on Rovva.`, url });
    return true;
  } catch (error) {
    if (error?.name === 'AbortError') return true;
    try {
      await navigator.share({ title: `Rovva · ${title}`, url });
      return true;
    } catch (retryError) {
      return retryError?.name === 'AbortError';
    }
  }
}

// TODO: Replace the generic native-share URL with Rovva's custom match-share flow.
// Create a stable `/share/match/:eventId` route that returns match-specific Open Graph
// and Twitter metadata plus a generated preview image (teams, date, probabilities,
// and Rovva branding), then pass that URL to navigator.share. This is the future
// Polymarket-style link preview experience; keep the current native-share fallback
// until the share route and image generation are backed by real event data.

function betStatusLabel(status) {
  return status === 'cashed_out' ? 'Cashed out' : `${status || 'open'}`.replace(/^./, (letter) => letter.toUpperCase());
}

function eventSettlementState(event) {
  if (event.status === 'final' || event.status === 'settled' || event.status === 'void') {
    return { status: event.status === 'void' ? 'void' : 'final', outcome: event.resultOutcome || null, label: event.resultLabel || (event.status === 'void' ? 'Market voided' : 'Final result'), score: event.finalScore || event.score || 'Final' };
  }
  const bet = [...state.bets].filter((item) => item.eventId === event.id && ['won', 'lost', 'void'].includes(item.status)).sort((a, b) => new Date(b.settledAt) - new Date(a.settledAt))[0];
  if (!bet) return null;
  const outcome = bet.settlementOutcome || (bet.status === 'won' ? bet.outcome : null);
  return { status: bet.status === 'void' ? 'void' : 'final', outcome, label: bet.status === 'void' ? 'Market voided' : outcome ? (outcome === 'home' ? event.home : outcome === 'away' ? event.away : 'Draw') : 'Final result', score: bet.finalScore || event.score || 'Final' };
}

function settlementResultBanner(bet) {
  const settled = isSettledBetStatus(bet.status);
  if (!settled) return '';
  const won = bet.status === 'won';
  const voided = bet.status === 'void';
  return `<div class="bet-settlement-result ${won ? 'won' : voided ? 'void' : 'lost'}"><span aria-hidden="true">${won ? '✓' : voided ? '↺' : '×'}</span><div><small>${voided ? 'Settlement' : 'Outcome'}</small><strong>${voided ? 'Market voided' : escapeHtml(bet.selectionLabel)}</strong><p>${voided ? 'Stake returned according to the demo void rule.' : won ? 'Winning selection · return credited' : 'Selection did not win'}</p></div></div>`;
}

function sportsOutcomeCardTemplate(event, settlement, selection = null) {
  if (!settlement) return '';
  const outcomeLabel = settlement.status === 'void'
    ? 'Market voided'
    : settlement.outcome === 'home'
      ? event.home
      : settlement.outcome === 'away'
        ? event.away
        : settlement.outcome === 'draw'
          ? 'Draw'
          : settlement.label || 'Final result';
  const selectedOutcome = selection?.outcome;
  const resultTone = settlement.status === 'void' ? 'void' : selectedOutcome && settlement.outcome ? (selectedOutcome === settlement.outcome ? 'won' : 'lost') : settlement.outcome === 'away' ? 'lost' : 'won';
  const icon = settlement.status === 'void' ? '↺' : resultTone === 'lost' ? '↓' : '✓';
  return `<section class="sports-outcome-card ${resultTone}" aria-label="Final match outcome"><span class="sports-outcome-icon" aria-hidden="true">${icon}</span><strong>Outcome: ${escapeHtml(outcomeLabel)}</strong><span>${escapeHtml(event.home)} vs ${escapeHtml(event.away)}</span>${settlement.score && settlement.score !== 'Final' ? `<small>${escapeHtml(formatMatchScore(settlement.score))}</small>` : ''}</section>`;
}

function betReturnedAmount(bet) {
  return settlementReturn(bet);
}

function sortBets(list, sort) {
  const withReturn = (bet) => (isSettledBetStatus(bet.status) ? betReturnedAmount(bet) : bet.potentialReturn);
  const sorted = [...list];
  if (sort === 'oldest') sorted.sort((a, b) => new Date(a.acceptedAt) - new Date(b.acceptedAt));
  else if (sort === 'stake') sorted.sort((a, b) => Number(b.stake) - Number(a.stake));
  else if (sort === 'return') sorted.sort((a, b) => withReturn(b) - withReturn(a));
  else sorted.sort((a, b) => new Date(b.acceptedAt) - new Date(a.acceptedAt));
  return sorted;
}

function betTimelineTemplate(bet) {
  const match = eventById(bet.eventId);
  const settled = isSettledBetStatus(bet.status);
  const steps = [{ state: 'done', icon: '✓', label: 'Accepted', time: formatFullTimestamp(bet.acceptedAt) }];
  const started = bet.status === 'live' || Boolean(bet.startedAt);
  if (started) {
    steps.push({ state: 'done', icon: '●', label: 'Match started', time: bet.startedAt ? formatFullTimestamp(bet.startedAt) : 'Recorded as live' });
  }
  if (settled) {
    steps.push({ state: 'done', icon: '✓', label: `Settled — ${betStatusLabel(bet.status)}`, time: formatFullTimestamp(bet.settledAt) });
  } else if (started) {
    steps.push({ state: 'pending', icon: '○', label: 'Settlement pending', time: null });
  } else {
    steps.push({ state: 'pending', icon: '○', label: 'Match starts', time: match?.startsAt || 'Schedule pending' });
  }
  return `<div class="bet-timeline">${steps.map((step) => `<div class="bet-timeline-step ${step.state}"><i>${step.icon}</i><span><strong>${escapeHtml(step.label)}</strong>${step.time ? `<small>${escapeHtml(step.time)}</small>` : ''}</span></div>`).join('')}</div>`;
}

let sellingPosition = false;
let refreshingPositions = false;
let positionRevision = 0;
let lastMarketSnapshot = '';

function marketSnapshot(eventsSnapshot) {
  return JSON.stringify(eventsSnapshot.map((event) => ({
    id: event.id,
    status: event.status,
    score: event.score,
    odds: event.odds,
    replayTime: event.replayTime,
    replayMinute: event.replayMinute,
    historyLength: event.probabilityHistory?.length || 0,
    latestPoint: event.probabilityHistory?.at(-1) || null,
  })));
}

function syncTicketOddsFromMarkets() {
  let changed = false;
  state.selected = state.selected.map((selection) => {
    const currentOdds = Number(eventById(selection.eventId)?.odds?.[selection.outcome]);
    if (!Number.isFinite(currentOdds) || currentOdds <= 1 || currentOdds === Number(selection.odds)) return selection;
    changed = true;
    return { ...selection, previousOdds: selection.odds, odds: String(currentOdds), priceUpdated: true };
  });
  if (changed) persistTicket();
  return changed;
}

function ticketPriceUpdateNotice() {
  const changedSelections = state.selected.filter((selection) => selection.priceUpdated);
  if (!changedSelections.length) return '';
  const updates = changedSelections.map((selection) => `${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}: ${Number(selection.previousOdds).toFixed(2)}x → ${Number(selection.odds).toFixed(2)}x`).join(' · ');
  return `<div class="bet-slip-price-update" role="status"><strong>Odds updated</strong><span>${updates}. Potential return uses current odds.</span></div>`;
}

async function requestBetQuote(selection) {
  const reviewed = { ...selection };
  const reviewedStake = state.stake;
  const reviewedUser = state.user;
  const match = eventById(selection.eventId);
  const displayedSelection = selectionLabelFor(selection) || (selection.outcome === 'home' ? selection.home || match?.home
    : selection.outcome === 'away' ? selection.away || match?.away : t('Draw'));
  const quote = await createQuote({ eventId: selection.eventId, outcome: selection.outcome, marketId: selection.marketId, selectionId: selection.selectionId,
    clientAttemptId: state.betIdempotencyKey || null, displayedSelection, displayedOdds: selection.odds });
  if (state.user !== reviewedUser || state.stake !== reviewedStake
    || state.selected.at(-1) !== selection || Number(selection.odds) !== Number(reviewed.odds)) {
    throw new Error('Your slip changed while checking the price. Review it and confirm again.');
  }
  try {
    assertReviewedQuote(quote, reviewed);
  } catch (error) {
    if (error.code === 'PRICE_REVIEW_REQUIRED') {
      selection.previousOdds = reviewed.odds;
      selection.odds = error.offeredOdds;
      selection.priceUpdated = true;
      persistTicket();
    }
    throw error;
  }
  delete selection.priceUpdated;
  delete selection.previousOdds;
  return quote;
}

function betSubmissionErrorMessage(error) {
  const message = error instanceof Error ? error.message : '';
  if (/suspended|unavailable/i.test(message)) return 'Price updating. Your pick is saved; try again shortly.';
  if (/finished|closed/i.test(message)) return 'Market closed. Your bet was not placed.';
  return message || 'Bet could not be placed.';
}

async function recoverStaleBetPrice(error) {
  const message = error instanceof Error ? error.message : '';
  if (!/odds changed|quote expired/i.test(message)) return false;
  try {
    const nextEvents = await fetchMarketEvents();
    setEvents(nextEvents);
    syncTicketOddsFromMarkets();
    lastMarketSnapshot = marketSnapshot(nextEvents);
  } catch {}
  showToast('Price changed. Review your slip and try again.');
  return true;
}

function positionActionsTemplate(bet) {
  return `<div class="bets-row-actions"><button class="position-sell" type="button" data-sell-position="${escapeHtml(bet.id)}" ${sellingPosition || !['open', 'live'].includes(bet.status) ? 'disabled' : ''} title="Sell using the demo cash-out rule">Sell</button><button class="position-share" type="button" data-open-share-composer="${escapeHtml(bet.eventId)}" data-share-bet-id="${escapeHtml(bet.id)}" aria-label="Share position"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg></button></div>`;
}

async function refreshPositions() {
  const user = state.user;
  if (refreshingPositions || replayBusy || sellingPosition || document.hidden) return;
  refreshingPositions = true;
  const revision = positionRevision;
  try {
    let marketChanged = false;
    try {
      const nextEvents = await fetchMarketEvents();
      const signature = marketSnapshot(nextEvents);
      setEvents(nextEvents);
      syncTicketOddsFromMarkets();
      marketChanged = signature !== lastMarketSnapshot;
      lastMarketSnapshot = signature;
    } catch {
      // Market polling can fail independently of account refresh.
    }

    const replayAccountRefreshDue = !replayInfo?.enabled || Date.now() - lastReplayAccountRefreshAt >= 10_000;
    const shouldRefreshAccount = Boolean(user && (currentPath() === '/my-bets' || replayInfo?.enabled) && replayAccountRefreshDue);
    let accountChanged = false;
    if (shouldRefreshAccount) {
      if (replayInfo?.enabled) lastReplayAccountRefreshAt = Date.now();
      const [betsResult, walletResult, ledgerResult] = await Promise.allSettled([getBets(), getWallet(), getLedger()]);
      if (sellingPosition || revision !== positionRevision || state.user !== user) return;
      if (betsResult.status === 'fulfilled' && walletResult.status === 'fulfilled' && ledgerResult.status === 'fulfilled') {
        if (!state.betSubmitting) recoverAcceptedAttempt(user.id, betsResult.value);
        state.bets = betsResult.value.map(mapBackendBet);
        state.accountWallet = walletResult.value;
        state.transactions = ledgerResult.value.map(mapBackendLedgerEntry);
        if (state.user) state.user.balance = Number(walletResult.value.balance);
        accountChanged = true;
      }
    }

    if (sellingPosition || revision !== positionRevision || state.user !== user) return;
    if (marketChanged || accountChanged) {
      const focused = document.activeElement;
      const canRestoreFocus = focused && app.contains(focused);
      const focusId = canRestoreFocus && focused.id ? focused.id : null;
      const focusDataAttribute = canRestoreFocus && !focusId ? focused.getAttributeNames().find((name) => name.startsWith('data-')) : null;
      const focusSelector = focusId ? `#${CSS.escape(focusId)}` : focusDataAttribute ? `[${focusDataAttribute}="${CSS.escape(focused.getAttribute(focusDataAttribute))}"]` : null;
      const focusValue = canRestoreFocus && 'value' in focused ? focused.value : null;
      let selectionStart = null;
      let selectionEnd = null;
      unchangedPolls = marketChanged ? 0 : unchangedPolls + 1;
      try { selectionStart = focused.selectionStart; selectionEnd = focused.selectionEnd; } catch {}
      // The payment overlay is independent of live market/position updates.
      // Rebuilding the page while it is open repeatedly detaches its controls,
      // restarts its entrance animation and can interrupt typing/submission.
      // Keep the latest data in state and render it when the modal closes.
      if (!state.shareComposer && !state.paymentModalOpen) {
        render();
        if (focusSelector) {
          const replacement = app.querySelector(focusSelector);
          if (replacement) {
            if (focusValue !== null && 'value' in replacement) replacement.value = focusValue;
            replacement.focus({ preventScroll: true });
            if (selectionStart !== null && selectionEnd !== null) {
              try { replacement.setSelectionRange(selectionStart, selectionEnd); } catch {}
            }
          }
        }
      }
    }
  } catch {
    // Keep the last confirmed account state; flag stale pricing rather than inventing values.
    const note = document.querySelector('[data-position-refresh-note]');
    if (note) note.textContent = 'Refresh unavailable · displayed prices may be outdated.';
  } finally {
    refreshingPositions = false;
  }
}

function schedulePositionRefresh() {
  window.clearTimeout(positionRefreshTimer);
  const connection = navigator.connection || {};
  const delay = pollDelayMs({
    hidden: document.hidden,
    online: state.online,
    replay: Boolean(replayInfo?.enabled),
    saveData: Boolean(connection.saveData),
    effectiveType: connection.effectiveType || '',
    unchangedPolls,
    quiet: !openEventId() && !events.some((event) => event.status === 'live'),
  });
  if (delay === null) return; // hidden or offline: resumes from the visibility/online handlers
  positionRefreshTimer = window.setTimeout(async () => {
    await refreshPositions();
    schedulePositionRefresh();
  }, delay);
}

function betTicketCardTemplate(bet) {
  const match = eventById(bet.eventId);
  const valuation = positionValuation(bet, match);
  const expanded = state.expandedBetId === bet.id;
  const settled = isSettledBetStatus(bet.status);
  const returned = betReturnedAmount(bet);
  const returnValue = settled ? returned : bet.potentialReturn;
  const walletRecords = state.transactions.filter((transaction) => transaction.betId === bet.id);
  return `<article class="bet-ticket-card ${escapeHtml(bet.status)} ${expanded ? 'expanded' : ''}">
    <div class="bet-ticket-head">
      <span class="bet-ticket-status ${escapeHtml(bet.status)}">${bet.status === 'live' ? '<i class="bet-live-dot" aria-hidden="true"></i>' : ''}${escapeHtml(betStatusLabel(bet.status).toUpperCase())}</span>
      <span class="bet-ticket-id">Bet ${escapeHtml(bet.id)}</span>
    </div>
    ${settlementResultBanner(bet)}
    <a class="bet-ticket-match" href="/event/${escapeHtml(bet.eventId)}" data-link>
      <strong>${escapeHtml(bet.home)} <em>vs</em> ${escapeHtml(bet.away)}</strong>
      <small>${escapeHtml(match?.league || 'Football')}</small>
    </a>
    <button type="button" class="bet-ticket-summary" data-toggle-bet-details="${escapeHtml(bet.id)}" aria-expanded="${expanded}">
      <div class="bet-ticket-row"><div><small>Selection</small><strong>${escapeHtml(bet.selectionLabel)}</strong></div><div><small>Accepted odds</small><strong>${Number(bet.odds).toFixed(2)}x</strong></div></div>
      <div class="bet-ticket-row"><div><small>Stake</small><strong>${currency(bet.stake)}</strong></div><div><small>${settled ? 'Returned' : 'Potential return'}</small><strong class="${returned > 0 ? 'positive' : ''}">${currency(returnValue)}</strong></div></div>
      <div class="bet-ticket-foot"><small>Accepted ${escapeHtml(formatTimestamp(bet.acceptedAt))}</small><span class="bet-ticket-toggle">${expanded ? 'Hide full record' : 'View full record'} <i>${expanded ? '−' : '+'}</i></span></div>
    </button>
    ${['open', 'live', 'under_review'].includes(bet.status) ? `<div class="bet-ticket-row"><div><small>Now · implied price</small><strong>${valuation.now === null ? '—' : `${Math.round(valuation.now * 100)}¢`}</strong></div><div><small>Estimated current value</small><strong class="${valuation.profit > 0 ? 'positive' : valuation.profit < 0 ? 'negative' : ''}">${valuation.current === null ? '—' : currency(valuation.current)}</strong></div></div>${positionActionsTemplate(bet)}` : ''}
    ${expanded ? `<div class="bet-ticket-expanded">
      ${betTimelineTemplate(bet)}
      <dl class="bet-ticket-fields">
        <div><dt>Bet ID</dt><dd>${escapeHtml(bet.id)}</dd></div>
        <div><dt>Event ID</dt><dd>${escapeHtml(bet.eventId)}</dd></div>
        <div><dt>Sport</dt><dd>Football</dd></div>
        <div><dt>Competition</dt><dd>${escapeHtml(match?.league || 'Not available')}</dd></div>
        <div><dt>Country</dt><dd>${escapeHtml(match?.country || 'Not available')}</dd></div>
        <div><dt>Market type</dt><dd>${escapeHtml(bet.marketLabel || bet.marketType || 'Match result')}</dd></div>
        <div><dt>Selection</dt><dd>${escapeHtml(bet.selectionLabel)}</dd></div>
        <div><dt>Odds format</dt><dd>Decimal</dd></div>
        <div><dt>Accepted odds</dt><dd>${Number(bet.odds).toFixed(2)}x</dd></div>
        <div><dt>Stake</dt><dd>${currency(bet.stake)}</dd></div>
        <div><dt>Maximum potential return</dt><dd>${currency(bet.potentialReturn)}</dd></div>
        <div><dt>Actual returned amount</dt><dd>${settled ? currency(returned) : 'Not settled yet'}</dd></div>
        <div><dt>Balance after acceptance</dt><dd>${Number.isFinite(bet.balanceAfter) ? currency(bet.balanceAfter) : 'Not recorded'}</dd></div>
        <div><dt>Event schedule</dt><dd>${escapeHtml(match?.startsAt || 'Not available')}</dd></div>
        <div><dt>Accepted</dt><dd>${escapeHtml(formatFullTimestamp(bet.acceptedAt))}</dd></div>
        <div><dt>Time moved live</dt><dd>${escapeHtml(formatFullTimestamp(bet.startedAt))}</dd></div>
        <div><dt>Settlement timestamp</dt><dd>${escapeHtml(formatFullTimestamp(bet.settledAt))}</dd></div>
        <div><dt>Settlement status and reason</dt><dd>${settled ? `${escapeHtml(betStatusLabel(bet.status))} · ${escapeHtml(bet.settlementReason || 'Demo settlement')}` : 'Not settled yet'}</dd></div>
        <div><dt>Wallet transaction IDs</dt><dd>${walletRecords.length ? walletRecords.map((record) => escapeHtml(record.id)).join(', ') : 'None recorded'}</dd></div>
      </dl>
      <p class="bet-ticket-notice">Odds were fixed when this demo bet was accepted.</p>
      <p class="bet-ticket-disclaimer">Local synthetic record · Not a regulatory or bank receipt.</p>
      <div class="bet-ticket-actions">
        <a href="/event/${escapeHtml(bet.eventId)}" data-link>Open match</a>
        ${walletRecords[0] ? `<button type="button" data-transaction-detail="${escapeHtml(walletRecords[0].id)}">View wallet transaction</button>` : ''}
        <button type="button" data-copy-bet-id="${escapeHtml(bet.id)}">Copy Bet ID</button>
        ${state.groups.some((group) => group.joined) ? `<button type="button" data-open-share-composer="${escapeHtml(bet.eventId)}" data-share-bet-id="${escapeHtml(bet.id)}">Share with a group</button>` : ''}
      </div>
    </div>` : ''}
  </article>`;
}

function betAuditTemplate(bet) {
  const match = eventById(bet.eventId);
  const walletRecords = state.transactions.filter((transaction) => transaction.betId === bet.id);
  const returned = betReturnedAmount(bet);
  const statusLabel = betStatusLabel(bet.status);
  return `<section class="bet-audit-panel" aria-label="Full record for ${escapeHtml(bet.id)}">
    <header><div><span>FULL BET RECORD</span><h3>${escapeHtml(bet.home)} vs ${escapeHtml(bet.away)}</h3><p>${escapeHtml(match?.league || 'Football')} · ${escapeHtml(match?.country || 'Competition unavailable')}</p></div><span class="bet-audit-status ${escapeHtml(bet.status)}">${escapeHtml(statusLabel)}</span></header>
    <div class="bet-audit-grid">
      <dl><div><dt>Bet ID</dt><dd>${escapeHtml(bet.id)}</dd></div><div><dt>Market</dt><dd>${escapeHtml(bet.marketLabel || bet.marketType || 'Match result')}</dd></div><div><dt>Selection</dt><dd>${escapeHtml(bet.selectionLabel)}</dd></div><div><dt>Accepted odds</dt><dd>${Number(bet.odds).toFixed(2)}x · Decimal</dd></div></dl>
      <dl><div><dt>Stake</dt><dd>${currency(bet.stake)}</dd></div><div><dt>Potential return</dt><dd>${currency(bet.potentialReturn)}</dd></div><div><dt>Returned</dt><dd>${currency(returned)}</dd></div><div><dt>Balance after acceptance</dt><dd>${Number.isFinite(bet.balanceAfter) ? currency(bet.balanceAfter) : 'Not recorded'}</dd></div></dl>
      <dl><div><dt>Event timing</dt><dd>${escapeHtml(match?.startsAt || 'Not available')}</dd></div><div><dt>Accepted</dt><dd>${escapeHtml(formatFullTimestamp(bet.acceptedAt))}</dd></div><div><dt>Moved live</dt><dd>${escapeHtml(formatFullTimestamp(bet.startedAt))}</dd></div><div><dt>Settled</dt><dd>${escapeHtml(formatFullTimestamp(bet.settledAt))}</dd></div></dl>
    </div>
    <section class="bet-audit-ledger"><h4>Wallet trail</h4>${walletRecords.length ? walletRecords.map((record) => `<div><span><strong>${escapeHtml(record.label)}</strong><small>${escapeHtml(formatFullTimestamp(record.createdAt))}</small></span><b class="${Number(record.amount) >= 0 ? 'positive' : 'negative'}">${Number(record.amount) >= 0 ? '+' : '−'}${currency(Math.abs(Number(record.amount)))}</b><code>${escapeHtml(record.id)}</code></div>`).join('') : '<p>No linked wallet record was found.</p>'}</section>
    <footer><span>Odds were fixed when this demo bet was accepted.</span><span>Local synthetic record · Not a regulatory or bank receipt.</span><a href="/event/${escapeHtml(bet.eventId)}" data-link>Open match →</a></footer>
  </section>`;
}

function ledgerTransactions() {
  let runningBalance = 0;
  return [...state.transactions]
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map((transaction) => {
      const openingBalance = runningBalance;
      runningBalance = Math.round((runningBalance + Number(transaction.amount || 0)) * 100) / 100;
      return { ...transaction, openingBalance, closingBalance: runningBalance };
    })
    .reverse();
}

function transactionPresentation(transaction) {
  const presentations = {
    deposit: { group: 'deposits', title: `Deposit via ${transaction.method || 'payment method'}`, icon: '↓', tone: 'positive' },
    withdrawal: { group: 'withdrawals', title: `Withdrawal to ${transaction.method || 'payment method'}`, icon: '↑', tone: 'negative' },
    bet_stake: { group: 'bets', title: transaction.label || 'Bet stake', icon: '−', tone: 'negative' },
    winnings: { group: 'winnings', title: transaction.label || 'Bet winnings', icon: '+', tone: 'positive' },
    refund: { group: 'refunds', title: transaction.label || 'Bet refund', icon: '↩', tone: 'positive' },
    adjustment_credit: { group: 'adjustments', title: transaction.label || 'Wallet credit', icon: '+', tone: 'positive' },
    adjustment_debit: { group: 'adjustments', title: transaction.label || 'Wallet debit', icon: '−', tone: 'negative' },
  };
  return presentations[transaction.type] || presentations.adjustment_credit;
}

function walletMetrics() {
  const transactions = ledgerTransactions();
  const total = (types, statuses = ['completed']) => transactions
    .filter((transaction) => types.includes(transaction.type) && statuses.includes(transaction.status || 'completed'))
    .reduce((sum, transaction) => sum + Number(transaction.amount || 0), 0);
  return {
    netDeposits: total(['deposit', 'withdrawal']),
    bettingProfit: total(['bet_stake', 'winnings', 'refund']),
    pendingWithdrawals: Math.abs(total(['withdrawal'], ['pending', 'processing'])),
  };
}

function downloadTextFile(filename, contents) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function applyAuthSession(session) {
  if (!session?.user) {
    // A local skip-login session is intentionally not a Supabase session. Keep
    // it active across refreshes in development; production still requires a
    // real authenticated session and anonymous visitors remain private.
    let keepDevelopmentSession = false;
    try {
      keepDevelopmentSession = import.meta.env.DEV && state.user?.id?.startsWith('dev:') && sessionStorage.getItem('rovva-dev-user') === state.user.id;
    } catch {}
    if (keepDevelopmentSession) {
      setDevelopmentUserId(state.user.id);
      loadBackendAccount();
      render();
      return;
    }
    setDevelopmentUserId(null);
    state.user = null;
    state.accountWallet = null;
    state.bets = [];
    state.transactions = [];
    state.accountStatus = 'ready';
    state.accountError = '';
    persistSession();
    render();
    return;
  }
  setDevelopmentUserId(null);
  const metadata = session.user.user_metadata || {};
  state.user = {
    id: session.user.id,
    name: metadata.full_name || metadata.name || session.user.email?.split('@')[0] || 'Rovva player',
    provider: session.user.app_metadata?.provider || 'OAuth',
    identity: session.user.email || session.user.phone || '',
    balance: Number(state.accountWallet?.balance ?? 0),
    avatarGradient: userAvatarGradientClass(),
  };
  state.authModalOpen = false;
  state.authStep = 'providers';
  state.authError = '';
  state.authNotice = '';
  persistSession();
  render();
  loadBackendAccount();
  loadBackendSquads();
  processPendingSquadInvite();
}

async function beginProviderAuth(provider) {
  state.authError = '';
  if (!supabaseConfigured) {
    state.authError = 'Authentication is not configured yet. Add the Supabase project keys to the local environment.';
    render();
    return;
  }
  try {
    await signInWithProvider(provider);
  } catch (error) {
    state.authError = error instanceof Error ? error.message : 'Could not start sign-in.';
    render();
  }
}

function skipAuthForDevelopment() {
  if (!import.meta.env.DEV) return;
  const userId = getOrCreateDevelopmentUserId();
  if (!userId) {
    showToast('Could not create a local development account in this browser.');
    return;
  }
  setDevelopmentUserId(userId);
  state.user = {
    id: userId,
    name: 'Demo Player',
    provider: 'Development account · fake ETB',
    identity: 'local-development',
    balance: Number(state.accountWallet?.balance ?? 1000),
    avatarGradient: randomAvatarGradientClass(),
  };
  state.authModalOpen = false;
  state.authStep = 'providers';
  state.authError = '';
  persistSession();
  render();
  loadBackendAccount();
  loadBackendSquads();
  showToast('Development account active. No real authentication was performed.');
  processPendingSquadInvite();
}

// Squad invite links and QR codes: /social/group/<id>?code=<CODE>. The code is remembered (it must survive a sign-up redirect),
// the person is asked to sign up or log in if they are not, and then they are added to the squad automatically.
const PENDING_INVITE_KEY = 'rovva.pendingSquadInvite';
let joiningInvite = false;

function capturePendingSquadInvite() {
  try {
    const url = new URL(window.location.href);
    if (!url.pathname.startsWith('/social/group/')) return;
    const code = (url.searchParams.get('code') || '').trim().toUpperCase().slice(0, 20);
    if (!code) return;
    const id = decodeURIComponent(url.pathname.split('/').filter(Boolean)[2] || '');
    localStorage.setItem(PENDING_INVITE_KEY, JSON.stringify({ code, id, at: Date.now() }));
    url.searchParams.delete('code');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  } catch { /* storage or history blocked: the link then just opens the squad page */ }
}

async function processPendingSquadInvite() {
  if (joiningInvite) return;
  let pending = null;
  try { pending = JSON.parse(localStorage.getItem(PENDING_INVITE_KEY) || 'null'); } catch { /* ignore */ }
  const clear = () => { try { localStorage.removeItem(PENDING_INVITE_KEY); } catch { /* ignore */ } };
  if (!pending?.code || Date.now() - Number(pending.at) > 7 * 86_400_000) { if (pending) clear(); return; }
  const known = state.groups.find((group) => group.code?.toUpperCase() === pending.code || group.id === pending.id);
  if (!state.user) {
    if (!state.authModalOpen) {
      state.authNotice = `Sign up or log in to join ${known?.name || 'this squad'}. You will be added as soon as you are in.`;
      state.authIntent = 'signup';
      state.authStep = 'providers';
      state.authError = '';
      state.authModalOpen = true;
      render();
    }
    return;
  }
  joiningInvite = true;
  clear();
  try {
    let group = state.groups.find((item) => item.code?.toUpperCase() === pending.code);
    if (group) {
      if (!group.joined) { group.joined = true; group.memberCount += 1; persistGroups(); }
    } else {
      const squad = await joinSquadWithBackend(pending.code);
      group = state.groups.find((item) => item.backendId === squad.id);
      if (!group) { group = mapBackendSquad(squad); state.groups.push(group); }
      group.joined = true;
      persistGroups();
    }
    navigate(`/social/group/${group.id}`);
    showToast(`You joined ${group.name}.`);
  } catch {
    showToast('That invite link is no longer valid.');
  } finally { joiningInvite = false; }
}

async function bootstrapAuth() {
  try {
    applyAuthSession(await getAuthSession());
    processPendingSquadInvite();
    await subscribeToAuthChanges((session) => applyAuthSession(session));
  } catch (error) {
    console.error('Auth bootstrap failed', error);
  }
}

function demoOpenBetsValue() {
  return state.bets
    .filter((bet) => ['pending', 'open', 'live'].includes(bet.status))
    .reduce((total, bet) => total + Number(bet.stake || 0), 0);
}

function profileAnalytics() {
  const active = state.bets.filter((bet) => ['pending', 'open', 'live', 'under_review'].includes(bet.status));
  const settled = state.bets.filter((bet) => isSettledBetStatus(bet.status));
  const totalStake = state.bets.reduce((sum, bet) => sum + Number(bet.stake || 0), 0);
  const returned = settled.reduce((sum, bet) => sum + Number(betReturnedAmount(bet) || 0), 0);
  const net = returned - settled.reduce((sum, bet) => sum + Number(bet.stake || 0), 0);
  const wins = settled.filter((bet) => bet.status === 'won').length;
  const averageOdds = state.bets.length ? state.bets.reduce((sum, bet) => sum + Number(bet.odds || 0), 0) / state.bets.length : 0;
  return { active, settled, totalStake, returned, net, wins, averageOdds, winRate: settled.length ? Math.round((wins / settled.length) * 100) : 0 };
}

function profileSeries(metric, range, analytics) {
  const count = range === '7d' ? 7 : range === '30d' ? 10 : 14;
  const ending = metric === 'balance' ? Number(state.user.balance || 0) : metric === 'profit' ? analytics.net : analytics.totalStake;
  const volatility = metric === 'balance' ? 74 : metric === 'profit' ? 46 : 38;
  return Array.from({ length: count }, (_, index) => {
    const distance = count - 1 - index;
    const wave = Math.sin(index * 1.65) * volatility + ((index % 3) - 1) * volatility * .45;
    return Math.max(0, ending - distance * (metric === 'stake' ? 21 : 16) + wave);
  }).map((value, index, array) => index === array.length - 1 ? ending : value);
}

function profileChartTemplate(analytics) {
  const metric = state.profileMetric;
  const series = profileSeries(metric, state.profileRange, analytics);
  const label = metric === 'balance' ? 'Balance' : metric === 'profit' ? 'Net profit / loss' : 'Stake volume';
  const current = series.at(-1) || 0;
  const days = state.profileRange === '7d' ? 7 : state.profileRange === '30d' ? 30 : 90;
  const end = Math.floor(Date.now() / 86400000) * 86400;
  const history = series.map((value, index) => ({ time: end - (series.length - 1 - index) * Math.round(days / (series.length - 1)) * 86400, value }));
  return `<section class="profile-performance panel-card"><header><div><span>DEMO PERFORMANCE</span><h2>${label}</h2><strong class="${metric === 'profit' ? (current < 0 ? 'negative' : current > 0 ? 'positive' : '') : ''}">${metric === 'profit' && current > 0 ? '+' : ''}${currency(current)}</strong></div><nav class="profile-range-toggle">${[['7d', '7D'], ['30d', '30D'], ['all', 'All']].map(([id, labelText]) => `<button type="button" class="${state.profileRange === id ? 'active' : ''}" data-profile-range="${id}">${labelText}</button>`).join('')}</nav></header><div class="profile-chart event-chart" data-profile-chart data-profile-history="${escapeHtml(JSON.stringify(history))}" data-profile-label="${escapeHtml(label)}"></div><nav class="profile-metric-toggle">${[['balance', 'Balance'], ['profit', 'Profit / loss'], ['stake', 'Stake volume']].map(([id, labelText]) => `<button type="button" class="${metric === id ? 'active' : ''}" data-profile-metric="${id}">${labelText}</button>`).join('')}</nav><p>● Synthetic account activity for interface testing only.</p></section>`;
}

function headerTemplate() {
  const accountActions = state.user
    ? `<a class="account-summary portfolio-summary" href="/my-bets" data-link><small>Portfolio</small><strong>${currency(Number(state.user.balance) + demoOpenBetsValue())}</strong></a>
       <a class="account-summary balance" href="/my-bets?tab=wallet" data-link><small>Cash</small><strong>${currency(state.user.balance)}</strong></a>
       <button class="deposit-button" type="button" data-demo-deposit>Deposit</button>
       <button class="notification-button" type="button" data-notifications-toggle aria-expanded="${state.notificationsOpen}" aria-label="Notifications"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg></button>
       ${state.notificationsOpen ? notificationsMenuTemplate() : ''}
       <button class="account-button ${userAvatarGradientClass()}" type="button" data-account-toggle aria-expanded="${state.accountMenuOpen}" aria-label="Open account menu"><span>${escapeHtml(state.user.name.charAt(0))}</span></button>
       ${state.accountMenuOpen ? accountMenuTemplate() : ''}`
    : `<a class="login-button" href="/login" data-auth-open="login">${t('Log in')}</a>
       <a class="signup-button" href="/signup" data-auth-open="signup">${t('Sign up')}</a>`;
  return `
    <header class="site-header" data-header>
      <div class="header-primary shell-width">
        <a class="brand" href="/" data-link aria-label="Rovva home"><span>Rovva</span></a>
        <form class="search" data-search-form role="search">
          <span aria-hidden="true">⌕</span>
          <input name="q" data-search-input aria-label="${t('Search matches, teams, leagues')}" placeholder="${t('Search matches, teams, leagues')}" autocomplete="off" />
          <kbd>/</kbd>
          <div class="search-dropdown">${searchQuickSportsTemplate()}</div>
        </form>
        <div class="header-actions">
          <label class="language-select" aria-label="${t('Language')}">
            <span aria-hidden="true">🇪🇹</span>
            <select data-language>
              <option value="en" ${state.locale === 'en' ? 'selected' : ''}>English</option>
              <option value="am" ${state.locale === 'am' ? 'selected' : ''}>አማርኛ</option>
            </select>
          </label>
          ${accountActions}
          ${!state.user ? `<button class="menu-button ${state.menuOpen ? 'is-open' : ''}" type="button" data-menu-toggle aria-expanded="${state.menuOpen}" aria-label="${t('Open menu')}"><i></i><i></i><i></i></button>${state.menuOpen ? settingsMenuTemplate() : ''}` : ''}
        </div>
      </div>
      <div class="header-secondary shell-width">
        <nav class="category-nav" aria-label="Primary">
          ${navItems.filter(([path]) => path !== '/social' || state.user).map(([path, label]) => `<a href="${path}" data-link ${activePath(path) ? 'class="active" aria-current="page"' : ''}>${t(label)}</a>`).join('')}
        </nav>
        <div class="demo-status"><span></span>${replayInfo?.enabled ? 'HISTORICAL REPLAY · FAKE MONEY' : hasExternalSportsData() ? 'SPORTS ODDS · THE ODDS API' : 'DEMO MODE · SAMPLE DATA'}<a href="/demo/states" data-link>Demo controls</a></div>
      </div>
    </header>`;
}

function themeOptionsTemplate() {
  return [['dark', 'Dark', '◐', 'Classic dark sportsbook interface'], ['light', 'Light', '☀', 'Bright, high-contrast interface']]
    .map(([value, label, icon, detail]) => `<button class="format-option ${state.theme === value ? 'selected' : ''}" type="button" data-set-theme="${value}"><span class="format-icon">${icon}</span><span><b>${t(label)}</b><small>${detail}</small></span>${state.theme === value ? '<strong>✓</strong>' : ''}</button>`).join('');
}

function notificationsMenuTemplate() {
  const unread = state.notifications.filter(item => !item.readAt);
  return `<div class="notifications-menu" role="dialog" aria-label="Notifications">
    <header><strong>Notifications</strong>${unread.length ? `<small>${unread.length} unread</small>` : ''}</header>
    ${state.notifications.length ? `<div class="notifications-list">${state.notifications.map(item => `<a href="${item.requestId ? `/help/requests/${encodeURIComponent(item.requestId)}` : '/help'}" data-link data-notification-read="${escapeHtml(item.id)}" class="notification-row ${item.readAt ? '' : 'is-unread'}"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.body)}</small><em>${escapeHtml(formatFullTimestamp(item.createdAt))}</em></a>`).join('')}</div>` : `<div class="notifications-empty"><h3>No notifications yet</h3><p>Support replies and account activity show up here.</p></div>`}
  </div>`;
}

function accountMenuTemplate() {
  if (state.settingsPanel === 'odds') {
    return `<div class="account-menu account-odds-menu" role="dialog" aria-label="${t('Odds format')}">
      <div class="account-menu-head"><button type="button" data-account-menu-back aria-label="${t('Previous')}">‹</button><strong>${t('Odds format')}</strong></div>
      <button class="format-option selected" type="button" data-decimal-format><span class="format-icon">1.50</span><span><b>${t('Decimal')}</b><small>Standard sportsbook odds</small></span><strong>✓</strong></button>
      <p>Rovva currently uses decimal prices for its fixed-odds simulation.</p>
    </div>`;
  }
  if (state.settingsPanel === 'theme') {
    return `<div class="account-menu account-odds-menu" role="dialog" aria-label="${t('Theme')}">
      <div class="account-menu-head"><button type="button" data-account-menu-back aria-label="${t('Previous')}">‹</button><strong>${t('Theme')}</strong></div>
      ${themeOptionsTemplate()}
    </div>`;
  }
  return `<div class="account-menu" role="menu">
    <a class="account-menu-user" href="/profile" data-link role="menuitem"><span class="${userAvatarGradientClass()}">${escapeHtml(state.user.name.charAt(0))}</span><div><strong>${escapeHtml(state.user.name)}</strong><small>${state.user.id?.startsWith('dev:') ? 'Development account · fake ETB' : currency(state.user.balance)}</small></div><i>›</i></a>
    <a href="/my-bets" data-link role="menuitem"><span>◎</span><b>Portfolio</b></a>
    <div class="settings-divider"></div>
    <button type="button" data-settings-odds role="menuitem"><span>☷</span><b>Odds format</b><em>Decimal ›</em></button>
    <button type="button" data-settings-theme role="menuitem"><span>◐</span><b>Theme</b><em>${state.theme === 'light' ? t('Light') : t('Dark')} ›</em></button>
    <div class="settings-divider"></div>
    <a class="account-menu-text" href="/help" data-link role="menuitem"><b>FAQ / Help</b></a>
    <a class="account-menu-text" href="/responsible-play" data-link role="menuitem"><b>Responsible play</b></a>
    <a class="account-menu-text" href="/terms" data-link role="menuitem"><b>Terms &amp; conditions</b></a>
    <a class="account-menu-text" href="/privacy" data-link role="menuitem"><b>Privacy</b></a>
    <button class="account-menu-logout" type="button" data-demo-logout role="menuitem"><b>Log out</b></button>
  </div>`;
}

function paymentModalTemplate() {
  if (!state.paymentModalOpen) return '';
  if (paymentSimulationEnabled) return simulationModal(state.paymentMode);
  const withdrawing = state.paymentMode === 'withdrawal';
  const amount = Number(state.paymentAmount);
  const quickAmounts = [50, 100, 250, 500];
  return `<div class="payment-modal-overlay" data-payment-overlay>
    <section class="payment-modal" role="dialog" aria-modal="true" aria-labelledby="payment-modal-title">
      <header><h2 id="payment-modal-title">${withdrawing ? 'Withdraw' : 'Deposit'}</h2><button type="button" data-payment-close aria-label="Close payments">×</button></header>
      ${state.paymentNotice ? `<div class="payment-provider-notice" role="status" aria-live="polite"><strong>Chapa test result</strong><span>${escapeHtml(state.paymentNotice)}</span>${state.paymentPendingTxRef ? '<button type="button" data-payment-check-status>Check transfer status</button>' : ''}<button type="button" data-payment-reset>Back to ${withdrawing ? 'withdrawal' : 'deposit'} details</button></div>` : `
        <label class="payment-amount-label" for="payment-amount">${withdrawing ? 'Withdrawal amount' : 'Deposit amount'}</label>
        <div class="payment-amount-focus"><span>ETB</span><input id="payment-amount" data-payment-amount type="text" maxlength="10" inputmode="decimal" autocomplete="off" placeholder="0" value="${escapeHtml(state.paymentAmount)}" aria-describedby="payment-amount-hint"></div>
        <small class="payment-amount-hint" id="payment-amount-hint">ETB 1–1,000,000${withdrawing ? ' · Available balance checked before payout' : ' · Balance updates after Chapa confirms'}</small>
        <div class="payment-quick-amounts" aria-label="Add to amount">${quickAmounts.map((quickAmount) => `<button type="button" data-payment-amount-preset="${quickAmount}">+ETB ${quickAmount}</button>`).join('')}</div>
        ${!withdrawing ? `<label class="payment-phone-field" for="payment-phone">Mobile number<div class="payment-phone-input"><span aria-hidden="true">🇪🇹 +251</span><input id="payment-phone" data-payment-phone type="tel" inputmode="numeric" autocomplete="tel-national" maxlength="10" placeholder="9xxxxxxxx or 7xxxxxxxx" value="${escapeHtml(state.paymentPhone)}" aria-describedby="payment-phone-hint"></div></label><small class="payment-phone-hint" id="payment-phone-hint">Use a Chapa test number.</small>` : ''}
        ${withdrawing ? `<div class="payment-payout-fields">
          <label>Bank or wallet<select data-payment-bank-slug><option value="">Choose a test destination</option>${state.chapaBanks.map((bank) => `<option value="${escapeHtml(bank.id)}">${escapeHtml(bank.name)}</option>`).join('')}</select></label>
          <label>Account holder name<input data-payment-account-name type="text" autocomplete="off" maxlength="120" placeholder="Test account name"></label>
          <label>Account number<input data-payment-account-number type="text" inputmode="numeric" autocomplete="off" maxlength="40" placeholder="Sandbox account number"></label>
          <small>Pending payouts remain reserved until Chapa confirms the result. Account number is not stored.</small>
        </div>` : ''}
        ${state.paymentError ? `<p class="payment-form-error" role="alert">${escapeHtml(state.paymentError)}</p>` : ''}
        <button class="payment-continue" type="button" data-payment-continue ${state.paymentBusy ? 'disabled' : ''}><span data-payment-submit-label>${state.paymentBusy ? 'Connecting…' : `${withdrawing ? 'Request payout' : 'Continue to Chapa'}${amount > 0 ? ` · ETB ${amount.toFixed(2)}` : ''}`}</span></button>
      `}
      <small>Test mode · no real money moves.</small>
    </section>
  </div>`;
}

function transactionReceiptTemplate() {
  if (!state.transactionDetailId) return '';
  const transaction = ledgerTransactions().find((item) => item.id === state.transactionDetailId);
  if (!transaction) return '';
  const presentation = transactionPresentation(transaction);
  const amount = Number(transaction.amount || 0);
  const fee = Number(transaction.fee || 0);
  const [statusClass, statusLabel] = walletTransactionStatus(transaction);
  const timeline = [
    ['Initiated', transaction.createdAt],
    ['Authorized', transaction.authorizedAt],
    [statusClass === 'succeeded' || statusClass === 'recorded' ? 'Completed' : 'Last updated', transaction.processedAt || transaction.createdAt],
  ].filter(([, timestamp]) => timestamp);
  return `<div class="transaction-detail-overlay" data-transaction-overlay>
    <section class="transaction-detail-modal" role="dialog" aria-modal="true" aria-labelledby="transaction-detail-title">
      <header><div><span>Transaction receipt</span><h2 id="transaction-detail-title">${escapeHtml(presentation.title)}</h2></div><button type="button" data-transaction-close aria-label="Close receipt">×</button></header>
      <div class="transaction-receipt-hero ${presentation.tone}"><span class="transaction-icon ${presentation.tone}">${presentation.icon}</span><div><small>${statusLabel}</small><strong>${amount >= 0 ? '+' : '−'}${currency(Math.abs(amount))}</strong><p>${escapeHtml(transaction.description || 'Wallet activity recorded in the Rovva demo ledger.')}</p></div></div>
      <dl class="transaction-facts">
        <div><dt>Transaction type</dt><dd>${escapeHtml(presentation.group.replace('_', ' '))}</dd></div>
        <div><dt>Status</dt><dd><span class="transaction-status ${statusClass}">${escapeHtml(statusLabel)}</span></dd></div>
        <div><dt>Currency</dt><dd>ETB</dd></div>
        <div><dt>Gross amount</dt><dd>${currency(Math.abs(amount) + fee)}</dd></div>
        <div><dt>Fee</dt><dd>${currency(fee)}</dd></div>
        <div><dt>Net wallet movement</dt><dd>${amount >= 0 ? '+' : '−'}${currency(Math.abs(amount))}</dd></div>
        <div><dt>Opening balance</dt><dd>${currency(transaction.openingBalance)}</dd></div>
        <div><dt>Closing balance</dt><dd>${currency(transaction.closingBalance)}</dd></div>
        <div><dt>Payment method</dt><dd>${escapeHtml(transaction.method || 'Rovva wallet')}</dd></div>
        ${transaction.maskedAccount ? `<div><dt>Source / destination</dt><dd>${escapeHtml(transaction.maskedAccount)}</dd></div>` : ''}
        <div><dt>Rovva transaction ID</dt><dd>${escapeHtml(transaction.id)}</dd></div>
        <div><dt>Provider reference</dt><dd>${escapeHtml(transaction.providerReference || 'Not available')}</dd></div>
        ${transaction.betId ? `<div><dt>Linked bet</dt><dd>${escapeHtml(transaction.betId)}</dd></div>` : ''}
      </dl>
      <section class="transaction-timeline"><h3>Processing timeline</h3>${timeline.map(([label, timestamp], index) => `<div><i class="${index === timeline.length - 1 ? 'complete' : ''}"></i><span><strong>${label}</strong><small>${escapeHtml(formatFullTimestamp(timestamp))}</small></span></div>`).join('')}</section>
      <div class="transaction-receipt-actions"><button type="button" data-download-receipt="${escapeHtml(transaction.id)}">Download receipt</button><button type="button" data-transaction-help>Get help</button></div>
      <small class="transaction-demo-note">Demo record only. No real funds moved and this is not a bank receipt.</small>
    </section>
  </div>`;
}

function authModalTemplate() {
  if (!state.authModalOpen) return '';
  const error = state.authError ? `<p class="auth-error" role="alert">${escapeHtml(state.authError)}</p>` : '';
  const body = state.authStep === 'phone'
    ? `<h2 id="auth-modal-title">Enter your phone number</h2>
       <p id="auth-modal-description">Phone sign-in will be added after Google and Apple authentication are live.</p>
       <form class="phone-auth-form" data-phone-auth>
         <label><span>Phone number</span><div class="phone-input-wrap"><strong>🇪🇹 +251</strong><input name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="912 345 678" value="${escapeHtml(state.authPhone.replace('+251 ', ''))}" autofocus /></div></label>
         ${error}
         <button type="submit">Send verification code</button>
       </form>`
    : state.authStep === 'otp'
      ? `<h2 id="auth-modal-title">Check your phone</h2>
         <p id="auth-modal-description">Phone sign-in is not enabled yet.</p>
         <form class="phone-auth-form otp-form" data-otp-auth>
           <label><span>Verification code</span><input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="000000" autofocus /></label>
           <small>Demo code: <b>251251</b></small>
           ${error}
           <button type="submit">Verify and continue</button>
         </form>`
      : `<h2 id="auth-modal-title">${state.authNotice ? 'Join your squad' : 'Sign in to Rovva'}</h2>
         <p id="auth-modal-description">${state.authNotice ? escapeHtml(state.authNotice) : "Sign in securely with your Google or Apple account to continue using Rovva's demo wallet."}</p>
         <div class="auth-provider-list">
           <button class="auth-provider google" type="button" data-auth-provider="google"><svg class="google-mark" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.91h5.38a4.6 4.6 0 0 1-2 3.02v2.54h3.24c1.9-1.75 2.98-4.33 2.98-7.4Z"/><path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.62-2.37l-3.24-2.54c-.9.6-2.05.96-3.38.96-2.61 0-4.82-1.76-5.61-4.13H3.04v2.62A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.39 13.92A6.02 6.02 0 0 1 6.08 12c0-.67.11-1.32.31-1.92V7.46H3.04A10 10 0 0 0 2 12c0 1.61.39 3.13 1.04 4.54l3.35-2.62Z"/><path fill="#EA4335" d="M12 5.95c1.47 0 2.79.51 3.83 1.5L18.7 4.57A9.64 9.64 0 0 0 12 2a10 10 0 0 0-8.96 5.46l3.35 2.62C7.18 7.71 9.39 5.95 12 5.95Z"/></svg>Continue with Google</button>
           <button class="auth-provider apple" type="button" data-auth-provider="apple"><span class="apple-mark" aria-hidden="true">&#63743;</span>Continue with Apple</button>
           <button class="auth-provider phone" type="button" data-phone-start disabled title="Phone sign-in coming later"><svg class="phone-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 3.5 9.6 8 7.8 9.7c1.2 2.5 3.2 4.5 5.7 5.7l1.7-1.8 4.5 2.4-.6 3.6c-.2.8-.9 1.4-1.8 1.4C9.4 21 3 14.6 3 6.7c0-.9.6-1.6 1.4-1.8l2.8-.6Z"/></svg>Phone sign-in coming later</button>
           ${import.meta.env.DEV ? '<button class="auth-dev-skip" type="button" data-dev-skip-auth>Skip login · development only</button>' : ''}
         </div>`;
  return `<div class="auth-modal-overlay" data-auth-overlay>
    <section class="auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title" aria-describedby="auth-modal-description">
      ${state.authStep !== 'providers' ? '<button class="auth-modal-back" type="button" data-auth-back aria-label="Back to sign-in options">←</button>' : ''}
      <button class="auth-modal-close" type="button" data-auth-close aria-label="Close account sign in">×</button>
      <div class="auth-modal-mark" aria-hidden="true">
        <svg viewBox="0 0 48 48"><path d="M12 13.5 24 7l12 6.5-12 6.4-12-6.4Zm0 10.3L24 30l12-6.2M12 34.2 24 41l12-6.8"/></svg>
      </div>
      ${body}
      <p class="auth-modal-legal">By continuing, you agree to Rovva's <a href="/terms" data-link>Terms</a> and <a href="/privacy" data-link>Privacy Policy</a>.<br />Demo only—no real-money wagering is available.</p>
    </section>
  </div>`;
}

function bettingExceptionModalTemplate() {
  const exception = bettingExceptionStates.find((item) => item.id === state.betException);
  if (!exception) return '';
  const isPositive = ['odds-changed', 'minimum-stake', 'maximum-stake', 'quote-expired'].includes(exception.id);
  return `<div class="exception-overlay" data-exception-overlay>
    <section class="exception-modal ${isPositive ? 'action-required' : ''}" role="dialog" aria-modal="true" aria-labelledby="exception-title">
      <button class="exception-close" type="button" data-exception-close aria-label="Close exception">×</button>
      <span class="exception-kicker">${escapeHtml(exception.tag)}</span>
      <div class="exception-symbol" aria-hidden="true">${exception.id === 'odds-changed' ? '↕' : exception.id === 'insufficient-balance' ? '₿' : exception.id === 'result-under-review' ? '◌' : '!'}</div>
      <h2 id="exception-title">${escapeHtml(exception.title)}</h2>
      <p>${escapeHtml(exception.detail)}</p>
      ${exception.id === 'odds-changed' ? `<div class="exception-odds-change"><span>Previous <strong>2.10x</strong></span><b>→</b><span>Current <strong>2.25x</strong></span></div>` : ''}
      ${exception.id === 'maximum-stake' ? `<div class="exception-limit-card"><span>Maximum accepted stake</span><strong>ETB 500</strong><small>Risk limit for this demo market</small></div>` : ''}
      ${exception.id === 'insufficient-balance' ? `<div class="exception-balance"><span>Required</span><strong>${currency(Math.max(0, state.stake))}</strong><span>Available</span><strong>${currency(state.user?.balance || 0)}</strong></div>` : ''}
      <div class="exception-actions"><button class="bet-flow-primary" type="button" data-exception-action="primary">${escapeHtml(exception.primary)}</button><button class="bet-flow-secondary" type="button" data-exception-action="secondary">${escapeHtml(exception.secondary)}</button></div>
      <small>Demo state only. No real-money wager was placed.</small>
    </section>
  </div>`;
}

function betFlowModalTemplate() {
  return '';
}

function recentPositionSlipTemplate(bet, { mobile = false } = {}) {
  const match = eventById(bet.eventId);
  const settled = isSettledBetStatus(bet.status);
  const current = settled ? betReturnedAmount(bet) : Number(bet.currentValue ?? bet.stake ?? 0);
  const pnl = current - Number(bet.stake || 0);
  const tone = pnl > 0 ? 'positive' : pnl < 0 ? 'negative' : 'neutral';
  return `<section class="recent-position-slip ${mobile ? 'mobile-recent-position' : ''}" aria-live="polite">
    <div class="recent-position-heading"><span><small>${settled ? betStatusLabel(bet.status) : 'Your position'}</small><strong>${escapeHtml(match ? `${match.home} vs ${match.away}` : `${bet.home} vs ${bet.away}`)}</strong></span><b>${escapeHtml(bet.selectionLabel)} · ${Number(bet.odds).toFixed(2)}x</b></div>
    <div class="recent-position-values"><span><small>Cost</small><strong>${currency(bet.stake)}</strong></span><span><small>Current value</small><strong>${currency(current)}</strong></span><span class="${tone}"><small>P/L</small><strong>${pnl >= 0 ? '+' : '−'}${currency(Math.abs(pnl))}</strong></span></div>
    <button type="button" class="recent-position-open" data-view-bet-details="${escapeHtml(bet.id)}">View position <span aria-hidden="true">›</span></button>
  </section>`;
}

function positionRowTemplate(bet) {
  const match = eventById(bet.eventId);
  const settled = isSettledBetStatus(bet.status);
  const current = settled ? betReturnedAmount(bet) : Number(bet.currentValue ?? bet.stake ?? 0);
  const pnl = current - Number(bet.stake || 0);
  const tone = pnl > 0 ? 'positive' : pnl < 0 ? 'negative' : 'neutral';
  const market = match ? `${match.home} vs ${match.away}` : `${bet.home} vs ${bet.away}`;
  return `<button type="button" class="position-row ${tone}" data-view-bet-details="${escapeHtml(bet.id)}">
    <span class="position-row-market">${participantBadge(eventById(bet.eventId) || bet.eventSnapshot, bet.outcome)}<span><strong>${escapeHtml(market)}</strong><small>${escapeHtml(bet.selectionLabel)} <b>·</b> Cost ${currency(bet.stake)} <b>·</b> To win ${currency(bet.potentialReturn)}</small></span></span>
    <span class="position-row-result"><strong>${currency(current)}</strong><small class="${tone}">${pnl >= 0 ? '+' : '−'}${currency(Math.abs(pnl))}</small></span><em aria-hidden="true">›</em>
  </button>`;
}

function positionsBelowSlipTemplate(eventId = null) {
  const routeEventId = currentPath().match(/^\/event\/([^/]+)/)?.[1];
  const scopedEventId = eventId || routeEventId || state.focusedMarket?.eventId || null;
  const activeStatuses = ['pending', 'open', 'live', 'under_review'];
  const positions = state.bets.filter((bet) => activeStatuses.includes(bet.status) && (!scopedEventId || bet.eventId === scopedEventId));
  if (!positions.length) return '';
  return `<section class="positions-below-slip" aria-label="Your positions"><header><strong>Your positions</strong></header><div>${positions.map(positionRowTemplate).join('')}</div></section>`;
}

function settingsMenuTemplate() {
  if (state.settingsPanel === 'odds') {
    return `<div class="settings-menu odds-menu" role="dialog" aria-label="${t('Odds format')}">
      <div class="settings-menu-head"><button type="button" data-settings-back aria-label="${t('Previous')}">‹</button><strong>${t('Odds format')}</strong></div>
      <button class="format-option selected" type="button" data-decimal-format><span class="format-icon">1.50</span><span><b>${t('Decimal')}</b><small>Standard sportsbook odds</small></span><strong>✓</strong></button>
      <p>Rovva uses decimal prices for its fixed-odds simulation.</p>
    </div>`;
  }
  if (state.settingsPanel === 'theme') {
    return `<div class="settings-menu odds-menu" role="dialog" aria-label="${t('Theme')}">
      <div class="settings-menu-head"><button type="button" data-settings-back aria-label="${t('Previous')}">‹</button><strong>${t('Theme')}</strong></div>
      ${themeOptionsTemplate()}
    </div>`;
  }

  return `<div class="settings-menu" role="menu">
    <button class="settings-row" type="button" data-settings-odds><span>☷</span><b>${t('Odds format')}</b><em>${t('Decimal')} ›</em></button>
    <button class="settings-row" type="button" data-settings-theme><span>◐</span><b>${t('Theme')}</b><em>${state.theme === 'light' ? t('Light') : t('Dark')} ›</em></button>
    <div class="settings-divider"></div>
    <a href="/help" data-link role="menuitem">${t('Help center')}</a>
    <a href="/responsible-play" data-link role="menuitem">${t('Responsible play')}</a>
    <div class="settings-divider"></div>
    <a href="/terms" data-link role="menuitem">${t('Terms')}</a>
    <a href="/privacy" data-link role="menuitem">${t('Privacy')}</a>
  </div>`;
}

function oddsButton(event, key, compact = false) {
  const selected = state.focusedMarket?.eventId === event.id && state.focusedMarket?.outcome === key;
  const settled = Boolean(eventSettlementState(event));
  const unavailable = Boolean(marketUnavailableMessage(event));
  const closed = settled || unavailable;
  const hasPrice = Number(event.odds[key]) > 1;
  const available = hasPrice && event.marketAvailable !== false;
  if (!outcomeKeysFor(event).includes(key)) return '';
  return `<button class="odds-button outcome-${key} ${compact ? 'compact' : ''} ${selected ? 'selected' : ''} ${closed ? 'is-closed' : ''}" type="button" data-select-event="${event.id}" data-outcome="${key}" aria-pressed="${selected}" ${closed || !available ? 'disabled aria-disabled="true"' : ''}>
    ${compact ? '' : `<span>${t(outcomeLabel(key))}</span>`}<strong>${settled ? 'Final' : hasPrice ? Number(event.odds[key]).toFixed(2) : '—'}</strong>
  </button>`;
}

function betFlowStepper(active = 'select') {
  const steps = [['select', 'Select'], ['stake', 'Stake'], ['place', 'Place']];
  const index = steps.findIndex(([id]) => id === active);
  return `<nav class="bet-flow-stepper" aria-label="Bet flow progress">${steps.map(([id, label], stepIndex) => `<span class="${stepIndex < index ? 'done' : ''} ${stepIndex === index ? 'active' : ''}"><i aria-hidden="true">${stepIndex < index ? '✓' : stepIndex + 1}</i>${label}</span>`).join('')}</nav>`;
}

function eventCardTemplate(event) {
  return `<article class="event-card ${event.status === 'live' ? 'is-live' : ''}">
    <a class="card-hit-area" href="/event/${event.id}" data-link aria-label="${escapeHtml(`${event.home} vs ${event.away}`)}"></a>
    <div class="card-meta"><span>${event.status === 'live' ? `<b class="live-dot"></b>${t('Live')} · ${escapeHtml(fixtureTimeLabel(event).replace('Live · ', ''))}` : escapeHtml(fixtureTimeLabel(event))}</span><span>${escapeHtml(event.league)}</span></div>
    <h3>${escapeHtml(event.home)} <span>vs</span> ${escapeHtml(event.away)}</h3>
    ${event.score ? `<div class="live-score">${escapeHtml(formatMatchScore(event.score))}</div>` : ''}
    <div class="card-outcomes">
      <div>${participantBadge(event, 'home')}<span>${escapeHtml(event.home)}</span>${oddsButton(event, 'home', true)}</div>
      <div>${participantBadge(event, 'away')}<span>${escapeHtml(event.away)}</span>${oddsButton(event, 'away', true)}</div>
    </div>
    <div class="card-footer"><span>${marketUnavailableMessage(event) ? 'Market unavailable · betting paused' : escapeHtml(oddsSourceLabel(event))}</span></div>
  </article>`;
}

function shelfDestination(shelfId) {
  const destinations = {
    live: '/sports/live',
    ethiopia: '/sports/football?league=ethiopia-premier-league',
    'more-ethiopia': '/sports/football?league=ethiopia-premier-league',
    'premier-league': '/sports/football?league=premier-league',
    caf: '/sports/football?league=caf-champions-league',
    popular: '/popular',
  };
  return destinations[shelfId] || '/sports/football';
}

function shelfTemplate(shelf) {
  const allEvents = events;
  const byLeague = (pattern) => allEvents.filter((event) => pattern.test(`${event.league} ${event.country || ''}`));
  const shelfEvents = (shelf.id === 'live' ? allEvents.filter((event) => event.status === 'live')
    : shelf.id === 'ethiopia' || shelf.id === 'more-ethiopia' ? byLeague(/ethiopia/i)
      : shelf.id === 'premier-league' ? byLeague(/\b(epl|premier league)\b/i)
        : shelf.id === 'caf' ? byLeague(/caf|africa/i)
          : shelf.id === 'europe' ? byLeague(/la liga|serie a|bundesliga|ligue 1|eredivisie|primeira/i)
            : shelf.id === 'weekend' ? allEvents.filter((event) => event.status !== 'live')
              : shelf.id === 'popular' ? allEvents
                : shelf.eventIds.map(eventById).filter(Boolean)).slice(0, 8);
  if (!shelfEvents.length) return '';
  const destination = shelfDestination(shelf.id);
  return `<section class="market-shelf" aria-labelledby="shelf-${shelf.id}">
    <div class="shelf-heading">
      <div><a class="shelf-title-link" href="${destination}" data-link><h2 id="shelf-${shelf.id}">${t(shelf.title)}</h2></a><span>${t(shelf.detail)}</span></div>
      <div class="shelf-actions">
        <a href="${destination}" data-link>${t('View all')} <b>→</b></a>
        <button type="button" data-shelf-back="${shelf.id}" aria-label="${t('Previous')} ${t(shelf.title)}" disabled>‹</button>
        <button type="button" data-shelf-forward="${shelf.id}" aria-label="${t('Next')} ${t(shelf.title)}">›</button>
      </div>
    </div>
    <div class="shelf-track" data-shelf="${shelf.id}">${shelfEvents.map(eventCardTemplate).join('')}</div>
  </section>`;
}

function footballHubTemplate() {
  const hubEvents = events.slice(0, 6);
  if (!hubEvents.length) return '';
  return `<section class="football-hub" aria-labelledby="football-hub-title">
    <div class="football-hub-copy">
      <span>Rovva Football Hub</span>
      <h2 id="football-hub-title"><i aria-hidden="true">⚽</i> Football, all in one place.</h2>
      <p>African competitions, local fixtures and major leagues—organized around the matches you can bet on.</p>
      <a class="football-hub-cta" href="/sports/football" data-link>Explore football <b>→</b></a>
    </div>
    <div class="football-hub-events" aria-label="Featured football matches">
      <div class="football-hub-events-head"><span>Featured matches</span><div class="football-hub-events-tools"><small>${replayInfo?.enabled ? 'Recorded bookmaker odds' : hasExternalSportsData() ? 'Odds from The Odds API' : 'Demo odds'}</small><div class="shelf-actions"><button type="button" data-shelf-back="football-hub" aria-label="Previous featured football match" disabled>‹</button><button type="button" data-shelf-forward="football-hub" aria-label="Next featured football match">›</button></div></div></div>
      <div class="football-hub-preview-track" data-shelf="football-hub">${hubEvents.map((event) => `<article class="football-hub-market ${event.status === 'live' ? 'is-live' : ''}">
        <a class="card-hit-area" href="/event/${event.id}" data-link aria-label="${escapeHtml(`Open ${event.home} vs ${event.away}`)}"></a>
        <div class="card-meta"><span>${escapeHtml(event.startsAt)}</span><span>${escapeHtml(event.league)}</span></div>
        <h3>${escapeHtml(event.home)} <span>vs</span> ${escapeHtml(event.away)}</h3>
        <div class="football-hub-outcomes">
          <div>${participantBadge(event, 'home')}<span>${escapeHtml(event.home)}</span>${oddsButton(event, 'home', true)}</div>
          <div>${participantBadge(event, 'away')}<span>${escapeHtml(event.away)}</span>${oddsButton(event, 'away', true)}</div>
        </div>
        <div class="football-hub-market-foot"><span>${escapeHtml(oddsSourceLabel(event))}</span></div>
      </article>`).join('')}</div>
    </div>
  </section>`;
}

function featuredEventsNow() {
  return [...events].sort((a, b) => Number(b.status === 'live') - Number(a.status === 'live')).slice(0, 5);
}

function featuredLiveHeader(event) {
  const probabilities = eventProbabilities(event);
  const [homeScore = '—', awayScore = '—'] = String(event.score || '').split(/[–—-]/).map(value => value.trim());
  const period = event.replayMinute || (event.status === 'live'
    ? String(event.startsAt || 'Live').replace(/^Live\s*[·-]?\s*/i, '').trim() || 'Live'
    : ['final', 'settled', 'void', 'cancelled'].includes(event.status) || event.resultOutcome ? 'Full time' : fixtureTimeLabel(event));
  return `<div class="featured-live-header ${event.status === 'live' || event.replayMinute ? 'is-live' : ''}">
    <div class="featured-live-side home">${participantBadge(event, 'home')}<span><b>${escapeHtml(event.home)}</b><strong>${probabilities[0] == null ? '—' : `${Math.round(probabilities[0])}%`}</strong></span></div>
    <strong class="featured-live-score">${event.score ? escapeHtml(homeScore) : '—'}</strong>
    <span class="featured-live-period">${escapeHtml(period)}</span>
    <strong class="featured-live-score">${event.score ? escapeHtml(awayScore) : '—'}</strong>
    <div class="featured-live-side away"><span><b>${escapeHtml(event.away)}</b><strong>${probabilities[2] == null ? '—' : `${Math.round(probabilities[2])}%`}</strong></span>${participantBadge(event, 'away')}</div>
  </div>`;
}

function eventLiveMarketHeader(event) {
  const [homeScore = '—', awayScore = '—'] = String(event.score || '').split(/[–—-]/).map(value => value.trim());
  const probabilities = eventProbabilities(event);
  const terminal = ['final', 'settled', 'void', 'cancelled'].includes(event.status) || event.resultOutcome;
  const live = event.status === 'live' || Boolean(event.replay && event.replayMinute);
  const status = live
    ? event.replayMinute || String(event.startsAt || 'Live').replace(/^Live\s*[·-]?\s*/i, '').trim() || 'Live'
    : terminal ? 'Full time' : fixtureTimeLabel(event);
  const score = event.score ? formatMatchScore(`${homeScore}–${awayScore}`) : '—';
  return `<section class="event-match-summary ${live ? 'is-live' : ''} ${terminal ? 'is-final' : ''}" aria-label="${live ? 'Live match' : terminal ? 'Final match' : 'Upcoming match'}: ${escapeHtml(event.home)} ${probabilities[0] == null ? '' : `${Math.round(probabilities[0])}%`} ${escapeHtml(score)} ${probabilities[2] == null ? '' : `${Math.round(probabilities[2])}%`} ${escapeHtml(event.away)}">
    <div class="event-match-team home">${participantBadge(event, 'home')}<span><b>${escapeHtml(event.home)}</b><strong>${probabilities[0] == null ? '—' : `${Math.round(probabilities[0])}%`}</strong></span></div>
    <div class="event-match-center"><span>${escapeHtml(status)}</span><strong>${escapeHtml(score)}</strong>${terminal ? '<small>Final result · Betting is closed</small>' : ''}</div>
    <div class="event-match-team away"><span><b>${escapeHtml(event.away)}</b><strong>${probabilities[2] == null ? '—' : `${Math.round(probabilities[2])}%`}</strong></span>${participantBadge(event, 'away')}</div>
  </section>`;
}

function featuredActivityMessages(event) {
  return [
    { user: 'rovvauser', message: 'Watching this match', avatar: 'avatar-one' },
    { user: 'pickwatcher', message: `${event.home} looks stronger right now`, avatar: 'avatar-two' },
    { user: 'marketpulse', message: 'Waiting for price movement', avatar: 'avatar-three' },
    { user: 'sideline', message: 'Demo message coming through', avatar: 'avatar-four' },
    { user: 'matchfan', message: 'Who are you picking?', avatar: 'avatar-five' },
    { user: 'testchat', message: 'Checking the live chat motion', avatar: 'avatar-two' },
  ];
}

function matchChatMessages(event) {
  return [...featuredActivityMessages(event), ...(localMatchChatMessages.get(event.id) || [])];
}

function featuredActivityItem(message) {
  const avatar = message.avatar || avatarGradientClass(message.userId || message.user);
  return `<div class="featured-activity-item"><i class="featured-avatar ${avatar}">${escapeHtml(message.user.charAt(0).toUpperCase())}</i><span><b>${escapeHtml(message.user)}</b><small>${escapeHtml(message.message)}</small></span></div>`;
}

// The home featured card shows the same live chat as the match page: the latest real messages for that match.
function featuredChatMessages(event) {
  return matchChatFor(event.id).messages.slice(-12).map((message) => ({ user: message.name || 'Rovva player', message: message.body, userId: message.userId }));
}

function featuredActivityTemplate(event, step) {
  const messages = featuredChatMessages(event);
  const chat = matchChatFor(event.id);
  const body = messages.length
    ? `<div class="featured-activity-window"><div class="featured-activity-track">${Array.from({ length: Math.min(3, messages.length) }, (_, index) => featuredActivityItem(messages[(step + index) % messages.length])).join('')}</div></div>`
    : `<div class="featured-activity-window"><p class="match-chat-empty" role="status">${chat.status === 'loading' ? t('Loading chat…') : chat.status === 'error' ? t('Chat is unavailable right now.') : t('No messages yet. Be the first to say something.')}</p></div>`;
  return `<div class="featured-activity" data-featured-activity="${escapeHtml(event.id)}" aria-label="Live match chat preview">${body}</div>`;
}

// Live match chat state: messages come from the backend; sends are shown immediately and confirmed or marked "not sent".
const matchChats = new Map();
function matchChatFor(eventId) {
  if (!matchChats.has(eventId)) matchChats.set(eventId, { messages: [], pending: [], cursor: 0, chatting: 0, typing: { names: [], more: 0 }, status: 'loading' });
  return matchChats.get(eventId);
}

function matchChatItemTemplate(item) {
  const key = item.id || item.clientId;
  return `<div class="featured-activity-item match-chat-item ${item.status === 'sending' ? 'is-sending' : ''}" data-chat-key="${escapeHtml(key)}"><i class="featured-avatar ${avatarGradientClass(item.userId || item.name)}">${escapeHtml(String(item.name || '?').charAt(0).toUpperCase())}</i><span><b>${escapeHtml(item.name || 'Rovva player')}</b><small>${escapeHtml(item.body)}</small>${item.status === 'failed' ? `<button type="button" class="match-chat-failed" data-match-chat-retry="${escapeHtml(item.clientId)}">${t('Not sent · Tap to retry')}</button>` : ''}</span></div>`;
}

// Who is typing, minus yourself, in the header language.
function typingLabelFor(chat) {
  const names = chat.typing.names.filter((name) => name !== state.user?.name);
  return typingLabel(names, chat.typing.more, state.locale);
}

function matchChatListTemplate(chat) {
  const items = [...chat.messages, ...chat.pending].slice(-60); // a fixed window: older lines scroll away instead of the card growing
  if (items.length) return items.map(matchChatItemTemplate).join('');
  if (chat.status === 'error') return `<p class="match-chat-empty" role="status">${t('Chat is unavailable right now.')} <button type="button" class="match-chat-failed" data-match-chat-reload>${t('Retry')}</button></p>`;
  return `<p class="match-chat-empty" role="status">${chat.status === 'loading' ? t('Loading chat…') : t('No messages yet. Be the first to say something.')}</p>`;
}

// Updates only the chat card in place, so typing in the composer is never interrupted by a full re-render.
function patchMatchChat(eventId) {
  const chat = matchChatFor(eventId);
  const count = document.querySelector('[data-match-chat-count]');
  if (count) count.textContent = chatLabel(chat.chatting, state.locale);
  const typingLine = document.querySelector('[data-match-chat-typing]');
  if (typingLine) typingLine.textContent = typingLabelFor(chat);
  const list = document.querySelector('[data-match-chat-list]');
  if (!list || list.dataset.matchChatList !== eventId) return;
  const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 48;
  list.innerHTML = matchChatListTemplate(chat);
  if (nearBottom) list.scrollTop = list.scrollHeight;
}

let matchChatTimer = null;
let matchChatEventId = null;
let matchChatBusy = false;

async function pollMatchChat(eventId) {
  if (matchChatBusy) return;
  matchChatBusy = true;
  const chat = matchChatFor(eventId);
  try {
    const payload = await getMatchChat(eventId, chat.cursor, state.locale);
    chat.messages = mergeChatMessages(chat.messages, payload.messages);
    chat.cursor = Math.max(chat.cursor, Number(payload.cursor) || 0);
    chat.chatting = Number(payload.chatting) || 0;
    chat.typing = { names: payload.typing?.names || [], more: Number(payload.typing?.more) || 0 };
    chat.status = 'ready';
  } catch {
    if (!chat.messages.length) chat.status = 'error';
  } finally { matchChatBusy = false; }
  patchMatchChat(eventId);
}

function scheduleMatchChat(eventId) {
  window.clearTimeout(matchChatTimer);
  matchChatTimer = null;
  const connection = navigator.connection || {};
  const delay = pollDelayMs({ hidden: document.hidden, online: state.online, saveData: Boolean(connection.saveData), effectiveType: connection.effectiveType || '', baseMs: 3_000 });
  if (delay === null || matchChatEventId !== eventId) return; // hidden/offline: resumes from the visibility handler
  matchChatTimer = window.setTimeout(async () => {
    if (!document.hidden) await pollMatchChat(eventId);
    scheduleMatchChat(eventId);
  }, delay);
}

let homeChatTimer = null;
let homeChatStarted = false;
let homeChatBusy = false;

// One request refreshes the chat of every featured match; the card reads from the same store as the match page.
async function refreshHomeChatPreviews() {
  if (homeChatBusy) return;
  homeChatBusy = true;
  try {
    const featured = featuredEventsNow();
    if (!featured.length) return;
    const previews = await getChatPreviews(featured.slice(0, 8).map((event) => event.id), 12, state.locale);
    const visibleId = featured[state.featuredIndex % featured.length]?.id;
    let rebuild = false;
    for (const [id, preview] of Object.entries(previews)) {
      const chat = matchChatFor(id);
      const before = chat.messages.length;
      chat.messages = mergeChatMessages(chat.messages, preview.messages);
      chat.chatting = Number(preview.chatting) || 0;
      chat.status = 'ready';
      if (id === visibleId && ((before === 0 && chat.messages.length > 0) || (before < 4 && chat.messages.length >= 4))) rebuild = true;
    }
    if (rebuild) render();
  } catch {
    // Previews are optional: the card keeps its last messages, or says chat is unavailable instead of loading forever.
    for (const event of featuredEventsNow()) { const chat = matchChatFor(event.id); if (!chat.messages.length) chat.status = 'error'; }
  }
  finally { homeChatBusy = false; }
}

function scheduleHomeChat() {
  window.clearTimeout(homeChatTimer);
  homeChatTimer = null;
  if (!document.querySelector('[data-featured-activity]')) return;
  const connection = navigator.connection || {};
  const delay = pollDelayMs({ hidden: document.hidden, online: state.online, saveData: Boolean(connection.saveData), effectiveType: connection.effectiveType || '', baseMs: 8_000 });
  if (delay === null) return; // hidden/offline: resumes from the visibility handler
  homeChatTimer = window.setTimeout(async () => {
    if (!document.hidden) await refreshHomeChatPreviews();
    scheduleHomeChat();
  }, delay);
}

function syncHomeChatPreviews() {
  if (!document.querySelector('[data-featured-activity]')) { window.clearTimeout(homeChatTimer); homeChatTimer = null; homeChatStarted = false; return; }
  if (!homeChatStarted) { homeChatStarted = true; refreshHomeChatPreviews().then(scheduleHomeChat); }
  else if (!homeChatTimer) scheduleHomeChat();
}

// Squad chat is live like match chat: only messages newer than the cursor are fetched, the list is updated in
// place, and a message that fails to send says so instead of looking sent.
const squadPending = new Map(); // groupId -> messages that are sending or failed (never saved)
let squadChatTimer = null;
let squadChatGroupId = null;
let squadChatBusy = false;

function patchSquadChat(groupId) {
  const group = groupById(groupId);
  const card = document.querySelector('[data-group-chat]');
  const list = card?.querySelector('.group-chat-messages');
  if (!group || !list || card.dataset.groupId !== groupId) return;
  const html = groupChatMessagesTemplate(group, groupChatFor(groupId));
  if (list._renderedHtml === html) return; // nothing new: leave the list and the scroll position alone
  const nearBottom = list.scrollHeight - list.scrollTop - list.clientHeight < 80;
  const previousTop = list.scrollTop;
  list.innerHTML = html;
  list._renderedHtml = html;
  list.scrollTop = nearBottom ? list.scrollHeight : previousTop;
}

async function pollSquadChat(groupId) {
  const group = groupById(groupId);
  if (!group?.backendId || !group.joined || squadChatBusy) return;
  squadChatBusy = true;
  try {
    const page = await getSquadChatPage(group.backendId, group.chatCursor || 0, state.locale);
    const known = new Set((group.backendChat || []).map((message) => message.id));
    const fresh = page.messages.filter((message) => !known.has(message.id));
    if (fresh.some((message) => message.betId && !group.backendPositions?.some((position) => position.sourceId === message.betId))) {
      group.backendPositions = mapBackendPositions(group, await getSquadPositions(group.backendId));
    }
    group.chatCursor = Math.max(group.chatCursor || 0, page.cursor || 0);
    if (fresh.length) {
      group.backendChat = [...(group.backendChat || []), ...fresh.map((message) => mapBackendChatMessage(group, message))].slice(-100);
      patchSquadChat(groupId);
    }
  } catch { /* the chat keeps what it has and the next poll retries */ }
  finally { squadChatBusy = false; }
}

function scheduleSquadChat(groupId) {
  window.clearTimeout(squadChatTimer);
  squadChatTimer = null;
  const connection = navigator.connection || {};
  const delay = pollDelayMs({ hidden: document.hidden, online: state.online, saveData: Boolean(connection.saveData), effectiveType: connection.effectiveType || '', baseMs: 5_000 });
  if (delay === null || squadChatGroupId !== groupId) return; // hidden/offline: resumes from the visibility handler
  squadChatTimer = window.setTimeout(async () => {
    if (!document.hidden) await pollSquadChat(groupId);
    scheduleSquadChat(groupId);
  }, delay);
}

function syncSquadChatPolling() {
  const card = document.querySelector('[data-group-chat]');
  const groupId = card?.dataset.groupId || null;
  const group = groupId && groupById(groupId);
  if (!group?.backendId || !group.joined) { window.clearTimeout(squadChatTimer); squadChatTimer = null; squadChatGroupId = null; return; }
  const list = card.querySelector('.group-chat-messages');
  if (list) list.scrollTop = list.scrollHeight;
  if (groupId === squadChatGroupId) { if (!squadChatTimer) scheduleSquadChat(groupId); return; }
  squadChatGroupId = groupId;
  pollSquadChat(groupId).then(() => scheduleSquadChat(groupId));
}

async function sendSquadChat(group, pending) {
  pending.status = 'sending';
  patchSquadChat(group.id);
  try {
    const saved = await postSquadChat(group.backendId, { body: pending.message });
    squadPending.set(group.id, (squadPending.get(group.id) || []).filter((item) => item !== pending));
    if (!(group.backendChat || []).some((item) => item.id === saved.id)) group.backendChat = [...(group.backendChat || []), mapBackendChatMessage(group, saved)];
  } catch (error) {
    pending.status = 'failed';
    showToast(error instanceof Error ? error.message : 'Message not sent.');
  }
  patchSquadChat(group.id);
}

// Chat messages arrive already in the viewer's language, so a language change throws away what is cached and
// fetches it again in the new one (people's own messages are never translated).
function resetChatLanguage() {
  matchChats.clear();
  matchChatEventId = null;
  homeChatStarted = false;
  squadChatGroupId = null;
  state.groups.filter((group) => group.backendId && group.joined).forEach((group) => { loadBackendSquadWorkspace(group).then(() => patchSquadChat(group.id)); });
}

// Called after every render: polls only while a chat card is on screen, and only fetches messages newer than the cursor.
function syncMatchChatPolling() {
  const card = document.querySelector('[data-match-chat-card]');
  const eventId = card?.dataset.eventId || null;
  if (!eventId) { window.clearTimeout(matchChatTimer); matchChatTimer = null; matchChatEventId = null; return; }
  const list = document.querySelector('[data-match-chat-list]');
  if (list) list.scrollTop = list.scrollHeight;
  if (eventId === matchChatEventId) { if (!matchChatTimer) scheduleMatchChat(eventId); return; }
  matchChatEventId = eventId;
  pollMatchChat(eventId).then(() => scheduleMatchChat(eventId));
}

async function sendMatchChat(eventId, body, existing = null) {
  const chat = matchChatFor(eventId);
  const item = existing || { clientId: `local-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, name: state.user?.name || 'You', userId: state.user?.id || 'anonymous', body };
  item.status = 'sending';
  if (!existing) chat.pending.push(item);
  patchMatchChat(eventId);
  try {
    const message = await postMatchChat(eventId, { body, displayName: state.user?.name });
    chat.pending = chat.pending.filter((entry) => entry !== item);
    chat.messages = mergeChatMessages(chat.messages, [message]);
    chat.chatting = Math.max(chat.chatting, 1); // you are chatting now; the next poll brings the exact count
  } catch (error) {
    item.status = 'failed';
    showToast(error instanceof Error ? error.message : 'Message not sent.');
  }
  patchMatchChat(eventId);
}

function matchChatTemplate(event) {
  const chat = matchChatFor(event.id);
  return `<section class="match-chat-card ${state.matchChatOpen ? 'is-open' : ''}" data-match-chat-card data-event-id="${escapeHtml(event.id)}" aria-label="Match chat">
    <header class="match-chat-heading">
      <strong data-match-chat-count>${escapeHtml(chatLabel(chat.chatting, state.locale))}</strong>
      <button type="button" data-match-chat-toggle aria-label="${state.matchChatOpen ? 'Collapse' : 'Expand'} chat" aria-expanded="${state.matchChatOpen}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6m0 6 7-7"/></svg></button>
    </header>
    ${state.matchChatOpen ? `<div class="match-chat-activity match-chat-scroll" data-match-chat-list="${escapeHtml(event.id)}" role="log" aria-live="polite" aria-label="Match chat messages">${matchChatListTemplate(chat)}</div>
    <div class="match-chat-typing" data-match-chat-typing aria-live="polite">${escapeHtml(typingLabelFor(chat))}</div>
    <form class="match-chat-composer" data-match-chat-form data-event-id="${escapeHtml(event.id)}" aria-label="Send a chat message">
      <div class="match-chat-add-wrap"><button class="match-chat-icon-button" type="button" data-match-chat-add aria-label="Add a match reaction">+</button><div class="match-chat-add-menu" data-match-chat-add-menu hidden><button type="button" data-match-chat-insert="⚽ ">⚽ Football</button><button type="button" data-match-chat-insert="📊 ">📊 Match thought</button></div></div>
      <input name="message" type="text" maxlength="240" autocomplete="off" placeholder="${t('Say something...')}" aria-label="Message" />
      <button class="match-chat-icon-button match-chat-emoji" type="button" data-match-chat-emoji aria-label="Add emoji">☺</button>
      <button class="match-chat-send" type="submit" aria-label="Send message"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h14M12 5l7 7-7 7"/></svg></button>
    </form>` : ''}
  </section>`;
}

function featuredChartTemplate(event) {
  const source = event.probabilityHistory || (hasExternalSportsData() ? [] : demoProbabilityHistory(event));
  const recorded = event.historyKind === 'recorded';
  const observed = event.historyKind === 'observed';
  if (source.length < 2) {
    const probabilities = eventProbabilities(event);
    const keys = outcomeKeysFor(event).map(key => [key, outcomeColors[key] || '#8f9aad']);
    return `<div class="featured-chart-panel featured-chart-empty" aria-label="Probability movement chart awaiting price history">
      ${featuredLiveHeader(event)}
      <div class="featured-chart-head"><span>${t('Probability movement')}</span></div>
      <div class="featured-chart-legend">${keys.map(([key]) => { const label = key === 'home' ? event.home : key === 'away' ? event.away : t('Draw'); const value = probabilities[['home','draw','away'].indexOf(key)]; return `<span><i style="--series-color:${outcomeColors[key]}"></i><b>${escapeHtml(label)}</b><strong>${value == null ? '—' : `${Math.round(value)}%`}</strong></span>`; }).join('')}</div>
      <svg class="featured-chart-svg featured-chart-svg-empty" viewBox="0 0 440 180" preserveAspectRatio="none" role="img" aria-label="Empty probability trend chart">
        ${[100, 75, 50, 25, 0].map((value, index) => { const gridY = 8 + index * 33.5; return `<line x1="0" x2="392" y1="${gridY}" y2="${gridY}"/><text x="438" y="${gridY + 4}" text-anchor="end">${value}%</text>`; }).join('')}
        <text x="196" y="173" text-anchor="middle">Time</text>
      </svg>
    </div>`;
  }
  const stride = Math.max(1, Math.floor(source.length / 72));
  const keys = outcomeKeysFor(event).map(key => [key, outcomeColors[key] || '#8f9aad']);
  const history = source.filter((point, index) => {
    const sampled = index % stride === 0 || index === source.length - 1;
    const validTime = Number.isFinite(Number(point.time));
    const hasGap = keys.some(([key]) => typeof point[key] !== 'number' || !Number.isFinite(point[key]));
    return validTime && (sampled || hasGap);
  });
  if (history.length < 2) return `<div class="featured-chart-panel featured-chart-empty"><div class="featured-chart-head"><span>${t('Probability movement')}</span></div></div>`;
  const values = history.flatMap((point) => keys.map(([key]) => point[key]).filter(value => typeof value === 'number' && Number.isFinite(value)));
  if (!values.length) return `<div class="featured-chart-panel featured-chart-empty"><div class="featured-chart-head"><span>${t('Probability movement')}</span></div></div>`;
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const gridStep = [5, 10, 15, 20, 25].find(step => step * 4 >= maximum - minimum + 8) || 25;
  const low = Math.max(0, Math.min(100 - gridStep * 4, Math.floor((minimum - 4) / gridStep) * gridStep));
  const high = low + gridStep * 4;
  const width = 392;
  const plotTop = 8;
  const plotBottom = 142;
  const y = (value) => plotTop + (high - value) / Math.max(1, high - low) * (plotBottom - plotTop);
  const firstTime = Number(history[0].time);
  const lastTime = Number(history.at(-1).time);
  const elapsed = Math.max(1, lastTime - firstTime);
  const x = (point) => (Number(point.time) - firstTime) / elapsed * width;
  const pathFor = (key) => {
    let path = '';
    let previousY = null;
    history.forEach((point, index) => {
      const value = point[key];
      if (typeof value !== 'number' || !Number.isFinite(value)) { previousY = null; return; }
      const px = x(point).toFixed(1);
      const py = y(value).toFixed(1);
      path += previousY === null ? `M${px} ${py}` : `L${px} ${previousY}L${px} ${py}`;
      previousY = py;
    });
    return path;
  };
  const gridValues = Array.from({ length: 5 }, (_, index) => high - index * gridStep);
  const timeLabel = (fraction) => new Intl.DateTimeFormat(state.locale === 'am' ? 'am-ET' : 'en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date((firstTime + elapsed * fraction) * 1000));
  const probabilities = eventProbabilities(event);
  const clipId = `featured-clip-${event.id}`;
  return `<div class="featured-chart-panel ${recorded ? 'is-recorded' : ''} ${observed ? 'is-observed' : ''}" data-featured-chart data-event-id="${event.id}" data-series="${keys.map(([key]) => key).join(',')}" data-history="${escapeHtml(JSON.stringify(history))}" data-low="${low}" data-high="${high}" aria-label="${observed ? 'Observed' : recorded ? 'Recorded' : 'Synthetic'} probability history for ${escapeHtml(`${event.home} vs ${event.away}`)}">
    ${featuredLiveHeader(event)}
    <div class="featured-chart-head"><span>${t('Probability movement')}</span></div>
    <div class="featured-chart-legend">
      ${keys.map(([key]) => { const label = key === 'home' ? event.home : key === 'away' ? event.away : t('Draw'); const value = probabilities[['home','draw','away'].indexOf(key)]; return `<span data-featured-series="${key}"><i style="--series-color:${outcomeColors[key]}"></i><b>${escapeHtml(label)}</b><strong data-featured-value>${value == null ? '—' : `${Math.round(value)}%`}</strong></span>`; }).join('')}
    </div>
    <svg class="featured-chart-svg" viewBox="0 0 440 180" preserveAspectRatio="none" role="img" aria-label="Interactive probability trend lines with time axis">
      <defs><clipPath id="${clipId}"><rect data-featured-clip x="0" y="0" width="392" height="142"/></clipPath></defs>
      ${gridValues.map((value) => `<line x1="0" x2="392" y1="${y(value).toFixed(1)}" y2="${y(value).toFixed(1)}"/><text x="438" y="${(y(value) + 4).toFixed(1)}" text-anchor="end">${Math.round(value)}%</text>`).join('')}
      <text x="78" y="173" text-anchor="middle">${escapeHtml(timeLabel(0.2))}</text>
      <text x="314" y="173" text-anchor="middle">${escapeHtml(timeLabel(0.8))}</text>
      ${keys.map(([key, color]) => { const last = [...history].reverse().find(point => typeof point[key] === 'number' && Number.isFinite(point[key])); return `<path class="featured-chart-history" d="${pathFor(key)}" stroke="${color}"/><path class="featured-chart-active" d="${pathFor(key)}" stroke="${color}" clip-path="url(#${clipId})"/><circle data-featured-marker="${key}" cx="${last ? x(last).toFixed(1) : '0'}" cy="${last ? y(last[key]).toFixed(1) : '0'}" r="3.5" fill="${color}" ${last ? '' : 'visibility="hidden"'}/>`; }).join('')}
      <line class="featured-chart-crosshair" data-featured-crosshair x1="392" x2="392" y1="8" y2="142"/>
      <rect class="featured-chart-scrub-area" x="0" y="0" width="392" height="142"/>
    </svg>
    <div class="featured-chart-tooltip" data-featured-tooltip aria-hidden="true"></div>
  </div>`;
}

function featuredTemplate() {
  const featuredEvents = featuredEventsNow();
  if (!featuredEvents.length) return '<section class="featured-wrap"><p class="empty-state">No fixtures are available right now. Try refreshing in a moment.</p></section>';
  const event = featuredEvents[state.featuredIndex % featuredEvents.length];
  const settled = Boolean(eventSettlementState(event));
  const unavailable = Boolean(marketUnavailableMessage(event));
  const closed = settled || unavailable;
  const eventStatus = event.replay
    ? settled ? 'HISTORICAL REPLAY · FULL TIME' : event.replayMinute ? `HISTORICAL REPLAY · ${event.replayMinute}` : `HISTORICAL REPLAY · ${fixtureTimeLabel(event)}`
    : event.status === 'live' ? `${t('Live')} · ${event.startsAt.replace('Live · ', '')}` : fixtureTimeLabel(event);
  const probabilities = eventProbabilities(event);
  const activityStep = featuredActivitySteps.get(event.id) || 0;
  return `<section class="featured-wrap" aria-label="Featured match">
    <article class="featured-match ${state.featuredDirection ? `slide-${state.featuredDirection}` : ''}">
      <a class="featured-hit-area" href="/event/${event.id}" data-link data-open-event="${event.id}" aria-label="${escapeHtml(`Open ${event.home} vs ${event.away}`)}"></a>
      <div class="featured-head">
        <div><span>${escapeHtml(event.league)} · ${escapeHtml(eventStatus)}</span><h1>${escapeHtml(event.home)} <em>vs</em> ${escapeHtml(event.away)}</h1></div>
        <div><button type="button" data-featured-previous aria-label="${t('Previous')}">‹</button><button type="button" data-featured-next aria-label="${t('Next')}">›</button></div>
      </div>
      <div class="featured-body">
        <div class="featured-bet-panel">
          ${marketUnavailableNotice(event)}
          ${[['home', event.home, t('Home win'), probabilities[0]], ['draw', t('Draw'), t('Match result'), probabilities[1]], ['away', event.away, t('Away win'), probabilities[2]]].filter(([key]) => outcomeKeysFor(event).includes(key)).map(([key, label, detail, probability]) => {
            const selected = state.focusedMarket?.eventId === event.id && state.focusedMarket?.outcome === key;
            const available = Number(event.odds[key]) > 1;
            const buttonText = settled ? 'Final' : !available ? unavailable ? `${Math.round(probability)}%` : '—' : `${Math.round(probability)}%`;
            return `<div class="featured-bet-row outcome-${key}"><span class="featured-participant">${participantBadge(event, key)}<span><b>${escapeHtml(label)}</b><small>${escapeHtml(detail)}</small></span></span><em>${settled ? 'Final' : available ? `${Number(event.odds[key]).toFixed(2)}x` : '—'}</em><button class="${selected ? 'selected' : ''} ${closed ? 'is-closed' : ''}" type="button" data-select-event="${event.id}" data-outcome="${key}" aria-pressed="${selected}" ${closed ? 'disabled aria-disabled="true"' : ''}>${buttonText}</button></div>`;
          }).join('')}
          ${featuredActivityTemplate(event, activityStep)}
        </div>
        ${featuredChartTemplate(event)}
      </div>
    </article>
    <div class="feature-dots" aria-label="Featured match ${state.featuredIndex + 1} of ${featuredEvents.length}">${featuredEvents.map((featuredEvent, index) => `<button class="${index === state.featuredIndex ? 'active' : ''}" type="button" data-featured-index="${index}" aria-label="Show ${escapeHtml(featuredEvent.home)} vs ${escapeHtml(featuredEvent.away)}"></button>`).join('')}</div>
  </section>`;
}

function ticketTemplate() {
  const activeSelection = state.selected[state.selected.length - 1] || null;
  const noCash = Boolean(state.user && Number(state.user.balance) <= 0);
  const routeEventId = currentPath().match(/^\/event\/([^/]+)/)?.[1];
  const contextEvent = activeSelection ? eventById(activeSelection.eventId) : eventById(routeEventId);
  const matchupHome = activeSelection?.home || contextEvent?.home || t('Current event');
  const matchupAway = activeSelection?.away || contextEvent?.away || t('Market');
  const selectedName = activeSelection?.outcome === 'home'
    ? matchupHome
    : activeSelection?.outcome === 'away'
      ? matchupAway
      : activeSelection?.outcome === 'draw'
        ? t('Draw')
        : t('Match result');
  const selectedBadge = activeSelection?.outcome === 'draw' ? 'X' : selectedName.charAt(0);
  const combined = activeSelection ? Number(activeSelection.odds) : 0;
  const closed = Boolean(contextEvent && eventSettlementState(contextEvent));
  const unavailable = Boolean(marketUnavailableMessage(contextEvent));
  if (closed) {
    return `<div class="ticket-stack ticket-stack-result">${sportsOutcomeCardTemplate(contextEvent, eventSettlementState(contextEvent), activeSelection)}${positionsBelowSlipTemplate(contextEvent.id)}</div>`;
  }
  const flowStep = !activeSelection ? 'select' : !state.user ? 'stake' : state.stake <= 0 ? 'stake' : 'place';
  const quickOdds = contextEvent
    ? `<div class="ticket-live-market"><span>${t('Match result')}</span><div>${outcomeKeysFor(contextEvent).map((outcome) => {
      const selected = activeSelection?.eventId === contextEvent.id && activeSelection?.outcome === outcome;
      const label = outcome === 'home' ? contextEvent.home : outcome === 'away' ? contextEvent.away : t('Draw');
      return `<button class="${selected ? 'selected' : ''} ${closed || unavailable ? 'is-closed' : ''}" type="button" data-select-event="${contextEvent.id}" data-outcome="${outcome}" aria-pressed="${selected}" ${closed || unavailable ? 'disabled aria-disabled="true"' : ''}><small>${escapeHtml(label)}</small><strong>${closed ? 'Final' : Number(contextEvent.odds[outcome]) > 1 ? `${Number(contextEvent.odds[outcome]).toFixed(2)}x` : '—'}</strong></button>`;
    }).join('')}</div></div>`
    : '';
  return `<div class="ticket-stack"><section class="ticket-card" aria-labelledby="ticket-heading" aria-live="polite">
    <div class="ticket-market-head">
      ${participantBadge(contextEvent, activeSelection?.outcome || 'home')}
      <div><small>${escapeHtml(matchupHome)} vs ${escapeHtml(matchupAway)}</small><h2 id="ticket-heading">${escapeHtml(selectedName)}</h2></div>
      ${activeSelection ? `<button type="button" data-clear-ticket>${t('Clear')}</button>` : ''}
    </div>
    ${marketUnavailableNotice(contextEvent)}
    ${state.selected.length > 1 ? '<p class="ticket-stack-note">Singles · place each selection separately</p>' : ''}
    ${closed ? sportsOutcomeCardTemplate(contextEvent, eventSettlementState(contextEvent), activeSelection) : quickOdds}
    ${activeSelection
      ? `${ticketPriceUpdateNotice()}<div class="ticket-selections">${state.selected.map((selection) => `<div class="ticket-selection"><div><strong>${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}</strong><span>${escapeHtml(selection.marketLabel || 'Match result')} · ${escapeHtml(selectionLabelFor(selection))} · <b>${Number(selection.odds).toFixed(2)}x</b></span></div><button type="button" data-remove-selection="${selection.eventId}" aria-label="Remove ${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}">×</button></div>`).join('')}</div>`
      : ''}
    <section class="ticket-amount-section ${activeSelection ? '' : 'disabled'}">
      <div class="ticket-amount-head"><label for="stake">${t('Stake')}</label><div><span>ETB</span><input id="stake" data-stake type="number" min="0" step="1" value="${activeSelection ? state.stake : 0}" inputmode="decimal" ${activeSelection ? '' : 'disabled'} aria-label="Stake in ETB" /></div></div>
      <div class="ticket-quick-stake">${[5, 10, 25].map((amount) => `<button type="button" data-add-stake="${amount}" ${activeSelection ? '' : 'disabled'}>+${amount}</button>`).join('')}</div>
    </section>
    <div class="ticket-return-panel"><span><b>${t('Potential return')}</b><small>${t('Decimal odds')} ${activeSelection ? `${combined.toFixed(2)}x` : '—'}</small></span><strong data-ticket-return>${moneyMarkup(activeSelection ? state.stake * combined : 0)}</strong></div>
    ${activeSelection
      ? state.user
        ? `${noCash ? `<div class="bet-slip-cash-alert" role="status"><span aria-hidden="true">✓</span><div><strong>No cash available</strong><small>Deposit funds to continue.</small></div></div>` : ''}<button class="place-demo" type="button" data-review-bet ${unavailable ? 'disabled' : ''}>${unavailable ? 'Market unavailable' : state.selected.some((selection) => selection.priceUpdated) ? 'Place at updated odds' : 'Place demo bet'}</button>`
        : `<button class="place-demo" type="button" data-auth-open="login" ${unavailable ? 'disabled' : ''}>${unavailable ? 'Market unavailable' : t('Log in to place bet')}</button>`
      : `<button class="place-demo" type="button" disabled>${t('Select an outcome')}</button>`}
    <small>${t('Simulation only. No real-money wagering is available.')}</small>
  </section>${positionsBelowSlipTemplate()}</div>`;
}

/* Future league-level Home rail — intentionally retained for possible reuse.
const popularLeagues = [
  { id: 'ethiopia-premier-league', name: 'Ethiopia Premier League', league: 'Ethiopia Premier League' },
  { id: 'premier-league', name: 'Premier League', league: 'Premier League' },
  { id: 'caf-champions-league', name: 'CAF Champions League', league: 'CAF Champions League' },
  { id: 'la-liga', name: 'La Liga', league: 'La Liga' },
];

function leagueLogoTemplate(id) {
  if (id === 'ethiopia-premier-league') return `<svg viewBox="0 0 40 40" aria-hidden="true"><path fill="#159447" d="M7 6h26v9H7z"/><path fill="#f2cf35" d="M7 15h26v10H7z"/><path fill="#d74343" d="M7 25h26v9H7z"/><circle cx="20" cy="20" r="6" fill="#2f62bb"/><path d="m20 15.5 1.1 3.2h3.4l-2.8 2 1.1 3.2-2.8-2-2.8 2 1.1-3.2-2.8-2h3.4z" fill="#f5d63c"/></svg>`;
  if (id === 'premier-league') return `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M13 13.5c2.5-5 8.1-7.2 13.2-5.2l-2.7 3.1 4.8.4-1.6 4.5c2.8 2.4 4.3 5.8 4.3 9.7v6H12v-4.4c-2-1.4-3-3.4-3-5.8 0-3.4 1.5-6.2 4-8.3Z" fill="#6830a4"/><path d="M17 17.5c4-2.2 8.5.6 8.5 5.2 0 2.8-1.5 5-4 6.3v3h-5v-5.9h3.2c1.4 0 2.3-1 2.3-2.3 0-1.8-1.8-2.8-3.3-1.9L17 17.5Z" fill="#fff"/></svg>`;
  if (id === 'caf-champions-league') return `<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="15" fill="#15191f" stroke="#efb627" stroke-width="2"/><path d="M20 8c2.7 2.8 4.2 5.4 4.3 7.8 4.8.9 6.9 3 6.3 6.2-2.8-1.1-5.2-1.2-7.3-.3-.8 4.8-2.4 8.2-4.9 10.3-2.2-3.2-3.2-6.4-3-9.6-3.7-1.8-5.7-4.3-6-7.5 3.4-.2 6.1.5 8.1 2.1.1-3.7.9-6.7 2.5-9Z" fill="#efb627"/><circle cx="20" cy="20" r="3.3" fill="#fff"/></svg>`;
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 5a15 15 0 1 1-10.6 4.4" fill="none" stroke="#ee334e" stroke-width="4"/><path d="M9.4 9.4A15 15 0 0 1 20 5" fill="none" stroke="#ff9d22" stroke-width="4"/><path d="M5 20A15 15 0 0 1 9.4 9.4" fill="none" stroke="#f4dc35" stroke-width="4"/><path d="M9.4 30.6A15 15 0 0 1 5 20" fill="none" stroke="#3eb45a" stroke-width="4"/><path d="M20 35A15 15 0 0 1 9.4 30.6" fill="none" stroke="#2c83d5" stroke-width="4"/><circle cx="20" cy="20" r="7" fill="#f5f6f8"/><path d="m20 15 3 2.2-1.1 3.5h-3.8L17 17.2z" fill="#1c2028"/></svg>`;
}

function popularLeaguesTemplate() {
  return `<section class="rail-card popular-leagues"><h2>${t('Popular leagues')}</h2>${popularLeagues.map(({ id, name, league }) => {
    const totalMarkets = events.filter((event) => event.league === league).reduce((total, event) => total + Number(event.markets || 0), 0);
    return `<a href="/sports/football?league=${id}" data-link><span class="popular-league-logo">${leagueLogoTemplate(id)}</span><span class="popular-league-copy"><small>${t('Football')}</small><b>${escapeHtml(name)}</b></span><em>${totalMarkets} ${t('markets')}</em><i aria-hidden="true">›</i></a>`;
  }).join('')}</section>`;
}
*/

function popularSportsTemplate() {
  if (!events.length) return '';
  return `<section class="rail-card popular-sports"><h2>${t('Available sports')}</h2><a href="/sports/football" data-link><span class="popular-sport-logo" aria-hidden="true">⚽</span><b>${t('Football')}</b><em>${events.length} matches</em><i aria-hidden="true">›</i></a></section>`;
}

function depositNudgeTemplate(extraClass = '') {
  const firstDepositComplete = localStorage.getItem('rovva-first-deposit-complete') === 'true' || state.transactions.some((transaction) => transaction.type === 'deposit');
  if (firstDepositComplete) return `<section class="deposit-nudge trade-nudge ${extraClass}" aria-label="Trade onboarding"><img class="deposit-nudge-mark trade-nudge-mark" src="${tradeCoin}" alt="" aria-hidden="true"><span><small>You’re in!</small><strong>Make your first trade</strong><i></i></span><a href="/sports/live" data-link>Trade</a></section>`;
  return `<section class="deposit-nudge ${extraClass}" aria-label="Deposit onboarding"><img class="deposit-nudge-mark" src="${depositCoin}" alt="" aria-hidden="true"><span><small>Almost there</small><strong>Make your first deposit</strong><i></i></span><button type="button" ${state.user ? 'data-demo-deposit' : 'data-auth-open="login"'}>Deposit</button></section>`;
}

function railTemplate({ showTicket = true, event = null } = {}) {
  return `<aside class="rail-column" aria-label="Match tools"><div class="rail-sticky ${showTicket ? 'bet-slip-rail' : 'discovery-rail'}" data-rail>
    ${showTicket ? ticketTemplate() : ''}
    ${showTicket && event ? matchChatTemplate(event) : ''}
    ${showTicket ? '' : `<section class="mobile-promo"><span>Rovva on mobile</span><strong>${t('Keep every match within reach.')}</strong><button type="button" data-coming-soon>${t('Coming soon')} →</button><i>R</i></section>
    ${depositNudgeTemplate('desktop-deposit-nudge')}
    ${popularSportsTemplate()}
    ${events.length ? `<section class="rail-card trending"><h2>${t('Trending matches')}</h2>
      ${events.slice(0, 4).map((event) => `<a href="/event/${event.id}" data-link><span><b>${escapeHtml(event.home)} vs ${escapeHtml(event.away)}</b><small>${event.status === 'live' ? t('Live') : t('Match result')}</small></span><em>${Number(event.odds?.home || 0).toFixed(2)}x</em><i aria-hidden="true">›</i></a>`).join('')}
    </section>` : ''}
    <section class="demo-notice"><span>✦</span><p><strong>Simulation mode</strong>${replayInfo?.enabled ? 'Recorded matches and odds replayed with fake-money bets.' : hasExternalSportsData() ? 'Odds are sourced from The Odds API; bet placement, scores, and settlement are simulated.' : 'Fixtures and odds are demo data. Bet placement and settlement are simulated.'}</p></section>`}
  </div></aside>`;
}

function shelvesForRoute() {
  const path = currentPath();
  if (path === '/live') return shelves.filter((shelf) => shelf.id === 'live');
  if (path === '/ethiopia') return shelves.filter((shelf) => ['ethiopia', 'more-ethiopia', 'live'].includes(shelf.id));
  if (path === '/popular') return shelves.filter((shelf) => ['popular', 'premier-league', 'caf'].includes(shelf.id));
  return shelves;
}

function homeTemplate() {
  return `<main id="main-content" class="shell-width page-main">
    <div class="home-grid">
      <div class="main-feed">${depositNudgeTemplate('mobile-deposit-nudge')}${featuredTemplate()}<div class="shelf-stack">${shelvesForRoute().map((shelf, index) => `${shelfTemplate(shelf)}${index === 1 ? footballHubTemplate() : ''}`).join('')}</div></div>
      ${railTemplate({ showTicket: false })}
    </div>
  </main>`;
}

const sportsFilters = [
  { id: 'live', label: 'Live', icon: '●' },
];

const footballFilters = [
  { id: 'football', label: 'All football', icon: '⚽' },
  { id: 'ethiopia-premier-league', label: 'Ethiopia Premier League', icon: 'E' },
  { id: 'caf-champions-league', label: 'CAF Champions League', icon: 'C' },
  { id: 'premier-league', label: 'Premier League', icon: 'P' },
  { id: 'la-liga', label: 'La Liga', icon: 'L' },
];

const sportsCatalogue = [
  { id: 'baseball', label: 'Baseball', icon: '⚾', children: [{ id: 'mlb', label: 'MLB', icon: '⚾' }, { id: 'kbo', label: 'KBO', icon: 'K' }, { id: 'npb', label: 'NPB', icon: 'N' }] },
  { id: 'basketball', label: 'Basketball', icon: '🏀', children: [
    { id: 'cbb', label: 'CBB', icon: 'C' }, { id: 'wnba', label: 'WNBA', icon: 'W' }, { id: 'nba', label: 'NBA', icon: 'N' },
    { id: 'basketball-bundesliga', label: 'Basketball Bundesliga', icon: 'B' }, { id: 'australia-nbl', label: 'Australia NBL', icon: 'A' },
    { id: 'spain-liga-acb', label: 'Spain Liga ACB', icon: 'S' }, { id: 'lnbp', label: 'LNBP', icon: 'L' },
    { id: 'france-lnb-elite', label: 'France LNB Elite', icon: 'F' }, { id: 'euroleague', label: 'EuroLeague', icon: 'E' },
    { id: 'vtb-united-league', label: 'VTB United League', icon: 'V' }, { id: 'denmark-basketligaen', label: 'Denmark Basketligaen', icon: 'D' },
    { id: 'slovenia-liga-oti', label: 'Slovenia Liga OTP', icon: 'S' }, { id: 'slovakia-sbl', label: 'Slovakia SBL', icon: 'S' },
    { id: 'hungary-nb-ia', label: 'Hungary NB I/A', icon: 'H' }, { id: 'france-elite-2', label: 'France Elite 2', icon: 'F' },
    { id: 'turkey-bsl', label: 'Turkey BSL', icon: 'T' }, { id: 'italy-lba-serie-a', label: 'Italy LBA Serie A', icon: 'I' },
    { id: 'lithuania-lkl', label: 'Lithuania LKL', icon: 'L' }, { id: 'japan-b-league', label: 'Japan B.League', icon: 'J' },
    { id: 'british-super-league', label: 'Super League Basketball', icon: 'B' },
  ] },
  { id: 'boxing', label: 'Boxing', icon: '🥊' },
  { id: 'cricket', label: 'Cricket', icon: '🏏', children: [{ id: 'odi-international-women', label: 'ODI Intl (W)', icon: 'W' }, { id: 'odi-international-men', label: 'ODI Intl (M)', icon: 'M' }, { id: 'county-championship', label: 'County Championship', icon: 'C' }] },
  { id: 'darts', label: 'Darts', icon: '🎯', children: [{ id: 'professional-darts', label: 'Professional Darts', icon: 'P' }, { id: 'modus-super-series', label: 'MODUS Super Series', icon: 'M' }] },
  { id: 'efootball', label: 'eFootball', icon: '🏆', children: [{ id: 'ebattles-club-world', label: 'eBattles: Club World', icon: 'E' }, { id: 'ebattles-world-cup', label: 'eBattles: World Cup', icon: 'E' }, { id: 'ebattles-world-clubs', label: 'eBattles: World Clubs', icon: 'E' }, { id: 'ebattles-premier', label: 'eBattles: Premier', icon: 'E' }, { id: 'ebattles-serie-a', label: 'eBattles: Serie A', icon: 'E' }] },
  { id: 'esports', label: 'Esports', icon: '🎮', children: [{ id: 'league-of-legends', label: 'League of Legends', icon: 'L' }, { id: 'cs2', label: 'CS2', icon: 'C' }, { id: 'valorant', label: 'Valorant', icon: 'V' }, { id: 'dota-2', label: 'Dota 2', icon: 'D' }, { id: 'rainbow-six', label: 'Rainbow Six Siege', icon: 'R' }] },
  { id: 'american-football', label: 'American football', icon: '🏈', children: [{ id: 'nfl', label: 'NFL', icon: 'N' }, { id: 'college-football', label: 'College football', icon: 'C' }] },
  { id: 'golf', label: 'Golf', icon: '⛳', children: [{ id: 'pga', label: 'PGA', icon: 'P' }, { id: 'pga-championship', label: 'PGA Championship', icon: 'P' }, { id: 'presidents-cup', label: 'Presidents Cup', icon: 'P' }, { id: 'nw-arkansas', label: 'NW Arkansas Championship', icon: 'N' }, { id: 'open-de-france', label: 'Open de France', icon: 'O' }] },
  { id: 'hockey', label: 'Hockey', icon: '🏒', children: [{ id: 'nhl', label: 'NHL', icon: 'N' }, { id: 'khl', label: 'KHL', icon: 'K' }, { id: 'del', label: 'DEL', icon: 'D' }, { id: 'shl', label: 'SHL', icon: 'S' }, { id: 'national-league', label: 'National League', icon: 'N' }, { id: 'czech-extraliga', label: 'Czech Extraliga', icon: 'C' }] },
  { id: 'misc', label: 'Misc', icon: '◆' },
  { id: 'mma', label: 'MMA', icon: 'UFC', children: [{ id: 'ufc', label: 'UFC', icon: 'U' }, { id: 'dana-whites-contender', label: "Dana White's Contender Series", icon: 'D' }] },
  { id: 'motorsports', label: 'Motorsports', icon: '◒', children: [{ id: 'formula-1', label: 'Formula 1', icon: 'F' }, { id: 'motogp', label: 'MotoGP', icon: 'M' }, { id: 'nascar', label: 'NASCAR', icon: 'N' }] },
  { id: 'football', label: 'Football', icon: '⚽', children: footballFilters },
  { id: 'football-world', label: 'Football leagues', icon: '⚽', children: [
    { id: 'ucl', label: 'UEFA Champions League', icon: 'U' }, { id: 'ethiopia-premier-league', label: 'Ethiopia Premier League', icon: 'E' },
    { id: 'premier-league', label: 'Premier League', icon: 'P' }, { id: 'mls', label: 'MLS', icon: 'M' }, { id: 'la-liga', label: 'La Liga', icon: 'L' },
    { id: 'bundesliga', label: 'Bundesliga', icon: 'B' }, { id: 'serie-a', label: 'Serie A', icon: 'S' }, { id: 'ncaa-soccer', label: "NCAA Men's Soccer", icon: 'N' },
    { id: 'friendlies', label: 'Friendlies', icon: 'F' }, { id: 'liga-mx', label: 'Liga MX', icon: 'L' }, { id: 'usl-championship', label: 'USL Championship', icon: 'U' },
    { id: 'brasileirao', label: 'Brasileirão', icon: 'B' }, { id: 'paraguay', label: 'Paraguay Segunda', icon: 'P' }, { id: 'botola-pro', label: 'Botola Pro', icon: 'B' },
    { id: 'copa-do-brasil', label: 'Copa do Brasil', icon: 'C' }, { id: 'ncaa-womens-soccer', label: "NCAA Women's Soccer", icon: 'N' },
    { id: 'ligue-1', label: 'Ligue 1', icon: 'L' }, { id: 'copa-libertadores', label: 'Copa Libertadores', icon: 'C' },
    { id: 'efl-championship', label: 'EFL Championship', icon: 'E' }, { id: 'liga-2', label: 'Liga 2', icon: 'L' },
    { id: 'taca-de-portugal', label: 'Taça de Portugal', icon: 'T' }, { id: 'uefa-nations-league', label: 'UEFA Nations League', icon: 'U' },
    { id: 'concacaf', label: 'CONCACAF Nations League', icon: 'C' },
  ] },
  { id: 'table-tennis', label: 'Table Tennis', icon: '🏓', children: [{ id: 'wtt', label: 'WTT', icon: 'W' }, { id: 'setka-ukraine', label: 'Setka Cup Ukraine', icon: 'S' }, { id: 'setka-moldova', label: 'Setka Cup Moldova', icon: 'S' }, { id: 'setka-czech', label: 'Setka Cup Czechia', icon: 'S' }] },
  { id: 'tennis', label: 'Tennis', icon: '🎾', children: [{ id: 'itf-men', label: 'ITF Men', icon: 'I' }, { id: 'itf-women', label: 'ITF Women', icon: 'I' }, { id: 'wta-doubles', label: 'WTA Doubles', icon: 'W' }, { id: 'atp-doubles', label: 'ATP Doubles', icon: 'A' }, { id: 'utr', label: 'UTR', icon: 'U' }, { id: 'wta', label: 'WTA', icon: 'W' }, { id: 'atp', label: 'ATP', icon: 'A' }] },
];

const primaryFootball = sportsCatalogue.find(({ id }) => id === 'football');
const extendedFootball = sportsCatalogue.find(({ id }) => id === 'football-world');
if (primaryFootball && extendedFootball) {
  const existingIds = new Set(primaryFootball.children.map(({ id }) => id));
  primaryFootball.children = [...primaryFootball.children, ...extendedFootball.children.filter(({ id }) => !existingIds.has(id))];
}

const africaSportsOrder = ['football', 'basketball', 'boxing', 'cricket', 'tennis', 'mma', 'motorsports', 'golf', 'table-tennis', 'esports', 'efootball', 'hockey', 'baseball', 'american-football', 'darts', 'misc'];
const africaSportsCatalogue = africaSportsOrder.map((id) => sportsCatalogue.find((sport) => sport.id === id)).filter(Boolean);

function filteredSportsEvents() {
  if (state.sportsFilter === 'live') return events.filter((event) => event.status === 'live');
  if (state.sportsFilter === 'today') return events.filter((event) => event.startsAt.startsWith('Today'));
  if (state.sportsFilter === 'soon') return events.filter((event) => event.status === 'scheduled').slice(0, 8);
  const selectedGroup = africaSportsCatalogue.find(({ id }) => id === state.sportsFilter);
  if (selectedGroup) {
    if (selectedGroup.id === 'football') return events.filter((event) => !event.sportGroupId && (!event.sport || /soccer|football/i.test(event.sport)));
    return events.filter((event) => event.sportGroupId === selectedGroup.id || String(event.sport || '').toLowerCase() === selectedGroup.id);
  }
  const selectedCompetition = africaSportsCatalogue.flatMap((group) => group.children || []).find(({ id }) => id === state.sportsFilter);
  if (selectedCompetition) return events.filter((event) => (event.rovvaCompetitionId || resolveRovvaCompetitionId(event)) === selectedCompetition.id);
  return [];
}

function sportsFilterTitle() {
  const catalogueItems = africaSportsCatalogue.flatMap((item) => [item, ...(item.children || [])]);
  return [...sportsFilters, ...catalogueItems].find((item) => item.id === state.sportsFilter)?.label || 'Sports';
}

function competitionBrandMark(id, label, fallback = '') {
  const entry = competitionLogoManifest[id];
  const letter = fallback || label?.trim()?.charAt(0) || '?';
  const assetUrl = import.meta.env.DEV && entry?.asset ? competitionLogoAssets[entry.asset] : null;
  return `<span class="competition-brand-mark ${assetUrl ? 'has-logo' : ''}" aria-hidden="true">${assetUrl ? `<img src="${escapeHtml(assetUrl)}" alt="" loading="lazy" data-fallback="${escapeHtml(letter)}">` : escapeHtml(letter)}</span>`;
}

function sportsNavigationTemplate() {
  const filterButton = ({ id, label, icon }, nested = false) => `<button class="sports-nav-item ${nested ? 'nested' : ''} ${state.sportsFilter === id ? 'active' : ''}" type="button" data-sports-filter="${id}" aria-pressed="${state.sportsFilter === id}" ${state.sportsFilter === id ? 'aria-current="page"' : ''}><span class="sports-nav-icon">${nested ? competitionBrandMark(id, label, icon) : icon}</span><b>${t(label)}</b></button>`;
  const groupTemplate = (group) => {
    const expanded = state.expandedSports.includes(group.id);
    const groupActive = state.sportsFilter === group.id || group.children?.some(({ id }) => state.sportsFilter === id);
    if (!group.children?.length) return filterButton(group);
    return `<div class="sports-catalogue-group ${expanded ? 'expanded' : ''} ${groupActive ? 'active' : ''}">
      <button class="sports-nav-group-title" type="button" data-sports-group="${group.id}" aria-expanded="${expanded}"><span class="sports-catalogue-icon">${group.icon}</span><b>${t(group.label)}</b><span class="sports-group-chevron">›</span></button>
      <div class="sports-nav-children">${group.children.map((item) => filterButton(item, true)).join('')}</div>
    </div>`;
  };
  return `<aside class="sports-navigation" aria-label="${t('Sports filters')}">
    <div class="sports-nav-mobile-label">${t('Browse sports')}</div>
    <div class="sports-nav-primary">${sportsFilters.map((item) => filterButton(item)).join('')}</div>
    <div class="sports-nav-divider"></div>
    <div class="sports-catalogue">${africaSportsCatalogue.map(groupTemplate).join('')}</div>
  </aside>`;
}

function sportsPillsTemplate() {
  const pillItems = [sportsFilters[0], ...africaSportsCatalogue];
  return `<div class="sports-filter-bar" aria-label="Quick sports filters">
    <div class="sports-filter-pills" role="tablist">${pillItems.map(({ id, label, icon }) => `<button class="sports-filter-pill ${state.sportsFilter === id ? 'active' : ''}" type="button" data-sports-filter="${id}" aria-pressed="${state.sportsFilter === id}" role="tab" aria-selected="${state.sportsFilter === id}" ${state.sportsFilter === id ? 'aria-current="page"' : ''}><span aria-hidden="true">${icon}</span><b>${t(label)}</b></button>`).join('')}</div>
    <button class="sports-filter-open" type="button" data-sports-filter-open aria-label="Open all sports filters" aria-expanded="${state.sportsFilterPanelOpen}"><i></i><i></i><i></i></button>
  </div>`;
}

function sportsFilterPanelTemplate() {
  if (!state.sportsFilterPanelOpen) return '';
  const filterButton = ({ id, label, icon }, nested = false) => `<button class="sports-nav-item ${nested ? 'nested' : ''} ${state.sportsFilter === id ? 'active' : ''}" type="button" data-sports-filter="${id}" data-filter-label="${escapeHtml(label)}" aria-pressed="${state.sportsFilter === id}" ${state.sportsFilter === id ? 'aria-current="page"' : ''}><span class="sports-nav-icon">${icon}</span><b>${t(label)}</b>${state.sportsFilter === id ? '<em aria-hidden="true">✓</em>' : ''}</button>`;
  const groupTemplate = (group) => {
    const expanded = state.expandedSports.includes(group.id);
    const groupActive = state.sportsFilter === group.id || group.children?.some(({ id }) => state.sportsFilter === id);
    if (!group.children?.length) return filterButton(group);
    return `<div class="sports-catalogue-group ${expanded ? 'expanded' : ''} ${groupActive ? 'active' : ''}">
      <button class="sports-nav-group-title" type="button" data-sports-group="${group.id}" aria-expanded="${expanded}"><span class="sports-catalogue-icon">${group.icon}</span><b>${t(group.label)}</b><span class="sports-group-chevron">›</span></button>
      <div class="sports-nav-children">${group.children.map((item) => filterButton(item, true)).join('')}</div>
    </div>`;
  };
  const mainSports = [sportsFilters[0], ...['football', 'basketball', 'boxing', 'cricket', 'tennis'].map((id) => africaSportsCatalogue.find((sport) => sport.id === id)).filter(Boolean)];
  return `<div class="sports-filter-overlay" data-sports-filter-overlay>
    <section class="sports-filter-panel" role="dialog" aria-modal="true" aria-labelledby="sports-filter-title">
      <header><span></span><h2 id="sports-filter-title">${t('Sports')}</h2><button type="button" data-sports-filter-close aria-label="Close sports filters">×</button></header>
      <div class="sports-filter-panel-scroll">
        <div class="sports-filter-main" aria-label="Main sports">${mainSports.map((item) => filterButton(item)).join('')}</div>
        <div class="sports-filter-panel-divider"></div>
        <h3>All sports</h3>
        <div class="sports-catalogue">${africaSportsCatalogue.map(groupTemplate).join('')}</div>
      </div>
    </section>
  </div>`;
}

function mobileBetSlipTemplate() {
  const selection = state.selected.at(-1);
  if (!selection) {
    return positionsBelowSlipTemplate();
  }
  const match = eventById(selection.eventId);
  if (!match) return '';
  const selectionLabel = selectionLabelFor(selection);
  const potentialReturn = state.stake * Number(selection.odds);
  const noCash = Boolean(state.user && Number(state.user.balance) <= 0);
  const closed = Boolean(eventSettlementState(match));
  const flowStep = !state.user ? 'stake' : state.stake <= 0 ? 'stake' : 'place';
  const outcomeButton = (key) => {
    const label = key === 'home' ? match.home : key === 'away' ? match.away : t('Draw');
    const selected = selection.outcome === key;
    return `<button class="outcome-${key} ${selected ? 'selected' : ''}" type="button" data-select-event="${match.id}" data-outcome="${key}" aria-pressed="${selected}"><span>${escapeHtml(label)}</span><strong>${Number(match.odds[key]).toFixed(2)}x</strong></button>`;
  };
  if (!state.mobileSlipOpen) {
    if (state.mobileSearchOpen) return '';
    return `<button class="mobile-slip-bar" type="button" data-mobile-slip-open aria-label="Open bet slip with one selection">${participantBadge(eventById(selection.eventId), selection.outcome)}<span><small>Bet slip · 1 selection</small><strong>${escapeHtml(selectionLabel)} · ${Number(selection.odds).toFixed(2)}x</strong></span><b>${closed ? 'Final' : state.stake > 0 ? currency(potentialReturn) : 'Open'}</b><i aria-hidden="true">⌃</i></button>`;
  }
  return `<div class="mobile-slip-overlay" data-mobile-slip-overlay>
    <section class="mobile-slip-sheet" role="dialog" aria-modal="true" aria-labelledby="mobile-slip-title">
      <header><div><small>${escapeHtml(match.home)} vs ${escapeHtml(match.away)}</small><h2 id="mobile-slip-title">Bet slip</h2></div><button type="button" data-mobile-slip-close aria-label="Close bet slip">×</button></header>
      <div class="mobile-slip-scroll" aria-live="polite">
        ${betFlowStepper(flowStep)}
        <section class="mobile-slip-selection"><div>${participantBadge(eventById(selection.eventId), selection.outcome)}<span><small>${escapeHtml(selection.marketLabel || 'Match result')}</small><strong>${escapeHtml(selectionLabel)}</strong></span><b>${Number(selection.odds).toFixed(2)}x</b></div><button type="button" data-clear-ticket>Remove</button></section>
        ${ticketPriceUpdateNotice()}
        ${closed ? '<div class="bet-slip-closed-alert" role="status"><strong>Market closed</strong><span>This event is final. Betting is no longer available.</span></div>' : `<div class="mobile-slip-outcomes">${outcomeButton('home')}${outcomeButton('draw')}${outcomeButton('away')}</div>`}
        <section class="mobile-slip-stake"><div><label for="mobile-stake">Stake</label><span>Available ${state.user ? currency(state.user.balance) : 'after login'}</span></div><div class="mobile-slip-stake-input"><span>ETB</span><input id="mobile-stake" data-stake type="number" min="0" step="10" value="${state.stake}" inputmode="decimal" aria-label="Stake in ETB"></div><div class="mobile-slip-quick">${[5, 10, 25].map((amount) => `<button type="button" data-add-stake="${amount}">+${amount}</button>`).join('')}</div></section>
        <section class="mobile-slip-return"><span><small>Decimal odds</small><strong>${Number(selection.odds).toFixed(2)}x</strong></span><span><small>Potential return</small><strong data-mobile-slip-return>${moneyMarkup(potentialReturn)}</strong></span></section>
        ${noCash ? `<div class="bet-slip-cash-alert mobile-slip-alert" role="status"><span aria-hidden="true">✓</span><div><strong>No cash available</strong><small>Deposit funds to continue.</small></div></div>` : ''}
        <button class="mobile-slip-review" type="button" ${closed ? 'disabled' : state.user ? 'data-review-bet' : 'data-auth-open="login"'}>${closed ? 'Betting closed' : state.user ? state.selected.some((item) => item.priceUpdated) ? 'Place at updated odds' : 'Place demo bet' : t('Log in to place bet')}</button>
        <small class="mobile-slip-disclaimer">Simulation only. No real-money wagering is available.</small>
      </div>
    </section>
  </div>`;
}

function sportsEventTemplate(event) {
  const outcomes = outcomeKeysFor(event);
  const outcomeHeader = (key) => key === 'home' ? 'Home' : key === 'away' ? 'Away' : 'Draw';
  return `<article class="sports-event ${event.status === 'live' ? 'is-live' : ''}">
    <a class="card-hit-area" href="/event/${event.id}" data-link aria-label="${escapeHtml(`${event.home} vs ${event.away}`)}"></a>
    <div class="sports-event-head">
      <div><h2>${escapeHtml(event.home)} <span>vs.</span> ${escapeHtml(event.away)}</h2><p>${event.status === 'live' ? `<b><i></i>${escapeHtml(fixtureTimeLabel(event))}</b>` : escapeHtml(fixtureTimeLabel(event))} <span>·</span> ${escapeHtml(event.league)}</p></div>
    </div>
    <div class="sports-market-labels"><span>${escapeHtml(event.marketLabel || 'Match result')}</span>${outcomes.map((key) => `<span>${t(outcomeHeader(key))}</span>`).join('')}</div>
    <div class="sports-event-market ${outcomes.length === 2 ? 'two-way' : ''}">
      <div class="sports-matchup">
        <div>${participantBadge(event, 'home')}<strong>${escapeHtml(event.home)}</strong>${event.score ? `<em>${escapeHtml(event.score.split('–')[0] || '')}</em>` : ''}</div>
        <div>${participantBadge(event, 'away')}<strong>${escapeHtml(event.away)}</strong>${event.score ? `<em>${escapeHtml(event.score.split('–')[1] || '')}</em>` : ''}</div>
      </div>
      ${outcomes.map((key) => oddsButton(event, key, true)).join('')}
    </div>
    <div class="sports-event-foot"><span>${escapeHtml(oddsSourceLabel(event))}</span></div>
  </article>`;
}

function sportsTicketTemplate(filteredEvents) {
  const combined = state.selected.reduce((total, selection) => total * Number(selection.odds), 1);
  const noCash = Boolean(state.user && Number(state.user.balance) <= 0);
  const focusedEvent = state.focusedMarket ? eventById(state.focusedMarket.eventId) : filteredEvents[0];
  const focusedSelection = focusedEvent ? state.selected.find((selection) => selection.eventId === focusedEvent.id) : null;
  const focusedName = focusedSelection?.outcome === 'home'
    ? focusedEvent?.home
    : focusedSelection?.outcome === 'away'
      ? focusedEvent?.away
      : focusedSelection?.outcome === 'draw'
        ? t('Draw')
        : t('Match result');
  const focusedBadge = focusedSelection?.outcome === 'draw' ? 'X' : (focusedName || focusedEvent?.home || '+').charAt(0);
  const focusedClosed = Boolean(focusedEvent && eventSettlementState(focusedEvent));
  const focusedUnavailable = Boolean(marketUnavailableMessage(focusedEvent));
  const selectionUnavailable = state.selected.some(selection => marketUnavailableMessage(eventById(selection.eventId)));
  const slipUnavailable = focusedUnavailable || selectionUnavailable;
  if (focusedClosed) {
    return `<aside class="sports-bet-column sports-bet-column-result" aria-label="Final match outcome">${sportsOutcomeCardTemplate(focusedEvent, eventSettlementState(focusedEvent), focusedSelection)}${positionsBelowSlipTemplate(focusedEvent.id)}</aside>`;
  }
  const flowStep = !state.selected.length ? 'select' : !state.user ? 'stake' : state.stake <= 0 ? 'stake' : 'place';
  const marketOption = (key) => {
    const selected = state.focusedMarket?.eventId === focusedEvent?.id && state.focusedMarket?.outcome === key;
    return focusedEvent ? `<button class="sports-slip-odd outcome-${key} ${selected ? 'selected' : ''} ${focusedClosed || focusedUnavailable ? 'is-closed' : ''}" type="button" data-select-event="${focusedEvent.id}" data-outcome="${key}" aria-pressed="${selected}" ${focusedClosed || focusedUnavailable ? 'disabled aria-disabled="true"' : ''}><span>${t(outcomeLabel(key))}</span><strong>${focusedClosed ? 'Final' : Number(focusedEvent.odds[key]) > 1 ? `${Number(focusedEvent.odds[key]).toFixed(2)}x` : '—'}</strong></button>` : '';
  };
  return `<aside class="sports-bet-column" aria-label="${t('Demo bet ticket')}">
    <section class="sports-bet-slip" aria-live="polite">
      ${focusedEvent ? `<div class="sports-slip-event">${participantBadge(focusedEvent, focusedSelection?.outcome || 'home')}<div><small>${escapeHtml(focusedEvent.home)} vs ${escapeHtml(focusedEvent.away)}</small><strong>${escapeHtml(focusedName)}</strong></div></div>${marketUnavailableNotice(focusedEvent)}${focusedClosed ? sportsOutcomeCardTemplate(focusedEvent, eventSettlementState(focusedEvent), focusedSelection) : `<div class="sports-slip-odds">${outcomeKeysFor(focusedEvent).map(marketOption).join('')}</div>`}` : `<div class="sports-slip-empty"><span>＋</span><div><strong>${t('No market selected')}</strong><small>${t('Choose a category with available events')}</small></div></div>`}
      <div class="sports-slip-section">
        <div class="sports-slip-label"><strong>${t('Selections')}</strong><span>${state.selected.length}</span></div>
        ${state.selected.length ? `${ticketPriceUpdateNotice()}<div class="sports-slip-selections">${state.selected.map((selection) => `<div><span><b>${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}</b><small>${escapeHtml(selection.marketLabel || 'Match result')} · ${escapeHtml(selectionLabelFor(selection))}</small></span><strong>${Number(selection.odds).toFixed(2)}x</strong><button type="button" data-remove-selection="${selection.eventId}" aria-label="Remove selection">×</button></div>`).join('')}</div>` : ''}
      </div>
      <div class="sports-slip-section sports-stake-section">
        <label for="sports-stake">${t('Stake')}</label>
        <div class="sports-stake-value"><span>ETB</span><input id="sports-stake" data-stake type="number" min="0" step="10" value="${state.stake}" inputmode="decimal" /></div>
        <div class="sports-stake-quick"><button type="button" data-add-stake="25">+25</button><button type="button" data-add-stake="50">+50</button><button type="button" data-add-stake="100">+100</button></div>
      </div>
      <div class="sports-slip-summary"><span><small>${t('Decimal odds')}</small><b>${state.selected.length ? `${combined.toFixed(2)}x` : '—'}</b></span><span><small>${t('Potential return')}</small><strong data-sports-slip-return>${moneyMarkup(state.selected.length ? state.stake * combined : 0)}</strong></span></div>
      ${state.user && noCash && state.selected.length ? `<div class="bet-slip-cash-alert sports-cash-alert" role="status"><span aria-hidden="true">✓</span><div><strong>No cash available</strong><small>Deposit funds to continue.</small></div></div>` : ''}
      <button class="sports-login-to-bet ${state.selected.length && !focusedClosed && !slipUnavailable ? '' : 'disabled'}" type="button" ${focusedClosed || slipUnavailable ? 'disabled' : state.user ? 'data-review-bet' : 'data-auth-open="login"'} ${state.selected.length && !focusedClosed && !slipUnavailable ? '' : 'disabled'}>${focusedClosed ? 'Betting closed' : slipUnavailable ? 'Market unavailable' : state.user ? state.selected.some((selection) => selection.priceUpdated) ? 'Place at updated odds' : 'Place demo bet' : t('Log in to place bet')}</button>
      <p>${t('Simulation only. No real-money wagering is available.')}</p>
    </section>
    ${positionsBelowSlipTemplate(focusedEvent?.id)}
  </aside>`;
}

function sportsTemplate() {
  const filtered = filteredSportsEvents();
  const title = state.sportsFilter === 'live' ? 'Live Sports' : sportsFilterTitle();
  return `<main id="main-content" class="shell-width sports-page">
    <div class="sports-layout">
      ${sportsNavigationTemplate()}
      <section class="sports-feed" aria-labelledby="sports-feed-title">
        ${sportsPillsTemplate()}
        <div class="sports-feed-heading"><div><span>${t('Sportsbook')}</span><h1 id="sports-feed-title">${t(title)}</h1></div><span>${filtered.length} ${t('events')}</span></div>
        ${filtered.length && filtered.every((event) => event.synthetic) ? '<p class="synthetic-data-notice" role="note">Demo fixtures and odds only · not real schedules or provider prices</p>' : ''}
        <div class="sports-event-list">${filtered.length ? filtered.map(sportsEventTemplate).join('') : `<div class="sports-empty"><h2>${t('No events available')}</h2><p>Select another sport or competition.</p></div>`}</div>
      </section>
      ${sportsTicketTemplate(filtered)}
    </div>
  </main>`;
}

const casinoShortcuts = [
  { id: 'saved', label: 'Saved Games', icon: '▣' },
  { id: 'following', label: 'Following', icon: '♥' },
  { id: 'continue', label: 'Continue Playing', icon: 'Ⅱ▶' },
  { id: 'for-you', label: 'Games For You', icon: '✦' },
];

// These are common casino game categories, not a claim that Rovva has access
// to particular games or providers. The catalogue stays empty until entitlements exist.
const casinoCategories = [
  { id: 'slots', label: 'Slots', icon: '🎰' },
  { id: 'live-casino', label: 'Live Casino', icon: '♠' },
  { id: 'blackjack', label: 'Blackjack', icon: '🂡' },
  { id: 'roulette', label: 'Roulette', icon: '🎡' },
  { id: 'baccarat', label: 'Baccarat', icon: '♦' },
  { id: 'poker', label: 'Poker', icon: '♣' },
  { id: 'game-shows', label: 'Game Shows', icon: '★' },
  { id: 'crash', label: 'Crash Games', icon: '↗' },
  { id: 'instant-games', label: 'Instant Games', icon: '⚡' },
];

// Fictional, non-playable art/content used only to preview lobby density and card styling.
const casinoDemoGames = [
  { id: 'golden-nile', name: 'Golden Nile', category: 'slots', mark: 'NILE', symbol: '✦', art: 'nile' },
  { id: 'safari-riches', name: 'Safari Riches', category: 'slots', mark: 'WILD', symbol: '♜', art: 'safari' },
  { id: 'crystal-cascade', name: 'Crystal Cascade', category: 'slots', mark: 'GEMS', symbol: '◇', art: 'crystal' },
  { id: 'fruit-frenzy', name: 'Fruit Frenzy', category: 'slots', mark: '777', symbol: '✹', art: 'fruit' },
  { id: 'roulette-room', name: 'Roulette Room', category: 'roulette', mark: 'ROULETTE', symbol: '◉', art: 'roulette' },
  { id: 'roulette-royale', name: 'Roulette Royale', category: 'roulette', mark: 'ROYAL', symbol: '◎', art: 'wheel' },
  { id: 'blackjack-table', name: 'Blackjack Table', category: 'blackjack', mark: '21', symbol: '♠', art: 'blackjack' },
  { id: 'blackjack-after-dark', name: 'Blackjack After Dark', category: 'blackjack', mark: '21', symbol: '♤', art: 'poker' },
  { id: 'baccarat-lounge', name: 'Baccarat Lounge', category: 'baccarat', mark: 'BACCARAT', symbol: '♦', art: 'baccarat' },
  { id: 'baccarat-gold', name: 'Baccarat Gold', category: 'baccarat', mark: 'GOLD', symbol: '♦', art: 'nile' },
  { id: 'poker-night', name: 'Poker Night', category: 'poker', mark: 'POKER', symbol: '♣', art: 'poker' },
  { id: 'classic-poker', name: 'Classic Poker', category: 'poker', mark: 'TABLE', symbol: '♣', art: 'blackjack' },
  { id: 'lucky-wheel', name: 'Lucky Wheel', category: 'game-shows', mark: 'SPIN', symbol: '✺', art: 'wheel' },
  { id: 'golden-game-show', name: 'Golden Game Show', category: 'game-shows', mark: 'BONUS', symbol: '✦', art: 'fruit' },
  { id: 'crash-flight', name: 'Crash Flight', category: 'crash', mark: 'UP', symbol: '↗', art: 'crash' },
  { id: 'rocket-rise', name: 'Rocket Rise', category: 'crash', mark: 'RUSH', symbol: '➶', art: 'crystal' },
  { id: 'plinko-fall', name: 'Plinko Fall', category: 'instant-games', mark: 'DROP', symbol: '⋱', art: 'plinko' },
  { id: 'mines-and-gems', name: 'Mines & Gems', category: 'instant-games', mark: 'PICK', symbol: '◇', art: 'nile' },
  { id: 'live-blackjack', name: 'Live Blackjack', category: 'live-casino', mark: 'LIVE TABLE', symbol: '♛', art: 'live' },
  { id: 'live-roulette', name: 'Live Roulette', category: 'live-casino', mark: 'LIVE TABLE', symbol: '◉', art: 'roulette' },
];

const casinoDemoCollections = {
  saved: ['golden-nile', 'roulette-room', 'poker-night', 'plinko-fall'],
  following: ['safari-riches', 'blackjack-table', 'live-blackjack', 'baccarat-lounge'],
  continue: ['crash-flight', 'fruit-frenzy', 'live-roulette', 'lucky-wheel'],
  'for-you': ['crystal-cascade', 'golden-game-show', 'rocket-rise', 'baccarat-gold', 'classic-poker', 'mines-and-gems'],
};

function casinoDemoGameCard(game) {
  const categoryLabel = casinoCategories.find(({ id }) => id === game.category)?.label || 'Casino';
  return `<button class="casino-game-card" type="button" data-casino-game="${escapeHtml(game.id)}" aria-label="Preview ${escapeHtml(game.name)} demo concept" aria-haspopup="dialog">
    <div class="casino-game-art casino-art-${escapeHtml(game.art)}" aria-hidden="true"><span class="casino-game-demo-badge">UI DEMO</span><span class="casino-game-art-mark">${escapeHtml(game.mark)}</span><span class="casino-game-art-symbol">${escapeHtml(game.symbol)}</span></div>
    <div class="casino-game-meta"><div><h3>${escapeHtml(game.name)}</h3><span>${escapeHtml(categoryLabel)}</span></div><span class="casino-game-info" aria-hidden="true">i</span></div>
  </button>`;
}

function casinoPreviewTemplate(game) {
  if (!game) return '';
  const categoryLabel = casinoCategories.find(({ id }) => id === game.category)?.label || 'Casino';
  return `<div class="casino-preview-overlay" data-casino-preview-overlay>
    <section class="casino-preview-modal" role="dialog" aria-modal="true" aria-labelledby="casino-preview-title" aria-describedby="casino-preview-description">
      <button class="casino-preview-close" type="button" data-casino-preview-close aria-label="Close game preview">×</button>
      <div class="casino-preview-art casino-game-art casino-art-${escapeHtml(game.art)}" aria-hidden="true"><span class="casino-game-demo-badge">UI DEMO</span><span class="casino-game-art-mark">${escapeHtml(game.mark)}</span><span class="casino-game-art-symbol">${escapeHtml(game.symbol)}</span></div>
      <div class="casino-preview-copy"><span class="casino-preview-kicker">CASINO LOBBY CONCEPT · ${escapeHtml(categoryLabel.toUpperCase())}</span><h2 id="casino-preview-title">${escapeHtml(game.name)}</h2><p id="casino-preview-description">This is a clickable visual mockup to preview a casino game detail view. No game is connected, and nothing can be played or wagered.</p><div class="casino-preview-status"><span aria-hidden="true">i</span> Demo concept only · no provider connected</div><button class="casino-preview-done" type="button" data-casino-preview-close>Close preview</button></div>
    </section>
  </div>`;
}

function casinoFilterPanelTemplate(category) {
  if (!state.casinoFilterPanelOpen) return '';
  const filterLink = ({ id, label, icon }) => `<a class="casino-nav-item ${category === id ? 'active' : ''}" href="/casino?category=${encodeURIComponent(id)}" data-link ${category === id ? 'aria-current="page"' : ''}><span aria-hidden="true">${icon}</span><b>${escapeHtml(label)}</b></a>`;
  return `<div class="sports-filter-overlay casino-filter-overlay" data-casino-filter-overlay>
    <section class="sports-filter-panel casino-filter-panel" role="dialog" aria-modal="true" aria-labelledby="casino-filter-title">
      <header><span></span><h2 id="casino-filter-title">Casino</h2><button type="button" data-casino-filter-close aria-label="Close casino filters">×</button></header>
      <div class="sports-filter-panel-scroll">
        <div class="sports-filter-main casino-filter-main" aria-label="Your games">${casinoShortcuts.map(filterLink).join('')}</div>
        <div class="sports-filter-panel-divider"></div>
        <h3>Casino games</h3>
        <div class="casino-filter-list">${filterLink({ id: 'all-games', label: 'All Games', icon: '◈' })}${casinoCategories.map(filterLink).join('')}</div>
      </div>
    </section>
  </div>`;
}

function casinoTemplate() {
  const category = new URLSearchParams(window.location.search).get('category') || 'all-games';
  const shortcut = casinoShortcuts.find((item) => item.id === category);
  const selectedCategory = casinoCategories.find((item) => item.id === category);
  const title = shortcut?.label || selectedCategory?.label || 'All Games';
  const collectionIds = casinoDemoCollections[category];
  const demoGames = collectionIds
    ? casinoDemoGames.filter((game) => collectionIds.includes(game.id))
    : selectedCategory
      ? casinoDemoGames.filter((game) => game.category === selectedCategory.id)
      : casinoDemoGames;
  const catalogueContent = collectionIds
    ? `<section class="casino-game-section"><header><div><span>DEMO COLLECTION</span><h2>${escapeHtml(title)} concepts</h2></div><small>${demoGames.length} sample cards</small></header><div class="casino-game-grid">${demoGames.map(casinoDemoGameCard).join('')}</div></section>`
    : category === 'all-games'
      ? `<section class="casino-game-section"><header><div><span>LOBBY PREVIEW</span><h2>Featured concepts</h2></div><small>Illustrative cards</small></header><div class="casino-game-grid casino-featured-grid">${casinoDemoGames.slice(0, 4).map(casinoDemoGameCard).join('')}</div></section><section class="casino-game-section"><header><div><span>EXPLORE FORMATS</span><h2>More game concepts</h2></div><small>${casinoDemoGames.length - 4} concepts</small></header><div class="casino-game-grid">${casinoDemoGames.slice(4).map(casinoDemoGameCard).join('')}</div></section>`
      : demoGames.length
        ? `<section class="casino-game-section"><header><div><span>LOBBY PREVIEW</span><h2>${escapeHtml(title)} concepts</h2></div><small>${demoGames.length} illustrative ${demoGames.length === 1 ? 'card' : 'cards'}</small></header><div class="casino-game-grid">${demoGames.map(casinoDemoGameCard).join('')}</div></section>`
        : `<div class="casino-empty casino-shortcut-empty"><div class="casino-empty-mark" aria-hidden="true">♠</div><h2>No demo cards in this category</h2><p>This category is shown for layout preview. Its catalogue depends on the games a future provider actually supplies.</p></div>`;
  const sidebarLink = ({ id, label, icon }) => `<a class="casino-nav-item ${category === id ? 'active' : ''}" href="/casino?category=${encodeURIComponent(id)}" data-link ${category === id ? 'aria-current="page"' : ''}><span aria-hidden="true">${icon}</span><b>${escapeHtml(label)}</b></a>`;
  const quickCategories = [{ id: 'all-games', label: 'All Games', icon: '◈' }, ...casinoCategories];
  const mobileQuickFilters = quickCategories.slice(0, 5);
  return `<main id="main-content" class="shell-width casino-page">
    <div class="casino-layout">
      <aside class="casino-navigation" aria-label="Casino navigation">
        <nav class="casino-shortcuts" aria-label="Your games">${casinoShortcuts.map(sidebarLink).join('')}</nav>
        <div class="casino-nav-divider"></div>
        <h2 class="casino-nav-heading">Casino games</h2>
        <nav class="casino-categories" aria-label="Casino game categories">
          <a class="casino-nav-item ${category === 'all-games' ? 'active' : ''}" href="/casino" data-link ${category === 'all-games' ? 'aria-current="page"' : ''}><span aria-hidden="true">◈</span><b>All Games</b></a>
          ${casinoCategories.map(sidebarLink).join('')}
        </nav>
      </aside>
      <section class="casino-catalogue" aria-labelledby="casino-title">
        <div class="sports-filter-bar casino-filter-bar" aria-label="Quick casino filters">
          <div class="sports-filter-pills" role="tablist" aria-label="Casino categories">${mobileQuickFilters.map(({ id, label, icon }) => `<a class="sports-filter-pill ${category === id ? 'active' : ''}" href="${id === 'all-games' ? '/casino' : `/casino?category=${encodeURIComponent(id)}`}" data-link role="tab" aria-selected="${category === id}" ${category === id ? 'aria-current="page"' : ''}><span aria-hidden="true">${icon}</span><b>${escapeHtml(label)}</b></a>`).join('')}</div>
          <button class="sports-filter-open" type="button" data-casino-filter-open aria-label="Open all casino filters" aria-expanded="${state.casinoFilterPanelOpen}"><i></i><i></i><i></i></button>
        </div>
        <header class="casino-heading"><div><span>CASINO · LOBBY CONCEPT</span><h1 id="casino-title">${escapeHtml(title)}</h1></div><span class="casino-status">No provider connected</span></header>
        <p class="casino-demo-notice" role="note"><strong>UI preview only</strong><span>These fictional cards show how a casino lobby could look. They are not real provider games and cannot be opened or played.</span></p>
        ${catalogueContent}
      </section>
    </div>
    ${casinoPreviewTemplate(casinoDemoGames.find((game) => game.id === state.casinoPreviewId))}
    ${casinoFilterPanelTemplate(category)}
  </main>`;
}

function runSearch(query, { limit } = {}) {
  const q = query.trim().toLowerCase();
  if (!q) return { matches: [], groups: [], people: [], sports: [] };
  let matches = events.filter((event) => `${event.home} ${event.away} ${event.league} ${event.country}`.toLowerCase().includes(q));
  let groups = state.groups.filter((group) => `${group.name} ${group.description}`.toLowerCase().includes(q));
  const peopleByHandle = new Map();
  state.groups.forEach((group) => {
    (group.members || []).forEach((member) => {
      if (!`${member.name} ${member.handle}`.toLowerCase().includes(q)) return;
      if (!peopleByHandle.has(member.handle)) peopleByHandle.set(member.handle, { ...member, groups: [] });
      peopleByHandle.get(member.handle).groups.push(group);
    });
  });
  let people = Array.from(peopleByHandle.values());
  let sports = [...sportsFilters, ...africaSportsCatalogue.flatMap((item) => [item, ...(item.children || [])])]
    .filter((sport, index, all) => all.findIndex((item) => item.id === sport.id) === index)
    .filter((sport) => `${sport.label} ${sport.id}`.toLowerCase().includes(q));
  if (limit) {
    matches = matches.slice(0, limit);
    groups = groups.slice(0, limit);
    people = people.slice(0, limit);
    sports = sports.slice(0, limit);
  }
  return { matches, groups, people, sports };
}

function searchMatchRowTemplate(event) {
  const participantLogos = `<span class="search-match-logos" aria-hidden="true">${participantBadge(event, 'home')}${participantBadge(event, 'away')}</span>`;
  return `<a class="search-result-row" href="/event/${escapeHtml(event.id)}" data-link>
    ${participantLogos}
    <div><strong>${escapeHtml(event.home)} <em>vs</em> ${escapeHtml(event.away)}</strong><small>${escapeHtml(event.league)}</small></div>
  </a>`;
}

function searchGroupRowTemplate(group) {
  return `<a class="search-result-row" href="/social/group/${escapeHtml(group.id)}" data-link>
    <div class="group-badge">${escapeHtml(group.name.charAt(0))}</div>
    <div><strong>${escapeHtml(group.name)}</strong><small>${group.memberCount} members${group.visibility === 'private' ? ' · Private' : ''}</small></div>
  </a>`;
}

function searchPersonRowTemplate(person) {
  const groupNames = person.groups.map((group) => escapeHtml(group.name)).join(', ');
  return `<a class="search-result-row" href="/social/group/${escapeHtml(person.groups[0]?.id || '')}" data-link>
    <div class="avatar-sm ${avatarGradientClass(person.id || person.name)}">${escapeHtml(person.name.charAt(0))}</div>
    <div><strong>${escapeHtml(person.name)}</strong><small>${escapeHtml(person.handle)} · ${groupNames}</small></div>
  </a>`;
}

function searchSportRowTemplate(sport) {
  return `<a class="search-result-row search-sport-row" href="/sports?category=${encodeURIComponent(sport.id)}" data-link><span class="search-sport-icon" aria-hidden="true">${sport.icon}</span><div><strong>${escapeHtml(sport.label)}</strong><small>Sports category</small></div></a>`;
}

function searchQuickSportsTemplate() {
  const quickSports = [sportsFilters[0], ...africaSportsCatalogue];
  const topMatches = events.filter((event) => event.status === 'live' || event.status === 'scheduled').slice(0, 6);
  return `<div class="search-quick-section"><small>Categories</small><div class="search-quick-sports" aria-label="Browse sports">${quickSports.map((sport) => `<a href="/sports?category=${encodeURIComponent(sport.id)}" data-link><span class="${sport.id === 'live' ? 'live-dot' : ''}" aria-hidden="true">${sport.id === 'live' ? '' : sport.icon}</span><b>${escapeHtml(sport.label)}</b></a>`).join('')}</div></div><div class="search-quick-section"><small>Top matches</small><div class="search-quick-matches" aria-label="Top matches">${topMatches.map((event) => `<a href="/event/${escapeHtml(event.id)}" data-link><strong>${escapeHtml(event.home)}</strong><em>vs</em><strong>${escapeHtml(event.away)}</strong><small>${escapeHtml(event.league)}</small></a>`).join('')}</div></div>`;
}

function searchDropdownTemplate(query) {
  const trimmed = query.trim();
  if (!trimmed) return searchQuickSportsTemplate();
  const { matches, groups, people, sports } = runSearch(trimmed, { limit: 4 });
  if (!matches.length && !groups.length && !people.length && !sports.length) {
    return `<div class="search-dropdown-empty">No results for “${escapeHtml(trimmed)}”</div>`;
  }
  const section = (label, rows) => rows.length ? `<div class="search-dropdown-group"><span>${label}</span>${rows.join('')}</div>` : '';
  return `${section('Matches', matches.map(searchMatchRowTemplate))}${section('Sports', sports.map(searchSportRowTemplate))}${section('Groups', groups.map(searchGroupRowTemplate))}${section('People', people.map(searchPersonRowTemplate))}<a class="search-dropdown-footer" href="/search?q=${encodeURIComponent(trimmed)}" data-link>See all results for “${escapeHtml(trimmed)}” →</a>`;
}

function searchTemplate() {
  const params = new URLSearchParams(window.location.search);
  const query = (params.get('q') || '').trim();
  const { matches, groups, people, sports } = runSearch(query);
  const total = matches.length + groups.length + people.length + sports.length;
  return `<main id="main-content" class="shell-width simple-page search-page">
    ${query ? `<div class="page-title"><span>${t('Search results')}</span><h1>“${escapeHtml(query)}”</h1><p>${total} results from synthetic demo data</p></div>` : ''}
    ${!query
      ? `<section class="mobile-search-page-panel"><form class="mobile-search-page-form" data-search-form role="search"><div class="mobile-search-page-control"><span aria-hidden="true">⌕</span><input name="q" data-search-input aria-label="Search matches, teams, leagues" placeholder="Search matches, teams, leagues" autocomplete="off" autofocus /><kbd>/</kbd></div><div class="search-dropdown open">${searchQuickSportsTemplate()}</div></form></section>`
      : total === 0
        ? `<div class="empty-state"><h2>${t('No matches found')}</h2><p>Try a team, league, group or person's name.</p><a href="/" data-link>${t('Back to home')}</a></div>`
      : `${matches.length ? `<section class="search-section"><h2>Matches <span>${matches.length}</span></h2><div class="result-grid">${matches.map(eventCardTemplate).join('')}</div></section>` : ''}
         ${groups.length ? `<section class="search-section"><h2>Groups <span>${groups.length}</span></h2><div class="search-result-list">${groups.map(searchGroupRowTemplate).join('')}</div></section>` : ''}
         ${sports.length ? `<section class="search-section"><h2>Sports <span>${sports.length}</span></h2><div class="search-result-list">${sports.map(searchSportRowTemplate).join('')}</div></section>` : ''}
         ${people.length ? `<section class="search-section"><h2>People <span>${people.length}</span></h2><div class="search-result-list">${people.map(searchPersonRowTemplate).join('')}</div></section>` : ''}`}
  </main>`;
}

function eventSeed(id) {
  return [...id].reduce((total, character, index) => total + character.charCodeAt(0) * (index + 7), 0);
}

function eventProbabilities(event) {
  return impliedProbabilities(event);
}

function eventChartPhase(event) {
  if (event.replay && event.replayMinute) return 'live';
  if (['final', 'settled', 'void', 'cancelled'].includes(event.status) || event.resultOutcome) return 'settled';
  if (event.status === 'live') return 'live';
  return 'pre-match';
}

function eventChartEndTime(event) {
  const now = Math.floor(Date.now() / 3600000) * 3600;
  const scheduled = event.scheduledAt ? Math.floor(new Date(event.scheduledAt).getTime() / 3600000) * 3600 : now;
  const suppliedEnd = event.resolvedAt || event.settledAt || event.finishedAt || event.closedAt;
  const resolved = suppliedEnd ? Math.floor(new Date(suppliedEnd).getTime() / 3600000) * 3600 : now;
  if (eventChartPhase(event) === 'pre-match' && Number.isFinite(scheduled)) return Math.min(now, scheduled);
  if (eventChartPhase(event) === 'settled' && Number.isFinite(resolved)) return Math.min(now, resolved);
  return now;
}

function demoProbabilityHistory(event) {
  const seed = eventSeed(event.id);
  const current = eventProbabilities(event);
  const pointCount = 721;
  const stepSeconds = 60 * 60;
  const endTime = eventChartEndTime(event);
  const phase = eventChartPhase(event);
  const random = (index, salt = 0) => {
    const value = Math.sin((seed + index * 977 + salt * 131) * 12.9898) * 43758.5453;
    return value - Math.floor(value);
  };
  const normalize = (values) => {
    const bounded = values.map((value) => Math.max(3, value));
    const total = bounded.reduce((sum, value) => sum + value, 0);
    return bounded.map((value) => value / total * 100);
  };
  let probabilities = normalize(current.map((value, series) => value + (random(0, series) - .5) * 17));
  const history = [];
  for (let index = 0; index < pointCount; index += 1) {
    const progress = index / (pointCount - 1);
    const updateRate = phase === 'live' ? .56 : .29;
    const shouldUpdate = index === 0 || index === pointCount - 1 || random(index, 8) < updateRate;
    if (shouldUpdate) {
      const jump = random(index, 9) > .93 ? 8.5 : 2.8;
      const pullToCurrent = .045 + progress * .17;
      probabilities = normalize(probabilities.map((value, series) => {
        const shock = (random(index, series + 1) - .5) * jump;
        return value + shock + (current[series] - value) * pullToCurrent;
      }));
    }
    if (index === pointCount - 1) {
      if (phase === 'settled' && event.resultOutcome) {
        probabilities = ['home', 'draw', 'away'].map((key) => key === event.resultOutcome ? 100 : 0);
      } else {
        probabilities = [...current];
      }
    }
    history.push({
      time: endTime - (pointCount - 1 - index) * stepSeconds,
      home: Number(probabilities[0].toFixed(2)),
      draw: Number(probabilities[1].toFixed(2)),
      away: Number(probabilities[2].toFixed(2)),
    });
  }
  return history;
}

function eventChartTemplate(event) {
  const chartToggle = `<div class="event-chart-toggle ${state.showEventGraphs ? 'is-open' : ''}"><button type="button" data-toggle-event-graphs aria-expanded="${state.showEventGraphs}">${state.showEventGraphs ? 'Hide odds graph' : 'Show odds graph'}</button></div>`;
  if (!state.showEventGraphs) return chartToggle;

  const hasVerifiedHistory = Array.isArray(event.probabilityHistory) && event.probabilityHistory.length > 1;
  const observedHistory = event.historyKind === 'observed' && hasVerifiedHistory;
  const historyLabel = observedHistory ? 'Observed sportsbook snapshots' : hasVerifiedHistory ? (event.historySource || 'Recorded sportsbook odds') : 'Demo price history';
  const allHistory = event.probabilityHistory || (hasExternalSportsData() ? [] : demoProbabilityHistory(event));
  if (allHistory.length < 2) {
    const current = eventProbabilities(event);
    const labels = [[event.home, current[0], 'home'], [t('Draw'), current[1], 'draw'], [event.away, current[2], 'away']]
      .filter(([, , key]) => outcomeKeysFor(event).includes(key))
      .map(([name, value, key]) => `<div><i style="--series:${outcomeColors[key]}"></i><span>${escapeHtml(name)}</span><strong>${value == null ? '—' : `${Math.round(value)}%`}</strong></div>`).join('');
    const status = event.historyKind === 'observed' ? 'Waiting for a second sportsbook snapshot' : 'No recorded price history yet';
    return `${chartToggle}<section class="event-chart-card chart-empty" aria-labelledby="odds-movement-title"><div class="event-section-head"><div><span>Probability history</span><h2 id="odds-movement-title">Probability movement</h2></div><div class="chart-ranges" aria-label="Chart range">${['1D', '1W', '1M', 'ALL'].map((range) => `<button class="${state.chartRange === range ? 'active' : ''}" type="button" data-chart-range="${range}">${range === 'ALL' ? t('All') : range}</button>`).join('')}</div></div><div class="chart-legend">${labels}</div><div class="event-chart chart-unavailable" role="img" aria-label="Empty probability movement chart"><strong>${status}</strong><span>The chart will populate when the backend records changing market prices.</span></div><p>This panel stays visible while real price history is being collected. No synthetic movement is being shown.</p></section>`;
  }
  const phase = eventChartPhase(event);
  const rangeSeconds = { '1D': 86400, '1W': 604800, '1M': 2592000 }[state.chartRange];
  const latestTime = allHistory.at(-1)?.time;
  const chartDate = latestTime ? new Intl.DateTimeFormat(state.locale === 'am' ? 'am-ET' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(latestTime * 1000)) : '';
  const history = rangeSeconds && latestTime ? allHistory.filter((point) => point.time >= latestTime - rangeSeconds) : allHistory;
  const current = eventProbabilities(event);
  const chartTitle = event.replay ? phase === 'settled' ? 'Final recorded odds history' : 'Recorded odds movement'
    : phase === 'live' ? t('Live odds movement') : phase === 'settled' ? t('Final market history') : t('Pre-match probability movement');
  const chartStatus = event.historyKind === 'observed' ? 'Observed since backend start' : event.replay ? `Historical replay · market ${event.marketStatus || 'status unavailable'}` : phase === 'live' ? 'Live · updating with the market' : phase === 'settled' ? 'Final · trading closed' : 'Pre-match · movement until kickoff';
  const labels = [[event.home, current[0], 'home'], [t('Draw'), current[1], 'draw'], [event.away, current[2], 'away']]
    .filter(([, , key]) => outcomeKeysFor(event).includes(key))
    .map(([name, value, key]) => `<div><i style="--series:${outcomeColors[key]}"></i><span>${escapeHtml(name)}</span><strong data-chart-value="${key}">${value == null ? '—' : `${Math.round(value)}%`}</strong></div>`).join('');
  return `${chartToggle}<section class="event-chart-card ${event.status === 'live' ? 'is-live' : ''} ${phase === 'settled' ? 'is-settled' : ''}" aria-labelledby="odds-movement-title">
    <div class="event-section-head"><div><span>${escapeHtml(historyLabel)} · ${chartStatus}</span><h2 id="odds-movement-title">${chartTitle}</h2></div><div class="chart-ranges" aria-label="Chart range">${['1D', '1W', '1M', 'ALL'].map((range) => `<button class="${state.chartRange === range ? 'active' : ''}" type="button" data-chart-range="${range}">${range === 'ALL' ? t('All') : range}</button>`).join('')}</div></div>
    <div class="chart-legend">${labels}</div>
    <div class="event-chart" data-probability-chart data-event-id="${event.id}" data-bet-flow data-history='${escapeHtml(JSON.stringify(history))}' aria-label="${hasVerifiedHistory ? 'Verified' : 'Synthetic demo'} implied probability history for ${escapeHtml(event.home)}, draw and ${escapeHtml(event.away)}"></div>
    <p class="chart-bet-flow-note">${t('Simulated bet flow · fake-money amounts, not user wagers')}</p>
    <div class="event-chart-date"><span aria-hidden="true">◷</span><time datetime="${new Date(latestTime * 1000).toISOString()}">${escapeHtml(chartDate)}</time></div>
    <p>${hasVerifiedHistory ? observedHistory ? 'Observed odds snapshots begin when the backend starts and are held in memory; they are not the bookmaker’s complete historical feed.' : `Recorded odds history. Source: ${escapeHtml(event.historySource || 'sportsbook archive')}.` : 'Synthetic demo history for interface testing only. It is not provider or live market data.'} <a href="https://www.tradingview.com" target="_blank" rel="noreferrer">Charts by TradingView Lightweight Charts</a></p>
  </section>`;
}

function eventMarketTemplate(event) {
  const settlement = eventSettlementState(event);
  const unavailable = Boolean(marketUnavailableMessage(event));
  const replayMarket = event.availableMarkets?.find(market => market.type === 'MATCH_RESULT');
  const probabilities = eventProbabilities(event);
  const rows = [
    ['home', event.home, probabilities[0]],
    ['draw', t('Draw'), probabilities[1]],
    ['away', event.away, probabilities[2]],
  ];
  return `<section class="event-market-board ${event.replay ? 'is-recorded' : ''} ${event.status === 'live' ? 'is-live' : ''} ${settlement ? 'is-settled' : ''}" aria-label="${t('Match result')}">${settlement ? `<header class="settled-market-banner"><strong>${settlement.status === 'void' ? 'Market voided' : 'Final result recorded'}</strong><span>${escapeHtml(formatMatchScore(settlement.score))} · New bets are closed</span></header>` : marketUnavailableNotice(event)}${rows.filter(([key]) => outcomeKeysFor(event).includes(key)).map(([key, label, probability]) => {
    const replaySelection = replayMarket?.selections.find(selection => selection.outcome === key);
    const selected = state.focusedMarket?.eventId === event.id && state.focusedMarket?.outcome === key && (replayMarket ? state.focusedMarket?.marketId === replayMarket.id && state.focusedMarket?.selectionId === replaySelection?.id : !state.focusedMarket?.marketId);
    const isWinner = settlement?.outcome === key;
    const outcomeUnavailable = unavailable || Boolean(replayMarket && (!replayMarket.active || !(replaySelection?.odds > 1)));
    const selectionState = eventMarketSelectionState({
      settlement,
      isWinner,
      unavailable: outcomeUnavailable,
      label: escapeHtml(label),
      odds: event.odds[key],
    });
    const replayAttributes = replayMarket && replaySelection ? `data-market-id="${escapeHtml(replayMarket.id)}" data-selection-id="${escapeHtml(replaySelection.id)}" data-selection-label="${escapeHtml(replaySelection.label)}" data-market-label="${escapeHtml(replayMarket.label)}" data-market-type="${escapeHtml(replayMarket.type)}" data-period="${escapeHtml(replayMarket.period)}" data-line="${replayMarket.line ?? ''}"` : '';
    return `<div class="event-market-row outcome-${key} ${isWinner ? 'is-winner' : ''}">${participantBadge(event, key)}<strong>${escapeHtml(label)}</strong><b>${probability == null ? '—' : `${Math.round(probability)}%`}</b><em>${Number(event.odds[key]) > 1 ? `${Number(event.odds[key]).toFixed(2)}x` : '—'}</em><button class="${selected ? 'selected' : ''} ${settlement || outcomeUnavailable ? 'is-closed' : ''}" type="button" data-select-event="${event.id}" data-outcome="${key}" ${replayAttributes} aria-pressed="${selected}" ${selectionState.disabled ? 'disabled aria-disabled="true"' : ''}>${selectionState.buttonLabel}</button></div>`;
  }).join('')}</section>`;
}

function eventPositionDetailsTemplate(event) {
  const activeStatuses = ['pending', 'open', 'live', 'under_review'];
  const positions = state.bets.filter((bet) => activeStatuses.includes(bet.status) && bet.eventId === event.id);
  if (!positions.length || !state.positionDetailBetId) return '';
  const bet = positions.find((item) => item.id === state.positionDetailBetId);
  if (!bet) return '';
  const samePosition = positions.filter((item) => item.outcome === bet.outcome && (item.marketId || null) === (bet.marketId || null) && (item.selectionId || null) === (bet.selectionId || null));
  const stake = samePosition.reduce((total, item) => total + Number(item.stake || 0), 0);
  const potentialReturn = samePosition.reduce((total, item) => total + Number(item.potentialReturn || 0), 0);
  const current = samePosition.reduce((total, item) => {
    const valuation = positionValuation(item, event);
    return total + Number(valuation.current ?? item.currentValue ?? item.stake ?? 0);
  }, 0);
  const pnl = current - stake;
  const pnlPercent = stake ? Math.round((pnl / stake) * 100) : 0;
  const selectionLabel = bet.selectionLabel || outcomeLabel(bet.outcome);
  const entryOdds = stake ? potentialReturn / stake : Number(bet.odds || 1);
  const entryPrice = Math.round((1 / Math.max(1, entryOdds)) * 100);
  const tone = pnl >= 0 ? 'positive' : 'negative';
  return `<section class="event-position-details" data-position-details aria-labelledby="position-details-title">
    <nav class="position-detail-tabs" aria-label="Position details"><button class="active" type="button" id="position-details-title">Your position</button></nav>
    <div class="position-detail-body">
      <div class="position-detail-current"><span>Current value · ${escapeHtml(selectionLabel)}${samePosition.length > 1 ? ` · ${samePosition.length} entries` : ''}</span><strong>${currency(current)}</strong><b class="${tone}">${pnl >= 0 ? '▲' : '▼'} ${pnl >= 0 ? '+' : '−'}${currency(Math.abs(pnl))} (${pnlPercent}%)</b><div class="position-detail-actions"><button type="button" data-open-share-composer="${escapeHtml(event.id)}" data-share-bet-id="${escapeHtml(bet.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10v-6"/></svg><span>Share</span></button></div></div>
      <div class="position-detail-metrics"><div><span>Total cost</span><strong>${currency(stake)}</strong></div><div><span>Potential return</span><strong>${currency(potentialReturn)}</strong></div><div class="position-detail-meter"><div><span>Avg entry price</span><strong>${entryPrice}¢</strong></div><i><em style="width:${Math.max(4, Math.min(100, entryPrice))}%"></em></i></div><div><span>Realized</span><strong>${currency(0)}</strong></div></div>
    </div>
  </section>`;
}

function eventStats(event) {
  const seed = eventSeed(event.id);
  return [
    ['Possession', 44 + seed % 13, 0],
    ['Shots', 6 + seed % 8, 5 + (seed >> 2) % 8],
    ['Shots on target', 2 + seed % 5, 1 + (seed >> 3) % 5],
    ['Corners', 2 + (seed >> 1) % 7, 2 + (seed >> 4) % 7],
  ].map(([label, home, away]) => [label, home, away || (100 - home)]);
}

function eventCenterTemplate(event) {
  const stats = eventStats(event);
  const seed = eventSeed(event.id);
  const timeline = event.replay
    ? [...(event.replayMinute ? [['0′', 'Kickoff']] : []), ...(event.matchEvents || []).map(item => [item.time, `${item.player} · ${item.outcome === 'home' ? event.home : event.away}`])]
    : event.status === 'live'
    ? [[event.startsAt.replace('Live · ', ''), 'Match is live'], ['45′', 'Second half started'], [`${18 + seed % 20}′`, `${event.home} attacking spell`], ['0′', 'Kickoff']]
    : [['Now', 'Market prices updated'], ['Earlier', `${event.home} and ${event.away} confirmed for this fixture`], ['Opening', 'Synthetic market opened']];
  const overview = event.replay
    ? `<div class="event-overview-grid replay-event-overview"><div class="event-form"><span>Recorded match replay</span><h3>${event.status === 'final' ? 'Full time' : event.replayMinute ? `Minute ${escapeHtml(event.replayMinute)}` : 'Pre-match'}</h3><p>Odds and probability history replay from ${escapeHtml(event.historySource || 'the recorded sportsbook archive')}. Match score changes use the sourced goal timeline.</p><div><span>${escapeHtml(event.country)}</span><span>${escapeHtml(event.oddsSource || 'Recorded odds')}</span><span>Fake-money bets</span></div></div></div>`
    : `<div class="event-overview-grid"><div class="event-stat-list">${stats.map(([label, home, away], index) => {
    const total = Number(home) + Number(away);
    const homeWidth = label === 'Possession' ? Number(home) : Number(home) / total * 100;
    return `<div class="event-stat"><span><b>${home}${index ? '' : '%'}</b>${label}<b>${away}${index ? '' : '%'}</b></span><i><em style="width:${homeWidth}%"></em></i></div>`;
  }).join('')}</div><div class="event-form"><span>${t('Match context')}</span><h3>${event.status === 'live' ? t('Live match center') : t('Pre-match overview')}</h3><p>${event.status === 'live' ? 'Score, timing and statistics are synthetic placeholders for the future licensed data feed.' : `Kickoff is listed as ${escapeHtml(event.startsAt)}. Prices and team information are synthetic for product testing.`}</p><div><span>${escapeHtml(event.country)}</span><span>${event.markets} ${t('markets')}</span><span>1X2</span></div></div></div>`;
  const timelinePanel = `${event.replay && event.matchEventSourceUrl ? `<p class="replay-event-source">Goal timeline · <a href="${escapeHtml(event.matchEventSourceUrl)}" target="_blank" rel="noreferrer">${escapeHtml(event.matchEventSource)}</a></p>` : ''}${timeline.length ? `<div class="event-timeline">${timeline.map(([time, text], index) => `<div><time>${escapeHtml(time)}</time><i class="${index === 0 ? 'active' : ''}"></i><span>${escapeHtml(text)}</span></div>`).join('')}</div>` : `<p class="event-replay-empty">${event.replayMinute ? 'No goals recorded yet.' : 'Goal events will appear when the match clock reaches them.'}</p>`}`;
  const statsPanel = `<div class="event-stats-table"><div><span>Team</span><span>Form</span><span>Rating</span></div><div><strong>${escapeHtml(event.home)}</strong><span class="form-dots"><i class="win"></i><i class="win"></i><i></i><i class="loss"></i><i class="win"></i></span><b>${(6.5 + seed % 20 / 10).toFixed(1)}</b></div><div><strong>${escapeHtml(event.away)}</strong><span class="form-dots"><i></i><i class="win"></i><i class="loss"></i><i class="win"></i><i></i></span><b>${(6.3 + (seed >> 2) % 20 / 10).toFixed(1)}</b></div></div>`;
  const content = state.eventTab === 'timeline' ? timelinePanel : state.eventTab === 'stats' ? event.replay ? '<p class="event-replay-empty">This recording does not include verified match statistics.</p>' : statsPanel : overview;
  return `<section class="event-center-card"><div class="event-tabs" role="tablist">${[['overview', 'Overview'], ['timeline', event.replay ? 'Match events' : 'Timeline'], ['stats', 'Stats']].map(([id, label]) => `<button class="${state.eventTab === id ? 'active' : ''}" type="button" data-event-tab="${id}" role="tab" aria-selected="${state.eventTab === id}">${t(label)}</button>`).join('')}</div><div class="event-tab-content">${content}</div></section>`;
}

function moreMarketsTemplate(event) {
  const markets = (event.availableMarkets || []).filter(market => market.type !== 'MATCH_RESULT');
  if (!event.replay || !markets.length) return '';
  const closed = event.status === 'final' || event.status === 'void';
  const categories = [
    ['DOUBLE_CHANCE', 'Double chance'], ['DRAW_NO_BET', 'Draw no bet'],
    ['BOTH_TEAMS_TO_SCORE', 'Both teams to score'], ['TOTAL_GOALS', 'Total goals'],
    ['TEAM_TOTAL_GOALS_HOME', `${event.home} · team goals`], ['TEAM_TOTAL_GOALS_AWAY', `${event.away} · team goals`],
  ].map(([type, label]) => ({ type, label, markets: markets.filter(market => market.type === type) })).filter(group => group.markets.length);
  const card = market => {
    const validPrices = market.selections.map(selection => Number(selection.odds) > 1 ? 1 / Number(selection.odds) : 0);
    const total = validPrices.reduce((sum, price) => sum + price, 0);
    const closedMarket = closed || !market.active;
    return `<article class="prediction-market-card ${closedMarket ? 'is-unavailable' : ''}">
      <header><strong>${escapeHtml(market.label)}</strong><span class="prediction-market-status ${market.active && !closed ? 'is-open' : ''}"><i></i>${closed ? 'Final' : market.active ? 'Open' : market.status === 'suspended' ? 'Suspended' : 'Unavailable'}</span></header>
      <div class="prediction-outcomes">${market.selections.map((selection, index) => {
        const selected = state.focusedMarket?.eventId === event.id && state.focusedMarket?.marketId === market.id && state.focusedMarket?.selectionId === selection.id;
        const price = Number(selection.odds);
        const probability = total && validPrices[index] ? Math.round(validPrices[index] / total * 100) : null;
        const result = ({ WIN: 'Won', LOSE: 'Lost', PUSH: 'Push', CANCELLED: 'Void' })[selection.result];
        const disabled = closedMarket || !(price > 1);
        return `<button type="button" class="prediction-outcome ${selected ? 'selected' : ''} ${disabled ? 'is-closed' : ''}" data-select-event="${escapeHtml(event.id)}" data-outcome="${escapeHtml(selection.outcome)}" data-market-id="${escapeHtml(market.id)}" data-selection-id="${escapeHtml(selection.id)}" data-selection-label="${escapeHtml(selection.label)}" data-market-label="${escapeHtml(market.label)}" data-market-type="${escapeHtml(market.type)}" data-period="${escapeHtml(market.period)}" data-line="${market.line ?? ''}" aria-pressed="${selected}" ${disabled ? 'disabled aria-disabled="true"' : ''}><span>${escapeHtml(selection.label)}</span><strong>${probability == null ? '—' : `${probability}%`}</strong><small>${result || (price > 1 ? `${price.toFixed(2)}x odds` : 'No recorded price')}</small></button>`;
      }).join('')}</div>
    </article>`;
  };
  return `<section class="more-markets-card prediction-markets" aria-label="Additional recorded match markets">
    <div class="event-section-head"><div><span>HISTORICAL ${escapeHtml(event.oddsSource || 'SPORTSBOOK')} · ${markets.length} MARKETS</span><h2>More markets</h2></div><small class="prediction-market-method">Implied probability · decimal odds</small></div>
    <p class="prediction-market-note">Recorded prices only. Probabilities are normalized—not exchange prices.</p>
    ${categories.map(group => `<details class="prediction-market-group" data-market-group-id="${escapeHtml(`${event.id}:${group.type}`)}"><summary><h3>${escapeHtml(group.label)}</h3><span>${group.markets.length} ${group.markets.length === 1 ? 'market' : 'markets'}</span><i aria-hidden="true"></i></summary><div class="prediction-market-grid">${group.markets.map(card).join('')}</div></details>`).join('')}
  </section>`;
}

function historicalReplayNotice(event) {
  if (!event?.replay) return '';
  const marketCount = Number(event.markets || event.availableMarkets?.length || 0);
  const quoteTime = event.replayTime ? formatFullTimestamp(event.replayTime) : 'recorded timestamp unavailable';
  return `<aside class="historical-replay-notice" role="status" aria-label="Temporary historical replay data">
    <div><strong>Temporary historical replay</strong><span>Recorded ${escapeHtml(event.oddsSource || 'bookmaker')} quotes · ${marketCount} available markets</span></div>
    <small>Price snapshot · ${escapeHtml(quoteTime)} · fake-money testing only</small>
  </aside>`;
}

function eventTemplate(id) {
  const event = eventById(id);
  if (!event) return notFoundTemplate();
  const settlement = eventSettlementState(event);
  return `<main id="main-content" class="shell-width event-page">${featuredReplayControlsTemplate(id)}<div class="event-layout"><section class="event-detail">
    <section class="event-hero ${settlement ? 'is-final' : event.status === 'live' ? 'is-live' : 'is-scheduled'}">
      <div class="event-hero-top">
        <div class="event-breadcrumb"><a class="back-link" href="/sports" data-link><i aria-hidden="true">←</i><b>${escapeHtml(event.sport === 'Soccer' ? t('Football') : event.sport || t('Football'))}</b></a><span>· ${escapeHtml(event.country)} · ${escapeHtml(event.league)}</span></div>
        <div class="event-share-actions">
          <button type="button" data-share-event data-share-title="${escapeHtml(`${event.home} vs ${event.away}`)}" aria-label="Share event" title="Share event"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg></button>
          <button type="button" data-copy-event aria-label="Copy event link" title="Copy event link"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 13.4a4 4 0 0 0 5.7 0l2.1-2.1a4 4 0 0 0-5.7-5.7l-1.2 1.2M13.4 10.6a4 4 0 0 0-5.7 0l-2.1 2.1a4 4 0 0 0 5.7 5.7l1.2-1.2"/></svg></button>
        </div>
      </div>
      <h1>${escapeHtml(event.home)} <em>vs</em> ${escapeHtml(event.away)}</h1>
      ${eventLiveMarketHeader(event)}
    </section>
    ${historicalReplayNotice(event)}
    ${eventChartTemplate(event)}
    ${eventMarketTemplate(event)}
    ${moreMarketsTemplate(event)}
    ${eventPositionDetailsTemplate(event)}
  </section>${railTemplate({ event })}</div></main>`;
}

function authTemplate(kind) {
  const signup = kind === 'signup';
  const requestedReturn = new URLSearchParams(window.location.search).get('returnTo') || '';
  const returnTo = requestedReturn.startsWith('/') && !requestedReturn.startsWith('//') ? requestedReturn : '/';
  const hasSavedBet = state.selected.length > 0 && returnTo !== '/';
  return `<main id="main-content" class="shell-width simple-page auth-page"><section><span>Rovva demo</span><h1>${t(signup ? 'Sign up' : 'Log in')}</h1><p>${hasSavedBet ? 'Your bet slip and stake are saved. Continue to return to the same bet.' : 'Use Google, Apple or an Ethiopian phone number to enter the fake-money simulation.'}</p><button class="auth-page-open" type="button" data-auth-open="${signup ? 'signup' : 'login'}">Continue to Rovva</button><a href="${escapeHtml(returnTo)}" data-link>${hasSavedBet ? '← Back to bet' : t('Back to home')}</a></section></main>`;
}

function walletActivityTabTemplate() {
  const ledger = ledgerTransactions();
  const filteredTransactions = ledger.filter((transaction) => state.transactionFilter === 'all' || transactionPresentation(transaction).group === state.transactionFilter);
  const filters = [['all', 'All'], ['deposits', 'Deposits'], ['withdrawals', 'Withdrawals'], ['bets', 'Bets'], ['winnings', 'Winnings'], ['refunds', 'Refunds']];
  const transactions = filteredTransactions.length
    ? `<div class="transaction-list">${filteredTransactions.map((transaction) => {
        const presentation = transactionPresentation(transaction);
        const [statusClass, statusLabel] = walletTransactionStatus(transaction);
        return `<button class="wallet-transaction" type="button" data-transaction-detail="${escapeHtml(transaction.id)}">
          <span class="transaction-icon ${presentation.tone}">${presentation.icon}</span>
          <span class="transaction-copy"><strong>${escapeHtml(presentation.title)}</strong><small>${escapeHtml(formatTimestamp(transaction.createdAt))} · ${escapeHtml(transaction.id)}</small></span>
          <span class="transaction-status ${statusClass}">${escapeHtml(statusLabel)}</span>
          <span class="transaction-amount ${presentation.tone}"><strong>${transaction.unpostedSimulation ? `${currency(transaction.requestedAmount)} requested` : `${Number(transaction.amount) >= 0 ? '+' : '−'}${currency(Math.abs(transaction.amount))}`}</strong><small>${transaction.unpostedSimulation ? 'No balance change' : `Balance ${currency(transaction.closingBalance)}`}</small></span>
          <i aria-hidden="true">›</i>
        </button>`;
      }).join('')}</div>`
    : `<div class="wallet-empty"><strong>No ${state.transactionFilter === 'all' ? '' : state.transactionFilter} transactions</strong><p>Wallet movements will appear here with a complete receipt.</p></div>`;
  return `<section class="wallet-integrated-view" aria-label="Wallet activity">
    <header class="wallet-ledger-head"><div><h2>Wallet activity</h2><p>${filteredTransactions.length} ${state.transactionFilter === 'all' ? 'financial records' : `${state.transactionFilter} records`} · newest first</p></div><button type="button" data-download-statement>Download statement</button></header>
    <nav class="wallet-filters" aria-label="Wallet activity categories">${filters.map(([value, label]) => `<button class="${state.transactionFilter === value ? 'active' : ''}" type="button" data-wallet-filter="${value}" aria-pressed="${state.transactionFilter === value}">${label}</button>`).join('')}</nav>
    ${transactions}
    <p class="wallet-demo-note"><span>● Demo mode</span> Local synthetic records only. No real funds moved.</p>
  </section>`;
}

function protectedAccountTemplate(type) {
  const titles = { '/wallet': 'Wallet', '/my-bets': 'My Bets', '/profile': 'Profile' };
  const title = titles[type] || 'Account';
  if (!state.user) {
    return `<main id="main-content" class="shell-width simple-page protected-page"><section><span>Rovva account</span><h1>${title}</h1><p>Sign in to access your fake-money ${title.toLowerCase()}.</p><button type="button" data-auth-open="login">Sign in to continue</button></section></main>`;
  }
  if (state.accountStatus !== 'ready') {
    return `<main id="main-content" class="shell-width simple-page protected-page"><section role="status"><span>Development account · fake ETB</span><h1>${title}</h1><p>${state.accountStatus === 'loading' ? 'Loading your account…' : 'Your account data could not be loaded. The balances and history below are unavailable.'}</p>${state.accountStatus === 'error' ? '<button type="button" data-retry-account>Retry account sync</button>' : ''}</section></main>`;
  }
  if (type === '/my-bets') {
    const walletTab = state.betTab === 'wallet';
    const tabBets = walletTab ? [] : state.bets.filter((bet) => state.betTab === 'open' ? ['open', 'live', 'under_review'].includes(bet.status) : state.betTab === 'orders' ? ['pending'].includes(bet.status) : isSettledBetStatus(bet.status));
    const historyFiltered = state.betTab === 'settled' && state.betHistoryFilter !== 'all'
      ? tabBets.filter((bet) => bet.status === state.betHistoryFilter)
      : tabBets;
    const filteredBets = sortBets(historyFiltered, state.betSort);
    const activeBets = state.bets.filter((bet) => ['pending', 'open', 'live', 'under_review'].includes(bet.status));
    const openStake = activeBets.reduce((total, bet) => total + Number(bet.stake || 0), 0);
    const potentialReturns = activeBets.reduce((total, bet) => total + Number(bet.potentialReturn || 0), 0);
    const settledReturns = state.bets.filter((bet) => ['won', 'void', 'cashed_out'].includes(bet.status)).reduce((total, bet) => total + betReturnedAmount(bet), 0);
    const emptyState = `<section class="bets-empty"><div>◎</div><h2>${state.betTab === 'open' ? 'No active positions' : state.betTab === 'orders' ? 'No open orders' : 'No history yet'}</h2><p>${state.betTab === 'open' ? 'Your accepted positions will appear here with their current value and potential return.' : state.betTab === 'orders' ? 'Pending orders will appear here before they become positions.' : 'Completed, voided and corrected bets will remain here as your permanent demo history.'}</p><a href="/sports/football" data-link>Explore football</a></section>`;
    const desktopTable = filteredBets.length
      ? `<div class="bets-table" role="table" aria-label="${state.betTab} demo bets">
          <div class="bets-table-head" role="row"><span>Market</span><span>Entry</span><span>Now</span><span>Cost</span><span>To win</span><span>Current</span><span></span></div>
          ${filteredBets.map((bet) => {
            const returned = betReturnedAmount(bet);
            const returnValue = state.betTab === 'settled' ? returned : bet.potentialReturn;
            const expanded = state.expandedBetId === bet.id;
            const valuation = positionValuation(bet, eventById(bet.eventId));
            const entryPrice = valuation.entry === null ? '—' : `${Math.round(valuation.entry * 100)}¢`;
            return `<article class="bets-table-row ${bet.status}" role="row">
              <div class="bets-market-cell">${participantBadge(eventById(bet.eventId) || bet.eventSnapshot, bet.outcome)}<div><a href="/event/${escapeHtml(bet.eventId)}" data-link>${escapeHtml(bet.home)} <em>vs</em> ${escapeHtml(bet.away)}</a><small>${escapeHtml(bet.selectionLabel)}</small></div></div>
              <span class="bets-price-cell">${entryPrice}</span>
              <span class="bets-price-cell">${valuation.now === null ? '—' : `${Math.round(valuation.now * 100)}¢`}</span>
              <strong class="bets-money-cell">${currency(bet.stake)}</strong>
              <strong class="bets-money-cell">${currency(bet.potentialReturn)}</strong>
              <div class="bets-current-cell" title="Estimated from current market odds; not a sell quote">${valuation.current === null ? '—' : `${currency(valuation.current)} <span class="${valuation.profit > 0 ? 'positive' : valuation.profit < 0 ? 'negative' : ''}">${valuation.profit > 0 ? '▲' : valuation.profit < 0 ? '▼' : ''} ${currency(Math.abs(valuation.profit))}${valuation.percent === null ? '' : ` (${Math.abs(valuation.percent).toFixed(1)}%)`}</span>`}</div>
              ${positionActionsTemplate(bet)}
              ${expanded ? betAuditTemplate(bet) : ''}
            </article>`;
          }).join('')}
        </div>`
      : emptyState;
    const historyDesktopTable = filteredBets.length
      ? `<div class="bets-history-table" role="table" aria-label="Bet history"><div class="bets-history-head" role="row"><span>Market</span><span>Activity</span><span>Value</span><span>Time</span><span></span></div>${filteredBets.map((bet) => {
          const won = bet.status === 'won';
          const lost = bet.status === 'lost';
          const value = won ? betReturnedAmount(bet) : lost ? Number(bet.stake || 0) : bet.status === 'cashed_out' ? betReturnedAmount(bet) : Number(bet.stake || 0);
          const activity = won ? 'Won' : lost ? 'Lost' : bet.status === 'cashed_out' ? 'Sold' : ['void', 'cancelled'].includes(bet.status) ? 'Refunded' : 'Bought';
          const tone = won || bet.status === 'cashed_out' ? 'positive' : lost ? 'negative' : '';
          const valueLabel = won || bet.status === 'cashed_out' ? `+${currency(value)}` : lost ? `−${currency(value)}` : currency(value);
          return `<article class="bets-history-row ${tone}" role="row"><a class="bets-history-market" href="/event/${escapeHtml(bet.eventId)}" data-link><span class="bets-history-icon">${escapeHtml(bet.home.charAt(0))}</span><span><strong>${escapeHtml(bet.home)} <em>vs</em> ${escapeHtml(bet.away)}</strong><small>${escapeHtml(bet.selectionLabel)}</small></span></a><span class="bets-history-activity">${activity}</span><strong class="bets-history-value ${tone}">${valueLabel}</strong><time class="bets-history-time">${relativeTimestamp(bet.settledAt || bet.acceptedAt)}</time><button class="bets-history-share" type="button" data-open-share-composer="${escapeHtml(bet.eventId)}" data-share-bet-id="${escapeHtml(bet.id)}" aria-label="Share position"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg></button></article>`;
        }).join('')}</div>`
      : emptyState;
    const ordersDesktopTable = filteredBets.length
      ? `<div class="bets-orders-table" role="table" aria-label="Open orders"><div class="bets-orders-head" role="row"><span>Market</span><span>Status</span><span>Shares</span><span>Limit price</span><span>Estimated cost</span><span>Expiry</span></div>${filteredBets.map((bet) => `<article class="bets-orders-row" role="row"><a class="bets-history-market" href="/event/${escapeHtml(bet.eventId)}" data-link><span class="bets-history-icon">${escapeHtml(bet.home.charAt(0))}</span><span><strong>${escapeHtml(bet.home)} <em>vs</em> ${escapeHtml(bet.away)}</strong><small>${escapeHtml(bet.selectionLabel)}</small></span></a><span class="bets-order-status">Open</span><span class="bets-order-number">—</span><span class="bets-order-number">${Math.round((1 / Math.max(1, Number(bet.odds || 1))) * 100)}¢</span><strong class="bets-order-number">${currency(bet.stake)}</strong><time class="bets-history-time">${relativeTimestamp(bet.acceptedAt)}</time></article>`).join('')}</div>`
      : emptyState;
    const mobileCards = filteredBets.length
      ? `<div class="bet-ticket-list">${filteredBets.map((bet) => betTicketCardTemplate(bet)).join('')}</div>`
      : emptyState;
    const historyFilters = [['all', 'All'], ['won', 'Won'], ['lost', 'Lost'], ['void', 'Void'], ['cashed_out', 'Cashed out']];
    const sortOptions = [['newest', 'Newest'], ['oldest', 'Oldest'], ['stake', 'Highest stake'], ['return', 'Highest return']];
    return `<main id="main-content" class="shell-width simple-page my-bets-page">
      <aside class="bets-account-sidebar">
        <section class="bets-profile-card"><div class="bets-profile-head"><span class="${userAvatarGradientClass()}">${escapeHtml(state.user.name.charAt(0))}</span><div><h2>${escapeHtml(state.user.name)}</h2><p>Joined recently</p></div></div><button type="button" data-demo-deposit>↓&nbsp; Deposit</button><button type="button" data-demo-withdraw>↑&nbsp; Withdraw</button></section>
        <section class="bets-safety-card"><span>DEMO ACCOUNT</span><h3>Play with clarity.</h3><p>No real money moves here. Every bet, settlement and wallet entry uses synthetic ETB.</p><a href="/responsible-play" data-link>Responsible play →</a></section>
      </aside>
      <section class="bets-portfolio-main">
        ${!walletTab ? `<header class="bets-page-title"><span>Portfolio</span><h1>${currency(Number(state.user.balance) + demoOpenBetsValue())}</h1><p>${activeBets.length ? `${activeBets.length} active position${activeBets.length === 1 ? '' : 's'}` : 'No active positions'}</p><div class="bets-portfolio-metrics"><span><small>24hr</small><strong>${currency(0)}</strong></span><span><small>Cash</small><strong>${currency(state.user.balance)}</strong></span></div></header>` : ''}
        ${!walletTab ? `<header class="bets-mobile-summary">
          <div class="bets-mobile-summary-top">
            <h1>Portfolio</h1>
            <div class="bets-filter-wrap">
              <button type="button" class="bets-filter-button" data-toggle-bet-filters aria-expanded="${state.betFiltersOpen}">Filter <i>${state.betFiltersOpen ? '−' : '▾'}</i></button>
              ${state.betFiltersOpen ? `<div class="bets-filter-panel">
                ${state.betTab === 'settled' ? `<div class="bets-filter-group"><span>Result</span><div class="bets-filter-chips">${historyFilters.map(([value, label]) => `<button type="button" class="${state.betHistoryFilter === value ? 'active' : ''}" data-history-filter="${value}">${label}</button>`).join('')}</div></div>` : ''}
                <div class="bets-filter-group"><span>Sort</span><div class="bets-filter-chips">${sortOptions.map(([value, label]) => `<button type="button" class="${state.betSort === value ? 'active' : ''}" data-bet-sort="${value}">${label}</button>`).join('')}</div></div>
              </div>` : ''}
            </div>
          </div>
          <div class="bets-mobile-summary-stats"><div><small>Available balance</small><strong>${currency(state.user.balance)}</strong></div><div><small>Open stake</small><strong>${currency(openStake)}</strong></div></div>
        </header>
        <section class="bets-summary" aria-label="Betting summary"><article><small>Open stake</small><strong>${currency(openStake)}</strong></article><article><small>Potential return</small><strong>${currency(potentialReturns)}</strong></article><article><small>Available balance</small><strong>${currency(state.user.balance)}</strong></article><article><small>Returned</small><strong>${currency(settledReturns)}</strong></article></section>` : ''}
        <nav class="bets-tabs" aria-label="Portfolio sections">${[['open', 'Positions'], ['orders', 'Orders'], ['settled', 'Bet history'], ['wallet', 'Wallet']].map(([tab, label]) => `<button class="${state.betTab === tab ? 'active' : ''}" type="button" data-bet-tab="${tab}">${label}${tab === 'orders' ? `<span>${state.bets.filter((bet) => bet.status === 'pending').length}</span>` : ''}</button>`).join('')}</nav>
        ${walletTab ? walletActivityTabTemplate() : `<div class="bets-desktop-view">${state.betTab === 'settled' ? historyDesktopTable : state.betTab === 'orders' ? ordersDesktopTable : desktopTable}</div><div class="bets-mobile-view">${mobileCards}</div>`}
      </section>
    </main>`;
  }
  const analytics = profileAnalytics();
  const recentBets = [...state.bets].sort((a, b) => new Date(b.acceptedAt || b.settledAt || 0) - new Date(a.acceptedAt || a.settledAt || 0)).slice(0, 4);
  const joinedGroups = state.groups.filter((group) => group.joined);
  return `<main id="main-content" class="shell-width simple-page account-page profile-dashboard-page">
    <section class="profile-hero"><span class="${userAvatarGradientClass()}">${escapeHtml(state.user.name.charAt(0))}</span><div><small>DEMO ACCOUNT</small><h1>${escapeHtml(state.user.name)}</h1><p>${state.user.identity ? escapeHtml(state.user.identity) : '@demo-player'} · Signed in with ${escapeHtml(state.user.provider)}</p><em>Simulation only · no KYC or real funds connected</em></div><button type="button" data-profile-edit>Edit profile</button></section>
    <section class="profile-stat-grid" aria-label="Account overview"><a href="/wallet" data-link><small>Available balance</small><strong>${currency(state.user.balance)}</strong><span>Open wallet →</span></a><a href="/my-bets" data-link><small>Net profit / loss</small><strong class="${analytics.net >= 0 ? 'positive' : 'negative'}">${analytics.net >= 0 ? '+' : '−'}${currency(Math.abs(analytics.net))}</strong><span>Settled activity →</span></a><a href="/my-bets" data-link><small>Total staked</small><strong>${currency(analytics.totalStake)}</strong><span>${state.bets.length} demo bets →</span></a><a href="/my-bets" data-link><small>Open bets</small><strong>${analytics.active.length}</strong><span>${currency(demoOpenBetsValue())} at stake →</span></a></section>
    <section class="profile-dashboard-grid"><div>${profileChartTemplate(analytics)}<section class="profile-activity panel-card"><header><div><span>RECENT ACTIVITY</span><h2>Account activity</h2></div><a href="/my-bets" data-link>View all bets →</a></header>${recentBets.length ? `<div>${recentBets.map((bet) => `<a href="/event/${escapeHtml(bet.eventId)}" data-link><span class="${bet.status === 'won' ? 'positive' : bet.status === 'lost' ? 'negative' : ''}">${bet.status === 'won' ? '✓' : bet.status === 'lost' ? '×' : '●'}</span><div><strong>${escapeHtml(bet.selectionLabel)}</strong><small>${escapeHtml(bet.home)} vs ${escapeHtml(bet.away)} · ${betStatusLabel(bet.status)}</small></div><b>${currency(bet.stake)}</b></a>`).join('')}</div>` : '<p class="profile-empty">Your accepted demo bets and settlements will appear here.</p>'}</section></div><aside class="profile-side-stack"><section class="profile-insights panel-card"><span>PERFORMANCE</span><h2>Your record</h2><dl><div><dt>Win rate</dt><dd>${analytics.winRate}%</dd></div><div><dt>Average odds</dt><dd>${analytics.averageOdds ? `${analytics.averageOdds.toFixed(2)}x` : '—'}</dd></div><div><dt>Winning bets</dt><dd>${analytics.wins}</dd></div><div><dt>Settled bets</dt><dd>${analytics.settled.length}</dd></div></dl></section><section class="profile-social panel-card"><header><div><span>SQUAD</span><h2>Your groups</h2></div><a href="/social" data-link>Manage →</a></header><strong>${joinedGroups.length} groups joined</strong><p>${joinedGroups.slice(0, 3).map((group) => escapeHtml(group.name)).join(' · ') || 'Join a group to follow picks and conversations.'}</p></section><section class="profile-controls panel-card"><span>ACCOUNT CONTROLS</span><a href="/wallet" data-link>Wallet and transactions <i>›</i></a><a href="/my-bets" data-link>My Bets <i>›</i></a><button type="button" data-demo-deposit>Add demo funds <i>›</i></button><button type="button" data-reset-demo>Reset local demo data <i>›</i></button><button type="button" data-demo-logout>Sign out <i>›</i></button></section></aside></section>
  </main>`;
}

function selectionLabelFor(selection) {
  return selection.selectionLabel || (selection.outcome === 'home' ? selection.home : selection.outcome === 'away' ? selection.away : selection.outcome === 'draw' ? 'Draw' : selection.outcome);
}

function groupLeaderboardRowTemplate(group, rank) {
  const period = state.groupProfitPeriod;
  const profit = Number(group.profit?.[period] ?? 0);
  const members = group.members || [];
  const medal = { 1: '🥇', 2: '🥈', 3: '🥉' }[rank];
  return `<article class="group-leaderboard-row ${escapeHtml(group.tone)}">
    <a class="card-hit-area" href="/social/group/${escapeHtml(group.id)}" data-link aria-label="${escapeHtml(group.name)}"></a>
    <span class="group-rank ${medal ? 'medal' : ''}">${medal || `${String(rank).padStart(2, '0')}.`}</span>
    <div class="group-badge">${escapeHtml(group.name.charAt(0))}</div>
    <div class="group-row-info">
      <strong>${escapeHtml(group.name)}</strong>
      <small>${group.memberCount} members${group.visibility === 'private' ? ' · Private' : ''}</small>
    </div>
    <strong class="group-row-profit ${profit >= 0 ? 'positive' : 'negative'}"><i>${profit >= 0 ? '+' : '−'}</i>${currency(Math.abs(profit))}</strong>
    <div class="group-row-avatars">${members.slice(0, 3).map((member) => `<span class="avatar-sm ${avatarGradientClass(member.id || member.name)}">${escapeHtml(member.name.charAt(0))}</span>`).join('')}</div>
    ${group.joined ? '<span class="group-joined-tag">✓ Joined</span>' : group.visibility === 'public' ? `<button type="button" class="group-join-button" data-join-group="${escapeHtml(group.id)}">Join</button>` : '<span class="group-joined-tag">Private</span>'}
  </article>`;
}

function groupComposerTemplate() {
  return `<form class="group-composer" data-create-group-form>
    <div class="section-head compact"><div><span>New group</span><h2>Start a group</h2></div><button type="button" data-toggle-group-composer aria-label="Close">×</button></div>
    <label>Group name<input type="text" name="name" maxlength="30" placeholder="e.g. Merkato Sharpies" required /></label>
    <label>Description<input type="text" name="description" maxlength="90" placeholder="What is this group about?" /></label>
    <fieldset class="group-visibility-choice">
      <label><input type="radio" name="visibility" value="public" checked /><span><b>Public</b><small>Anyone can find and join it</small></span></label>
      <label><input type="radio" name="visibility" value="private" /><span><b>Private</b><small>Invite link or code only</small></span></label>
    </fieldset>
    <button type="submit" class="social-primary-button">Create group</button>
  </form>`;
}

function groupShareTemplate(group) {
  const url = `${window.location.origin}/social/group/${group.id}?code=${group.code}`;
  const links = groupShareLinks(`Join my group "${group.name}" on Rovva`, url);
  return `<div class="group-share-panel">
    <div class="group-share-row"><span>Invite code</span><strong>${escapeHtml(group.code)}</strong><button type="button" data-copy-text="${escapeHtml(group.code)}" data-copy-message="Invite code copied.">Copy</button></div>
    <div class="group-share-row"><span>Invite link</span><button type="button" data-copy-text="${escapeHtml(url)}" data-copy-message="Invite link copied.">Copy link</button></div>
    <div class="group-share-links">
      <a href="${escapeHtml(links.whatsapp)}" target="_blank" rel="noopener">WhatsApp</a>
      <a href="${escapeHtml(links.telegram)}" target="_blank" rel="noopener">Telegram</a>
      <span>Instagram: paste the copied link into your bio or story.</span>
    </div>
  </div>`;
}

function shareComposerTemplate() {
  const draft = state.shareComposer;
  if (!draft) return '';
  const bet = draft.betId ? state.bets.find((item) => item.id === draft.betId) : null;
  const event = eventById(draft.eventId) || bet?.eventSnapshot;
  if (!event) return '';
  if (bet) return sharePositionTemplate(event, bet);
  const outcome = draft.outcome || bet?.outcome || state.selected.find((selection) => selection.eventId === event.id)?.outcome || 'home';
  const selectionLabel = outcome === 'home' ? event.home : outcome === 'away' ? event.away : 'Draw';
  const currentOdds = Number(event.odds?.[outcome] || bet?.odds || 0);
  const sharedOdds = Number(bet?.odds || currentOdds);
  const settlement = eventSettlementState(event);
  const groups = state.groups.filter((group) => group.joined);
  return `<div class="share-composer-overlay" data-share-composer-overlay><section class="share-composer-modal" role="dialog" aria-modal="true" aria-labelledby="share-composer-title"><header><div><span>SHARE</span><h2 id="share-composer-title">Share this ${event.status === 'live' ? 'live ' : ''}match</h2><p>Send the match context to a group conversation.</p></div><button type="button" data-share-composer-close aria-label="Close share composer">×</button></header><form data-share-form><div class="share-match-preview"><div class="share-match-preview-head"><span>${event.status === 'live' ? '<i></i> Live' : escapeHtml(event.league)}</span><small>${escapeHtml(event.startsAt)}</small></div><strong>${escapeHtml(event.home)} <em>vs</em> ${escapeHtml(event.away)}</strong><div class="share-outcome-picker">${['home', 'draw', 'away'].map((key) => { const label = key === 'home' ? event.home : key === 'away' ? event.away : 'Draw'; const active = key === outcome; return `<button type="button" class="${active ? 'active' : ''}" data-share-outcome="${key}">${escapeHtml(label)} <b>${Number(event.odds?.[key] || 0).toFixed(2)}x</b></button>`; }).join('')}</div><small class="share-current-odds">Current odds · ${Number(currentOdds).toFixed(2)}x${bet && Number(sharedOdds) !== Number(currentOdds) ? ` · Shared at ${Number(sharedOdds).toFixed(2)}x` : ''}</small>${settlement ? `<small class="share-settlement-state">${escapeHtml(settlement.status === 'void' ? 'Market voided' : `Final · ${settlement.label}`)}</small>` : ''}</div><input type="hidden" name="eventId" value="${escapeHtml(event.id)}" /><input type="hidden" name="outcome" data-share-outcome-value value="${escapeHtml(outcome)}" /><label>Message<textarea name="message" maxlength="240" placeholder="Add context for your group…"></textarea></label><label>Confidence<select name="confidence"><option>Medium confidence</option><option>High confidence</option><option>Low confidence</option></select></label><label>Send to<select name="groupId" ${groups.length ? '' : 'disabled'}>${groups.length ? groups.map((group) => `<option value="${escapeHtml(group.id)}">${escapeHtml(group.name)}</option>`).join('') : '<option>No joined groups</option>'}</select></label><div class="share-options"><label><input type="checkbox" name="showStake" /> Show stake</label><span>${bet ? `Bet status · ${escapeHtml(betStatusLabel(bet.status))}` : 'Stake stays hidden by default'}</span></div>${bet ? `<input type="hidden" name="betId" value="${escapeHtml(bet.id)}" /><input type="hidden" name="stake" value="${escapeHtml(bet.stake)}" />` : ''}<button type="submit" class="social-primary-button" ${groups.length ? '' : 'disabled'}>Share</button></form></section></div>`;
}

function sendPositionToSquad(group, position, text) {
  const outcome = position.selection?.outcome;
  const fallback = `${outcome === 'home' ? position.selection?.home : outcome === 'away' ? position.selection?.away : 'This position'} shared with the squad.`;
  const sharedMessage = {
    id: `CHAT-${Date.now().toString(36).toUpperCase()}`,
    groupId: group.id,
    user: state.user?.name || position.user,
    message: text || fallback,
    kind: 'position',
    pick: { selection: { ...position.selection }, stake: position.stake, oddsAtShare: position.selection?.odds, currentOdds: position.selection?.odds, status: position.status, position: { ...position } },
    reactions: { fire: 0, agree: 0 },
    createdAt: new Date().toISOString(),
  };
  if (group.backendId) {
    group.backendChat = [...(group.backendChat || []), sharedMessage];
    shareSquadPosition(group.backendId, position.sourceId, sharedMessage.message).catch((error) => showToast(error.message || 'Could not share position.'));
  } else state.groupChat = [...state.groupChat, sharedMessage];
  state.chatReadAt[group.id] = new Date().toISOString();
  persistGroups();
}

function sharePositionTemplate(event, bet) {
  const selectionLabel = bet.selectionLabel || outcomeLabel(bet.outcome);
  const positionUrl = `${window.location.origin}/event/${encodeURIComponent(event.id)}?position=${encodeURIComponent(bet.id)}`;
  const title = `My position: ${event.home} vs ${event.away}`;
  const toWin = Number(bet.potentialReturn ?? bet.stake * Number(bet.odds || 0));
  return `<div class="share-composer-overlay" data-share-composer-overlay><section class="share-position-modal" role="dialog" aria-modal="true" aria-labelledby="share-position-title"><header><h2 id="share-position-title">Share position</h2><button type="button" data-share-composer-close aria-label="Close share position">×</button></header><div class="share-position-card"><strong class="share-position-status">✓ You bought</strong><div class="share-position-market">${participantBadge(event, bet.outcome)}${escapeHtml(event.home)} vs ${escapeHtml(event.away)}</div><strong class="share-position-outcome">${escapeHtml(selectionLabel)}</strong><div class="share-position-brand"><span>R</span><b>Rovva</b></div><div class="share-position-row"><span>Cost</span><strong>${currency(bet.stake)}</strong></div><div class="share-position-row"><span>Odds</span><strong>${Number(bet.odds || 0).toFixed(2)}x</strong></div><div class="share-position-row share-position-row-total"><span>To win <small>ⓘ</small></span><strong>${currency(toWin)}</strong></div></div><div class="share-position-actions"><button type="button" data-copy-position-link="${escapeHtml(positionUrl)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l2-2a5 5 0 0 0-7.07-7.07l-1.15 1.15M14 11a5 5 0 0 0-7.07 0l-2 2A5 5 0 0 0 12 20.07l1.15-1.15"/></svg><span>Copy link</span></button>${state.groups.some((group) => group.joined) ? `<button type="button" data-share-position-squad="${escapeHtml(bet.id)}"><span>Squad</span></button>` : ''}<button type="button" class="primary" data-share-position-native data-share-position-title="${escapeHtml(title)}" data-share-position-url="${escapeHtml(positionUrl)}"><span aria-hidden="true">𝕏</span><span>Share</span></button></div></section></div>`;
}

function groupInviteOverlayTemplate() {
  if (!state.groupInviteOpen) return '';
  const group = groupById(state.groupInviteOpen);
  if (!group || !canManageGroup(group)) return '';
  const candidates = inviteCandidatesFor(group);
  const pending = groupInvitesFor(group.id).filter((invite) => invite.status === 'pending');
  const url = `${window.location.origin}/social/group/${group.id}?code=${group.code}`;
  return `<div class="group-invite-overlay" data-group-invite-overlay>
    <section class="group-invite-modal" role="dialog" aria-modal="true" aria-labelledby="group-invite-title">
      <header><div><span>INVITE PLAYERS</span><h2 id="group-invite-title">Add people to ${escapeHtml(group.name)}</h2><p>Invited players must accept before they appear in the member list.</p></div><button type="button" data-group-invite-close aria-label="Close invite players">×</button></header>
      <form data-invite-form data-group-id="${escapeHtml(group.id)}">
        <label class="group-search-label">Search members<input type="search" data-group-invite-search placeholder="Search by name or handle" autocomplete="off" /></label>
        <div class="invite-candidate-list">
          ${candidates.length ? candidates.map((member) => `<label class="invite-candidate" data-invite-candidate><input type="checkbox" name="memberIds" value="${escapeHtml(member.id)}" /><span class="avatar-sm ${avatarGradientClass(member.id)}">${escapeHtml(member.name.charAt(0))}</span><span><strong>${escapeHtml(member.name)}</strong><small>${escapeHtml(member.handle)}</small></span></label>`).join('') : '<p class="social-empty">Everyone available in this demo is already a member or has a pending invite.</p>'}
        </div>
        <div class="invite-share-box"><div><strong>Share invite link</strong><small>${escapeHtml(group.code)} · ${group.visibility === 'private' ? 'Private group' : 'Anyone with the link can join'}</small></div><button type="button" data-copy-text="${escapeHtml(url)}" data-copy-message="Invite link copied.">Copy link</button></div>
        <button type="submit" class="social-primary-button" ${candidates.length ? '' : 'disabled'}>Send invitations</button>
      </form>
      <section class="pending-invites"><div class="section-head compact"><div><span>INVITATIONS</span><h3>Pending</h3></div><strong>${pending.length}</strong></div>${pending.length ? pending.map((invite) => `<div class="pending-invite-row"><span class="avatar-sm ${avatarGradientClass(invite.memberId)}">${escapeHtml(invite.name.charAt(0))}</span><div><strong>${escapeHtml(invite.name)}</strong><small>${escapeHtml(invite.handle)} · Pending</small></div><button type="button" class="invite-accept-button" data-accept-invite="${escapeHtml(invite.id)}">Accept demo</button><button type="button" data-cancel-invite="${escapeHtml(invite.id)}">Cancel</button></div>`).join('') : '<p class="social-empty">No pending invitations.</p>'}</section>
    </section>
  </div>`;
}

function manageGroupTemplate(groupId) {
  const group = groupById(groupId);
  if (!group) return notFoundTemplate();
  if (!canManageGroup(group)) return `<main id="main-content" class="shell-width simple-page"><a class="demo-back-link" href="/social/group/${encodeURIComponent(group.id)}" data-link>← Back to ${escapeHtml(group.name)}</a><section class="permission-card"><span>GROUP MANAGEMENT</span><h1>Owner access required</h1><p>Only the group owner or an assigned admin can manage this group.</p></section></main>`;
  const pending = groupInvitesFor(group.id).filter((invite) => invite.status === 'pending');
  const admins = group.adminIds || [];
  return `<main id="main-content" class="shell-width simple-page group-management-page">
    <a class="demo-back-link" href="/social/group/${encodeURIComponent(group.id)}" data-link>← Back to ${escapeHtml(group.name)}</a>
    <header class="management-page-head"><div><span>GROUP MANAGEMENT</span><h1>Manage ${escapeHtml(group.name)}</h1><p>Control access, group identity and member roles from one place.</p></div><button type="button" class="social-primary-button" data-open-group-invite="${escapeHtml(group.id)}">Invite players</button></header>
    <section class="management-grid">
      <form class="management-card" data-manage-group-form data-group-id="${escapeHtml(group.id)}"><div class="section-head compact"><div><span>SETTINGS</span><h2>Group details</h2></div></div><label>Group name<input name="name" maxlength="30" value="${escapeHtml(group.name)}" required /></label><label>Description<input name="description" maxlength="90" value="${escapeHtml(group.description)}" /></label><fieldset class="group-visibility-choice"><label><input type="radio" name="visibility" value="public" ${group.visibility === 'public' ? 'checked' : ''} /><span><b>Public</b><small>Anyone can find and join it</small></span></label><label><input type="radio" name="visibility" value="private" ${group.visibility === 'private' ? 'checked' : ''} /><span><b>Private</b><small>Invite link or code only</small></span></label></fieldset><button type="submit" class="social-primary-button">Save changes</button></form>
      <section class="management-card"><div class="section-head compact"><div><span>ACCESS</span><h2>Invite access</h2></div></div><div class="management-code"><span>Current invite code</span><strong>${escapeHtml(group.code)}</strong><button type="button" data-rotate-group-code="${escapeHtml(group.id)}">Rotate code</button></div><p class="management-note">Rotating the code invalidates the old code for future joins. Existing members stay in the group.</p><button type="button" class="social-secondary-button" data-open-group-invite="${escapeHtml(group.id)}">Review invitations</button></section>
    </section>
    <section class="management-card member-management-card"><div class="section-head compact"><div><span>PEOPLE</span><h2>Members</h2></div><strong>${group.members.length}</strong></div><div class="managed-member-list">${group.members.map((member) => { const isAdmin = admins.includes(member.id) || member.id === (group.ownerId || 'you'); return `<div class="managed-member-row"><span class="avatar-sm ${avatarGradientClass(member.id)}">${escapeHtml(member.name.charAt(0))}</span><div><strong>${escapeHtml(member.name)}</strong><small>${escapeHtml(member.handle)} · ${isAdmin ? (member.id === (group.ownerId || 'you') ? 'Owner' : 'Admin') : 'Member'}</small></div><span class="${member.pnl >= 0 ? 'positive' : 'negative'}">${member.pnl === 0 ? '—' : `${member.pnl > 0 ? '+' : '−'}${currency(Math.abs(member.pnl))}`}</span>${member.id !== (group.ownerId || 'you') ? `<button type="button" class="member-role-button" data-toggle-group-admin="${escapeHtml(group.id)}" data-member-id="${escapeHtml(member.id)}">${isAdmin ? 'Remove admin' : 'Make admin'}</button><button type="button" class="danger-text-button" data-remove-group-member="${escapeHtml(group.id)}" data-member-id="${escapeHtml(member.id)}">Remove</button>` : '<span class="owner-lock">Owner</span>'}</div>`; }).join('')}</div></section>
    <section class="management-card"><div class="section-head compact"><div><span>INVITATIONS</span><h2>Pending invitations</h2></div><strong>${pending.length}</strong></div>${pending.length ? pending.map((invite) => `<div class="pending-invite-row"><span class="avatar-sm ${avatarGradientClass(invite.memberId)}">${escapeHtml(invite.name.charAt(0))}</span><div><strong>${escapeHtml(invite.name)}</strong><small>${escapeHtml(invite.handle)} · Pending</small></div><button type="button" class="invite-accept-button" data-accept-invite="${escapeHtml(invite.id)}">Accept demo</button><button type="button" data-cancel-invite="${escapeHtml(invite.id)}">Cancel</button></div>`).join('') : '<p class="management-note">No pending invitations. Invite players from the group header when you are ready.</p>'}</section>
  </main>`;
}

function squadSettingsIcon(type) {
  const icons = {
    nicknames: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19c.6-3 2.3-4.6 5.5-4.6 1.4 0 2.6.4 3.6 1.1"/><path d="m14 16 6-6m-3.5 0H20v3.5"/></svg>',
    mute: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 10v4h3l4 3V7l-4 3H5Z"/><path d="m17 9 4 6m0-6-4 6"/></svg>',
    invite: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19c.6-3 2.3-4.6 5.5-4.6s4.9 1.6 5.5 4.6M18 11v7m-3.5-3.5h7"/></svg>',
    members: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="10" r="2.4"/><path d="M3.5 19c.6-3 2.3-4.6 5.5-4.6s4.9 1.6 5.5 4.6M15 15.2c2.8.1 4.6 1.3 5.2 3.8"/></svg>',
    positions: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 8 3-3 3 3-3 3-3-3Zm4 8 3-3 3 3-3 3-3-3Z"/><path d="m5 19 14-14"/></svg>',
    privacy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3 21 21M10.6 5.3A10.9 10.9 0 0 1 12 5c5 0 8.2 4.9 8.8 6-.3.6-1.5 2.4-3.5 3.8M6.2 6.2C4.2 7.7 2.8 10 2.3 11c.6 1.1 3.8 6 9.7 6 1 0 1.9-.2 2.7-.5"/><circle cx="12" cy="12" r="2.5"/></svg>',
    leave: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 5H5v14h5M14 8l5 4-5 4M8 12h11"/></svg>',
    delete: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 4h4l1 3H9l1-3ZM7 7l1 13h8l1-13M10 10v6m4-6v6"/></svg>',
  };
  return icons[type] || icons.privacy;
}

function squadSettingsTemplate(groupId) {
  const group = groupById(groupId);
  if (!group) return notFoundTemplate();
  const owner = group.members?.find((member) => member.id === (group.ownerId || 'you')) || group.members?.[0] || { name: group.name };
  const isOwner = isGroupOwner(group);
  const sharing = group.positionSharing === 'manual' ? 'manual' : 'all';
  return squadWorkspaceTemplate(group, `<div class="squad-settings-top"><a class="demo-back-link" href="/social/group/${encodeURIComponent(group.id)}" data-link>← Back to ${escapeHtml(group.name)}</a><button type="button" data-squad-settings-share="${escapeHtml(group.id)}" aria-label="Share squad"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg></button></div><section class="squad-settings-identity"><div class="squad-settings-avatar ${groupPersonAvatarGradientClass(group, group.name)}">${escapeHtml(group.name.charAt(0))}</div><div class="squad-settings-name-row"><h1>${escapeHtml(group.name).toUpperCase()}</h1><button type="button" class="squad-settings-edit-name" data-edit-squad-name="${escapeHtml(group.id)}" aria-label="Edit squad name"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.7 3.7 3.7-.7L18.5 8a2.1 2.1 0 0 0-3-3L4 16.5ZM14.5 6.5l3 3"/></svg></button></div></section><div class="squad-settings-quick"><button type="button" data-squad-settings-action="nicknames"><span>${squadSettingsIcon('nicknames')}</span><b>Nicknames</b></button><button type="button" data-squad-settings-action="mute"><span>${squadSettingsIcon('mute')}</span><b>Mute Chat</b></button></div><section class="squad-settings-section"><h2>Members</h2><div class="squad-settings-card"><button type="button" data-open-group-invite-sheet="${escapeHtml(group.id)}"><span>${squadSettingsIcon('invite')}</span><strong>Invite new members</strong><i>›</i></button><button type="button" data-open-squad-members="${escapeHtml(group.id)}"><span>${squadSettingsIcon('members')}</span><strong>Squad members</strong><em>${group.members?.length || 0}</em><i>›</i></button></div></section><section class="squad-settings-section"><h2>Privacy</h2><div class="squad-settings-card"><button type="button" data-open-position-sharing-picker="${escapeHtml(group.id)}"><span>${squadSettingsIcon('positions')}</span><strong>Position sharing</strong><em>${sharing === 'all' ? 'All positions' : 'Manual'}</em><i>›</i></button></div><p class="squad-settings-help">All positions shows every active trade to squad members automatically. Manual shows only positions you explicitly share in chat.</p></section><section class="squad-settings-section"><h2>System</h2><div class="squad-settings-card"><button type="button" data-toggle-group-visibility="${escapeHtml(group.id)}"><span>${squadSettingsIcon('privacy')}</span><strong>Visibility &amp; Permissions</strong><em>${group.visibility === 'public' ? 'Public' : 'Private'}</em><i>›</i></button>${group.joined && !isOwner ? `<button type="button" data-leave-group="${escapeHtml(group.id)}" class="danger"><span>${squadSettingsIcon('leave')}</span><strong>Leave squad</strong><i>›</i></button>` : ''}${isOwner ? `<button type="button" data-delete-squad="${escapeHtml(group.id)}" class="danger"><span>${squadSettingsIcon('delete')}</span><strong>Delete squad</strong><i>›</i></button>` : ''}</div></section><p class="squad-settings-created">Created ${escapeHtml(owner.name)} · Sep 27, 2026</p>`, 'squad-settings-page');
}

function squadNameEditorTemplate() {
  if (!state.squadNameEditorOpen) return '';
  const group = groupById(state.squadNameEditorOpen);
  if (!group || !isGroupOwner(group)) return '';
  return `<div class="squad-name-editor-overlay" data-squad-name-editor-overlay><section class="squad-name-editor" role="dialog" aria-modal="true" aria-labelledby="squad-name-editor-title"><header><div><span>SQUAD IDENTITY</span><h2 id="squad-name-editor-title">Change squad name</h2></div><button type="button" data-close-squad-name-editor aria-label="Close name editor">×</button></header><form data-squad-name-form data-group-id="${escapeHtml(group.id)}"><label>Squad name<input name="name" maxlength="40" value="${escapeHtml(group.name)}" required autofocus /></label><div><button type="button" data-close-squad-name-editor>Cancel</button><button type="submit" class="social-primary-button">Save name</button></div></form></section></div>`;
}

function squadMembersTemplate(groupId) {
  const group = groupById(groupId);
  if (!group) return notFoundTemplate();
  const members = group.members || [];
  const admins = members.filter((member) => isGroupAdmin(group, member.id));
  const visibleMembers = state.squadMembersTab === 'admins' ? admins : members;
  const canManage = canManageGroup(group);
  return squadWorkspaceTemplate(group, `<a class="demo-back-link" href="/social/group/${encodeURIComponent(group.id)}/settings" data-link>← Back to squad settings</a><header class="squad-members-header"><h1>Squad members</h1>${canManage ? `<button type="button" class="squad-members-invite" data-open-group-invite-sheet="${escapeHtml(group.id)}">+ Invite</button>` : ''}</header><nav class="squad-members-tabs" role="tablist" aria-label="Squad member filters"><button type="button" role="tab" aria-selected="${state.squadMembersTab === 'all'}" class="${state.squadMembersTab === 'all' ? 'active' : ''}" data-squad-members-tab="all">All ${members.length}</button><button type="button" role="tab" aria-selected="${state.squadMembersTab === 'admins'}" class="${state.squadMembersTab === 'admins' ? 'active' : ''}" data-squad-members-tab="admins">Admins ${admins.length}</button></nav><section class="squad-members-list" aria-label="Active squad members">${visibleMembers.length ? visibleMembers.map((member) => { const admin = isGroupAdmin(group, member.id); return `<a class="squad-member-list-row" href="/social/member/${encodeURIComponent(group.id)}/${encodeURIComponent(member.id)}" data-link><span class="squad-member-list-avatar ${groupPersonAvatarGradientClass(group, member.name)}">${escapeHtml(member.name.charAt(0))}</span><span class="squad-member-list-info"><strong>${escapeHtml(member.name)}</strong><small>${escapeHtml(member.handle || '@rovva-user')}</small></span><span class="squad-member-list-role">${admin ? 'Admin' : 'Member'}</span><i aria-hidden="true">›</i></a>`; }).join('') : '<p class="squad-members-empty">No members in this view.</p>'}</section>`, 'squad-members-page');
}

function positionSharingPickerTemplate() {
  if (!state.positionSharingPickerOpen) return '';
  const group = groupById(state.positionSharingPickerOpen);
  if (!group) return '';
  const sharing = group.positionSharing === 'manual' ? 'manual' : 'all';
  return `<div class="position-sharing-overlay" data-position-sharing-overlay><section class="position-sharing-picker" role="dialog" aria-modal="true" aria-labelledby="position-sharing-title"><h2 id="position-sharing-title">Position sharing</h2><button type="button" class="position-sharing-option ${sharing === 'all' ? 'active' : ''}" data-position-sharing-option="all" data-group-id="${escapeHtml(group.id)}"><span>All positions</span>${sharing === 'all' ? '<b>✓</b>' : ''}</button><button type="button" class="position-sharing-option ${sharing === 'manual' ? 'active' : ''}" data-position-sharing-option="manual" data-group-id="${escapeHtml(group.id)}"><span>Manual</span>${sharing === 'manual' ? '<b>✓</b>' : ''}</button></section></div>`;
}

function campaignStatusLabel(status) {
  return ({ draft: 'Draft', active: 'Active', paused: 'Paused', ended: 'Completed' }[status] || 'Draft');
}

function campaignLeaderboardFor(group, campaign) {
  const eligible = new Set(campaign.participants?.length ? campaign.participants : (group.members || []).map((member) => member.id));
  return (group.members || []).filter((member) => eligible.has(member.id)).map((member) => {
    const seed = String(`${campaign.id}-${member.id}`).split('').reduce((sum, character) => sum + character.charCodeAt(0), 0);
    const stake = 250 + (seed % 650);
    const profit = Math.round((Number(member.pnl || 0) + ((seed % 41) - 20) * 2.15) * 100) / 100;
    const profile = memberProfileFor(group, member);
    const roi = Math.round((profit / stake) * 1000) / 10;
    const winRate = Math.max(0, Math.min(100, profile.winRate + (seed % 9) - 4));
    const points = Math.max(0, Math.round(winRate * .7 + profit / 20));
    return { member, profit, roi, winRate, points };
  }).sort((a, b) => {
    const metric = campaign.metric === 'roi' ? 'roi' : campaign.metric === 'winRate' ? 'winRate' : campaign.metric === 'points' ? 'points' : 'profit';
    return b[metric] - a[metric];
  });
}

function campaignLeaderboardTemplate(group, campaign) {
  const rows = campaignLeaderboardFor(group, campaign);
  if (!rows.length) return '';
  return `<details class="campaign-leaderboard-details" ${campaign.status === 'active' || campaign.status === 'ended' ? 'open' : ''}><summary>View leaderboard <span>${rows.length} players</span></summary><div class="campaign-leaderboard"><div class="campaign-leaderboard-head"><span>#</span><span>Member</span><span>Profit</span><span>ROI</span><span>Win rate</span></div>${rows.map((row, index) => `<div class="campaign-leaderboard-row"><strong>${index + 1}</strong><div><span class="avatar-sm ${avatarGradientClass(row.member.id)}">${escapeHtml(row.member.name.charAt(0))}</span><span><b>${escapeHtml(row.member.name)}</b><small>${escapeHtml(row.member.handle)}</small></span></div><strong class="${row.profit >= 0 ? 'positive' : 'negative'}">${row.profit >= 0 ? '+' : '−'}${currency(Math.abs(row.profit))}</strong><strong class="${row.roi >= 0 ? 'positive' : 'negative'}">${row.roi >= 0 ? '+' : '−'}${Math.abs(row.roi).toFixed(1)}%</strong><strong>${row.winRate}%</strong></div>`).join('')}</div><p class="campaign-leaderboard-note">Synthetic campaign metrics calculated from demo member records.</p></details>`;
}

function manageCampaignTemplate(groupId) {
  const group = groupById(groupId);
  if (!group) return notFoundTemplate();
  if (!canManageGroup(group)) return `<main id="main-content" class="shell-width simple-page"><a class="demo-back-link" href="/social/group/${encodeURIComponent(group.id)}" data-link>← Back to ${escapeHtml(group.name)}</a><section class="permission-card"><span>CAMPAIGN MANAGEMENT</span><h1>Owner access required</h1><p>Only the group owner or an assigned admin can manage campaigns.</p></section></main>`;
  const campaigns = campaignsForGroup(group.id);
  const members = group.members || [];
  return `<main id="main-content" class="shell-width simple-page campaign-management-page">
    <a class="demo-back-link" href="/social/group/${encodeURIComponent(group.id)}" data-link>← Back to ${escapeHtml(group.name)}</a>
    <header class="management-page-head"><div><span>GROUP CAMPAIGNS</span><h1>Manage campaigns</h1><p>Create time-boxed group challenges and compare results using transparent demo records.</p></div><span class="demo-only-badge">Synthetic demo data</span></header>
    <section class="management-grid campaign-management-grid">
      <form class="management-card campaign-form" data-campaign-form data-group-id="${escapeHtml(group.id)}"><div class="section-head compact"><div><span>NEW CAMPAIGN</span><h2>Create a challenge</h2></div></div><label>Campaign name<input name="name" maxlength="40" placeholder="e.g. Weekend EPL challenge" required /></label><label>Description<textarea name="description" maxlength="140" placeholder="What are members competing on?"></textarea></label><div class="form-two-column"><label>Starts<input type="date" name="startDate" value="2026-09-27" required /></label><label>Ends<input type="date" name="endDate" value="2026-10-04" required /></label></div><label>Ranking method<select name="metric"><option value="profit">Highest demo profit</option><option value="roi">Best demo ROI</option><option value="winRate">Highest win rate</option><option value="points">Most points</option></select></label><fieldset class="campaign-participants"><legend>Eligible members</legend>${members.map((member) => `<label><input type="checkbox" name="participants" value="${escapeHtml(member.id)}" checked /><span>${escapeHtml(member.name)}</span></label>`).join('')}</fieldset><button type="submit" class="social-primary-button">Create campaign</button></form>
      <section class="management-card campaign-list-card"><div class="section-head compact"><div><span>CAMPAIGNS</span><h2>Group challenges</h2></div><strong>${campaigns.length}</strong></div>${campaigns.length ? campaigns.map((campaign) => `<article class="campaign-row"><div class="campaign-row-head"><div><strong>${escapeHtml(campaign.name)}</strong><small>${escapeHtml(campaign.startDate)} → ${escapeHtml(campaign.endDate)} · ${escapeHtml(campaign.metricLabel || campaign.metric)}</small></div><span class="campaign-status ${escapeHtml(campaign.status)}">${campaignStatusLabel(campaign.status)}</span></div><p>${escapeHtml(campaign.description || 'No campaign description.')}</p><div class="campaign-row-meta"><span>${(campaign.participants || []).length} eligible members</span><div>${campaign.status === 'draft' ? `<button type="button" data-campaign-action="activate" data-campaign-id="${escapeHtml(campaign.id)}">Start</button>` : ''}${campaign.status === 'active' ? `<button type="button" data-campaign-action="pause" data-campaign-id="${escapeHtml(campaign.id)}">Pause</button><button type="button" data-campaign-action="end" data-campaign-id="${escapeHtml(campaign.id)}">End</button>` : ''}${campaign.status === 'paused' ? `<button type="button" data-campaign-action="activate" data-campaign-id="${escapeHtml(campaign.id)}">Resume</button>` : ''}</div></div>${campaignLeaderboardTemplate(group, campaign)}</article>`).join('') : '<div class="campaign-empty"><strong>No campaigns yet</strong><p>Create a challenge for this group, then start it when the rules and eligible members are ready.</p></div>'}</section>
    </section>
    <section class="management-card campaign-rules-note"><span>DESIGN RULE</span><h2>Keep the record auditable.</h2><p>Every campaign stores its dates, ranking method, eligible members and status. This is synthetic demo data; no real-money prize or wagering pool is created.</p></section>
  </main>`;
}

function groupPostTemplate(post) {
  const label = selectionLabelFor(post.selection);
  return `<article class="group-post-card">
    <div class="post-head">
      <div class="avatar-sm ${groupPersonAvatarGradientClass(groupById(post.groupId), post.user)}">${escapeHtml(post.user.charAt(0))}</div>
      <div><strong>${escapeHtml(post.user)}</strong><small>${escapeHtml(formatTimestamp(post.createdAt))}</small></div>
    </div>
    <div class="group-post-pick">
      <div><small>${escapeHtml(post.selection.home)} vs ${escapeHtml(post.selection.away)}</small><strong>${escapeHtml(label)}</strong></div>
      <strong class="group-post-odds">${Number(post.selection.odds).toFixed(2)}x</strong>
    </div>
    <p>${escapeHtml(post.note)}</p>
    <div class="post-meta">
      <span class="post-confidence">${escapeHtml(post.confidence)}</span>
      <button type="button" data-load-group-code="${escapeHtml(post.id)}" title="Review and load this exact slip">Load code · ${escapeHtml(post.id)}</button>
      <button type="button" data-react-post="${escapeHtml(post.id)}">👍 ${post.reactions}</button>
    </div>
  </article>`;
}

function groupChatMessagesTemplate(group, messages) {
  const timeOf = (value) => new Date(value).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  const dayLabel = (value) => {
    const days = Math.round((new Date(new Date().toDateString()) - new Date(new Date(value).toDateString())) / 86_400_000);
    return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  // Messages from the same person within five minutes of each other form one cluster: name on the first, avatar and time on the last.
  const joined = (a, b) => Boolean(a && b) && a.user === b.user && sameDay(a.createdAt, b.createdAt) && Math.abs(new Date(b.createdAt) - new Date(a.createdAt)) < 5 * 60_000;
  return messages.length ? messages.map((message, index) => {
        const previous = messages[index - 1];
        const following = messages[index + 1];
        const first = !joined(previous, message);
        const last = !joined(message, following);
        const mine = message.user === (state.user?.name || 'You') || message.user === 'You';
        const separator = !previous || !sameDay(previous.createdAt, message.createdAt) || new Date(message.createdAt) - new Date(previous.createdAt) > 60 * 60_000
          ? `<div class="group-chat-day" role="separator">${escapeHtml(dayLabel(message.createdAt))} · ${escapeHtml(timeOf(message.createdAt))}</div>` : '';
        const reactions = message.reactions || { fire: 0, agree: 0 };
        const author = `<a class="chat-author" href="/social/member/${encodeURIComponent(group.id)}/${encodeURIComponent(message.user)}" data-link>${escapeHtml(message.user)}</a>`;
        const content = message.kind === 'position' && message.pick?.position
          ? squadPositionCardTemplate(message.pick.position, { chat: true })
          : message.kind === 'pick'
          ? (() => { const shared = message.pick?.selection || {}; const sharedEvent = eventById(shared.eventId); const latestOdds = Number(sharedEvent?.odds?.[shared.outcome] || message.pick?.currentOdds || shared.odds || 0); const originalOdds = Number(message.pick?.oddsAtShare || shared.odds || 0); const settled = isSettledBetStatus(message.pick?.status); const statusLabel = message.pick?.status === 'won' ? 'Won' : message.pick?.status === 'lost' ? 'Lost' : message.pick?.status === 'void' ? 'Voided' : message.pick?.status === 'cashed_out' ? 'Cashed out' : message.pick?.status === 'live' ? 'Live' : 'Open'; return `<div class="group-chat-pick-card ${settled ? 'settled' : ''}"><small>${message.pick?.status === 'live' ? '● Live share' : 'Shared match'}</small><strong>${escapeHtml(sharedEvent ? selectionLabelFor({ ...shared, home: sharedEvent.home, away: sharedEvent.away }) : message.message)}</strong><span>${escapeHtml(shared.home || '')} vs ${escapeHtml(shared.away || '')} · Got in at <b>${(originalOdds || latestOdds).toFixed(2)}x</b>${originalOdds && latestOdds !== originalOdds && !settled ? ` <em>now ${latestOdds.toFixed(2)}x ${latestOdds > originalOdds ? '▲' : '▼'}</em>` : ''}</span>${message.pick?.stake ? `<small class="shared-stake">Staked · ${currency(message.pick.stake)}</small>` : ''}<small class="shared-status ${settled ? 'settled' : ''}">${statusLabel}${message.pick?.result ? ` · ${escapeHtml(message.pick.result)}` : ''}</small>${message.message ? `<p>${escapeHtml(message.message)}</p>` : ''}<button type="button" data-load-chat-pick="${escapeHtml(message.id)}">${settled ? 'View result' : `Bet on this${message.pick?.stake ? ` · ${currency(message.pick.stake)}` : ''}`}</button></div>`; })()
          : `<p>${escapeHtml(message.message)}</p>`;
        const react = (key, icon) => `<button type="button" class="has-count" data-react-chat="${escapeHtml(message.id)}" data-reaction="${key}" aria-label="${key === 'fire' ? 'Fire' : 'Agree'}">${icon}${reactions[key] ? ` ${reactions[key]}` : ''}</button>`;
        const isCard = message.kind === 'position' || message.kind === 'pick';
        // A position shared with a note of its own shows the note above the card; the automatic line is not repeated.
        const note = message.kind === 'position' && message.message && !/shared with the squad\.?$|^Shared a position/i.test(message.message) ? `<p class="gcm-caption">${escapeHtml(message.message)}</p>` : '';
        return `${separator}<article class="group-chat-message ${mine ? 'mine' : ''} ${first ? 'is-first' : ''} ${last ? 'is-last' : ''} ${message.status === 'sending' ? 'is-sending' : ''}" data-chat-message-id="${escapeHtml(message.id)}"><span class="avatar-sm ${groupPersonAvatarGradientClass(group, message.user)} ${last && !mine ? '' : 'is-ghost'}" aria-hidden="true">${last && !mine ? escapeHtml(message.user.charAt(0)) : ''}</span><div class="gcm-body">${!mine && first ? `<strong class="gcm-name">${author}</strong>` : ''}<div class="gcm-bubble ${isCard ? 'has-card' : ''}">${note}${content}</div><div class="chat-react-pop" role="group" aria-label="React"><button type="button" data-react-chat="${escapeHtml(message.id)}" data-reaction="fire" aria-label="Fire">🔥</button><button type="button" data-react-chat="${escapeHtml(message.id)}" data-reaction="agree" aria-label="Agree">👍</button></div>${message.status === 'failed' ? `<button type="button" class="match-chat-failed" data-group-chat-retry="${escapeHtml(message.id)}">${t('Not sent · Tap to retry')}</button>` : ''}${reactions.fire || reactions.agree ? `<footer class="chat-reactions">${reactions.fire ? react('fire', '🔥') : ''}${reactions.agree ? react('agree', '👍') : ''}</footer>` : ''}${last ? `<small class="gcm-time">${escapeHtml(timeOf(message.createdAt))}</small>` : ''}</div></article>`;
  }).join('') : '';
}

function groupChatTemplate(group, messages) {
  const canChat = group.joined;
  const attachment = state.chatAttachment?.groupId === group.id ? squadPositionsFor(group).find((item) => item.sourceId === state.chatAttachment.sourceId || item.id === state.chatAttachment.sourceId) : null;
  return `<section class="group-chat" data-group-chat data-group-id="${escapeHtml(group.id)}" aria-label="Group chat">
    <div class="group-chat-messages" aria-live="polite">
      ${groupChatMessagesTemplate(group, messages)}
    </div>
    <button type="button" class="chat-jump" data-chat-jump aria-label="Jump to the latest message" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
    ${canChat && attachment ? `<div class="chat-attachment">${squadPositionCardTemplate(attachment, { chat: true, preview: true })}<button type="button" class="chat-attachment-remove" data-chat-attachment-remove aria-label="Remove attachment">×</button></div>` : ''}
    ${canChat
      ? `<form class="group-chat-form ${attachment ? 'has-attachment' : ''}" data-group-chat-form data-group-id="${escapeHtml(group.id)}"><input type="text" name="message" data-group-chat-input maxlength="240" placeholder="${attachment ? 'Add a message…' : t('Say something...')}" aria-label="Say something to the group" ${attachment ? '' : 'required'} /><button type="submit" aria-label="Send message">Send</button></form>`
      : '<p class="group-chat-locked">Join this group to join the conversation.</p>'}
  </section>`;
}

function memberRowTemplate(group, member) {
  const key = memberKey(group.id, member.id);
  const followed = state.followedMembers.includes(key);
  const pnlClass = member.pnl > 0 ? 'positive' : member.pnl < 0 ? 'negative' : '';
  const pnlLabel = member.pnl === 0 ? '—' : `${member.pnl > 0 ? '+' : '−'}${currency(Math.abs(member.pnl))}`;
  return `<li class="group-member-row">
    <a class="avatar-sm ${avatarGradientClass(member.id || member.name)}" href="/social/member/${encodeURIComponent(group.id)}/${encodeURIComponent(member.id)}" data-link>${escapeHtml(member.name.charAt(0))}</a>
    <div><a class="member-profile-link" href="/social/member/${encodeURIComponent(group.id)}/${encodeURIComponent(member.id)}" data-link><strong>${escapeHtml(member.name)}</strong></a><small>${escapeHtml(member.handle)}</small></div>
    <span class="${pnlClass}">${pnlLabel}</span>
    <button type="button" class="member-follow-button ${followed ? 'following' : ''}" data-follow-member="${escapeHtml(group.id)}" data-member-id="${escapeHtml(member.id)}" aria-label="${followed ? 'Unfollow' : 'Follow'} ${escapeHtml(member.name)}">${followed ? '✓' : '+'}</button>
  </li>`;
}

function topMembersTemplate(group) {
  const top = [...(group.members || [])].sort((a, b) => b.pnl - a.pnl).slice(0, 3);
  if (!top.length) return '';
  return `<div class="group-top-members">${top.map((member) => `<div class="group-top-member">
    <a class="avatar-sm ${avatarGradientClass(member.id || member.name)}" href="/social/member/${encodeURIComponent(group.id)}/${encodeURIComponent(member.id)}" data-link>${escapeHtml(member.name.charAt(0))}</a>
    <div><a class="member-profile-link" href="/social/member/${encodeURIComponent(group.id)}/${encodeURIComponent(member.id)}" data-link><strong>${escapeHtml(member.name)}</strong></a><span class="${member.pnl >= 0 ? 'positive' : 'negative'}">${member.pnl >= 0 ? '+' : '−'}${currency(Math.abs(member.pnl))}</span></div>
  </div>`).join('')}</div>`;
}

function recentBetsTemplate(posts) {
  if (!posts.length) return '<p class="social-empty">No bets posted in this group yet.</p>';
  return `<div class="group-bets-table" role="table">
    <div class="group-bets-head" role="row"><span>Pick</span><span>By</span><span>Stake</span><span>Potential return</span></div>
    ${posts.map((post) => {
      const label = selectionLabelFor(post.selection);
      const stake = Number(post.stake || 0);
      const returnValue = stake * Number(post.selection.odds);
      return `<div class="group-bets-row" role="row">
        <div class="group-bets-pick"><span class="avatar-sm">${escapeHtml(post.selection.home.charAt(0))}</span><div><strong>${escapeHtml(label)}</strong><small>${escapeHtml(post.selection.home)} vs ${escapeHtml(post.selection.away)}</small></div></div>
        <div class="group-bets-by"><span class="avatar-sm ${groupPersonAvatarGradientClass(groupById(post.groupId), post.user)}">${escapeHtml(post.user.charAt(0))}</span>${escapeHtml(post.user)}</div>
        <strong>${currency(stake)}</strong>
        <strong>${currency(returnValue)}</strong>
      </div>`;
    }).join('')}
  </div>`;
}

function groupPulseTemplate(group) {
  const pulse = groupPulseFor(group);
  const labels = { home: pulse.event.home, draw: 'Draw', away: pulse.event.away };
  return `<details class="group-pulse group-pulse-accordion"><summary><span><b>Group pulse</b><strong>${escapeHtml(pulse.event.home)} vs ${escapeHtml(pulse.event.away)}</strong><small>${escapeHtml(pulse.event.league)} · ${escapeHtml(pulse.event.startsAt)}</small></span><i aria-hidden="true">⌄</i></summary><div class="group-pulse-content"><button type="button" class="social-secondary-button" data-open-live-room="${escapeHtml(group.id)}">Open live room</button><div class="group-pulse-bars">${Object.entries(pulse.counts).map(([outcome, count]) => { const percent = Math.round((count / pulse.totalVotes) * 100); return `<div class="group-pulse-row"><div><strong>${escapeHtml(labels[outcome])}</strong><span>${count} members · ${percent}%</span></div><div class="group-pulse-track"><i style="width:${percent}%"></i></div></div>`; }).join('')}</div><p class="group-pulse-note">Most members currently lean toward <strong>${escapeHtml(labels[pulse.leader])}</strong>. Pulse is synthetic demo data and updates as picks are shared.</p></div></details>`;
}

function memberProfileTemplate(groupId, memberId) {
  const group = groupById(groupId);
  const member = group?.members?.find((item) => item.id === memberId || item.name === memberId);
  if (!group || !member) return notFoundTemplate();
  const profile = memberProfileFor(group, member);
  const picks = profile.picks.length ? profile.picks : [{ id: 'synthetic-1', selection: { home: 'Manchester City', away: 'Arsenal', outcome: 'away', odds: '4.10' }, note: 'Form and matchup edge.', createdAt: '2026-09-26T18:00:00.000Z' }, { id: 'synthetic-2', selection: { home: 'St. George', away: 'Ethiopia Bunna', outcome: 'home', odds: '2.10' }, note: 'Home control and better recent form.', createdAt: '2026-09-24T16:30:00.000Z' }];
  const memberIsOwner = member.id === (group.ownerId || 'you');
  const memberIsAdmin = isGroupAdmin(group, member.id);
  const canRemove = canManageGroup(group) && !memberIsOwner && member.id !== currentUserId();
  const adminControls = canManageGroup(group) ? `<section class="member-admin-controls"><span>ADMIN CONTROLS</span><strong>${memberIsOwner ? 'Squad owner' : memberIsAdmin ? 'Squad admin' : 'Squad member'}</strong>${canRemove ? `<button type="button" data-remove-squad-member="${escapeHtml(group.id)}" data-member-id="${escapeHtml(member.id)}">Remove from squad</button>` : '<small>Owner and admin permissions are protected in this demo.</small>'}</section>` : '';
  return squadWorkspaceTemplate(group, `<a class="demo-back-link" href="/social/group/${encodeURIComponent(group.id)}/members" data-link>← Back to squad members</a><section class="member-profile-hero"><div class="avatar-xl ${avatarGradientClass(member.id || member.name)}">${escapeHtml(member.name.charAt(0))}</div><div><span>GROUP MEMBER · VERIFIED DEMO RECORD</span><h1>${escapeHtml(member.name)}</h1><p>${escapeHtml(member.handle)} · ${escapeHtml(profile.specialty)}</p></div><button type="button" class="member-follow-button ${state.followedMembers.includes(memberKey(group.id, member.id)) ? 'following' : ''}" data-follow-member="${escapeHtml(group.id)}" data-member-id="${escapeHtml(member.id)}">${state.followedMembers.includes(memberKey(group.id, member.id)) ? '✓ Following' : '+ Follow'}</button></section>${adminControls}<section class="member-profile-stats"><div><strong>${profile.winRate}%</strong><span>Win rate</span></div><div><strong>${profile.roi}</strong><span>Demo ROI</span></div><div><strong>${escapeHtml(profile.streak)}</strong><span>Current streak</span></div><div><strong>${profile.total}</strong><span>Recorded picks</span></div></section><section class="member-profile-grid"><div class="panel-card"><div class="section-head compact"><div><span>Recent record</span><h2>Past picks</h2></div></div><div class="member-pick-list">${picks.slice(0, 6).map((pick) => `<article><span class="avatar-sm ${avatarGradientClass(pick.id)}">${escapeHtml((pick.selection?.outcome || 'p').charAt(0).toUpperCase())}</span><div><strong>${escapeHtml(selectionLabelFor(pick.selection))}</strong><small>${escapeHtml(pick.selection.home)} vs ${escapeHtml(pick.selection.away)} · ${escapeHtml(formatTimestamp(pick.createdAt))}</small></div><b>${Number(pick.selection.odds).toFixed(2)}x</b></article>`).join('')}</div></div><aside class="panel-card member-profile-note"><span>About this record</span><h2>Transparent by design.</h2><p>Every result shown here is synthetic demo data. Picks, timing, odds and group context stay attached so members can evaluate a track record instead of a headline.</p></aside></section>`, 'member-profile-page');
}

function liveRoomTemplate(groupId) {
  const group = groupById(groupId);
  if (!group) return notFoundTemplate();
  const pulse = groupPulseFor(group);
  const event = pulse.event.status === 'live' ? pulse.event : eventById('al-ahly-esperance');
  return `<main id="main-content" class="shell-width simple-page live-room-page"><a class="demo-back-link" href="/social/group/${encodeURIComponent(group.id)}" data-link>← Back to ${escapeHtml(group.name)}</a><section class="live-room-hero"><div><span>LIVE ROOM · SYNTHETIC MATCH DATA</span><h1>${escapeHtml(event.home)} <em>vs</em> ${escapeHtml(event.away)}</h1><p><i></i>${escapeHtml(event.startsAt)} · ${escapeHtml(event.league)}</p></div><strong class="live-room-score">${escapeHtml(formatMatchScore(event.score || '0–0'))}</strong></section><section class="live-room-grid"><div class="panel-card"><div class="section-head compact"><div><span>Group sentiment</span><h2>How ${escapeHtml(group.name)} is leaning</h2></div><small>${pulse.totalVotes} signals</small></div>${groupPulseTemplate(group)}<div class="live-reactions"><span>React to the room</span><button type="button" data-live-room-reaction="${escapeHtml(group.id)}">🔥 ${state.liveRoomReactions?.[group.id] || 0}</button><button type="button" data-live-room-reaction="${escapeHtml(group.id)}">👏</button><button type="button" data-live-room-reaction="${escapeHtml(group.id)}">⚡</button></div></div><div class="panel-card live-room-chat-panel">${groupChatTemplate(group, groupChatFor(group.id))}</div></section></main>`;
}

function squadChannelIcon(channel) {
  const icons = {
    imessage: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#00d639"/><path d="M13 22.5c0-5.2 4.9-9.4 11-9.4s11 4.2 11 9.4-4.9 9.4-11 9.4c-1.2 0-2.4-.2-3.5-.5L16 34l1.2-4.1c-2.6-1.7-4.2-4.3-4.2-7.4Z" fill="#fff"/></svg>',
    whatsapp: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#00c83c"/><path d="M24 12.2a11.8 11.8 0 0 0-10.1 17.9L12 36l6.1-1.8A11.8 11.8 0 1 0 24 12.2Zm6.1 17.2c-.3.8-1.7 1.5-2.3 1.5-.6.1-1.4.2-2.3-.1-.5-.2-1.2-.4-2.1-.8-3.7-1.6-6.1-5.3-6.3-5.6-.2-.2-1.5-2-.6-3.9.4-.9 1.1-1.1 1.5-1.1h.8c.2 0 .5 0 .7.6l.9 2.2c.1.2.1.4 0 .6l-.4.6-.6.7c-.2.2-.4.4-.2.8.3.4 1.1 1.8 2.4 2.9 1.6 1.4 2.9 1.8 3.3 2 .4.2.6.2.9-.1l1.1-1.3c.3-.4.5-.3.9-.2l2.2 1c.4.2.7.3.8.5.1.2.1 1-.2 1.7Z" fill="#fff"/></svg>',
    instagram: '<svg viewBox="0 0 48 48" aria-hidden="true"><defs><linearGradient id="ig-gradient" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#ffd600"/><stop offset=".45" stop-color="#ff0069"/><stop offset="1" stop-color="#7638fa"/></linearGradient></defs><circle cx="24" cy="24" r="24" fill="url(#ig-gradient)"/><rect x="13" y="13" width="22" height="22" rx="6" fill="none" stroke="#fff" stroke-width="3"/><circle cx="24" cy="24" r="5" fill="none" stroke="#fff" stroke-width="3"/><circle cx="31" cy="17" r="1.7" fill="#fff"/></svg>',
    snapchat: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#ffeb00"/><path d="M24 14c-4.2 0-7 2.9-7 7.1v4.6c0 1.5-1.3 2.4-3.1 3.1 1.1.8 2.2 1 3.2 1 .2 1.5 1.4 2 2.7 2.1 1 .1 1.7.9 2.4 1.4.6.5 1.3.8 1.8.8s1.2-.3 1.8-.8c.7-.5 1.4-1.3 2.4-1.4 1.3-.1 2.5-.6 2.7-2.1 1 0 2.1-.2 3.2-1-1.8-.7-3.1-1.6-3.1-3.1v-4.6C31 16.9 28.2 14 24 14Z" fill="#fff" stroke="#111" stroke-width="1.7"/></svg>',
    tiktok: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#050505"/><path d="M27 12v15.3a6.2 6.2 0 1 1-5.1-6.1v4a2.5 2.5 0 1 0 1.3 2.2V12h3.8c.5 2.8 2.1 4.4 5 5v3.8c-2.1-.2-3.8-.9-5-2.1V27a6.2 6.2 0 1 1-6.2-6.2" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    telegram: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#2aabee"/><path d="m11 23.5 25-9.2-4.5 20.4-7.2-5.3-4.1 3.9.6-6.5L11 23.5Z" fill="#fff"/><path d="m20.8 26.8 10.5-8.9-8.5 10.1" fill="none" stroke="#2aabee" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    x: '<svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24" fill="#000"/><path d="M13.5 13.5h6.1l6.1 8.2 6.8-8.2h2.1l-7.9 9.6 8.8 11.4h-6.1l-6.9-9-7.5 9h-2.1l8.7-10.5-8.1-10.5Zm3.1 1.9 10.8 14.7h3L19.6 15.4h-3Z" fill="#fff"/></svg>',
  };
  return icons[channel] || icons.x;
}

function squadUserPlusIcon() {
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 19c.6-3 2.3-4.6 5.5-4.6s4.9 1.6 5.5 4.6M17 11v7m-3.5-3.5h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
}

function squadInviteTemplate() {
  if (!state.squadInviteOpen) return '';
  const inviteUrl = `${window.location.origin}/social`;
  const message = encodeURIComponent('Join me on Rovva Squad and compare picks with the group.');
  const url = encodeURIComponent(inviteUrl);
  const channels = [
    ['imessage', 'iMessage', `sms:?&body=${message}%20${url}`],
    ['whatsapp', 'WhatsApp', `https://wa.me/?text=${message}%20${url}`],
    ['instagram', 'Instagram', inviteUrl],
    ['snapchat', 'Snapchat', inviteUrl],
    ['telegram', 'Telegram', `https://t.me/share/url?url=${url}&text=${message}`],
    ['tiktok', 'TikTok', inviteUrl],
    ['x', 'X (Twitter)', `https://twitter.com/intent/tweet?text=${message}&url=${url}`],
  ];
  return `<div class="squad-invite-overlay" data-squad-invite-overlay><section class="squad-invite-sheet" role="dialog" aria-modal="true" aria-labelledby="squad-invite-title"><div class="squad-sheet-handle" aria-hidden="true"></div><header><div><h2 id="squad-invite-title">INVITE YOUR FRIENDS</h2><p>Bring your group chat to Rovva Squad and compare picks together.</p></div><button type="button" data-close-squad-invite aria-label="Close invite sheet">×</button></header><div class="squad-channel-list">${channels.map(([id, label, href]) => `<div class="squad-channel-row">${squadChannelIcon(id)}<strong>${label}</strong><a href="${escapeHtml(href)}" ${['instagram', 'snapchat', 'tiktok'].includes(id) ? 'data-squad-copy-invite' : 'target="_blank" rel="noopener"'} data-channel="${id}">Invite</a></div>`).join('')}</div><button type="button" class="squad-close-button" data-close-squad-invite>Close</button></section></div>`;
}

function groupInviteSheetTemplate() {
  if (!state.groupInviteSheetOpen) return '';
  const group = groupById(state.groupInviteSheetOpen);
  if (!group) return '';
  const owner = group.members?.find((member) => member.id === (group.ownerId || 'you')) || group.members?.[0] || { name: group.name };
  const inviteUrl = `${window.location.origin}/social/group/${group.id}?code=${group.code}`;
  const message = encodeURIComponent(`Join ${group.name} on Rovva Squad.`);
  const encodedUrl = encodeURIComponent(inviteUrl);
  const channels = [
    ['instagram', 'Instagram', inviteUrl],
    ['imessage', 'Messages', `sms:?&body=${message}%20${encodedUrl}`],
    ['whatsapp', 'WhatsApp', `https://wa.me/?text=${message}%20${encodedUrl}`],
    ['snapchat', 'Snapchat', inviteUrl],
    ['telegram', 'Telegram', `https://t.me/share/url?url=${encodedUrl}&text=${message}`],
    ['tiktok', 'TikTok', inviteUrl],
    ['x', 'X', `https://twitter.com/intent/tweet?text=${message}&url=${encodedUrl}`],
  ];
  return `<div class="group-invite-sheet-overlay" data-group-invite-sheet-overlay><section class="group-invite-sheet" role="dialog" aria-modal="true" aria-labelledby="group-invite-sheet-title"><div class="squad-sheet-handle" aria-hidden="true"></div><header><button type="button" class="group-invite-sheet-icon" data-close-group-invite-sheet aria-label="Close invite sheet">×</button><h2 id="group-invite-sheet-title">Invite to Squad</h2><button type="button" class="group-invite-sheet-icon" data-refresh-invite-code="${escapeHtml(group.id)}" aria-label="Refresh invite code">↻</button></header><div class="group-invite-sheet-qr">${squadQrTemplate(group)}</div><div class="group-invite-sheet-identity"><strong>${escapeHtml(owner.name)}</strong><small>${group.memberCount} ${group.memberCount === 1 ? 'member' : 'members'}</small></div><div class="group-invite-sheet-actions"><button type="button" data-group-invite-copy="${escapeHtml(group.id)}"><span aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="11" rx="1.5"/><path d="M5 16V5.5C5 4.7 5.7 4 6.5 4H16"/></svg></span><b>Copy link</b></button><button type="button" data-group-invite-friends="${escapeHtml(group.id)}"><span aria-hidden="true">${squadUserPlusIcon()}</span><b>Find friends</b></button></div><div class="group-invite-sheet-channels"><button type="button" data-group-invite-native-share="${escapeHtml(group.id)}"><span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2v2h10a2 2 0 0 0 2-2v-6"/></svg></span><small>Share to…</small></button>${channels.map(([id, label, href]) => `<a href="${escapeHtml(href)}" ${['instagram', 'snapchat', 'tiktok'].includes(id) ? 'data-group-invite-copy-channel' : 'target="_blank" rel="noopener"'} data-channel="${id}">${squadChannelIcon(id)}<small>${label}</small></a>`).join('')}</div></section></div>`;
}

// The QR code is a real one holding the invite link. The encoder loads on demand; until it is ready (and whenever it cannot load)
// the page shows a plain tile, and the finished code is patched into place without re-rendering the page.
const qrCache = new Map();
const qrLoading = new Set();

function squadInviteUrl(group) {
  return `${window.location.origin}/social/group/${group.id}?code=${group.code}`;
}

function qrSvgMarkup(url, name) {
  const qr = qrCache.get(url);
  if (!qr) return '<div class="squad-qr squad-qr-loading" aria-hidden="true"></div>';
  return `<svg class="squad-qr" viewBox="0 0 ${qr.total} ${qr.total}" role="img" aria-label="QR invite code for ${escapeHtml(name)}"><rect width="${qr.total}" height="${qr.total}" rx="3" fill="#fff"/><g fill="#0b111b">${qr.markup}</g><circle cx="${qr.centre}" cy="${qr.centre}" r="${(qr.hole * 0.82).toFixed(2)}" fill="url(#squad-qr-gradient)" stroke="#fff" stroke-width=".5"/><defs><linearGradient id="squad-qr-gradient" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#7538f5"/><stop offset="1" stop-color="#32c8c0"/></linearGradient></defs></svg>`;
}

function squadQrTemplate(group) {
  const url = squadInviteUrl(group);
  if (!qrCache.has(url) && !qrLoading.has(url)) {
    qrLoading.add(url);
    import('./qr.js').then(({ qrSvgInner }) => {
      qrCache.set(url, qrSvgInner(url));
      document.querySelectorAll('[data-qr-url]').forEach((wrap) => { if (wrap.dataset.qrUrl === url) wrap.innerHTML = qrSvgMarkup(url, group.name); });
    }).catch(() => qrLoading.delete(url));
  }
  return `<div class="squad-qr-wrap" data-qr-url="${escapeHtml(url)}">${qrSvgMarkup(url, group.name)}</div>`;
}

function squadFriendsTemplate(group) {
  if (!state.squadFriendsOpen || state.squadFriendsOpen !== group.id) return '';
  const people = new Map(state.groups.flatMap((item) => item.members || []).filter((member) => member.id !== 'you').map((member) => [member.id || member.name, member]));
  const friends = state.friends.map((friendId) => people.get(friendId)).filter(Boolean);
  return `<div class="squad-friends-overlay" data-squad-friends-overlay><section class="squad-friends-panel" role="dialog" aria-modal="true" aria-labelledby="squad-friends-title"><div class="squad-sheet-handle" aria-hidden="true"></div><header><button type="button" data-close-squad-friends aria-label="Close find friends">×</button><h2 id="squad-friends-title">Find Friends</h2></header><label class="squad-friends-search"><span aria-hidden="true">⌕</span><input type="search" placeholder="Find users & contacts" data-squad-friend-search /></label><div class="squad-friends-list">${friends.length ? friends.map((friend) => `<div class="squad-friend-row"><span class="avatar-sm ${avatarGradientClass(friend.id || friend.name)}">${escapeHtml(friend.name.charAt(0))}</span><div><strong>${escapeHtml(friend.name)}</strong><small>${escapeHtml(friend.handle || '@rovva-user')}</small></div><button type="button" data-add-squad-friend="${escapeHtml(friend.id || friend.name)}">Invite</button></div>`).join('') : `<div class="squad-friends-empty"><span aria-hidden="true">${squadUserPlusIcon()}</span><p>No friends found for this search</p><button type="button" data-open-squad-invite>Invite friends</button></div>`}</div></section></div>`;
}

function createDefaultSquad() {
  const displayName = (state.user?.name || 'Demo Player').trim() || 'Demo Player';
  const name = `${displayName}'s Squad`;
  const existing = state.groups.find((group) => group.ownerId === 'you' && group.name === name);
  if (existing) return existing;
  const group = {
    id: `squad-${displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || Date.now().toString(36)}`,
    name,
    tone: ['blue', 'green', 'purple', 'orange'][state.groups.length % 4],
    visibility: 'private',
    positionSharing: 'all',
    description: 'A private squad for sharing picks and following positions.',
    memberCount: 1,
    code: generateGroupCode(),
    winRate: 0,
    streak: 'Just started',
    joined: true,
    owner: true,
    ownerId: 'you',
    adminIds: ['you'],
    profit: { '24h': 0, '7d': 0, '30d': 0, all: 0 },
    members: [{ id: 'you', name: displayName, handle: state.user?.identity || '@you', pnl: 0 }],
  };
  state.groups = [group, ...state.groups];
  persistGroups();
  syncSquadToBackend(group);
  return group;
}

function squadMatchChatCount(eventId) {
  const seed = String(eventId).split('').reduce((total, character) => ((total * 31) + character.charCodeAt(0)) >>> 0, 11);
  return 120 + (seed % 2200);
}

const squadOddsToneCount = 4;
function squadOddsToneClass(identity = '') {
  let hash = 0;
  for (const character of String(identity)) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return `squad-odds-tone-${hash % squadOddsToneCount}`;
}

function squadMatchChatWinPercents(event) {
  const homeOdds = Number(event.odds?.home);
  const awayOdds = Number(event.odds?.away);
  if (!(homeOdds > 1) || !(awayOdds > 1)) return [null, null];
  const homeImplied = 1 / homeOdds;
  const awayImplied = 1 / awayOdds;
  const total = homeImplied + awayImplied;
  return [Math.round((homeImplied / total) * 100), Math.round((awayImplied / total) * 100)];
}

function squadMatchChatCardTemplate(event) {
  const chatting = squadMatchChatCount(event.id);
  const label = chatting >= 1000 ? `${(chatting / 1000).toFixed(chatting % 1000 === 0 ? 0 : 1)}K` : String(chatting);
  const [homePercent, awayPercent] = squadMatchChatWinPercents(event);
  const percentLabel = (value, fallback) => (value == null ? escapeHtml(String(fallback ?? '—')) : `${value}%`);
  return `<a class="squad-match-chat-card" href="/event/${escapeHtml(event.id)}" data-link>
    <header>${event.status === 'live' ? `<b class="live-dot"></b>${t('Live')}` : escapeHtml(event.startsAt)}</header>
    <div class="squad-match-chat-row">${participantBadge(event, 'home')}<strong>${escapeHtml(event.home)}</strong><b class="${squadOddsToneClass(event.home)}">${percentLabel(homePercent, event.odds?.home)}</b></div>
    <div class="squad-match-chat-row">${participantBadge(event, 'away')}<strong>${escapeHtml(event.away)}</strong><b class="${squadOddsToneClass(event.away)}">${percentLabel(awayPercent, event.odds?.away)}</b></div>
    <footer><span>${label} ${t('chatting')}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v12H8l-4 4Z"/></svg></footer>
  </a>`;
}

function squadMatchChatShelfTemplate() {
  const live = events.filter((event) => event.status === 'live');
  const upcoming = events.filter((event) => event.status !== 'live');
  const picks = [...live, ...upcoming].slice(0, 8);
  if (!picks.length) return '';
  return `<section class="squad-match-chat-shelf" aria-label="Live match chat">
    <div class="squad-match-chat-track">${picks.map(squadMatchChatCardTemplate).join('')}</div>
  </section>`;
}

// The Discover tab is commented out for now: Squad is "your groups with your friends".
// To bring it back: a `data-social-tab="discover"` button next to "My groups", and
//   const discover = state.groups.filter((group) => !group.joined && group.visibility === 'public');
//   const list = state.socialTab === 'discover' ? discover : mine;   // ranked by profit like My groups
function socialTemplate() {
  const mine = state.groups.filter((group) => group.joined);
  state.socialTab = 'mine';
  const list = mine;
  const period = state.groupProfitPeriod;
  const ranked = [...list].sort((a, b) => Number(b.profit?.[period] ?? 0) - Number(a.profit?.[period] ?? 0));
  const emptyState = '<p class="social-empty">You have not joined a group yet. Create one, or enter a group code from a friend to join theirs.</p>';
  return `<main id="main-content" class="shell-width simple-page social-page">
    <div class="social-layout">
      <section class="social-main-column">
        ${squadMatchChatShelfTemplate()}
        ${state.groupCodeError ? `<p class="group-code-error">${escapeHtml(state.groupCodeError)}</p>` : ''}
        <section class="social-section social-directory">
      <div class="section-head compact">
        <div><span>Ranked by demo profit</span><h2>Your group standings</h2></div>
        <nav class="period-toggle">${['24h', '7d', '30d', 'all'].map((p) => `<button type="button" class="${period === p ? 'active' : ''}" data-group-period="${p}">${p.toUpperCase()}</button>`).join('')}</nav>
      </div>
      <div class="group-leaderboard-list">
        ${ranked.length ? ranked.map((group, index) => groupLeaderboardRowTemplate(group, index + 1)).join('') : emptyState}
      </div>
        </section>
      </section>
      <aside class="rail-column squad-sidebar" aria-label="Squad tools">
        <div class="rail-sticky squad-sidebar-sticky">
          <button type="button" class="squad-invite-banner" data-open-squad-invite><span><strong>Invite your group chat</strong><small>Bring your people to Rovva Squad</small></span><div class="squad-banner-icons">${['imessage', 'whatsapp', 'instagram', 'snapchat'].map((channel) => squadChannelIcon(channel)).join('')}</div><i aria-hidden="true">×</i></button>
          <section class="social-hero social-hero-card">
            <div class="social-hero-copy">
              <span>Rovva Squad</span>
              <h1>Follow the people behind the picks.</h1>
              <p>Build a trusted football group, share a pick with a code, and keep a transparent record of every demo call.</p>
            </div>
            <div class="social-hero-actions">
              <button type="button" class="social-primary-button" data-create-squad>Create a squad</button>
              <form class="group-code-form" data-group-code-form>
                <input type="text" name="code" placeholder="Enter group or pick code" maxlength="20" />
                <button type="submit">Open</button>
              </form>
            </div>
          </section>
        </div>
      </aside>
    </div>
  </main>`;
}

function squadWorkspaceDirectoryTemplate(activeGroupId) {
  const groups = state.groups.filter((group) => group.joined);
  const accountName = state.user?.name || 'Demo Player';
  return `<aside class="squad-workspace-directory" aria-label="Your squads"><a class="squad-workspace-back" href="/social" data-link>← Squad directory</a><header><span>ROVVA SQUAD</span><h2>Your groups</h2></header><nav>${groups.length ? groups.map((group) => `<a class="squad-workspace-group ${group.id === activeGroupId ? 'active' : ''}" href="/social/group/${encodeURIComponent(group.id)}" data-link><span class="squad-workspace-group-avatar ${userAvatarGradientClass()}">${escapeHtml(accountName.charAt(0))}</span><span><strong>${escapeHtml(group.name)}</strong><small>${group.memberCount} ${group.memberCount === 1 ? 'member' : 'members'}</small></span><i aria-hidden="true">›</i></a>`).join('') : '<p class="squad-workspace-empty">Create a squad to get started.</p>'}</nav><button type="button" class="squad-workspace-create" data-create-squad>+ Create a squad</button></aside>`;
}

function squadWorkspaceTemplate(group, content, pageClass = '') {
  return `<main id="main-content" class="shell-width simple-page social-page squad-workspace-page"><div class="squad-workspace-layout">${squadWorkspaceDirectoryTemplate(group.id)}<section class="squad-workspace-panel ${pageClass}">${content}</section></div></main>`;
}

function squadPositionsFor(group) {
  if (group?.backendPositions) return group.backendPositions;
  const activeStatuses = ['pending', 'open', 'live', 'under_review'];
  const settledStatuses = ['won', 'lost', 'void', 'cancelled', 'cashed_out'];
  const positions = new Map();
  const addPosition = (position) => {
    const key = `${position.userId}:${position.selection?.eventId}:${position.selection?.outcome}`;
    positions.set(key, position);
  };
  state.bets.filter((bet) => bet.eventId && (!bet.status || [...activeStatuses, ...settledStatuses].includes(bet.status))).forEach((bet) => {
      const selection = normalizeSelection({ eventId: bet.eventId, outcome: bet.outcome, home: bet.home, away: bet.away, odds: bet.odds });
      addPosition({
        id: `bet-${bet.id}`,
        sourceId: bet.id,
        sourceType: 'bet',
        groupId: group.id,
        userId: currentUserId(),
        user: state.user?.name || 'You',
        selection,
        stake: Number(bet.stake || 0),
        potentialReturn: Number(bet.potentialReturn || 0),
        currentValue: settledStatuses.includes(bet.status) ? Number(betReturnedAmount(bet) || 0) : Number(bet.currentValue ?? bet.stake ?? 0),
        status: bet.status || 'open',
        createdAt: bet.acceptedAt || bet.createdAt || new Date().toISOString(),
      });
  });
  groupPostsFor(group.id).forEach((post) => {
    const selection = normalizeSelection(post.selection);
    const event = eventById(selection.eventId);
    const owner = (group.members || []).find((member) => member.name === post.user || member.id === post.user);
    addPosition({
      id: `post-${post.id}`,
      sourceId: post.id,
      sourceType: 'post',
      groupId: group.id,
      userId: owner?.id || post.user,
      user: post.user,
      selection,
      stake: Number(post.stake || 100),
      potentialReturn: Number(post.stake || 100) * Number(selection.odds || 0),
      currentValue: Number(post.stake || 100),
      status: event?.status === 'live' ? 'live' : 'open',
      createdAt: post.createdAt,
      note: post.note,
    });
  });
  return [...positions.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function squadPositionCardTemplate(position, { chat = false, preview = false } = {}) {
  const selection = position.selection || {};
  const event = eventById(selection.eventId);
  const settled = isSettledBetStatus(position.status);
  const market = event ? `${event.home} vs ${event.away}` : `${selection.home || 'Market'} vs ${selection.away || ''}`;
  const direction = selection.outcome === 'home' ? selection.home : selection.outcome === 'away' ? selection.away : selection.outcome === 'draw' ? 'Draw' : selection.outcome || 'Position';
  const odds = Number(selection.odds || 0);
  const stake = Number(position.stake || 0);
  const current = Number(position.currentValue || 0);
  const payout = Number(position.potentialReturn || 0);
  const statusLabel = position.status === 'won' ? 'WON' : position.status === 'lost' ? 'LOST' : position.status === 'void' ? 'VOID' : position.status === 'cashed_out' ? 'CASHED OUT' : position.status === 'live' ? 'LIVE' : 'OPEN';
  const resultTone = position.status === 'lost' ? 'lost' : position.status === 'won' || !settled ? 'positive' : 'neutral';
  const liveOdds = Number(event?.odds?.[selection.outcome] || 0);
  const oddsMove = !settled && liveOdds && odds ? (liveOdds > odds ? 'up' : liveOdds < odds ? 'down' : '') : '';
  const nowLine = !settled && liveOdds ? `<small class="squad-position-now ${oddsMove}">Now ${liveOdds.toFixed(2)}x${oddsMove === 'up' ? ' ▲' : oddsMove === 'down' ? ' ▼' : ''}</small>` : '';
  const isMine = position.userId === state.user?.id || position.user === 'You' || (state.user?.name && position.user === state.user.name);
  const isLive = event?.status === 'live' || Boolean(event?.replayMinute);
  const isFinal = ['final', 'settled'].includes(event?.status);
  const period = event?.replayMinute || String(event?.startsAt || 'Live').replace(/^Live\s*[·-]?\s*/i, '').trim() || 'Live';
  const matchLine = isLive ? `<small class="squad-position-live"><i></i>Live${event.score ? ` · ${escapeHtml(event.score)}` : ''} · ${escapeHtml(period)}</small>` : isFinal ? `<small class="squad-position-live final">Full time${event.score ? ` · ${escapeHtml(event.score)}` : ''}</small>` : '';
  const alreadyShared = isMine && groupChatFor(position.groupId).some((message) => message.kind === 'position' && (message.pick?.position?.sourceId === position.sourceId));
  const canBet = !settled && Boolean(selection.eventId) && Boolean(event) && ['scheduled', 'live'].includes(event.status) && event.marketAvailable !== false;
  // Opens the match with the same side and the same stake in the bet slip, at today's price. Nothing is placed until the person confirms.
  const betButton = canBet ? `<button type="button" class="squad-position-bet" data-bet-on-position="${escapeHtml(selection.eventId)}" data-outcome="${escapeHtml(selection.outcome)}" data-stake="${stake}">${isMine ? 'Bet more' : 'Bet on this'} · ${currency(stake)}</button>` : '';
  const body = `<div class="squad-position-market"><span class="squad-position-market-name">${event ? `<span class="squad-position-logos">${participantBadge(event, 'home')}${participantBadge(event, 'away')}</span>` : ''}<span>${escapeHtml(market)}</span></span><b class="squad-position-status ${resultTone}">${statusLabel}</b></div>${matchLine}<strong class="squad-position-direction">${escapeHtml(direction)}</strong><p>Got in at <b>${odds.toFixed(2)}x</b></p>${nowLine}<div class="squad-position-values"><div><small>Staked</small><strong>${currency(stake)}</strong></div><div class="squad-position-win"><small>${settled ? (position.status === 'won' ? 'Won' : position.status === 'lost' ? 'Lost' : 'Result') : 'To win'}</small><strong class="${resultTone}">${currency(settled && position.status === 'lost' ? 0 : payout)}</strong></div></div>`;
  if (preview) return `<article class="squad-position-card squad-position-card-chat ${resultTone}">${body}</article>`;
  const openMatchAttrs = selection.eventId ? ` data-open-squad-position="${escapeHtml(selection.eventId)}" tabindex="0" role="link"` : '';
  if (chat) return `<article class="squad-position-card squad-position-card-chat ${resultTone}"${openMatchAttrs}>${body}${betButton}</article>`;
  return `<article class="squad-position-entry"><header><div class="avatar-sm ${groupPersonAvatarGradientClass(groupById(position.groupId), position.user)}">${escapeHtml(position.user.charAt(0))}</div><strong>${escapeHtml(position.user)}</strong><small>${escapeHtml(formatTimestamp(position.createdAt))}</small></header><div class="squad-position-card ${resultTone}"${openMatchAttrs}>${body}${!settled ? `<footer>${betButton}${isMine ? `<button type="button" class="squad-position-share" data-share-squad-position="${escapeHtml(position.id)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 12 16-8-5 16-3-6-8-2Z"/></svg>${alreadyShared ? 'Shared · send again' : 'Share to chat'}</button>` : ''}</footer>` : ''}</div></article>`;
}

function squadPositionsTemplate(group, posts) {
  const positions = squadPositionsFor(group);
  const owners = Array.from(new Map(positions.map((position) => [position.userId, position])).values());
  const selectedMember = state.groupPositionFilter === 'all' || owners.some((position) => position.userId === state.groupPositionFilter) ? state.groupPositionFilter : 'all';
  const visiblePositions = selectedMember === 'all' ? positions : positions.filter((position) => position.userId === selectedMember);
  if (!positions.length) return `<section class="squad-positions-empty" aria-labelledby="squad-positions-title"><h2 id="squad-positions-title">Positions</h2><div class="squad-no-positions"><strong>NO POSITIONS</strong><p>Browse from thousands of markets and share your picks in the Squad</p><a href="/sports/football" data-link>Browse markets</a></div></section>`;
  const totalCost = positions.reduce((total, position) => total + Number(position.stake || 0), 0);
  return `<section class="squad-positions" aria-labelledby="squad-positions-title"><header><div><h2 id="squad-positions-title">Positions</h2><p>${positions.length} ${positions.length === 1 ? 'position' : 'positions'} · ${currency(totalCost)} spent</p></div><button type="button" class="squad-position-filter-icon" aria-label="Filter positions">☷</button></header><div class="squad-position-filters"><button type="button" class="${selectedMember === 'all' ? 'active' : ''}" data-group-position-member="all"><span aria-hidden="true">◉</span> All ${positions.length}</button>${owners.map((position) => `<button type="button" class="${selectedMember === position.userId ? 'active' : ''}" data-group-position-member="${escapeHtml(position.userId)}"><span class="avatar-sm ${groupPersonAvatarGradientClass(group, position.user)}" aria-hidden="true">${escapeHtml(position.user.charAt(0))}</span>${escapeHtml(position.user)} ${positions.filter((item) => item.userId === position.userId).length}</button>`).join('')}</div>${(() => {
    const mineOf = (position) => position.userId === state.user?.id || position.user === 'You' || (state.user?.name && position.user === state.user.name);
    const mine = visiblePositions.filter(mineOf);
    const others = visiblePositions.filter((position) => !mineOf(position));
    return `<h3 class="squad-positions-subhead">Your positions<small>Share one to the chat and the squad can bet it too</small></h3><div class="squad-position-feed">${mine.length ? mine.map((position) => squadPositionCardTemplate(position)).join('') : '<p class="squad-positions-hint">You have no positions here yet. Place a bet on a match, then share it from here.</p>'}</div>${others.length ? `<h3 class="squad-positions-subhead">Shared by the squad<small>History of what members put in the chat</small></h3><div class="squad-position-feed">${others.map((position) => squadPositionCardTemplate(position)).join('')}</div>` : ''}`;
  })()}</section>`;
}

function groupDetailTemplate(groupId) {
  const group = groupById(groupId);
  if (!group) return notFoundTemplate();
  const posts = groupPostsFor(group.id);
  const messages = groupChatFor(group.id);
  const positionCount = squadPositionsFor(group).length;
  const members = group.members || [];
  const ownerMember = members.find((member) => member.id === (group.ownerId || 'you')) || members[0] || { name: group.name };
  return squadWorkspaceTemplate(group, `
    <a class="demo-back-link" href="/social" data-link>← Back to Squad</a>
    <section class="squad-page-head">
      <a href="/social" data-link class="squad-back-button" aria-label="Go back">‹</a>
      <a class="squad-owner-link" href="/social/group/${encodeURIComponent(group.id)}/settings" data-link aria-label="Open squad settings"><div class="squad-avatar ${groupPersonAvatarGradientClass(group, ownerMember.name)}" aria-hidden="true">${escapeHtml(ownerMember.name.charAt(0))}</div><div class="squad-page-title"><h1>${escapeHtml(group.name)}</h1><small>${group.memberCount} members · ${group.visibility === 'public' ? 'Public squad' : 'Private squad'}</small></div></a>
      <button type="button" class="squad-find-icon" data-open-group-invite-sheet="${escapeHtml(group.id)}" aria-label="Invite new members">${squadUserPlusIcon()}</button>
    </section>
    <nav class="squad-view-tabs" role="tablist" aria-label="Squad views">
      <button type="button" role="tab" aria-selected="${state.groupPanelTab === 'chat'}" class="${state.groupPanelTab === 'chat' ? 'active' : ''}" data-group-panel-tab="chat">Chat</button>
      <button type="button" role="tab" aria-selected="${state.groupPanelTab === 'positions'}" class="${state.groupPanelTab === 'positions' ? 'active' : ''}" data-group-panel-tab="positions">Positions${positionCount ? `<b class="squad-position-tab-count">${positionCount}</b>` : ''}</button>
    </nav>
    ${state.groupPanelTab === 'chat' ? `<div class="squad-dock ${squadDockFolded(group, messages) ? 'is-folded' : ''}" data-squad-dock data-group-id="${escapeHtml(group.id)}"><div class="squad-dock-full"><section class="squad-invite-card"><button type="button" class="squad-dock-fold" data-squad-dock-fold aria-label="Hide the invite card"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg></button>
      ${squadQrTemplate(group)}
      <div class="squad-invite-copy"><strong>${escapeHtml(group.name).toUpperCase()}</strong><p>Scan to join this squad and follow the conversation.</p><small>Invite code · ${escapeHtml(group.code)}</small></div>
    </section></div><button type="button" class="squad-dock-mini" data-squad-dock-top aria-label="Show the squad invite code">${squadQrTemplate(group)}<strong>${escapeHtml(group.name)}</strong><small>${escapeHtml(group.code)}</small></button>
    <div class="squad-share-actions"><button type="button" data-squad-share="${escapeHtml(group.id)}"><span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2-2v-6"/></svg></span><b>Share to</b></button><button type="button" data-squad-copy-link="${escapeHtml(group.id)}"><span aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M10.6 13.4a4 4 0 0 0 5.7 0l2.1-2.1a4 4 0 0 0-5.7-5.7l-1.2 1.2M13.4 10.6a4 4 0 0 0-5.7 0l-2.1 2.1a4 4 0 0 0 5.7 5.7l1.2-1.2"/></svg></span><b>Copy link</b></button><button type="button" data-open-squad-friends="${escapeHtml(group.id)}"><span aria-hidden="true">${squadUserPlusIcon()}</span><b>Find friends</b></button></div></div>
    ${state.groupShareOpen === group.id ? groupShareTemplate(group) : ''}
    <section class="squad-view-content">${groupChatTemplate(group, messages)}</section>` : `<section class="squad-view-content">${squadPositionsTemplate(group, posts)}</section>`}
    ${squadFriendsTemplate(group)}
  `, `group-detail-page ${state.groupPanelTab === 'chat' ? 'squad-chat-tab' : ''}`);
}

function infoTemplate(type) {
  if (type === '/help') return helpCenterTemplate();
  const content = {
    '/how-it-works': ['How the simulation works', 'Choose a synthetic event, add fixed decimal odds to a demo ticket, enter a fake stake and create a local receipt. No money moves.'],
    '/responsible-play': ['Responsible play', 'Rovva is being designed with limits, clear receipts, self-exclusion hooks and auditable controls as first-class requirements.'],
    '/terms': ['Terms', 'Prototype terms will be replaced after qualified legal and regulatory review.'],
    '/privacy': ['Privacy', 'This prototype stores language, ticket selections and demo receipts locally in your browser.'],
  }[type] || ['Rovva', 'A fixed-odds sportsbook simulation.'];
  return `<main id="main-content" class="shell-width simple-page info-page"><section><span>Rovva</span><h1>${content[0]}</h1><p>${content[1]}</p><a href="/" data-link>${t('Back to home')}</a></section></main>`;
}

function helpCenterTemplate() {
  const query = new URLSearchParams(window.location.search).get('q')?.trim().toLocaleLowerCase() || '';
  const matches = topic => !query || `${topic.title} ${topic.description} ${topic.articles.map(([question, answer]) => `${question} ${answer}`).join(' ')}`.toLocaleLowerCase().includes(query);
  const visibleTopics = helpTopics.filter(matches);
  return `<main id="main-content" class="shell-width simple-page help-center-page">
    <header class="help-center-hero"><span>ROVVA HELP CENTER</span><h1>How can we help?</h1><p>Choose a topic to find a dedicated guide for Rovva’s sportsbook preview.</p>
      <form class="help-search" data-help-search-form role="search"><label for="help-search-input">Search help topics</label><div><span aria-hidden="true">⌕</span><input id="help-search-input" name="q" type="search" data-help-search value="${escapeHtml(new URLSearchParams(window.location.search).get('q') || '')}" placeholder="Search bets, transactions, account…" autocomplete="off"><button type="submit" aria-label="Search help">Search</button></div></form>
    </header>
    <section class="help-directory" aria-labelledby="help-directory-title"><div class="help-section-heading"><div><span>HELP TOPICS</span><h2 id="help-directory-title">Browse by topic</h2></div><small data-help-topic-count aria-live="polite">${visibleTopics.length} ${visibleTopics.length === 1 ? 'topic' : 'topics'}</small></div>
      <div class="help-topic-grid">${helpTopics.map(topic => `<a href="/help/${topic.id}" data-link data-help-topic-card data-help-search-text="${escapeHtml(`${topic.title} ${topic.description} ${topic.articles.map(([question, answer]) => `${question} ${answer}`).join(' ')}`)}" class="help-topic-card" ${matches(topic) ? '' : 'hidden'}><span aria-hidden="true">${topic.icon}</span><div><strong>${topic.title}</strong><small>${topic.description}</small><em>${topic.articles.length} articles <b>›</b></em></div></a>`).join('')}</div><p class="help-directory-empty" data-help-empty ${visibleTopics.length ? 'hidden' : ''}>No help topics match that search. Try another word or browse all topics.</p>
    </section>
    <section class="help-contact-banner"><div><span>NEED MORE HELP?</span><h2>Contact Rovva support</h2><p>Send a request and keep a clear record of what you asked about.</p></div><div class="help-banner-actions"><a class="help-secondary-button" href="/help/requests" data-link>My requests</a><a class="help-primary-button" href="/help/contact" data-link>Contact support <b>→</b></a></div></section>
    <p class="help-demo-disclosure">Rovva preview · Sports, wallet, and casino information on these pages may be synthetic. Support requests are customer records only and do not change financial or betting records.</p>
  </main>`;
}

const helpTopics = [
  { id: 'bets', icon: '🎟️', title: 'My bets', description: 'Bet tickets, references, statuses, and results.', articles: [
    ['Find a bet and its reference', 'Open My Bets from your account menu or portfolio. Open a ticket to see its Rovva reference, selections, accepted demo odds, stake, and recorded status. The reference helps identify the exact ticket in this preview.'],
    ['Understand ticket statuses', 'A ticket’s status is the status recorded by this Rovva preview. Open and live tickets have not been shown as settled. Won, lost, void, or other final labels in this demo do not represent a supplier-confirmed real-money result.'],
    ['A bet is missing from My Bets', 'Confirm you are signed into the same development account that created the demo ticket. If the account differs, its history can differ too. This preview is not a production account or cross-device history service.'],
    ['A bet looks pending or its result is unclear', 'Keep the displayed bet reference and check My Bets again. Do not place another bet to resolve an uncertain submission. If you still need help, include the exact bet reference in a support request.'],
    ['Accepted odds and price changes', 'The ticket displays the accepted demo odds saved with that ticket. A future sportsbook supplier must define its authoritative acceptance response, reference, and any re-offer behavior.'],
    ['Settlement, voids, and corrections', 'The preview may show synthetic settlement labels. It is not authoritative for a real sportsbook result. Supplier rules, finality, correction history, and customer dispute handling remain to be agreed.'],
    ['Can a placed bet be changed or cancelled?', 'This preview does not provide a customer bet-editing service. Whether a real bet can be changed, cancelled, or cashed out depends on the eventual operator rules and supplier capabilities.'],
  ] },
  { id: 'wallet', icon: '◫', title: 'Wallet and transactions', description: 'Demo balance, deposits, withdrawals, and receipts.', articles: [
    ['Is the Rovva balance real money?', 'No. This local preview uses fake ETB for product testing. It does not represent funds held by Rovva, a bank, or a payment provider.'],
    ['Find a transaction and receipt', 'Open My Bets and choose Wallet to view demo activity. Open a row for its Rovva transaction ID, recorded status, timestamps, and any available provider reference.'],
    ['Why is a transaction pending?', 'A pending label means the local record is not shown as final in this preview. It does not prove that a provider or bank has completed a payment. Keep the transaction ID available and do not assume a displayed pending record is settled.'],
    ['Are deposits and withdrawals live?', 'No real-money deposit or withdrawal is available from this preview. Test screens and test-mode checkout do not mean live payment processing is ready.'],
    ['What does a provider reference mean?', 'A provider reference can help identify a request with that provider. By itself, it is not proof of provider verification, bank settlement, or a final wallet movement.'],
    ['What if my wallet amount looks wrong?', 'Open the transaction receipt and note its Rovva transaction ID and displayed status. Include that exact ID in a support request so the issue can be investigated without changing the record.'],
  ] },
  { id: 'account', icon: '◎', title: 'Account and access', description: 'Sign-in, account data, and privacy basics.', articles: [
    ['Why does My Bets or Wallet ask me to sign in?', 'These pages show account-associated demo records. Sign in to see the records for the active development account.'],
    ['Why do I see a different balance or history?', 'The preview can use different local demo accounts or isolated demo runs. Check that you are in the expected preview and signed into the expected account before comparing records.'],
    ['Will demo records follow me to another device?', 'Cross-device persistence, production account recovery, and account history are not established by this preview.'],
    ['How do I get account access help?', 'Use Contact support and describe the access problem without sending passwords, payment credentials, or one-time codes.'],
  ] },
  { id: 'sports', icon: '⚽', title: 'Sports and events', description: 'Sports catalogue, event pages, and displayed markets.', articles: [
    ['Are fixtures, scores, and odds live?', 'This multi-sport preview uses synthetic fixtures and mock odds. It is for reviewing Rovva’s customer interface and is not a connected sportsbook supplier feed.'],
    ['Why is a market or selection unavailable?', 'A selection can be unavailable in the demo data or current preview state. That does not indicate a real bookmaker’s market suspension or availability.'],
    ['Where can I see my selected bet?', 'Selections before submission appear in the bet slip. A ticket appears in My Bets only after the demo flow records it as accepted.'],
    ['Who controls real odds and results?', 'That depends on the contracted sportsbook supplier and written operating agreement. Rovva has not connected a supplier in this preview.'],
    ['Why do competition or team logos differ?', 'The preview uses locally mapped artwork where available and fallbacks otherwise. Supplier feeds may use different identifiers; production mapping requires the supplier’s catalogue and agreed asset rights.'],
  ] },
  { id: 'casino', icon: '♛', title: 'Casino', description: 'What is and is not available in the casino preview.', articles: [
    ['Can I play a casino game for real?', 'No. The current casino area is a visual product preview. It is not connected to a casino supplier and does not create real game sessions, rounds, or winnings.'],
    ['Are the displayed casino games real provider titles?', 'The current tiles are demonstration content, not proof that Rovva has licensed or integrated those games. A provider catalogue and content rights have not been established.'],
    ['Where will I see casino round history?', 'There is no provider-backed casino round history in the current preview. A future integration needs round references, session recovery, and provider evidence before Rovva can show authoritative history or investigate a round.'],
  ] },
  { id: 'responsible-play', icon: '◈', title: 'Responsible play', description: 'Preview limits and future account protections.', articles: [
    ['Is this a real-money gambling service?', 'No. Rovva is currently a fake-money product preview. Do not deposit or wager real money through this preview.'],
    ['Are real-money play limits available?', 'No real-money gambling controls are active in this preview. Account eligibility, limits, exclusions, and enforcement must be designed and verified before any real-money launch.'],
    ['What should I do if gambling is affecting me?', 'Do not use this demo as a gambling service. For a real gambling concern, contact a qualified support service available in your location. Rovva has not established a staffed gambling-support service through this preview.'],
  ] },
  { id: 'technical', icon: '⌁', title: 'Technical help', description: 'Loading, browser, and preview issues.', articles: [
    ['A page is stuck loading', 'Refresh the local preview. If it continues, note which page you were on and what you were trying to do. This demo does not send diagnostic information to a support team.'],
    ['Why does the app say it cannot connect?', 'The preview UI and its local demo API run as separate services. If the API is stopped or unreachable, account and sports data may not load.'],
    ['Does this preview support every phone or browser?', 'The interface is designed to adapt to smaller screens, but this preview is not a guarantee of production device support.'],
  ] },
];

function helpTopicTemplate(topicId) {
  const topic = helpTopics.find(item => item.id === topicId);
  if (!topic) return notFoundTemplate();
  const activity = topic.id === 'bets' ? '<a href="/my-bets" data-link>Open My Bets <b>›</b></a>'
    : topic.id === 'wallet' ? '<a href="/my-bets?tab=wallet" data-link>Open Wallet activity <b>›</b></a>' : '';
  return `<main id="main-content" class="shell-width simple-page help-topic-page">
    <a class="help-back-link" href="/help" data-link>← Help Center</a>
    <header class="help-topic-hero"><span>${topic.icon} &nbsp; ROVVA HELP</span><h1>${topic.title}</h1><p>${topic.description} This guide describes the current Rovva preview.</p></header>
    <div class="help-topic-layout"><section class="help-topic-articles" aria-label="${topic.title} help articles">${topic.articles.map(([question, answer], index) => `<article class="help-guide-article"><span class="help-guide-index">${String(index + 1).padStart(2, '0')}</span><div><h2>${question}</h2><p>${answer}</p></div></article>`).join('')}</section>
      <aside class="help-topic-aside"><section><span>RELATED</span><h2>Open your records</h2><p>Review the demo information associated with your account.</p>${activity}<a href="/help/requests" data-link>View support requests <b>›</b></a><a href="/help" data-link>Browse all help topics <b>›</b></a></section><section class="help-contact-card"><span>NEED MORE HELP?</span><h2>Contact support</h2><p>Send a customer-owned request with the relevant reference if you have one.</p><a class="help-primary-button" href="/help/contact" data-link>Contact support <b>→</b></a></section></aside>
    </div><p class="help-demo-disclosure">Preview information only · Support records do not change financial or betting records.</p>
  </main>`;
}

const supportStatusLabel = { submitted: 'Submitted', in_review: 'In review', needs_information: 'Needs information', resolved: 'Resolved' };
const supportTopicLabel = { bet: 'Bet', wallet: 'Wallet', account: 'Account', technical: 'Technical', responsible_play: 'Responsible play', casino: 'Casino', other: 'Other' };

function supportRequestRow(request) {
  return `<a class="help-request-row" href="/help/requests/${encodeURIComponent(request.id)}" data-link><span class="help-request-icon">${request.topic === 'bet' ? '🎟️' : request.topic === 'wallet' ? '◫' : '◎'}</span><span class="help-request-main"><strong>${escapeHtml(supportTopicLabel[request.topic] || 'Support')} · ${escapeHtml(request.reason)}</strong><small>${escapeHtml(formatFullTimestamp(request.createdAt))} · ${escapeHtml(request.id)}</small></span><span class="help-request-status help-request-status-${escapeHtml(request.status)}">${escapeHtml(supportStatusLabel[request.status] || request.status)}</span><b aria-hidden="true">›</b></a>`;
}

function helpRequestsTemplate() {
  if (!state.user) return `<main id="main-content" class="shell-width simple-page help-contact-page"><a class="help-back-link" href="/help" data-link>← Help Center</a><section class="help-contact-form-card"><span>ROVVA SUPPORT</span><h1>Sign in to view requests</h1><p>Your support history is private to your Rovva account.</p><a class="help-primary-button" href="/login" data-link>Sign in <b>→</b></a></section></main>`;
  const content = state.supportRequestsStatus === 'loading' ? '<p class="help-request-empty">Loading your support requests…</p>' : state.supportRequestsStatus === 'error' ? `<p class="help-request-empty" role="alert">${escapeHtml(state.supportRequestsError)} <button type="button" data-retry-support>Try again</button></p>` : state.supportRequests.length ? `<div class="help-request-list">${state.supportRequests.map(supportRequestRow).join('')}</div>` : '<p class="help-request-empty">You have not submitted a support request yet.</p>';
  return `<main id="main-content" class="shell-width simple-page help-requests-page"><a class="help-back-link" href="/help" data-link>← Help Center</a><header class="help-topic-hero"><span>ROVVA SUPPORT</span><h1>My support requests</h1><p>Private records for this account. A request is investigative only and never changes a bet or balance.</p></header><section class="help-requests-card">${content}<a class="help-primary-button" href="/help/contact" data-link>Contact support <b>→</b></a></section></main>`;
}

function helpRequestDetailTemplate(id) {
  const request = state.supportRequests.find(item => item.id === id) || state.supportRequestDetail;
  if (state.supportRequestsStatus === 'loading') return `<main id="main-content" class="shell-width simple-page help-contact-page"><a class="help-back-link" href="/help/requests" data-link>← My requests</a><section class="help-contact-form-card"><p>Loading request…</p></section></main>`;
  if (!request) return notFoundTemplate();
  return `<main id="main-content" class="shell-width simple-page help-request-detail"><a class="help-back-link" href="/help/requests" data-link>← My requests</a><section class="help-contact-form-card"><span>${escapeHtml(supportTopicLabel[request.topic] || 'ROVVA SUPPORT')}</span><h1>${escapeHtml(request.reason)}</h1><div class="help-request-detail-meta"><span class="help-request-status help-request-status-${escapeHtml(request.status)}">${escapeHtml(supportStatusLabel[request.status] || request.status)}</span><small>${escapeHtml(request.id)} · ${escapeHtml(formatFullTimestamp(request.createdAt))}</small></div><p class="help-request-message">${escapeHtml(request.message)}</p>${request.betId ? `<p class="help-request-reference"><strong>Bet reference</strong><code>${escapeHtml(request.betId)}</code></p>` : ''}${request.transactionId ? `<p class="help-request-reference"><strong>Transaction reference</strong><code>${escapeHtml(request.transactionId)}</code></p>` : ''}<section class="help-message-thread"><h2>Conversation</h2>${(request.messages || []).length ? request.messages.map(message => `<article class="help-message help-message-${escapeHtml(message.authorType)}"><strong>${message.authorType === 'staff' ? 'Rovva support' : 'You'}</strong><small>${escapeHtml(formatFullTimestamp(message.createdAt))}</small><p>${escapeHtml(message.body)}</p></article>`).join('') : '<p class="help-request-empty">No replies yet.</p>'}<form data-support-message-form><label>Reply<textarea name="body" rows="4" maxlength="4000" required placeholder="Add information or reply to support"></textarea></label><button type="submit" class="help-primary-button" ${state.supportMessageSubmitting ? 'disabled' : ''}>${state.supportMessageSubmitting ? 'Sending…' : 'Send reply'} <b>→</b></button></form></section><p class="help-contact-notice">Messages are append-only records for this support request. They do not change your wallet, bets, or payment status.</p></section></main>`;
}

function helpContactTemplate() {
  if (!state.user) return `<main id="main-content" class="shell-width simple-page help-contact-page"><a class="help-back-link" href="/help" data-link>← Help Center</a><section class="help-contact-form-card"><span>ROVVA SUPPORT</span><h1>Sign in to contact support</h1><p>Support requests are private to your Rovva account.</p><a class="help-primary-button" href="/login" data-link>Sign in <b>→</b></a></section></main>`;
  return `<main id="main-content" class="shell-width simple-page help-contact-page"><a class="help-back-link" href="/help" data-link>← Help Center</a>
    <section class="help-contact-form-card"><span>ROVVA SUPPORT</span><h1>Contact support</h1><p>Describe the issue clearly. Never include passwords, payment credentials, or one-time codes.</p>
      <form data-support-form><label>Topic<select name="topic" required><option value="">Choose a topic</option><option value="bet">My bet</option><option value="wallet">Wallet or transaction</option><option value="account">Account access</option><option value="technical">Technical issue</option><option value="responsible_play">Responsible play</option><option value="casino">Casino</option><option value="other">Other</option></select></label><label>Reason<input name="reason" maxlength="80" required placeholder="What do you need help with?" /></label><label>Bet or transaction reference <small>(required for bet or wallet requests)</small><input name="reference" maxlength="160" placeholder="Optional Rovva reference" /></label><label>Message<textarea name="message" maxlength="4000" rows="7" required placeholder="Tell us what happened and what you need help with"></textarea></label><button type="submit" class="help-primary-button" ${state.supportSubmitting ? 'disabled' : ''}>${state.supportSubmitting ? 'Sending…' : 'Send support request'} <b>→</b></button></form>
      ${state.supportNotice ? `<p class="help-contact-notice help-contact-success" role="status">${escapeHtml(state.supportNotice)} <a href="/help/requests" data-link>View my requests</a></p>` : ''}
      <p class="help-contact-notice" role="note">Support records are investigative only. Submitting a request does not change your wallet, bet, or payment status.</p>
    </section>
  </main>`;
}

function notFoundTemplate() {
  return `<main id="main-content" class="shell-width simple-page"><div class="empty-state"><h1>${t('Page not found')}</h1><a href="/" data-link>${t('Back to home')}</a></div></main>`;
}

function errorStateTemplate(title, detail) {
  return `<main id="main-content" class="shell-width simple-page"><section class="error-state" role="alert"><span>Rovva demo</span><h1>${escapeHtml(title)}</h1><p>${escapeHtml(detail)}</p><button type="button" data-retry-data>Retry</button><a href="/" data-link>Back to home</a></section></main>`;
}

function bettingStateLabTemplate() {
  return `<section class="bet-state-lab" aria-labelledby="bet-state-lab-title">
    <header><div><span>DEMO STATE LAB</span><h2 id="bet-state-lab-title">Test betting exceptions</h2><p>Open each controlled state to review the customer message and recovery action.</p></div><span class="bet-state-lab-count">${bettingExceptionStates.length} states</span></header>
    <div class="bet-state-grid">${bettingExceptionStates.map((exception) => `<button type="button" data-open-exception="${exception.id}"><strong>${escapeHtml(exception.label)}</strong><small>${escapeHtml(exception.tag)}</small><em>›</em></button>`).join('')}</div>
  </section>`;
}

function demoStatePageTemplate() {
  return `<main id="main-content" class="shell-width simple-page demo-state-page">
    <a class="demo-back-link" href="/" data-link>← Back to Rovva</a>
    <header class="demo-state-page-head"><span>INTERNAL DEMO TOOL</span><h1>Betting state controls</h1><p>Use these controlled states to review how Rovva responds when a fixed-odds bet cannot proceed normally.</p></header>
    ${replayControlsTemplate()}
    ${bettingStateLabTemplate()}
  </main>`;
}

function routeTemplate() {
  const path = currentPath();
  if (path === '/demo/states') return demoStatePageTemplate();
  if (path === '/help') return helpCenterTemplate();
  if (path === '/help/contact') return helpContactTemplate();
  if (path === '/help/requests') return helpRequestsTemplate();
  if (path.startsWith('/help/requests/')) return helpRequestDetailTemplate(decodeURIComponent(path.split('/').pop()));
  if (path.startsWith('/help/')) return helpTopicTemplate(decodeURIComponent(path.split('/').pop()));
  if (path === '/search') return searchTemplate();
  if (path.startsWith('/event/')) return eventTemplate(decodeURIComponent(path.split('/').pop()));
  if (path === '/login' || path === '/signup') return authTemplate(path.slice(1));
  if (path === '/wallet') {
    state.betTab = 'wallet';
    window.history.replaceState(null, '', '/my-bets?tab=wallet');
    return protectedAccountTemplate('/my-bets');
  }
  if (path === '/my-bets') {
    const requestedTab = new URLSearchParams(window.location.search).get('tab');
    if (requestedTab === 'wallet') state.betTab = 'wallet';
    else if (state.betTab === 'wallet') state.betTab = 'open';
    return protectedAccountTemplate(path);
  }
  if (path === '/profile') return protectedAccountTemplate(path);
  if (path.startsWith('/social/group/')) {
    const parts = path.split('/').filter(Boolean);
    if (parts[3] === 'settings') return squadSettingsTemplate(decodeURIComponent(parts[2]));
    if (parts[3] === 'members') return squadMembersTemplate(decodeURIComponent(parts[2]));
    if (parts[3] === 'manage') return notFoundTemplate();
    if (parts[3] === 'campaign') return manageCampaignTemplate(decodeURIComponent(parts[2]));
    if (parts[2] === 'live') return liveRoomTemplate(decodeURIComponent(parts[1]));
    if (parts[3] === 'live') return liveRoomTemplate(decodeURIComponent(parts[2]));
    return groupDetailTemplate(decodeURIComponent(parts[2]));
  }
  if (path.startsWith('/social/member/')) {
    const parts = path.split('/').filter(Boolean);
    return memberProfileTemplate(decodeURIComponent(parts[2]), decodeURIComponent(parts[3] || ''));
  }
  if (path === '/social') return socialTemplate();
  if (['/how-it-works', '/responsible-play', '/terms', '/privacy'].includes(path)) return infoTemplate(path);
  if (path === '/casino') return casinoTemplate();
  if (['/sports', '/sports/live', '/sports/football', '/football', '/live'].includes(path)) return sportsTemplate();
  if (['/', '/ethiopia', '/popular'].includes(path)) return homeTemplate();
  return notFoundTemplate();
}

function footerTemplate() {
  return `<footer class="site-footer"><div class="shell-width">
    <div class="footer-grid"><div class="footer-brand"><a class="brand" href="/" data-link><span>Rovva</span></a><p>Sports, made clearer.</p><span>Web prototype · v0.1</span></div>
      <div><h2>${t('Markets')}</h2><a href="/football" data-link>${t('Football')}</a><a href="/live" data-link>${t('Live')}</a><a href="/ethiopia" data-link>${t('Ethiopia')}</a><a href="/popular" data-link>${t('Popular')}</a></div>
      <div><h2>${t('Support')}</h2><a href="/help" data-link>${t('Help center')}</a><a href="/responsible-play" data-link>${t('Responsible play')}</a><a href="/how-it-works" data-link>${t('How it works')}</a></div>
      <div><h2>${t('Company')}</h2><a href="/terms" data-link>${t('Terms')}</a><a href="/privacy" data-link>${t('Privacy')}</a><span>Roadmap</span></div></div>
    <div class="footer-legal"><span>Rovva © 2026</span><p>${t('Simulation only. No real-money wagering is available.')} ${replayInfo?.enabled ? 'Historical match data and recorded bookmaker odds. Bets, balances and cash-out are simulated.' : hasExternalSportsData() ? 'Bookmaker odds come from The Odds API. Scores and chart history are synthetic; bet placement and settlement are simulated.' : 'Fixtures, odds, scores, and chart history are demo data; bet placement and settlement are simulated.'}</p><a href="https://www.tradingview.com" target="_blank" rel="noreferrer">Charts by TradingView Lightweight Charts</a><details class="legal-disclosure"><summary>Simulation disclosure</summary><span>Wallet balances, bet placement, results, and settlements are simulated locally through the Rovva backend. No real-money wagering is connected.</span></details></div>
  </div></footer>`;
}

function mobileNavTemplate() {
  const portfolioPath = state.user ? '/my-bets' : '/login';
  const portfolioAttrs = state.user ? 'data-link' : 'data-auth-open="login"';
  const portfolioValue = state.user ? `ETB ${Math.round(Number(state.user.balance) + demoOpenBetsValue()).toLocaleString('en-US')}` : 'ETB 0';
  return `${state.mobileSearchOpen ? `<div class="mobile-search-panel"><form class="mobile-search-form" data-search-form role="search"><span aria-hidden="true">⌕</span><input name="q" data-search-input aria-label="Search matches, teams, leagues" placeholder="Search matches, teams, leagues" autocomplete="off" autofocus><button type="button" data-mobile-search-close aria-label="Close search">×</button><div class="search-dropdown open">${searchQuickSportsTemplate()}</div></form></div>` : ''}<nav class="mobile-nav" aria-label="Mobile navigation">
    <a href="/" ${activePath('/') ? 'class="active"' : ''} data-link><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.5 12 4l8 7.5v7a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-7Z"/><path d="M9 20v-5h6v5"/></svg><span>Home</span></a>
    <button type="button" class="${state.mobileSearchOpen || currentPath() === '/search' ? 'active' : ''}" data-mobile-search aria-label="Search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.7"/><path d="m16 16 5 5"/></svg><span>Search</span></button>
    <a href="${portfolioPath}" ${portfolioAttrs} class="portfolio ${['/my-bets', '/wallet', '/profile'].some((path) => currentPath().startsWith(path)) ? 'active' : ''}"><em>${portfolioValue}</em><span>Portfolio</span></a>
  </nav>`;
}

function setupRail() {
  railObserver?.disconnect();
  const rail = document.querySelector('[data-rail]');
  if (!rail) return;
  const update = () => rail.style.setProperty('--rail-height', `${rail.offsetHeight}px`);
  update();
  railObserver = new ResizeObserver(update);
  railObserver.observe(rail);
}

function updateShelfControls(track) {
  if (!track) return;
  const id = track.dataset.shelf;
  const back = document.querySelector(`[data-shelf-back="${id}"]`);
  const forward = document.querySelector(`[data-shelf-forward="${id}"]`);
  const canScrollLeft = track.scrollLeft > 2;
  const canScrollRight = track.scrollLeft < track.scrollWidth - track.clientWidth - 2;
  track.classList.toggle('can-scroll-left', canScrollLeft);
  track.classList.toggle('can-scroll-right', canScrollRight);
  if (back) back.disabled = !canScrollLeft;
  if (forward) forward.disabled = !canScrollRight;
}

function setupShelves() {
  document.querySelectorAll('[data-shelf]').forEach((track) => {
    updateShelfControls(track);
    track.addEventListener('scroll', () => updateShelfControls(track), { passive: true });
  });
}

function setupFeaturedAnimation() {
  const match = document.querySelector('.featured-match.slide-next, .featured-match.slide-previous');
  if (!match) return;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    match.classList.remove('slide-next', 'slide-previous');
    state.featuredDirection = null;
  };
  match.addEventListener('animationend', (event) => { if (event.target === match) finish(); });
  window.setTimeout(finish, 500);
}

// Real (simulated) bets feed the reel beside the odds graph: on the open match page and on the home featured card.
let featuredReel = null;
let featuredReelEventId = null;
let betFeedTimer = null;
let betFeedBusy = false;
const betFeedCursor = new Map(); // eventId -> time of the newest bet already shown

async function pollBetFeed() {
  if (betFeedBusy) return;
  betFeedBusy = true;
  try {
    const targets = [];
    const matchChart = document.querySelector('[data-probability-chart][data-bet-flow]');
    if (matchChart && destroyEventChart.pushBets) targets.push([matchChart.dataset.eventId, (bets) => destroyEventChart.pushBets(bets)]);
    if (featuredReel && featuredReelEventId && document.querySelector('[data-featured-chart]')) targets.push([featuredReelEventId, (bets) => featuredReel.push(bets)]);
    for (const [eventId, push] of targets) {
      const cursor = betFeedCursor.get(eventId);
      try {
        const feed = await getRecentBets(eventId, cursor, cursor ? 40 : 8);
        if (feed.cursor) betFeedCursor.set(eventId, feed.cursor);
        push(feed.bets);
      } catch { /* the reel is decoration: a failed poll just means no new labels */ }
    }
  } finally { betFeedBusy = false; }
}

function scheduleBetFeed() {
  window.clearTimeout(betFeedTimer);
  betFeedTimer = null;
  const connection = navigator.connection || {};
  const delay = pollDelayMs({ hidden: document.hidden, online: state.online, saveData: Boolean(connection.saveData), effectiveType: connection.effectiveType || '', baseMs: 3_000 });
  if (delay === null) return; // hidden/offline: resumes from the visibility handler
  betFeedTimer = window.setTimeout(async () => {
    if (!document.hidden) await pollBetFeed();
    scheduleBetFeed();
  }, delay);
}

function syncBetFeed() {
  const wanted = Boolean(document.querySelector('[data-probability-chart][data-bet-flow]') || document.querySelector('[data-featured-chart]'));
  if (!wanted) { window.clearTimeout(betFeedTimer); betFeedTimer = null; return; }
  if (!betFeedTimer) { betFeedTimer = window.setTimeout(() => pollBetFeed().then(scheduleBetFeed), 600); }
}

function setupFeaturedChart() {
  const panel = document.querySelector('[data-featured-chart]');
  const svg = panel?.querySelector('.featured-chart-svg');
  if (!panel || !svg) return;
  let history;
  try { history = JSON.parse(panel.dataset.history || '[]'); } catch { return; }
  if (!history.length) return;
  const keys = (panel.dataset.series || 'home,draw,away').split(',');
  const colors = outcomeColors;
  const low = Number(panel.dataset.low);
  const high = Number(panel.dataset.high);
  const clip = panel.querySelector('[data-featured-clip]');
  const crosshair = panel.querySelector('[data-featured-crosshair]');
  const tooltip = panel.querySelector('[data-featured-tooltip]');
  const markers = Object.fromEntries(keys.map((key) => [key, panel.querySelector(`[data-featured-marker="${key}"]`)]));
  featuredReel?.dispose();
  featuredReel = null;
  featuredReelEventId = panel.dataset.eventId || null;
  import('./betReel.js').then(({ createBetReel }) => { if (panel.isConnected) featuredReel = createBetReel(panel, { colorFor: (outcome) => colors[outcome] }); }).catch(() => {});
  const y = (value) => 8 + (high - value) / Math.max(1, high - low) * 134;
  const setPoint = (index, pointX) => {
    const point = history[index];
    clip?.setAttribute('width', pointX.toFixed(1));
    crosshair?.setAttribute('x1', pointX.toFixed(1));
    crosshair?.setAttribute('x2', pointX.toFixed(1));
    crosshair?.classList.add('visible');
    const rows = keys.map((key) => {
      const raw = point[key];
      const value = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
      const series = panel.querySelector(`[data-featured-series="${key}"]`);
      const label = series?.querySelector('b')?.textContent || key;
      const display = series?.querySelector('[data-featured-value]');
      if (display) display.textContent = value == null ? '—' : `${Math.round(value)}%`;
      if (value != null) { markers[key]?.setAttribute('cx', pointX.toFixed(1)); markers[key]?.setAttribute('cy', y(value).toFixed(1)); markers[key]?.classList.add('scrubbing'); }
      return `<span><i style="--series-color:${colors[key]}"></i><b>${escapeHtml(label)}</b><strong>${value == null ? '—' : `${Math.round(value)}%`}</strong></span>`;
    }).join('');
    const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric' }).format(new Date(Number(point.time) * 1000));
    tooltip.innerHTML = `<time>${date}</time>${rows}`;
    tooltip.classList.add('visible');
    tooltip.setAttribute('aria-hidden', 'false');
    const svgRect = svg.getBoundingClientRect();
    const left = svg.offsetLeft + pointX / 440 * svgRect.width;
    tooltip.style.left = `${Math.max(4, Math.min(panel.clientWidth - 148, left + (pointX > 255 ? -152 : 10)))}px`;
  };
  const restore = () => {
    clip?.setAttribute('width', '392');
    crosshair?.classList.remove('visible');
    tooltip.classList.remove('visible');
    tooltip.setAttribute('aria-hidden', 'true');
    const latest = history.at(-1);
    keys.forEach((key) => {
      const display = panel.querySelector(`[data-featured-series="${key}"] [data-featured-value]`);
      const value = typeof latest[key] === 'number' && Number.isFinite(latest[key]) ? latest[key] : null;
      if (display) display.textContent = value == null ? '—' : `${Math.round(value)}%`;
      if (value != null) { markers[key]?.setAttribute('cx', '392'); markers[key]?.setAttribute('cy', y(value).toFixed(1)); }
      markers[key]?.classList.remove('scrubbing');
    });
  };
  svg.addEventListener('pointermove', (event) => {
    const rect = svg.getBoundingClientRect();
    const pointX = Math.max(0, Math.min(392, (event.clientX - rect.left) / rect.width * 440));
    const index = Math.max(0, Math.min(history.length - 1, Math.round(pointX / 392 * (history.length - 1))));
    setPoint(index, index / Math.max(1, history.length - 1) * 392);
  });
  let touchScrubbing = false;
  const scrubFromTouch = (clientX) => {
    const rect = svg.getBoundingClientRect();
    const pointX = Math.max(0, Math.min(392, (clientX - rect.left) / rect.width * 440));
    const index = Math.max(0, Math.min(history.length - 1, Math.round(pointX / 392 * (history.length - 1))));
    setPoint(index, index / Math.max(1, history.length - 1) * 392);
  };
  svg.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch') return;
    touchScrubbing = true;
    svg.setPointerCapture?.(event.pointerId);
    event.preventDefault();
    scrubFromTouch(event.clientX);
  }, { passive: false });
  svg.addEventListener('pointermove', (event) => {
    if (!touchScrubbing || event.pointerType !== 'touch') return;
    event.preventDefault();
    scrubFromTouch(event.clientX);
  }, { passive: false });
  svg.addEventListener('pointerup', (event) => { if (event.pointerType === 'touch') touchScrubbing = false; });
  svg.addEventListener('pointercancel', () => { touchScrubbing = false; restore(); });
  svg.addEventListener('pointerleave', restore);
}

// The invite card (QR, name, share buttons) folds to a slim bar when you scroll down the page, and unfolds when you scroll back to the
// top, tap the bar, or tap the card's arrow. Folding is a timed animation, not tied to the scroll position: a card whose height followed
// the scroll position would change the page height under the pointer, clamp the scroll position, and leave you stuck.
const squadDockState = new Map();
let squadDockCleanup = null;
let squadDockSetFolded = null;
const squadDockFolded = (group, messages) => (squadDockState.has(group.id) ? squadDockState.get(group.id) : messages.length > 0);
let squadChatScroll = { groupId: null, top: 0, stick: true };

function setupSquadDock() {
  squadDockCleanup?.();
  squadDockCleanup = null;
  squadDockSetFolded = null;
  const dock = document.querySelector('[data-squad-dock]');
  const list = document.querySelector('.squad-chat-tab .group-chat-messages');
  const card = dock?.querySelector('.squad-invite-card');
  if (!dock || !list || !card) return;
  const groupId = dock.dataset.groupId;
  const jump = document.querySelector('[data-chat-jump]');
  dock.style.setProperty('--full-h', `${card.scrollHeight}px`);
  // Back where you were: at the latest message unless you had scrolled up.
  const saved = squadChatScroll.groupId === groupId ? squadChatScroll : { top: 0, stick: true };
  let stick = saved.stick;
  const toBottom = () => { list.scrollTop = list.scrollHeight; };
  if (stick) toBottom(); else list.scrollTop = saved.top;
  let last = list.scrollTop;
  let lockUntil = performance.now() + 350;
  const setFolded = (folded) => {
    if (dock.classList.contains('is-folded') === folded) return;
    dock.classList.toggle('is-folded', folded);
    squadDockState.set(groupId, folded);
    lockUntil = performance.now() + 450;
  };
  const onScroll = () => {
    const top = list.scrollTop;
    stick = list.scrollHeight - top - list.clientHeight < 60;
    squadChatScroll = { groupId, top, stick };
    if (jump) jump.hidden = list.scrollHeight - top - list.clientHeight < 240;
    if (performance.now() < lockUntil) { last = top; return; }
    const delta = top - last;
    last = top;
    const folded = dock.classList.contains('is-folded');
    if (!folded && delta > 8 && top > 24) setFolded(true);
    else if (folded && delta < 0 && top <= 4) setFolded(false);
  };
  list.addEventListener('scroll', onScroll, { passive: true });
  // Keep the latest message in view when the list changes size (card folding, composer attachment, keyboard).
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { if (stick) toBottom(); }) : null;
  observer?.observe(list);
  squadDockSetFolded = setFolded;
  squadDockCleanup = () => { list.removeEventListener('scroll', onScroll); observer?.disconnect(); squadDockSetFolded = null; };
}

function setupFeaturedAutoplay() {
  window.clearTimeout(featuredTimer);
  const featured = document.querySelector('.featured-wrap');
  if (!featured) return;
  const schedule = () => {
    window.clearTimeout(featuredTimer);
    featuredTimer = window.setTimeout(() => {
      if (document.hidden) { schedule(); return; }
      state.featuredDirection = 'next';
      state.featuredIndex = (state.featuredIndex + 1) % Math.max(1, featuredEventsNow().length);
      state.focusedMarket = null;
      render();
    }, 5000);
  };
  const pause = () => window.clearTimeout(featuredTimer);
  featured.addEventListener('pointerenter', pause);
  featured.addEventListener('pointerleave', schedule);
  featured.addEventListener('focusin', pause);
  featured.addEventListener('focusout', (event) => {
    if (!featured.contains(event.relatedTarget)) schedule();
  });
  schedule();
}

function setupFeaturedActivity() {
  window.clearTimeout(featuredActivityTimer);
  window.clearTimeout(featuredActivityFinishTimer);
  const activity = document.querySelector('[data-featured-activity]');
  const track = activity?.querySelector('.featured-activity-track');
  if (!track) return;
  const event = eventById(activity.dataset.featuredActivity);
  if (!event) return;
  if (featuredChatMessages(event).length < 4) return; // fewer than four messages stay still; the ticker needs a few to rotate
  const schedule = () => {
    featuredActivityTimer = window.setTimeout(() => {
      if (!track.isConnected) return;
      if (document.hidden) { schedule(); return; }
      const first = track.firstElementChild;
      const step = featuredActivitySteps.get(event.id) || 0;
      const messages = featuredChatMessages(event);
      if (messages.length < 4) { schedule(); return; }
      track.insertAdjacentHTML('beforeend', featuredActivityItem(messages[(step + 3) % messages.length]));
      const incoming = track.lastElementChild;
      featuredActivitySteps.set(event.id, (step + 1) % messages.length);
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        first.remove();
        schedule();
        return;
      }
      incoming.classList.add('is-entering');
      const distance = first.nextElementSibling.offsetTop - first.offsetTop;
      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearTimeout(featuredActivityFinishTimer);
        if (!track.isConnected) return;
        track.style.transition = 'none';
        first.remove();
        track.style.transform = 'translateY(0)';
        void track.offsetHeight;
        track.style.transition = '';
        schedule();
      };
      track.addEventListener('transitionend', (transition) => {
        if (transition.target === track && transition.propertyName === 'transform') finish();
      }, { once: true });
      void track.offsetHeight;
      window.requestAnimationFrame(() => {
        if (!track.isConnected) return;
        first.classList.add('is-leaving');
        incoming.classList.remove('is-entering');
        track.style.transform = `translateY(-${distance}px)`;
      });
      featuredActivityFinishTimer = window.setTimeout(finish, 700);
    }, 3200);
  };
  schedule();
}

function render(preserveScroll = true) {
  const y = preserveScroll ? window.scrollY : 0;
  const paymentModalAlreadyOpen = state.paymentModalOpen && Boolean(app.querySelector('.payment-modal-overlay'));
  const focusedPaymentControl = paymentModalAlreadyOpen && app.contains(document.activeElement)
    && document.activeElement.closest('.payment-modal') ? document.activeElement : null;
  const focusedPaymentSelector = focusedPaymentControl
    ? focusedPaymentControl.id
      ? `#${CSS.escape(focusedPaymentControl.id)}`
      : focusedPaymentControl.getAttributeNames()
        .filter((name) => name.startsWith('data-'))
        .map((name) => `[${name}="${CSS.escape(focusedPaymentControl.getAttribute(name))}"]`)
        .join('')
    : null;
  const focusedPaymentValue = focusedPaymentControl && 'value' in focusedPaymentControl ? focusedPaymentControl.value : null;
  let focusedPaymentSelection = null;
  if (focusedPaymentControl) {
    try { focusedPaymentSelection = [focusedPaymentControl.selectionStart, focusedPaymentControl.selectionEnd]; } catch {}
  }
  const openMarketGroupIds = new Set([...app.querySelectorAll('.prediction-market-group[open]')].map(group => group.dataset.marketGroupId));
  const previousChartViewport = destroyEventChart.getViewport?.() || null;
  destroyEventChart();
  destroyEventChart = () => {};
  destroyProfileChart();
  destroyProfileChart = () => {};
  document.documentElement.lang = state.locale === 'am' ? 'am' : 'en';
  document.title = `Rovva — ${currentPath() === '/' ? 'Sports, made clearer' : currentPath().slice(1).replaceAll('-', ' ')}`;
  let page = '';
  try {
    page = state.dataStatus === 'ready' || currentPath() === '/casino' ? routeTemplate() : '';
  } catch (error) {
    console.error('Rovva render error', error);
    state.dataStatus = 'error';
    state.dataError = 'Refresh the demo data and try again.';
    page = errorStateTemplate('This view is temporarily unavailable.', state.dataError);
  }
  app.setAttribute('aria-busy', state.dataStatus === 'loading' ? 'true' : 'false');
      app.innerHTML = `${!state.online ? '<div class="offline-banner" role="status" aria-live="polite">Offline · backend connection required</div>' : ''}${dataStateTemplate()}<a class="skip-link" href="#main-content">Skip to content</a>${headerTemplate()}${page}${footerTemplate()}${mobileNavTemplate()}${state.selected.length && window.matchMedia('(max-width: 700px)').matches ? mobileBetSlipTemplate() : ''}${state.toast ? `<div class="toast ${state.toastVariant === 'success' ? 'toast-success' : ''}" role="status">${state.toastVariant === 'success' ? '<span class="toast-icon" aria-hidden="true">✓</span>' : ''}<span>${escapeHtml(state.toast)}</span></div>` : ''}${authModalTemplate()}${betFlowModalTemplate()}${bettingExceptionModalTemplate()}${paymentModalTemplate()}${transactionReceiptTemplate()}${sportsFilterPanelTemplate()}${groupInviteOverlayTemplate()}${shareComposerTemplate()}${squadInviteTemplate()}${groupInviteSheetTemplate()}${positionSharingPickerTemplate()}${squadNameEditorTemplate()}`;
  const paymentModal = app.querySelector('.payment-modal-overlay');
  if (paymentModalAlreadyOpen && paymentModal) paymentModal.classList.add('payment-modal-overlay--stable');
  if (focusedPaymentSelector && paymentModal) {
    const replacement = paymentModal.querySelector(focusedPaymentSelector);
    if (replacement) {
      if (focusedPaymentValue !== null && 'value' in replacement) replacement.value = focusedPaymentValue;
      replacement.focus({ preventScroll: true });
      if (focusedPaymentSelection?.[0] !== null && focusedPaymentSelection?.[1] !== null) {
        try { replacement.setSelectionRange(...focusedPaymentSelection); } catch {}
      }
    }
  }
  app.querySelectorAll('.prediction-market-group').forEach(group => {
    if (openMarketGroupIds.has(group.dataset.marketGroupId)) group.open = true;
  ensureEventDetail();
  });
  if (state.user?.id) {
    try {
      if (betAttempts.read(state.user.id)) app.insertAdjacentHTML('afterbegin', `<div class="offline-banner bet-attempt-banner" role="status">Bet outcome unknown · your original attempt is saved. <button type="button" data-resume-bet ${state.betSubmitting ? 'disabled' : ''}>Check pending bet</button> <button type="button" data-cancel-bet-attempt title="Cancel an unresolved placement attempt. An accepted ticket remains active." ${state.betSubmitting ? 'disabled' : ''}>Cancel attempt</button></div>`);
    } catch {
      app.insertAdjacentHTML('afterbegin', '<div class="offline-banner" role="alert">Saved bet attempt needs review. New submissions are blocked until recovery is available.</div>');
    }
  }
  if (state.betAttemptNotice && state.betAttemptNotice.owner === state.user?.id) app.insertAdjacentHTML('afterbegin', `<div class="offline-banner bet-attempt-banner" role="status">${escapeHtml(state.betAttemptNotice.message)} ${state.betAttemptNotice.accepted ? '<button type="button" data-view-recovered-bet>View My Bets</button>' : ''}<button type="button" data-dismiss-bet-attempt aria-label="Dismiss bet update">×</button></div>`);
  document.body.classList.toggle('mobile-slip-ready', Boolean(state.selected.length));
  document.body.classList.toggle('squad-workspace-active', currentPath().startsWith('/social/group/'));
  document.body.classList.toggle('modal-open', state.authModalOpen || state.paymentModalOpen || state.betReviewOpen || state.mobileSlipOpen || state.sportsFilterPanelOpen || Boolean(state.receipt) || Boolean(state.transactionDetailId) || Boolean(state.casinoPreviewId) || state.casinoFilterPanelOpen || Boolean(state.betException) || Boolean(state.groupInviteOpen) || Boolean(state.shareComposer) || state.squadInviteOpen || Boolean(state.squadFriendsOpen) || Boolean(state.groupInviteSheetOpen) || Boolean(state.positionSharingPickerOpen) || Boolean(state.squadNameEditorOpen));
  setupRail();
  setupShelves();
  setupFeaturedAnimation();
  setupFeaturedChart();
  setupFeaturedAutoplay();
  setupFeaturedActivity();
  syncMatchChatPolling();
  syncHomeChatPreviews();
  syncSquadChatPolling();
  syncBetFeed();
  setupSquadDock();
  const chartElement = document.querySelector('[data-probability-chart]');
  const profileChartElement = document.querySelector('[data-profile-chart]');
  if ((chartElement || profileChartElement) && !chartModule) loadChartModule();
  if (chartElement && chartModule) {
    const viewport = state.chartRange === mountedChartRange && previousChartViewport?.eventId === chartElement.dataset.eventId ? previousChartViewport : null;
    try {
      destroyEventChart = chartModule.mountProbabilityChart(chartElement, JSON.parse(chartElement.dataset.history || '[]'), { viewport, betFlow: chartElement.hasAttribute('data-bet-flow') });
      mountedChartRange = state.chartRange;
    }
    catch { chartElement.replaceChildren(); chartElement.classList.add('failed'); }
  }
  if (profileChartElement && chartModule) {
    try { destroyProfileChart = chartModule.mountAccountChart(profileChartElement, JSON.parse(profileChartElement.dataset.profileHistory || '[]'), { formatter: (value) => currency(value) }); }
    catch { profileChartElement.replaceChildren(); profileChartElement.classList.add('failed'); }
  }
  document.querySelector('[data-header]')?.classList.toggle('scrolled', y > 4);
  if (state.authModalOpen) requestAnimationFrame(() => (document.querySelector('[autofocus]') || document.querySelector('[data-auth-close]'))?.focus());
  if (state.paymentModalOpen && !paymentModalAlreadyOpen) requestAnimationFrame(() => document.querySelector('[data-payment-close]')?.focus());
  if (state.betException) requestAnimationFrame(() => document.querySelector('[data-exception-close]')?.focus());
  if (state.transactionDetailId) requestAnimationFrame(() => document.querySelector('[data-transaction-close]')?.focus());
  if (state.betReviewOpen || state.receipt) requestAnimationFrame(() => document.querySelector('.bet-flow-modal button')?.focus());
  if (state.groupInviteOpen) requestAnimationFrame(() => document.querySelector('[data-group-invite-close]')?.focus());
  if (state.groupInviteSheetOpen) requestAnimationFrame(() => document.querySelector('[data-close-group-invite-sheet]')?.focus());
  if (state.positionSharingPickerOpen) requestAnimationFrame(() => document.querySelector('[data-position-sharing-option].active')?.focus());
  if (state.squadNameEditorOpen) requestAnimationFrame(() => document.querySelector('[data-squad-name-form] input')?.focus());
  if (state.shareComposer) requestAnimationFrame(() => document.querySelector('[data-share-composer-close]')?.focus());
  if (state.user?.id && (currentPath() === '/help/requests' || currentPath().startsWith('/help/requests/')) && state.supportRequestsStatus === 'idle') void loadSupportRequests();
  if (preserveScroll) requestAnimationFrame(() => window.scrollTo(0, y));
}

async function placeCurrentBet({ recover = false } = {}) {
  if (state.betSubmitting) return;
  const owner = state.user?.id;
  let pending;
  try {
    pending = betAttempts.read(owner);
    assertBetAttemptAction(pending, { recover });
  }
  catch (error) { showToast(error.message || 'Cannot safely recover the saved bet.'); return; }
  const selection = pending?.selection || state.selected.at(-1);
  if (!selection || !state.user || (!pending && (state.stake <= 0 || state.stake > Number(state.user.balance)))) {
    showToast('The demo bet could not be placed. Check the selection, stake and balance.');
    return;
  }
  const selectionLabel = selectionLabelFor(selection);
  const idempotencyKey = pending?.body.idempotencyKey || (state.betIdempotencyKey = demoIdFactory('IDEMP'));
  state.betSubmitting = true;
  render();
  try {
    if (!pending) {
      const quote = await requestBetQuote(selection);
      state.betQuote = quote;
      pending = betAttempts.save(owner, { eventId: selection.eventId, outcome: selection.outcome, marketId: selection.marketId, selectionId: selection.selectionId, quoteId: quote.id, stake: state.stake, idempotencyKey, clientAttemptId: idempotencyKey, displayedSelection: selectionLabel, displayedOdds: selection.odds }, selection);
      state.betAttemptNotice = null;
    }
    const placed = await resumeBetAttempt(pending, { getOperation: getBetOperation, getWallet, submit: placeBetWithBackend });
    if (state.user?.id !== owner) return;
    if (placed.outcome) {
      if (resolveUnplacedAttempt(owner, pending, placed.operation)) showToast(state.betAttemptNotice.message);
      return;
    }
    const domainBet = placed.bet;
    const bet = {
      id: domainBet.id, idempotencyKey: domainBet.idempotencyKey, eventId: domainBet.eventId,
      home: selection.home || eventById(domainBet.eventId)?.home || 'Home', away: selection.away || eventById(domainBet.eventId)?.away || 'Away',
      outcome: domainBet.outcome, marketId: domainBet.marketId, selectionId: domainBet.selectionId, marketType: domainBet.marketType, period: domainBet.period, line: domainBet.line, marketLabel: selection.marketLabel, selectionLabel: domainBet.selectionLabel || selectionLabel, odds: domainBet.odds, stake: Number(domainBet.stake), stakeMinor: domainBet.stakeMinor,
      potentialReturn: Number(domainBet.potentialReturn), potentialReturnMinor: domainBet.potentialReturnMinor, status: mapBackendBet(domainBet).status, domainStatus: domainBet.status,
      acceptedAt: domainBet.acceptedAt, balanceAfter: placed.wallet.balance,
    };
    state.user.balance = Number(placed.wallet.balance);
    if (!placed.duplicate) {
      state.bets = [bet, ...state.bets];
      if (placed.ledgerEntry) state.transactions = [{ id: placed.ledgerEntry.id, betId: bet.id, type: placed.ledgerEntry.type, label: `${bet.selectionLabel} stake`, amount: fromMinorUnits(placed.ledgerEntry.amountMinor), fee: 0, status: 'completed', method: 'Rovva wallet', providerReference: bet.id, createdAt: placed.ledgerEntry.createdAt, processedAt: placed.ledgerEntry.createdAt, amountMinor: placed.ledgerEntry.amountMinor, balanceAfterMinor: placed.ledgerEntry.balanceAfterMinor, description: placed.ledgerEntry.description }, ...state.transactions];
    } else if (!state.bets.some((item) => item.id === bet.id)) state.bets = [bet, ...state.bets];
    state.recentBetId = bet.id;
    state.selected = state.selected.filter((item) => !(item.eventId === selection.eventId && item.outcome === selection.outcome && (item.marketId || null) === (selection.marketId || null) && (item.selectionId || null) === (selection.selectionId || null)));
    state.focusedMarket = state.selected.at(-1) ? { eventId: state.selected.at(-1).eventId, outcome: state.selected.at(-1).outcome, marketId: state.selected.at(-1).marketId || null, selectionId: state.selected.at(-1).selectionId || null } : null;
    if (!recover) state.stake = 0;
    state.betIdempotencyKey = null;
    state.betSubmitting = false;
    state.betQuote = null;
    state.mobileSlipOpen = Boolean(state.selected.length);
    persistTicket();
    persistAccountActivity();
    betAttempts.clear(owner);
    state.betReviewOpen = false;
    state.betAttemptNotice = null;
    state.betTab = isSettledBetStatus(bet.status) ? 'settled' : 'open';
    navigate('/my-bets');
    showToast(placed.duplicate ? 'Already bought' : 'Bought', 'success');
  } catch (error) {
    if (state.user?.id === owner) {
      let resolved = false;
      if (pending && error.operation) {
        try { resolved = resolveUnplacedAttempt(owner, pending, error.operation); } catch {}
      }
      if (resolved) { showToast(state.betAttemptNotice.message); return; }
      // HTTP status alone does not prove a durable refusal; preserve the original key.
      if (!pending) state.betIdempotencyKey = null;
      if (pending) showToast('Bet status not confirmed. Use Check pending bet to recover the original attempt; do not submit a replacement.');
      else if (!await recoverStaleBetPrice(error)) showToast(betSubmissionErrorMessage(error));
    }
  } finally {
    state.betSubmitting = false;
  }
  render();
}

app.addEventListener('click', async (event) => {
  if (event.target.closest('[data-casino-filter-open]')) {
    state.casinoFilterPanelOpen = true;
    render();
    app.querySelector('[data-casino-filter-close]')?.focus({ preventScroll: true });
    return;
  }
  if (event.target.closest('[data-casino-filter-close]') || event.target.matches('[data-casino-filter-overlay]')) {
    state.casinoFilterPanelOpen = false;
    render();
    app.querySelector('[data-casino-filter-open]')?.focus({ preventScroll: true });
    return;
  }
  const casinoGame = event.target.closest('[data-casino-game]');
  if (casinoGame) {
    state.casinoPreviewId = casinoGame.dataset.casinoGame;
    render();
    app.querySelector('[data-casino-preview-close]')?.focus({ preventScroll: true });
    return;
  }
  if (event.target.closest('[data-casino-preview-close]') || event.target.matches('[data-casino-preview-overlay]')) {
    const previousGameId = state.casinoPreviewId;
    state.casinoPreviewId = null;
    render();
    if (previousGameId) app.querySelector(`[data-casino-game="${CSS.escape(previousGameId)}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (event.target.closest('[data-retry-support]')) {
    void loadSupportRequests();
    return;
  }
  if (event.target.closest('[data-resume-bet]')) { await placeCurrentBet({ recover: true }); return; }
  if (event.target.closest('[data-cancel-bet-attempt]')) {
    const owner = state.user?.id;
    if (!owner || state.betSubmitting) return;
    let pending;
    try { pending = betAttempts.read(owner); } catch { showToast('Saved attempt needs review.'); return; }
    if (!pending) return;
    state.betSubmitting = true;
    render();
    try {
      const operation = await cancelBetOperation(pending.body.idempotencyKey);
      if (state.user?.id !== owner) return;
      const outcome = classifyBetOperation(pending, operation);
      if (outcome === 'accepted') {
        state.betSubmitting = false;
        await placeCurrentBet({ recover: true });
      } else if (resolveUnplacedAttempt(owner, pending, operation)) showToast(state.betAttemptNotice.message);
    } catch { if (state.user?.id === owner) showToast('Cancellation is unconfirmed. Check the saved attempt again.'); }
    finally { state.betSubmitting = false; render(); }
    return;
  }
  if (event.target.closest('[data-view-recovered-bet]')) { state.betAttemptNotice = null; navigate('/my-bets'); return; }
  if (event.target.closest('[data-dismiss-bet-attempt]')) { state.betAttemptNotice = null; render(); return; }
  if (!state.user && event.target.closest('.match-chat-card')) {
    event.preventDefault();
    state.authIntent = 'login';
    state.authModalOpen = true;
    state.authStep = 'providers';
    state.authError = '';
    state.menuOpen = false;
    state.accountMenuOpen = false;
    render();
    return;
  }
  const squadRetry = event.target.closest('[data-group-chat-retry]');
  if (squadRetry) {
    const groupId = squadRetry.closest('[data-group-chat]')?.dataset.groupId;
    const group = groupId && groupById(groupId);
    const pending = group && (squadPending.get(groupId) || []).find((item) => item.id === squadRetry.dataset.groupChatRetry);
    if (pending) sendSquadChat(group, pending);
    return;
  }
  const chatRetry = event.target.closest('[data-match-chat-retry]');
  if (chatRetry) {
    const eventId = chatRetry.closest('[data-match-chat-list]')?.dataset.matchChatList;
    const item = eventId && matchChatFor(eventId).pending.find((entry) => entry.clientId === chatRetry.dataset.matchChatRetry);
    if (item) sendMatchChat(eventId, item.body, item);
    return;
  }
  if (event.target.closest('[data-match-chat-reload]')) {
    const eventId = document.querySelector('[data-match-chat-card]')?.dataset.eventId;
    if (eventId) { matchChatFor(eventId).status = 'loading'; patchMatchChat(eventId); pollMatchChat(eventId); }
    return;
  }
  if (event.target.closest('[data-match-chat-toggle]')) {
    state.matchChatOpen = !state.matchChatOpen;
    render();
    return;
  }
  const chatAdd = event.target.closest('[data-match-chat-add]');
  if (chatAdd) {
    const menu = chatAdd.parentElement.querySelector('[data-match-chat-add-menu]');
    menu.hidden = !menu.hidden;
    return;
  }
  const chatInsert = event.target.closest('[data-match-chat-insert]');
  if (chatInsert) {
    const form = chatInsert.closest('[data-match-chat-form]');
    const input = form?.querySelector('input[name="message"]');
    if (input) {
      input.setRangeText(chatInsert.dataset.matchChatInsert, input.selectionStart, input.selectionEnd, 'end');
      input.focus();
    }
    chatInsert.closest('[data-match-chat-add-menu]').hidden = true;
    return;
  }
  if (event.target.closest('[data-match-chat-emoji]')) {
    const input = event.target.closest('[data-match-chat-form]')?.querySelector('input[name="message"]');
    if (input) {
      input.setRangeText('🙂', input.selectionStart, input.selectionEnd, 'end');
      input.focus();
    }
    return;
  }
  const replayAction = event.target.closest('[data-replay-action]');
  if (replayAction) {
    if (replayBusy || state.betSubmitting) return;
    const action = replayAction.dataset.replayAction;
    const fixtureId = replayAction.dataset.replayFixtureId || app.querySelector('[data-replay-fixture]')?.value || replayInfo?.run?.fixtureId;
    const fixture = replayInfo.fixtures.find(f => f.id === replayInfo.run?.fixtureId);
    const selectedSpeed = Number(app.querySelector('[data-replay-speed]')?.value) || 60;
    const body = action === 'kickoff' ? { action: 'advance', seconds: Math.max(1, (fixture.startMs - Date.parse(replayInfo.run.timestamp)) / 1000) } : { action, fixtureId, seconds: 300, speed: selectedSpeed };
    replayBusy = true;
    try {
      replayInfo = await controlReplay(body);
      if (action === 'restart') {
        state.selected = [];
        state.focusedMarket = null;
        state.stake = 0;
        state.betQuote = null;
        state.betIdempotencyKey = null;
        localStorage.removeItem('rovva-ticket');
      }
      await loadBackendEvents();
    }
    catch (error) { showToast(error.message); }
    finally { replayBusy = false; render(); }
    return;
  }
  if (event.target.closest('[data-retry-data]')) {
    loadBackendEvents();
    return;
  }
  if (event.target.closest('[data-retry-account]')) {
    loadBackendAccount();
    return;
  }
  if (event.target.closest('[data-mobile-search]')) {
    navigate('/search');
    return;
  }
  if (event.target.closest('[data-mobile-search-close]')) {
    state.mobileSearchOpen = false;
    render();
    return;
  }
  const openException = event.target.closest('[data-open-exception]');
  if (openException) {
    state.betException = openException.dataset.openException;
    state.betExceptionReturnPath = currentPath();
    render();
    return;
  }
  if (event.target.closest('[data-exception-close]') || event.target.matches('[data-exception-overlay]')) {
    const returnPath = state.betExceptionReturnPath;
    state.betException = null;
    state.betExceptionReturnPath = null;
    if (returnPath && currentPath() !== returnPath) { navigate(returnPath); return; }
    render();
    return;
  }
  const exceptionAction = event.target.closest('[data-exception-action]');
  if (exceptionAction && state.betException) {
    const exceptionId = state.betException;
    const action = exceptionAction.dataset.exceptionAction;
    const returnPath = state.betExceptionReturnPath;
    state.betException = null;
    state.betExceptionReturnPath = null;
    if (action === 'primary') {
      if (exceptionId === 'odds-changed') {
        const selection = state.selected.at(-1);
        if (selection) selection.odds = 2.25;
        persistTicket();
        if (selection && state.user && state.stake > 0) placeCurrentBet();
      } else if (exceptionId === 'insufficient-balance') {
        state.paymentModalOpen = true;
        state.paymentMode = 'deposit';
        state.paymentAmount = '';
        state.paymentPhone = '';
        state.paymentError = '';
        state.paymentNotice = '';
      } else if (exceptionId === 'minimum-stake') {
        state.stake = 10;
        persistTicket();
      } else if (exceptionId === 'maximum-stake' || exceptionId === 'maximum-payout') {
        state.stake = Math.min(500, Number(state.user?.balance || 500));
        persistTicket();
      } else if (exceptionId === 'duplicate-submission' || exceptionId === 'event-abandoned' || exceptionId === 'result-under-review') {
        state.betTab = 'open';
        navigate('/my-bets');
        return;
      } else if (exceptionId === 'event-cancelled' || exceptionId === 'settlement-corrected') {
        navigate('/wallet');
        return;
      } else if (exceptionId === 'account-restricted') {
        navigate('/profile');
        return;
      } else {
        showToast(exceptionId === 'quote-expired' ? 'Quote refreshed. Review the current odds before confirming.' : `${bettingExceptionStates.find((item) => item.id === exceptionId)?.label || 'State'} cleared. Review your selection and try again.`);
      }
    }
    if (action === 'secondary' && returnPath && currentPath() !== returnPath) { navigate(returnPath); return; }
    render();
    return;
  }
  const authOpen = event.target.closest('[data-auth-open]');
  if (authOpen) {
    event.preventDefault();
    if (authOpen.disabled || authOpen.classList.contains('disabled')) return;
    state.authIntent = authOpen.dataset.authOpen || 'login';
    state.authModalOpen = true;
    state.authStep = 'providers';
    state.authError = '';
    state.menuOpen = false;
    state.accountMenuOpen = false;
    render();
    return;
  }
  if (event.target.closest('[data-auth-close]') || event.target.matches('[data-auth-overlay]')) {
    state.authModalOpen = false;
    state.authNotice = '';
    state.authStep = 'providers';
    state.authError = '';
    render();
    return;
  }
  if (event.target.closest('[data-phone-start]')) {
    state.authStep = 'phone';
    state.authError = '';
    render();
    return;
  }
  if (event.target.closest('[data-auth-back]')) {
    state.authStep = 'providers';
    state.authError = '';
    render();
    return;
  }
  const authProvider = event.target.closest('[data-auth-provider]');
  if (authProvider) {
    beginProviderAuth(authProvider.dataset.authProvider);
    return;
  }
  if (event.target.closest('[data-dev-skip-auth]')) {
    skipAuthForDevelopment();
    return;
  }
  if (event.target.closest('[data-demo-logout]')) {
    await signOut();
    setDevelopmentUserId(null);
    state.user = null;
    state.accountWallet = null;
    state.bets = [];
    state.transactions = [];
    state.accountStatus = 'ready';
    state.accountError = '';
    state.accountMenuOpen = false;
    persistSession();
    showToast('You have logged out of Rovva.');
    return;
  }
  if (event.target.closest('[data-account-toggle]')) {
    state.accountMenuOpen = !state.accountMenuOpen;
    state.menuOpen = false;
    state.notificationsOpen = false;
    if (state.accountMenuOpen) state.settingsPanel = 'main';
    render();
    return;
  }
  if (event.target.closest('[data-notifications-toggle]')) {
    state.notificationsOpen = !state.notificationsOpen;
    state.accountMenuOpen = false;
    state.menuOpen = false;
    render();
    return;
  }
  const profileRange = event.target.closest('[data-profile-range]');
  if (profileRange) {
    state.profileRange = profileRange.dataset.profileRange;
    render();
    return;
  }
  const profileMetric = event.target.closest('[data-profile-metric]');
  if (profileMetric) {
    state.profileMetric = profileMetric.dataset.profileMetric;
    render();
    return;
  }
  if (event.target.closest('[data-profile-edit]')) {
    showToast('Profile editing will be available when account names are persistent.');
    return;
  }
  if (event.target.closest('[data-reset-demo]')) {
    if (!window.confirm('Reset local demo bets and restore the demo wallet?')) return;
    showToast('Demo reset is not available while account data is backend-controlled.');
    return;
  }
  if (event.target.closest('[data-account-menu-back]')) {
    state.settingsPanel = 'main';
    render();
    return;
  }
  const setThemeButton = event.target.closest('[data-set-theme]');
  if (setThemeButton) {
    setTheme(setThemeButton.dataset.setTheme);
    return;
  }
  if (event.target.closest('[data-demo-deposit]')) {
    state.paymentModalOpen = true;
    state.paymentMode = 'deposit';
    state.paymentAmount = '';
    state.paymentPhone = '';
    state.paymentError = '';
    state.paymentNotice = '';
    state.paymentPendingTxRef = '';
    state.accountMenuOpen = false;
    render();
    return;
  }
  if (event.target.closest('[data-demo-withdraw]')) {
    state.paymentModalOpen = true;
    state.paymentMode = 'withdrawal';
    state.paymentAmount = '';
    state.paymentError = '';
    state.paymentNotice = '';
    state.paymentPendingTxRef = '';
    state.accountMenuOpen = false;
    render();
    if (!paymentSimulationEnabled && !state.chapaBanks.length) getChapaBanks().then((banks) => { state.chapaBanks = banks; if (state.paymentModalOpen && state.paymentMode === 'withdrawal') render(); }).catch((error) => { state.paymentError = error.message || 'Could not load Chapa test banks.'; render(); });
    return;
  }
  if (event.target.closest('[data-payment-close]') || event.target.matches('[data-payment-overlay]')) {
    state.paymentModalOpen = false;
    render();
    return;
  }
  const paymentMethod = event.target.closest('[data-payment-method]');
  if (paymentMethod) {
    state.paymentMethod = paymentMethod.dataset.paymentMethod;
    render();
    return;
  }
  const paymentAmountPreset = event.target.closest('[data-payment-amount-preset]');
  if (paymentAmountPreset) {
    const currentAmount = Number(state.paymentAmount) || 0;
    state.paymentAmount = Math.min(1_000_000, currentAmount + Number(paymentAmountPreset.dataset.paymentAmountPreset)).toFixed(2);
    state.paymentError = '';
    const amountInput = document.querySelector('[data-payment-amount]');
    if (amountInput) amountInput.value = state.paymentAmount;
    document.querySelector('.payment-form-error')?.remove();
    const label = document.querySelector('[data-payment-submit-label]');
    if (label) label.textContent = `${state.paymentMode === 'withdrawal' ? 'Request payout' : 'Continue to Chapa'} · ETB ${Number(state.paymentAmount).toFixed(2)}`;
    return;
  }
  if (event.target.closest('[data-payment-continue]')) {
    const amount = Number(document.querySelector('[data-payment-amount]')?.value);
    if (!Number.isFinite(amount) || amount < 1 || amount > 1_000_000) {
      state.paymentError = 'Enter an amount between ETB 1 and ETB 1,000,000.';
      render();
      return;
    }
    const withdrawal = state.paymentMode === 'withdrawal';
    const phoneNumber = document.querySelector('[data-payment-phone]')?.value.trim() || '';
    const accountName = document.querySelector('[data-payment-account-name]')?.value.trim() || '';
    const accountNumber = document.querySelector('[data-payment-account-number]')?.value.trim() || '';
    const bankSlug = document.querySelector('[data-payment-bank-slug]')?.value || '';
    if (withdrawal && (!/^[A-Za-z0-9_-]{2,40}$/.test(bankSlug) || !accountName || !/^[A-Za-z0-9-]{4,40}$/.test(accountNumber))) {
      state.paymentError = 'Choose a test bank or wallet and enter valid sandbox account details.';
      render();
      return;
    }
    const compactPhone = phoneNumber.replace(/[\s()-]/g, '');
    const localPhone = /^[79]\d{8}$/.test(compactPhone) ? `0${compactPhone}` : compactPhone;
    if (!withdrawal && !/^0[79]\d{8}$/.test(localPhone)) {
      state.paymentError = 'Enter 9 digits after +251, or the full local number starting with 09 or 07.';
      render();
      return;
    }
    state.paymentAmount = amount.toFixed(2);
    state.paymentError = '';
    state.paymentNotice = '';
    state.paymentBusy = true;
    render();
    (async () => {
      try {
        const idempotencyKey = `chapa-${withdrawal ? 'withdrawal' : 'deposit'}-${crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`}`;
        if (!withdrawal) {
          const payment = await createChapaDeposit({ amount, phoneNumber: localPhone, idempotencyKey });
          if (!payment.checkoutUrl) throw new Error('Chapa did not return a checkout link.');
          window.location.assign(payment.checkoutUrl);
          return;
        }
        const result = await createChapaTestWithdrawal({ amount, bankSlug, accountName, accountNumber, idempotencyKey });
        state.paymentBusy = false;
        state.paymentNotice = result.reconciliationRequired || result.intent.reconciliationRequired
          ? 'This test payout is under review. Any reserved amount remains held until the payment is resolved.'
          : result.intent.status === 'success'
          ? `Chapa verified the test payout. ETB ${amount.toFixed(2)} was debited from the fake Rovva wallet; no real payout occurred.`
          : result.intent.status === 'failed'
            ? 'Chapa test payout failed. The reserved fake-wallet amount has been released.'
            : 'Chapa test payout is pending. The amount is reserved in your fake wallet until final status is confirmed.';
        state.paymentPendingTxRef = result.intent.status === 'pending' ? result.intent.txRef : '';
        await loadBackendAccount();
      } catch (error) {
        state.paymentBusy = false;
        state.paymentError = error.message || 'Chapa test request failed.';
        render();
      }
    })();
    return;
  }
  if (event.target.closest('[data-payment-reset]')) {
    state.paymentNotice = '';
    state.paymentError = '';
    state.paymentPendingTxRef = '';
    render();
    return;
  }
  if (event.target.closest('[data-payment-check-status]')) {
    const txRef = state.paymentPendingTxRef;
    if (!txRef) return;
    state.paymentBusy = true;
    render();
    (async () => {
      try {
        const result = await getChapaWithdrawalStatus(txRef);
        state.paymentBusy = false;
        state.paymentPendingTxRef = result.intent.status === 'pending' ? txRef : '';
        state.paymentNotice = result.reconciliationRequired || result.intent.reconciliationRequired
          ? 'This test transfer is under review. Any reserved amount remains held until the payment is resolved.'
          : result.intent.status === 'success'
          ? 'Chapa test transfer verified. The fake Rovva wallet was updated; no real payout occurred.'
          : result.intent.status === 'failed'
            ? 'Chapa test transfer failed. The reserved fake-wallet amount has been released.'
            : 'Chapa still reports this test transfer as pending. The amount remains reserved in your fake wallet.';
        await loadBackendAccount();
      } catch (error) {
        state.paymentBusy = false;
        state.paymentError = error.message || 'Could not check Chapa transfer status.';
        render();
      }
    })();
    return;
  }
  if (event.target.closest('[data-review-bet]')) {
    if (!state.selected.length) { showToast('Choose an outcome before placing your demo bet.'); return; }
    if (state.user && Number(state.user.balance) <= 0) {
      state.paymentModalOpen = true;
      state.paymentMode = 'deposit';
      state.paymentAmount = '';
      state.paymentPhone = '';
      state.paymentError = '';
      state.paymentNotice = '';
      state.accountMenuOpen = false;
      render();
      return;
    }
    if (state.stake < 10) { state.betException = 'minimum-stake'; render(); return; }
    if (state.stake > 500) { state.betException = 'maximum-stake'; render(); return; }
    if (state.stake > state.user.balance) { state.betException = 'insufficient-balance'; render(); return; }
    state.mobileSlipOpen = false;
    placeCurrentBet();
    return;
  }
  if (event.target.closest('[data-close-bet-review]') || (event.target.matches('[data-bet-flow-overlay]') && state.betReviewOpen)) {
    state.betReviewOpen = false;
    if (window.matchMedia('(max-width: 700px)').matches && state.selected.length) state.mobileSlipOpen = true;
    render();
    return;
  }
  if (event.target.closest('[data-close-receipt]') || (event.target.matches('[data-bet-flow-overlay]') && state.receipt)) {
    state.receipt = null;
    render();
    return;
  }
  if (event.target.closest('[data-confirm-bet]')) {
    await placeCurrentBet();
    return;
  }
  if (event.target.closest('[data-view-my-bets]')) {
    state.receipt = null;
    state.betTab = 'open';
    navigate('/my-bets');
    return;
  }
  const viewBetMatch = event.target.closest('[data-view-bet-match]');
  if (viewBetMatch) {
    const eventId = viewBetMatch.dataset.viewBetMatch || state.receipt?.eventId;
    state.receipt = null;
    if (eventId) navigate(`/event/${eventId}`);
    return;
  }
  const toggleBetDetails = event.target.closest('[data-toggle-bet-details]');
  if (toggleBetDetails) {
    const betId = toggleBetDetails.dataset.toggleBetDetails;
    state.expandedBetId = state.expandedBetId === betId ? null : betId;
    render();
    if (state.expandedBetId === betId) {
      requestAnimationFrame(() => {
        document.querySelector(`[data-toggle-bet-details="${betId}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
    return;
  }
  const betTab = event.target.closest('[data-bet-tab]');
  if (betTab) {
    state.betTab = betTab.dataset.betTab;
    const url = new URL('/my-bets', window.location.origin);
    if (state.betTab === 'wallet') url.searchParams.set('tab', 'wallet');
    window.history.replaceState(null, '', `${url.pathname}${url.search}`);
    state.betFiltersOpen = false;
    render();
    return;
  }
  if (event.target.closest('[data-toggle-bet-filters]')) {
    state.betFiltersOpen = !state.betFiltersOpen;
    render();
    return;
  }
  const historyFilter = event.target.closest('[data-history-filter]');
  if (historyFilter) {
    state.betHistoryFilter = historyFilter.dataset.historyFilter;
    render();
    return;
  }
  const betSort = event.target.closest('[data-bet-sort]');
  if (betSort) {
    state.betSort = betSort.dataset.betSort;
    render();
    return;
  }
  const copyBetId = event.target.closest('[data-copy-bet-id]');
  if (copyBetId) {
    copyText(copyBetId.dataset.copyBetId, 'Bet ID copied.', 'Could not copy the Bet ID.');
    return;
  }
  const liveBet = event.target.closest('[data-live-bet]');
  if (liveBet) {
    const bet = state.bets.find((item) => item.id === liveBet.dataset.liveBet);
    if (!bet || !['pending', 'open'].includes(bet.status)) return;
    bet.status = 'live';
    bet.startedAt = new Date().toISOString();
    state.betTab = 'open';
    persistAccountActivity();
    showToast('Demo bet moved to Live.');
    return;
  }
  const sellPosition = event.target.closest('[data-sell-position]');
  if (sellPosition) {
    const bet = state.bets.find((item) => item.id === sellPosition.dataset.sellPosition);
    if (sellingPosition || !bet || !['open', 'live'].includes(bet.status)) return;
    const proceeds = Math.round(Math.round(Number(bet.stake) * 100) * 0.9) / 100;
    if (!window.confirm(`Sell this demo position for ${currency(proceeds)}?\n\nThe demo pays 90% of your original stake, not the estimated Current value. This closes the position. No real money moves.`)) return;
    sellingPosition = true;
    positionRevision += 1;
    render();
    try {
      const settled = await settleBetWithBackend({ betId: bet.id, result: 'cashed_out', reason: 'User confirmed demo sale at 90% of stake.' });
      state.user.balance = Number(settled.wallet.balance);
      state.accountWallet = settled.wallet;
      state.bets = state.bets.map((item) => item.id === bet.id ? mapBackendBet(settled.bet) : item);
      if (settled.ledgerEntry) state.transactions = [mapBackendLedgerEntry(settled.ledgerEntry), ...state.transactions];
      persistAccountActivity();
      showToast('Demo position sold. View the receipt in History.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Sale failed. Please refresh before retrying.');
    } finally {
      sellingPosition = false;
      render();
    }
    return;
  }
  const settlement = event.target.closest('[data-settle-bet]');
  if (settlement) {
    const bet = state.bets.find((item) => item.id === settlement.dataset.settleBet);
    const result = settlement.dataset.result;
    if (!bet || !['pending', 'open', 'live'].includes(bet.status) || !isSettledBetStatus(result)) return;
    try {
      const settled = await settleBetWithBackend({ betId: bet.id, result, reason: result === 'won' || result === 'lost' ? 'Official demo result recorded' : result === 'void' ? 'Event voided in demo controls' : 'Demo settlement control' });
      state.user.balance = Number(settled.wallet.balance);
      state.bets = state.bets.map((item) => item.id === bet.id ? mapBackendBet(settled.bet) : item);
      if (settled.ledgerEntry) state.transactions = [mapBackendLedgerEntry(settled.ledgerEntry), ...state.transactions];
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'The backend could not record this settlement.');
      return;
    }
    state.betTab = 'settled';
    persistAccountActivity();
    showToast(result === 'cashed_out' ? 'Sold' : `Demo bet settled as ${result}.`, result === 'cashed_out' ? 'success' : 'default');
    return;
  }

  const walletFilter = event.target.closest('[data-wallet-filter]');
  if (walletFilter) {
    state.transactionFilter = walletFilter.dataset.walletFilter;
    render();
    return;
  }
  const transactionDetail = event.target.closest('[data-transaction-detail]');
  if (transactionDetail) {
    state.transactionDetailId = transactionDetail.dataset.transactionDetail;
    render();
    return;
  }
  if (event.target.closest('[data-transaction-close]') || event.target.matches('[data-transaction-overlay]')) {
    state.transactionDetailId = null;
    render();
    return;
  }
  if (event.target.closest('[data-download-statement]')) {
    const rows = ledgerTransactions().map((transaction) => {
      const presentation = transactionPresentation(transaction);
      return [transaction.id, formatFullTimestamp(transaction.createdAt), presentation.group, walletTransactionStatus(transaction)[1], transaction.method || 'Rovva wallet', Number(transaction.amount || 0).toFixed(2), Number(transaction.fee || 0).toFixed(2), transaction.openingBalance.toFixed(2), transaction.closingBalance.toFixed(2), transaction.providerReference || ''].join('\t');
    });
    downloadTextFile('rovva-demo-wallet-statement.tsv', ['Transaction ID\tDate\tType\tStatus\tMethod\tAmount ETB\tFee ETB\tOpening balance ETB\tClosing balance ETB\tProvider reference', ...rows, '', 'DEMO STATEMENT — no real funds moved.'].join('\n'));
    showToast('Demo wallet statement downloaded.');
    return;
  }
  const receiptDownload = event.target.closest('[data-download-receipt]');
  if (receiptDownload) {
    const transaction = ledgerTransactions().find((item) => item.id === receiptDownload.dataset.downloadReceipt);
    if (!transaction) return;
    const presentation = transactionPresentation(transaction);
    downloadTextFile(`rovva-demo-receipt-${transaction.id}.txt`, [
      'ROVVA DEMO TRANSACTION RECEIPT',
      'No real funds moved.',
      '',
      `Transaction: ${presentation.title}`,
      `Status: ${walletTransactionStatus(transaction)[1]}`,
      `Amount: ${currency(transaction.amount)}`,
      `Fee: ${currency(transaction.fee || 0)}`,
      `Opening balance: ${currency(transaction.openingBalance)}`,
      `Closing balance: ${currency(transaction.closingBalance)}`,
      `Method: ${transaction.method || 'Rovva wallet'}`,
      `Source / destination: ${transaction.maskedAccount || 'Not applicable'}`,
      `Rovva ID: ${transaction.id}`,
      `Provider reference: ${transaction.providerReference || 'Not available'}`,
      `Linked bet: ${transaction.betId || 'Not applicable'}`,
      `Initiated: ${formatFullTimestamp(transaction.createdAt)}`,
      `Completed: ${formatFullTimestamp(transaction.processedAt || transaction.createdAt)}`,
    ].join('\n'));
    showToast('Demo receipt downloaded.');
    return;
  }
  if (event.target.closest('[data-transaction-help]')) {
    state.transactionDetailId = null;
    navigate('/help');
    return;
  }

  const notificationLink = event.target.closest('[data-notification-read]');
  if (notificationLink) {
    const notificationId = notificationLink.dataset.notificationRead;
    const item = state.notifications.find(notification => notification.id === notificationId);
    if (item && !item.readAt) { item.readAt = new Date().toISOString(); void markNotificationRead(notificationId).catch(() => { item.readAt = null; }); }
  }
  const link = event.target.closest('[data-link]');
  if (link && link.origin === window.location.origin) {
    event.preventDefault();
    if (link.hasAttribute('data-open-event')) {
      state.selected = [];
      state.focusedMarket = null;
      persistTicket();
    }
    navigate(`${link.pathname}${link.search}${link.hash}`);
    return;
  }

  const menu = event.target.closest('[data-menu-toggle]');
  if (menu) { state.menuOpen = !state.menuOpen; state.accountMenuOpen = false; state.settingsPanel = 'main'; render(); return; }
  if (event.target.closest('[data-settings-odds]')) { state.settingsPanel = 'odds'; render(); return; }
  if (event.target.closest('[data-settings-theme]')) { state.settingsPanel = 'theme'; render(); return; }
  if (event.target.closest('[data-settings-back], [data-decimal-format]')) { state.settingsPanel = 'main'; render(); return; }

  const chartRange = event.target.closest('[data-chart-range]');
  if (chartRange) { state.chartRange = chartRange.dataset.chartRange; render(); return; }

  if (event.target.closest('[data-toggle-event-graphs]')) {
    state.showEventGraphs = !state.showEventGraphs;
    localStorage.setItem('rovva-show-event-graphs', String(state.showEventGraphs));
    render();
    return;
  }

  const eventTab = event.target.closest('[data-event-tab]');
  if (eventTab) { state.eventTab = eventTab.dataset.eventTab; render(); return; }

  const featuredControl = event.target.closest('[data-featured-previous], [data-featured-next], [data-featured-index]');
  if (featuredControl) {
    if (featuredControl.hasAttribute('data-featured-index')) {
      const nextIndex = Number(featuredControl.dataset.featuredIndex) || 0;
      state.featuredDirection = nextIndex < state.featuredIndex ? 'previous' : 'next';
      state.featuredIndex = nextIndex;
    } else if (featuredControl.hasAttribute('data-featured-previous')) {
      state.featuredDirection = 'previous';
      state.featuredIndex = (state.featuredIndex - 1 + Math.max(1, featuredEventsNow().length)) % Math.max(1, featuredEventsNow().length);
    } else {
      state.featuredDirection = 'next';
      state.featuredIndex = (state.featuredIndex + 1) % Math.max(1, featuredEventsNow().length);
    }
    state.focusedMarket = null;
    render();
    return;
  }

  const select = event.target.closest('[data-select-event]');
  if (select) {
    state.recentBetId = null;
    const match = eventById(select.dataset.selectEvent);
    if (!match) return;
    const outcome = select.dataset.outcome;
    const marketId = select.dataset.marketId || null;
    const selectionId = select.dataset.selectionId || null;
    const replayMarket = marketId && match.availableMarkets?.find(market => market.id === marketId);
    const replaySelection = replayMarket?.selections.find(selection => selection.id === selectionId);
    if (marketId && (!replayMarket || !replaySelection)) return;
    const picked = marketId ? {
      eventId: match.id, outcome, odds: String(replaySelection.odds), home: match.home, away: match.away,
      league: match.league, status: match.status, marketId, selectionId, marketType: replayMarket.type,
      period: replayMarket.period, line: replayMarket.line, marketLabel: replayMarket.label,
      selectionLabel: replaySelection.label,
    } : createSelection(match.id, outcome);
    if (!picked) return;
    const same = selection => selection?.eventId === match.id && selection?.outcome === outcome && (selection?.marketId || null) === marketId && (selection?.selectionId || null) === selectionId;
    const isMobile = window.matchMedia('(max-width: 700px)').matches;
    const isMobileSlipOutcome = Boolean(select.closest('.mobile-slip-sheet'));
    const usesStackedBetSlip = window.matchMedia('(max-width: 1151px)').matches;
    const compactMarketNavigation = usesStackedBetSlip && !currentPath().startsWith('/event/');
    // In the open mobile slip, selecting the active outcome must not remove the
    // ticket. The generic market-card behavior toggles an active selection off,
    // which made the sheet disappear and immediately return as the compact bar.
    if (isMobileSlipOutcome) {
      const current = state.selected.at(-1);
      if (same(current)) return;
      state.selected = [picked];
      state.focusedMarket = { eventId: match.id, outcome, marketId, selectionId };
      state.mobileSlipOpen = true;
      persistTicket();
      render();
      return;
    }
    if (compactMarketNavigation) {
      state.stake = 0;
      state.selected = [picked];
      state.focusedMarket = { eventId: match.id, outcome, marketId, selectionId };
      state.mobileSlipOpen = isMobile;
      persistTicket();
      navigate(`/event/${match.id}`, { keepMobileSlip: isMobile });
      return;
    }
    if (['/', '/ethiopia', '/popular'].includes(currentPath())) {
      state.stake = 0;
      state.selected = [picked];
      state.focusedMarket = { eventId: match.id, outcome, marketId, selectionId };
      state.mobileSlipOpen = isMobile;
      persistTicket();
      navigate(`/event/${match.id}`, { keepMobileSlip: isMobile });
      return;
    }
    const existing = state.selected.findIndex((selection) => same(selection));
    const sameSelection = existing >= 0 && same(state.selected[existing]);
    const currentlyFocused = same(state.focusedMarket);
    if (sameSelection && currentlyFocused) {
      state.selected.splice(existing, 1);
      state.focusedMarket = null;
    } else if (sameSelection) {
      state.focusedMarket = { eventId: match.id, outcome, marketId, selectionId };
    } else {
      // The demo sportsbook supports singles only. A new pick replaces the
      // pending slip so opposite outcomes or selections from another match
      // cannot be submitted as one stacked ticket. After placement, users
      // can return and place the next single separately.
      if (!state.selected.length || state.selected.length > 1) state.stake = 0;
      state.selected = [picked];
      state.focusedMarket = { eventId: match.id, outcome, marketId, selectionId };
    }
    if (isMobile) state.mobileSlipOpen = Boolean(state.selected.length);
    persistTicket();
    render();
    return;
  }

  if (event.target.closest('[data-sports-filter-open]')) { state.sportsFilterPanelOpen = true; render(); return; }
  if (event.target.closest('[data-sports-filter-close]') || event.target.matches('[data-sports-filter-overlay]')) { state.sportsFilterPanelOpen = false; render(); return; }

  const sportsFilter = event.target.closest('[data-sports-filter]');
  if (sportsFilter) { state.sportsFilter = sportsFilter.dataset.sportsFilter; state.focusedMarket = null; state.sportsFilterPanelOpen = false; render(); return; }

  const sportsGroup = event.target.closest('[data-sports-group]');
  if (sportsGroup) {
    const group = sportsGroup.dataset.sportsGroup;
    // The top-level Football and Basketball rows are both filters and
    // expandable league groups. Select the sport and reveal its leagues in
    // the same click so users don't have to click twice to reach its feed.
    if (group === 'football' || group === 'basketball') {
      state.sportsFilter = group;
      state.focusedMarket = null;
    }
    state.expandedSports = state.expandedSports.includes(group) ? state.expandedSports.filter((id) => id !== group) : [...state.expandedSports, group];
    render();
    return;
  }

  const addStake = event.target.closest('[data-add-stake]');
  if (addStake) { state.stake += Number(addStake.dataset.addStake) || 0; persistTicket(); render(); return; }

  if (event.target.closest('[data-mobile-slip-open]')) { state.mobileSlipOpen = true; render(); return; }
  if (event.target.closest('[data-mobile-slip-close]') || event.target.matches('[data-mobile-slip-overlay]')) { state.mobileSlipOpen = false; render(); return; }

  const viewBetDetails = event.target.closest('[data-view-bet-details]');
  if (viewBetDetails) {
    const bet = state.bets.find((item) => item.id === viewBetDetails.dataset.viewBetDetails);
    if (!bet) return;
    state.positionDetailBetId = state.positionDetailBetId === bet.id ? null : bet.id;
    const matchPath = `/event/${bet.eventId}`;
    if (currentPath() !== matchPath) {
      navigate(matchPath);
    } else {
      render();
      requestAnimationFrame(() => document.querySelector('[data-position-details]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    }
    return;
  }

  if (event.target.closest('[data-clear-recent-bet]')) {
    state.recentBetId = null;
    render();
    return;
  }

  const remove = event.target.closest('[data-remove-selection]');
  if (remove) {
    state.selected = state.selected.filter((selection) => selection.eventId !== remove.dataset.removeSelection);
    if (state.focusedMarket?.eventId === remove.dataset.removeSelection) state.focusedMarket = null;
    if (!state.selected.length) state.mobileSlipOpen = false;
    persistTicket(); render(); return;
  }
  if (event.target.closest('[data-clear-ticket]')) { state.selected = []; state.focusedMarket = null; state.mobileSlipOpen = false; persistTicket(); render(); return; }
  if (event.target.closest('[data-ticket-empty]')) { showToast('Choose any decimal odds button to start a demo ticket.'); return; }
  if (event.target.closest('[data-extra-market]')) {
    showToast('Additional demo markets will become selectable when the event-market data feed is connected.');
    return;
  }
  if (event.target.closest('[data-copy-event]')) {
    copyText(window.location.href, 'Event link copied.', 'Could not copy the event link.');
    return;
  }
  const copyPositionLink = event.target.closest('[data-copy-position-link]');
  if (copyPositionLink) {
    copyText(copyPositionLink.dataset.copyPositionLink, 'Position link copied.', 'Could not copy the position link.');
    return;
  }
  const sharePositionNative = event.target.closest('[data-share-position-native]');
  if (sharePositionNative) {
    const title = sharePositionNative.dataset.sharePositionTitle || 'Rovva position';
    const url = sharePositionNative.dataset.sharePositionUrl || window.location.href;
    shareMatchNatively(title, url).then((shared) => {
      if (!shared) copyText(url, 'Position link copied.', 'Native sharing is unavailable here.');
    });
    return;
  }
  const openShareComposer = event.target.closest('[data-open-share-composer]');
  if (openShareComposer) {
    const eventId = openShareComposer.dataset.openShareComposer;
    const bet = openShareComposer.dataset.shareBetId ? state.bets.find((item) => item.id === openShareComposer.dataset.shareBetId) : null;
    const selection = bet || state.selected.find((item) => item.eventId === eventId);
    state.shareComposer = { eventId, outcome: selection?.outcome || (state.focusedMarket?.eventId === eventId ? state.focusedMarket.outcome : 'home'), betId: bet?.id || null };
    state.receipt = null;
    render();
    return;
  }
  if (event.target.closest('[data-share-composer-close]') || event.target.matches('[data-share-composer-overlay]')) {
    state.shareComposer = null;
    render();
    return;
  }
  const shareOutcome = event.target.closest('[data-share-outcome]');
  if (shareOutcome && state.shareComposer) {
    state.shareComposer.outcome = shareOutcome.dataset.shareOutcome;
    render();
    return;
  }
  const shareEvent = event.target.closest('[data-share-event]');
  if (shareEvent) {
    const title = shareEvent.dataset.shareTitle || 'Rovva match';
    const url = window.location.href;
    shareMatchNatively(title, url).then((shared) => {
      if (!shared) showToast('Native sharing is unavailable in this browser. Open the match on iPhone, iPad, or Android to use the device share sheet.');
    });
    return;
  }
  if (event.target.closest('[data-coming-soon]')) { showToast('The mobile application is planned after the web simulation is validated.'); return; }

  const socialTab = event.target.closest('[data-social-tab]');
  if (socialTab) { state.socialTab = socialTab.dataset.socialTab; render(); return; }
  if (event.target.closest('[data-create-squad]')) {
    const squad = createDefaultSquad();
    navigate(`/social/group/${encodeURIComponent(squad.id)}`);
    return;
  }
  const openSquadMembers = event.target.closest('[data-open-squad-members]');
  if (openSquadMembers) {
    navigate(`/social/group/${encodeURIComponent(openSquadMembers.dataset.openSquadMembers)}/members`);
    return;
  }
  const squadMembersTab = event.target.closest('[data-squad-members-tab]');
  if (squadMembersTab) {
    state.squadMembersTab = squadMembersTab.dataset.squadMembersTab;
    render();
    return;
  }
  const openPositionSharingPicker = event.target.closest('[data-open-position-sharing-picker]');
  if (openPositionSharingPicker) {
    state.positionSharingPickerOpen = openPositionSharingPicker.dataset.openPositionSharingPicker;
    render();
    return;
  }
  if (event.target.matches('[data-position-sharing-overlay]')) {
    state.positionSharingPickerOpen = null;
    render();
    return;
  }
  const positionSharingOption = event.target.closest('[data-position-sharing-option]');
  if (positionSharingOption) {
    const group = groupById(positionSharingOption.dataset.groupId);
    if (!group) return;
    group.positionSharing = positionSharingOption.dataset.positionSharingOption === 'manual' ? 'manual' : 'all';
    state.positionSharingPickerOpen = null;
    persistGroups();
    render();
    return;
  }
  const removeSquadMember = event.target.closest('[data-remove-squad-member]');
  if (removeSquadMember) {
    const group = groupById(removeSquadMember.dataset.removeSquadMember);
    const memberId = removeSquadMember.dataset.memberId;
    if (!group || !canManageGroup(group)) { showToast('Only an admin can remove squad members.'); return; }
    if (memberId === (group.ownerId || 'you')) { showToast('The squad owner cannot be removed.'); return; }
    const member = group.members.find((item) => item.id === memberId);
    if (!member) return;
    if (!window.confirm(`Remove ${member.name} from ${group.name}?`)) return;
    group.members = group.members.filter((item) => item.id !== memberId);
    group.memberCount = group.members.length;
    group.adminIds = (group.adminIds || []).filter((id) => id !== memberId);
    persistGroups();
    showToast(`${member.name} was removed from the squad.`);
    navigate(`/social/group/${encodeURIComponent(group.id)}/members`);
    return;
  }
  if (event.target.closest('[data-open-squad-invite]')) { state.squadFriendsOpen = null; state.squadInviteOpen = true; render(); return; }
  if (event.target.closest('[data-close-squad-invite]') || event.target.matches('[data-squad-invite-overlay]')) { state.squadInviteOpen = false; render(); return; }
  const openGroupInviteSheet = event.target.closest('[data-open-group-invite-sheet]');
  if (openGroupInviteSheet) {
    state.groupInviteSheetOpen = openGroupInviteSheet.dataset.openGroupInviteSheet;
    state.groupInviteOpen = null;
    state.squadInviteOpen = false;
    state.squadFriendsOpen = null;
    render();
    return;
  }
  if (event.target.closest('[data-close-group-invite-sheet]') || event.target.matches('[data-group-invite-sheet-overlay]')) {
    state.groupInviteSheetOpen = null;
    render();
    return;
  }
  const refreshInviteCode = event.target.closest('[data-refresh-invite-code]');
  if (refreshInviteCode) {
    const group = groupById(refreshInviteCode.dataset.refreshInviteCode);
    if (!group) return;
    if (!isGroupOwner(group)) { showToast('Only the squad owner can refresh the invite code.'); return; }
    group.code = generateGroupCode();
    persistGroups();
    render();
    showToast('Invite code refreshed.');
    return;
  }
  const groupInviteCopy = event.target.closest('[data-group-invite-copy]');
  if (groupInviteCopy) {
    const group = groupById(groupInviteCopy.dataset.groupInviteCopy);
    if (!group) return;
    copyText(`${window.location.origin}/social/group/${group.id}?code=${group.code}`, 'Squad link copied.', 'Could not copy the squad link.');
    return;
  }
  const groupInviteFriends = event.target.closest('[data-group-invite-friends]');
  if (groupInviteFriends) {
    state.groupInviteSheetOpen = null;
    state.squadFriendsOpen = groupInviteFriends.dataset.groupInviteFriends;
    render();
    return;
  }
  const groupInviteNativeShare = event.target.closest('[data-group-invite-native-share]');
  if (groupInviteNativeShare) {
    const group = groupById(groupInviteNativeShare.dataset.groupInviteNativeShare);
    if (!group) return;
    const url = `${window.location.origin}/social/group/${group.id}?code=${group.code}`;
    shareMatchNatively(group.name, url).then((shared) => {
      if (!shared) copyText(url, 'Squad link copied.', 'Native sharing is unavailable in this browser.');
    });
    return;
  }
  const groupInviteCopyChannel = event.target.closest('[data-group-invite-copy-channel]');
  if (groupInviteCopyChannel) {
    event.preventDefault();
    const group = groupById(state.groupInviteSheetOpen);
    if (!group) return;
    const channelLabels = { instagram: 'Instagram', snapchat: 'Snapchat', tiktok: 'TikTok' };
    copyText(`${window.location.origin}/social/group/${group.id}?code=${group.code}`, `${channelLabels[groupInviteCopyChannel.dataset.channel] || 'Social'} invite link copied.`, 'Could not copy the invite link.');
    return;
  }
  const squadCopyInvite = event.target.closest('[data-squad-copy-invite]');
  if (squadCopyInvite) {
    event.preventDefault();
    const channelLabels = { instagram: 'Instagram', snapchat: 'Snapchat', tiktok: 'TikTok' };
    copyText(`${window.location.origin}/social`, `${channelLabels[squadCopyInvite.dataset.channel] || 'Social'} invite link copied.`, 'Could not copy the invite link.');
    return;
  }
  const openSquadFriends = event.target.closest('[data-open-squad-friends]');
  if (openSquadFriends) { state.squadFriendsOpen = openSquadFriends.dataset.openSquadFriends; render(); return; }
  if (event.target.closest('[data-close-squad-friends]') || event.target.matches('[data-squad-friends-overlay]')) { state.squadFriendsOpen = null; render(); return; }
  if (event.target.closest('[data-squad-dock-top]')) { squadDockSetFolded?.(false); return; }
  if (event.target.closest('[data-squad-dock-fold]')) { squadDockSetFolded?.(true); return; }
  const squadShare = event.target.closest('[data-squad-share]');
  if (squadShare) {
    const group = groupById(squadShare.dataset.squadShare);
    if (!group) return;
    // The phone's own share sheet; browsers without one get the in-app share sheet instead.
    shareMatchNatively(group.name, squadInviteUrl(group)).then((shared) => {
      if (!shared) { state.groupInviteSheetOpen = group.id; render(); }
    });
    return;
  }
  const squadCopyLink = event.target.closest('[data-squad-copy-link]');
  if (squadCopyLink) {
    const group = groupById(squadCopyLink.dataset.squadCopyLink);
    if (!group) return;
    copyText(`${window.location.origin}/social/group/${group.id}?code=${group.code}`, 'Squad link copied.', 'Could not copy the squad link.');
    return;
  }
  const squadSettingsShare = event.target.closest('[data-squad-settings-share]');
  if (squadSettingsShare) {
    const group = groupById(squadSettingsShare.dataset.squadSettingsShare);
    if (!group) return;
    const url = `${window.location.origin}/social/group/${group.id}?code=${group.code}`;
    shareMatchNatively(group.name, url).then((shared) => {
      if (!shared) copyText(url, 'Squad link copied.', 'Native sharing is unavailable in this browser.');
    });
    return;
  }
  const editSquadName = event.target.closest('[data-edit-squad-name]');
  if (editSquadName) {
    const group = groupById(editSquadName.dataset.editSquadName);
    if (!group) return;
    if (!isGroupOwner(group)) { showToast('Only the squad owner can change the squad name.'); return; }
    state.squadNameEditorOpen = group.id;
    render();
    return;
  }
  if (event.target.closest('[data-close-squad-name-editor]') || event.target.matches('[data-squad-name-editor-overlay]')) {
    state.squadNameEditorOpen = null;
    render();
    return;
  }
  const squadSettingsAction = event.target.closest('[data-squad-settings-action]');
  if (squadSettingsAction) {
    const labels = { mute: 'Mute Chat', identity: 'Name and image editing', members: 'Squad members', visibility: 'Visibility and permissions', nicknames: 'Nicknames' };
    const label = labels[squadSettingsAction.dataset.squadSettingsAction] || 'Squad settings';
    showToast(`${label} will return when the squad management page is rebuilt.`);
    return;
  }
  const togglePositionSharing = event.target.closest('[data-toggle-position-sharing]');
  if (togglePositionSharing) {
    const group = groupById(togglePositionSharing.dataset.togglePositionSharing);
    if (!group) return;
    group.positionSharing = group.positionSharing === 'all' ? 'shared' : 'all';
    persistGroups();
    render();
    return;
  }
  const deleteSquad = event.target.closest('[data-delete-squad]');
  if (deleteSquad) {
    const group = groupById(deleteSquad.dataset.deleteSquad);
    if (!group || !isGroupOwner(group)) { showToast('Only the squad owner can delete this squad.'); return; }
    if (!window.confirm(`Delete ${group.name}? This demo squad will be removed from your local account.`)) return;
    state.groups = state.groups.filter((item) => item.id !== group.id);
    state.groupPosts = state.groupPosts.filter((post) => post.groupId !== group.id);
    state.groupChat = state.groupChat.filter((message) => message.groupId !== group.id);
    state.groupInvites = state.groupInvites.filter((invite) => invite.groupId !== group.id);
    state.campaigns = state.campaigns.filter((campaign) => campaign.groupId !== group.id);
    persistGroups();
    navigate('/social');
    return;
  }
  const addSquadFriend = event.target.closest('[data-add-squad-friend]');
  if (addSquadFriend && state.squadFriendsOpen) {
    const group = groupById(state.squadFriendsOpen);
    const friend = state.groups.flatMap((item) => item.members || []).find((member) => state.friends.includes(member.id || member.name) && (member.id || member.name) === addSquadFriend.dataset.addSquadFriend);
    if (group && friend && canManageGroup(group) && !group.members.some((member) => member.id === friend.id)) {
      group.members = [...(group.members || []), { ...friend, pnl: Number(friend.pnl || 0) }];
      group.memberCount = group.members.length;
      state.squadFriendsOpen = null;
      persistGroups();
      showToast(`${friend.name} was added to the squad.`);
      return;
    }
  }
  if (event.target.closest('[data-toggle-group-composer]')) {
    state.groupComposerOpen = !state.groupComposerOpen;
    render();
    return;
  }
  const openGroupInvite = event.target.closest('[data-open-group-invite]');
  if (openGroupInvite) {
    const group = groupById(openGroupInvite.dataset.openGroupInvite);
    if (!group || !canManageGroup(group)) { showToast('Only the group owner or an admin can invite players.'); return; }
    state.groupInviteOpen = group.id;
    render();
    return;
  }
  if (event.target.closest('[data-group-invite-close]') || event.target.matches('[data-group-invite-overlay]')) {
    state.groupInviteOpen = null;
    render();
    return;
  }
  const rotateCode = event.target.closest('[data-rotate-group-code]');
  if (rotateCode) {
    const group = groupById(rotateCode.dataset.rotateGroupCode);
    if (!group || !isGroupOwner(group)) { showToast('Only the group owner can rotate the invite code.'); return; }
    group.code = generateGroupCode();
    persistGroups();
    showToast('Invite code rotated.');
    render();
    return;
  }
  const toggleAdmin = event.target.closest('[data-toggle-group-admin]');
  if (toggleAdmin) {
    const group = groupById(toggleAdmin.dataset.toggleGroupAdmin);
    if (!group || !isGroupOwner(group)) { showToast('Only the group owner can change admin roles.'); return; }
    group.adminIds = group.adminIds || [];
    const memberId = toggleAdmin.dataset.memberId;
    group.adminIds = group.adminIds.includes(memberId) ? group.adminIds.filter((id) => id !== memberId) : [...group.adminIds, memberId];
    persistGroups();
    render();
    return;
  }
  const removeGroupMember = event.target.closest('[data-remove-group-member]');
  if (removeGroupMember) {
    const group = groupById(removeGroupMember.dataset.removeGroupMember);
    if (!group || !canManageGroup(group)) return;
    const memberId = removeGroupMember.dataset.memberId;
    if (memberId === (group.ownerId || 'you')) { showToast('The owner cannot be removed from the group.'); return; }
    group.members = (group.members || []).filter((member) => member.id !== memberId);
    group.memberCount = Math.max(group.members.length, Number(group.memberCount || 1) - 1);
    group.adminIds = (group.adminIds || []).filter((id) => id !== memberId);
    persistGroups();
    showToast('Member removed from the group.');
    render();
    return;
  }
  const cancelInvite = event.target.closest('[data-cancel-invite]');
  if (cancelInvite) {
    const invite = state.groupInvites.find((item) => item.id === cancelInvite.dataset.cancelInvite);
    if (!invite) return;
    invite.status = 'cancelled';
    persistGroups();
    showToast('Invitation cancelled.');
    render();
    return;
  }
  const acceptInvite = event.target.closest('[data-accept-invite]');
  if (acceptInvite) {
    const invite = state.groupInvites.find((item) => item.id === acceptInvite.dataset.acceptInvite);
    const group = invite ? groupById(invite.groupId) : null;
    if (!invite || !group || invite.status !== 'pending') return;
    if (!(group.members || []).some((member) => member.id === invite.memberId)) {
      group.members = [...(group.members || []), { id: invite.memberId, name: invite.name, handle: invite.handle, pnl: 0 }];
      group.memberCount = Number(group.memberCount || 0) + 1;
    }
    invite.status = 'accepted';
    invite.acceptedAt = new Date().toISOString();
    persistGroups();
    showToast(`${invite.name} joined the group in this demo.`);
    return;
  }
  const campaignAction = event.target.closest('[data-campaign-action]');
  if (campaignAction) {
    const campaign = state.campaigns.find((item) => item.id === campaignAction.dataset.campaignId);
    if (!campaign) return;
    const action = campaignAction.dataset.campaignAction;
    campaign.status = action === 'end' ? 'ended' : action === 'pause' ? 'paused' : 'active';
    if (action === 'end') campaign.endedAt = new Date().toISOString();
    persistGroups();
    showToast(`Campaign ${campaign.status === 'ended' ? 'completed' : campaign.status}.`);
    render();
    return;
  }
  const joinGroup = event.target.closest('[data-join-group]');
  if (joinGroup) {
    const group = groupById(joinGroup.dataset.joinGroup);
    if (!group || group.joined) return;
    group.joined = true;
    group.memberCount += 1;
    persistGroups();
    showToast(`You joined ${group.name}.`);
    render();
    return;
  }
  const leaveGroup = event.target.closest('[data-leave-group]');
  if (leaveGroup) {
    const group = groupById(leaveGroup.dataset.leaveGroup);
    if (!group) return;
    group.joined = false;
    group.memberCount = Math.max(0, group.memberCount - 1);
    persistGroups();
    navigate('/social');
    return;
  }
  const toggleVisibility = event.target.closest('[data-toggle-group-visibility]');
  if (toggleVisibility) {
    const group = groupById(toggleVisibility.dataset.toggleGroupVisibility);
    if (!group || !canManageGroup(group)) { showToast('Only the squad owner or an admin can change visibility.'); return; }
    group.visibility = group.visibility === 'public' ? 'private' : 'public';
    persistGroups();
    render();
    return;
  }
  const toggleShare = event.target.closest('[data-toggle-group-share]');
  if (toggleShare) {
    const id = toggleShare.dataset.toggleGroupShare;
    state.groupShareOpen = state.groupShareOpen === id ? null : id;
    render();
    return;
  }
  const copyText_ = event.target.closest('[data-copy-text]');
  if (copyText_) {
    copyText(copyText_.dataset.copyText, copyText_.dataset.copyMessage || 'Copied.', 'Could not copy.');
    return;
  }
  const loadGroupCode = event.target.closest('[data-load-group-code]');
  if (loadGroupCode) {
    const post = state.groupPosts.find((item) => item.id === loadGroupCode.dataset.loadGroupCode);
    if (!post) return;
    state.selected = [normalizeSelection(post.selection)];
    state.stake = 0;
    persistTicket();
    navigate(`/event/${post.selection.eventId}`);
    return;
  }
  const reactPost = event.target.closest('[data-react-post]');
  if (reactPost) {
    const post = state.groupPosts.find((item) => item.id === reactPost.dataset.reactPost);
    if (!post) return;
    post.reactions = Number(post.reactions || 0) + 1;
    persistGroups();
    render();
    return;
  }
  const groupPeriod = event.target.closest('[data-group-period]');
  if (groupPeriod) {
    state.groupProfitPeriod = groupPeriod.dataset.groupPeriod;
    render();
    return;
  }
  const groupPositionMember = event.target.closest('[data-group-position-member]');
  if (groupPositionMember) {
    state.groupPositionFilter = groupPositionMember.dataset.groupPositionMember || 'all';
    render();
    return;
  }
  const openSquadPosition = event.target.closest('[data-open-squad-position]');
  if (openSquadPosition && !event.target.closest('button')) {
    navigate(`/event/${encodeURIComponent(openSquadPosition.dataset.openSquadPosition)}`);
    return;
  }
  const shareSquadPositionButton = event.target.closest('[data-share-squad-position]');
  if (shareSquadPositionButton) {
    const group = groupById(currentPath().match(/^\/social\/group\/([^/]+)/)?.[1]);
    const position = group ? squadPositionsFor(group).find((item) => item.id === shareSquadPositionButton.dataset.shareSquadPosition) : null;
    if (!group || !position) return;
    // The position becomes an attachment on the chat message box: add a note if you like, then send.
    state.chatAttachment = { groupId: group.id, sourceId: position.sourceId || position.id };
    state.groupPanelTab = 'chat';
    render();
    requestAnimationFrame(() => document.querySelector('[data-group-chat-input]')?.focus());
    return;
  }
  const sharePositionToSquad = event.target.closest('[data-share-position-squad]');
  if (sharePositionToSquad) {
    const group = state.groups.find((item) => item.joined);
    if (!group) return;
    state.shareComposer = null;
    state.chatAttachment = { groupId: group.id, sourceId: sharePositionToSquad.dataset.sharePositionSquad };
    state.groupPanelTab = 'chat';
    navigate(`/social/group/${group.id}`);
    return;
  }
  if (event.target.closest('[data-chat-jump]')) { const list = document.querySelector('.squad-chat-tab .group-chat-messages'); list?.scrollTo({ top: list.scrollHeight, behavior: 'smooth' }); return; }
  if (event.target.closest('[data-chat-attachment-remove]')) { state.chatAttachment = null; render(); return; }
  const groupPanelTab = event.target.closest('[data-group-panel-tab]');
  if (groupPanelTab) {
    state.groupPanelTab = groupPanelTab.dataset.groupPanelTab;
    render();
    return;
  }
  const followMember = event.target.closest('[data-follow-member]');
  if (followMember) {
    const key = memberKey(followMember.dataset.followMember, followMember.dataset.memberId);
    state.followedMembers = state.followedMembers.includes(key)
      ? state.followedMembers.filter((item) => item !== key)
      : [...state.followedMembers, key];
    persistFollowedMembers();
    render();
    return;
  }
  const followAllMembers = event.target.closest('[data-follow-all-members]');
  if (followAllMembers) {
    const group = groupById(followAllMembers.dataset.followAllMembers);
    if (!group) return;
    const keys = (group.members || []).map((member) => memberKey(group.id, member.id));
    state.followedMembers = Array.from(new Set([...state.followedMembers, ...keys]));
    persistFollowedMembers();
    showToast(`Following everyone in ${group.name}.`);
    render();
    return;
  }

  const chatReaction = event.target.closest('[data-react-chat]');
  if (chatReaction) {
    const message = state.groupChat.find((item) => item.id === chatReaction.dataset.reactChat);
    if (!message) return;
    message.reactions = message.reactions || { fire: 0, agree: 0 };
    message.reactions[chatReaction.dataset.reaction] = Number(message.reactions[chatReaction.dataset.reaction] || 0) + 1;
    persistGroups();
    render();
    return;
  }
  const markChatRead = event.target.closest('[data-mark-chat-read]');
  if (markChatRead) {
    const messages = groupChatFor(markChatRead.dataset.markChatRead);
    state.chatReadAt[markChatRead.dataset.markChatRead] = messages.at(-1)?.createdAt || new Date().toISOString();
    persistGroups();
    render();
    return;
  }
  const chatLatest = event.target.closest('[data-chat-latest]');
  if (chatLatest) {
    document.querySelector(`[data-group-id="${CSS.escape(chatLatest.dataset.chatLatest)}"] .group-chat-message:last-of-type`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return;
  }
  const sharePickChat = event.target.closest('[data-share-pick-chat]');
  if (sharePickChat) {
    const group = groupById(sharePickChat.dataset.sharePickChat);
    const form = sharePickChat.closest('form');
    const selection = state.selected.at(-1);
    const reason = form?.querySelector('[name="message"]')?.value.trim() || 'Sharing this pick with the group.';
    const confidence = form?.querySelector('[name="confidence"]')?.value || 'Medium confidence';
    if (!group?.joined || !selection) { showToast('Choose odds first, then share the pick here.'); return; }
    state.groupChat = [...state.groupChat, { id: `CHAT-${Date.now().toString(36).toUpperCase()}`, groupId: group.id, user: state.user?.name || 'You', message: reason, kind: 'pick', confidence, pick: { selection: { ...selection }, stake: state.stake }, reactions: { fire: 0, agree: 0 }, createdAt: new Date().toISOString() }];
    state.chatReadAt[group.id] = new Date().toISOString();
    persistGroups();
    render();
    return;
  }
  const betOnPosition = event.target.closest('[data-bet-on-position]');
  if (betOnPosition) {
    const eventId = betOnPosition.dataset.betOnPosition;
    const target = eventById(eventId);
    state.selected = [normalizeSelection({ eventId, outcome: betOnPosition.dataset.outcome, home: target?.home, away: target?.away, odds: target?.odds?.[betOnPosition.dataset.outcome] })];
    state.stake = Number(betOnPosition.dataset.stake) || 0;
    persistTicket();
    navigate(`/event/${encodeURIComponent(eventId)}`);
    return;
  }
  const loadChatPick = event.target.closest('[data-load-chat-pick]');
  if (loadChatPick) {
    const message = state.groupChat.find((item) => item.id === loadChatPick.dataset.loadChatPick);
    if (!message?.pick?.selection) return;
    // Same side and same stake as the person who shared it, but at today's price; nothing is placed until they confirm.
    const sharedEvent = eventById(message.pick.selection.eventId);
    state.selected = [normalizeSelection({ ...message.pick.selection, odds: sharedEvent?.odds?.[message.pick.selection.outcome] ?? message.pick.selection.odds })];
    state.stake = Number(message.pick.stake || 0);
    persistTicket();
    navigate(`/event/${message.pick.selection.eventId}`);
    return;
  }
  const openLiveRoom = event.target.closest('[data-open-live-room]');
  if (openLiveRoom) { navigate(`/social/group/${encodeURIComponent(openLiveRoom.dataset.openLiveRoom)}/live`); return; }
  const liveReaction = event.target.closest('[data-live-room-reaction]');
  if (liveReaction) {
    const id = liveReaction.dataset.liveRoomReaction;
    state.liveRoomReactions[id] = Number(state.liveRoomReactions[id] || 0) + 1;
    render();
    return;
  }

  const shelfButton = event.target.closest('[data-shelf-back], [data-shelf-forward]');
  if (shelfButton) {
    const id = shelfButton.dataset.shelfBack || shelfButton.dataset.shelfForward;
    const direction = shelfButton.hasAttribute('data-shelf-back') ? -1 : 1;
    const track = document.querySelector(`[data-shelf="${id}"]`);
    const card = track?.querySelector('.event-card,.football-hub-market');
    track?.scrollBy({ left: direction * ((card?.getBoundingClientRect().width || 350) + 16), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }

});

app.addEventListener('change', async (event) => {
  if (event.target.matches('[data-replay-time]')) {
    if (replayBusy || state.betSubmitting) return;
    replayBusy = true;
    try {
      replayInfo = await controlReplay({ action: 'seek', timeMs: Number(event.target.value) });
      await loadBackendEvents();
    } catch (error) { showToast(error.message); }
    finally { replayBusy = false; render(); }
    return;
  }
  if (event.target.matches('[data-language]')) {
    state.locale = event.target.value;
    localStorage.setItem('rovva-locale', state.locale);
    resetChatLanguage();
    render();
  }
});

// Tells the room you are typing, at most once every three seconds.
let lastTypingPing = 0;
function sendTypingPing(eventId) {
  if (!state.user || !eventId || Date.now() - lastTypingPing < 3_000) return;
  lastTypingPing = Date.now();
  pingMatchChatTyping(eventId, state.user.name);
}

app.addEventListener('input', (event) => {
  if (event.target.matches?.('[data-help-search]')) {
    const query = event.target.value.trim().toLocaleLowerCase();
    const cards = [...app.querySelectorAll('[data-help-topic-card]')];
    let visibleCount = 0;
    for (const card of cards) {
      card.hidden = Boolean(query) && !card.dataset.helpSearchText.toLocaleLowerCase().includes(query);
      if (!card.hidden) visibleCount += 1;
    }
    const count = app.querySelector('[data-help-topic-count]');
    if (count) count.textContent = `${visibleCount} ${visibleCount === 1 ? 'topic' : 'topics'}`;
    const empty = app.querySelector('[data-help-empty]');
    if (empty) empty.hidden = visibleCount !== 0;
  }
  if (event.target.matches?.('[data-payment-amount]')) {
    const originalValue = event.target.value;
    const cursor = event.target.selectionStart;
    const normalized = normalizeMoneyInput(originalValue);
    if (normalized !== originalValue) {
      event.target.value = normalized;
      if (cursor !== null) event.target.setSelectionRange(normalizeMoneyInput(originalValue.slice(0, cursor)).length, normalizeMoneyInput(originalValue.slice(0, cursor)).length);
    }
    state.paymentAmount = normalized;
    state.paymentError = '';
  }
  if (event.target.matches?.('[data-payment-phone]')) state.paymentPhone = event.target.value;
  if (event.target.matches?.('[data-replay-time]')) {
    const output = event.target.closest('.replay-timeline-control')?.querySelector('[data-replay-time-output]');
    if (output) output.textContent = replayTimeLabel(event.target.value);
  }
  if (event.target.matches?.('[data-match-chat-form] input[name="message"]')) sendTypingPing(event.target.closest('[data-match-chat-form]')?.dataset.eventId);
  if (event.target.matches('[data-stake]')) {
    state.stake = Math.max(0, Number(event.target.value) || 0);
    persistTicket();
    const card = event.target.closest('.ticket-card');
    const combined = state.selected.reduce((total, selection) => total * Number(selection.odds), 1);
    if (card) card.querySelector('[data-ticket-return]').innerHTML = moneyMarkup(state.stake * combined);
    const sportsSlip = event.target.closest('.sports-bet-slip');
    if (sportsSlip && state.selected.length) sportsSlip.querySelector('[data-sports-slip-return]').innerHTML = moneyMarkup(state.stake * combined);
    const mobileSlip = event.target.closest('.mobile-slip-sheet');
    if (mobileSlip && state.selected.length) mobileSlip.querySelector('[data-mobile-slip-return]').innerHTML = moneyMarkup(state.stake * combined);
  }
  if (event.target.matches('[data-search-input]')) {
    const dropdown = event.target.closest('form')?.querySelector('.search-dropdown');
    if (!dropdown) return;
    const value = event.target.value;
    dropdown.innerHTML = searchDropdownTemplate(value);
    dropdown.classList.add('open');
  }
  if (event.target.matches('[data-group-invite-search]')) {
    const query = event.target.value.trim().toLowerCase();
    event.target.closest('.group-invite-modal')?.querySelectorAll('[data-invite-candidate]').forEach((candidate) => {
      candidate.hidden = query.length > 0 && !candidate.textContent.toLowerCase().includes(query);
    });
  }
  if (event.target.matches('[data-squad-friend-search]')) {
    const query = event.target.value.trim().toLowerCase();
    event.target.closest('.squad-friends-panel')?.querySelectorAll('.squad-friend-row').forEach((row) => {
      row.hidden = query.length > 0 && !row.textContent.toLowerCase().includes(query);
    });
  }
});

app.addEventListener('focusout', (event) => {
  if (!event.target.matches?.('[data-payment-amount]')) return;
  const fixed = fixedMoneyInput(event.target.value);
  event.target.value = fixed;
  state.paymentAmount = fixed;
});

app.addEventListener('submit', (event) => {
  if (event.target.matches('[data-support-message-form]')) {
    event.preventDefault();
    if (state.supportMessageSubmitting || !state.user) return;
    const body = new FormData(event.target).get('body')?.toString().trim() || '';
    const requestId = currentPath().split('/').pop();
    if (!body || !requestId) return;
    const owner = state.user.id;
    state.supportMessageSubmitting = true;
    render();
    postSupportRequestMessage(decodeURIComponent(requestId), body).then(() => {
      if (state.user?.id !== owner) return;
      state.supportMessageSubmitting = false;
      state.supportRequestDetail = null;
      void loadSupportRequests();
    }).catch(error => {
      if (state.user?.id !== owner) return;
      state.supportMessageSubmitting = false;
      state.supportNotice = error.message || 'The reply could not be sent.';
      render();
    });
    return;
  }
  if (event.target.matches('[data-support-form]')) {
    event.preventDefault();
    if (state.supportSubmitting || !state.user) return;
    const form = event.target;
    const values = new FormData(form);
    const topic = values.get('topic')?.toString() || '';
    const reason = values.get('reason')?.toString().trim() || '';
    const message = values.get('message')?.toString().trim() || '';
    const reference = values.get('reference')?.toString().trim() || '';
    if (!topic || !reason || !message) {
      state.supportNotice = 'Choose a topic and provide a reason and message.';
      render();
      return;
    }
    if ((topic === 'bet' || topic === 'wallet') && !reference) {
      state.supportNotice = topic === 'bet' ? 'Add the bet reference so we can investigate the correct ticket.' : 'Add the transaction reference so we can investigate the correct record.';
      render();
      return;
    }
    const owner = state.user.id;
    state.supportSubmitting = true;
    state.supportNotice = '';
    render();
    createSupportRequest({ topic, reason, message, ...(topic === 'bet' && reference ? { betId: reference } : {}), ...(topic === 'wallet' && reference ? { transactionId: reference } : {}), sourcePage: currentPath(), locale: state.locale })
      .then((request) => {
        if (state.user?.id !== owner) return;
        state.supportSubmitting = false;
        state.supportNotice = `Request ${request.id} was submitted.`;
        form.reset();
        void loadSupportRequests();
      })
      .catch((error) => {
        if (state.user?.id !== owner) return;
        state.supportSubmitting = false;
        state.supportNotice = error.message || 'The support request could not be submitted.';
        render();
      });
    return;
  }
  if (event.target.matches('[data-help-search-form]')) {
    event.preventDefault();
    const query = new FormData(event.target).get('q')?.toString().trim() || '';
    navigate(query ? `/help?q=${encodeURIComponent(query)}` : '/help');
    return;
  }
  if (event.target.matches('[data-match-chat-form]')) {
    event.preventDefault();
    if (!state.user) {
      state.authIntent = 'login';
      state.authModalOpen = true;
      state.authStep = 'providers';
      state.authError = '';
      render();
      return;
    }
    const message = new FormData(event.target).get('message')?.toString().trim() || '';
    const eventId = event.target.dataset.eventId;
    if (!message || !eventId) return;
    event.target.reset();
    sendMatchChat(eventId, message);
    document.querySelector('.match-chat-composer input[name="message"]')?.focus();
    return;
  }
  if (event.target.matches('[data-search-form]')) {
    event.preventDefault();
    const query = new FormData(event.target).get('q')?.toString().trim() || '';
    navigate(`/search?q=${encodeURIComponent(query)}`);
  }
  if (event.target.matches('[data-phone-auth]')) {
    event.preventDefault();
    const rawPhone = new FormData(event.target).get('phone')?.toString() || '';
    let digits = rawPhone.replace(/\D/g, '');
    if (digits.length === 10 && digits.startsWith('0')) digits = digits.slice(1);
    if (digits.length !== 9) {
      state.authError = 'Enter a valid nine-digit Ethiopian phone number.';
      render();
      return;
    }
    state.authPhone = `+251 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
    state.authStep = 'otp';
    state.authError = '';
    render();
  }
  if (event.target.matches('[data-otp-auth]')) {
    event.preventDefault();
    const code = new FormData(event.target).get('code')?.toString().replace(/\D/g, '') || '';
    if (code !== '251251') {
      state.authError = 'That demo code is incorrect. Use 251251.';
      render();
      return;
    }
    state.authError = 'Phone sign-in is not enabled yet.';
    state.authStep = 'providers';
    render();
  }
  if (event.target.matches('[data-create-group-form]')) {
    event.preventDefault();
    const data = new FormData(event.target);
    const name = data.get('name')?.toString().trim() || '';
    if (!name) return;
    const group = {
      id: `group-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || Date.now().toString(36)}`,
      name,
      tone: ['orange', 'blue', 'green', 'purple'][state.groups.length % 4],
      visibility: data.get('visibility')?.toString() === 'private' ? 'private' : 'public',
      description: data.get('description')?.toString().trim() || 'A new Rovva group.',
      memberCount: 1,
      code: generateGroupCode(),
      winRate: 0,
      streak: 'Just started',
      joined: true,
      owner: true,
      ownerId: 'you',
      adminIds: ['you'],
      profit: { '24h': 0, '7d': 0, '30d': 0, all: 0 },
      members: [{ id: 'you', name: state.user?.name || 'You', handle: '@you', pnl: 0 }],
    };
    state.groups = [group, ...state.groups];
    state.groupComposerOpen = false;
    persistGroups();
    navigate(`/social/group/${group.id}`);
    syncSquadToBackend(group);
  }
  if (event.target.matches('[data-share-form]')) {
    event.preventDefault();
    const data = new FormData(event.target);
    const eventId = data.get('eventId')?.toString();
    const outcome = data.get('outcome')?.toString() || 'home';
    const match = eventById(eventId);
    const group = groupById(data.get('groupId')?.toString());
    if (!match || !group?.joined) { showToast('Join a group before sharing a match.'); return; }
    const bet = data.get('betId') ? state.bets.find((item) => item.id === data.get('betId').toString()) : null;
    const currentOdds = Number(match.odds?.[outcome] || bet?.odds || 0);
    const showStake = data.get('showStake') === 'on';
    const selection = { eventId: match.id, outcome, odds: currentOdds, home: match.home, away: match.away };
    state.groupChat = [...state.groupChat, {
      id: `CHAT-${Date.now().toString(36).toUpperCase()}`,
      groupId: group.id,
      user: state.user?.name || 'You',
      message: data.get('message')?.toString().trim() || 'Sharing this match with the group.',
      kind: 'pick',
      confidence: data.get('confidence')?.toString() || 'Medium confidence',
      pick: { selection, oddsAtShare: currentOdds, currentOdds, status: bet?.status || (match.status === 'live' ? 'live' : 'open'), stake: showStake ? Number(bet?.stake || state.stake || 0) : null, showStake, result: bet?.settlementOutcome || null },
      reactions: { fire: 0, agree: 0 },
      createdAt: new Date().toISOString(),
    }];
    state.shareComposer = null;
    state.chatReadAt[group.id] = new Date().toISOString();
    persistGroups();
    showToast(`Shared to ${group.name}.`);
    return;
  }
  if (event.target.matches('[data-invite-form]')) {
    event.preventDefault();
    const group = groupById(event.target.dataset.groupId);
    if (!group || !canManageGroup(group)) return;
    const memberIds = new FormData(event.target).getAll('memberIds').map((id) => id.toString());
    const existing = new Set(groupInvitesFor(group.id).map((invite) => invite.memberId));
    const newInvites = memberIds.map((memberId) => {
      const member = state.groups.flatMap((item) => item.members || []).find((candidate) => candidate.id === memberId);
      if (!member || existing.has(memberId)) return null;
      return { id: `INV-${Date.now().toString(36).toUpperCase()}-${memberId}`, groupId: group.id, memberId: member.id, name: member.name, handle: member.handle, status: 'pending', invitedBy: currentUserId(), createdAt: new Date().toISOString() };
    }).filter(Boolean);
    if (!newInvites.length) { showToast('Select at least one new player.'); return; }
    state.groupInvites = [...state.groupInvites, ...newInvites];
    persistGroups();
    showToast(`${newInvites.length} invitation${newInvites.length === 1 ? '' : 's'} sent.`);
    return;
  }
  if (event.target.matches('[data-squad-name-form]')) {
    event.preventDefault();
    const group = groupById(event.target.dataset.groupId);
    if (!group || !isGroupOwner(group)) { showToast('Only the squad owner can change the squad name.'); return; }
    const name = new FormData(event.target).get('name')?.toString().trim() || '';
    if (!name) { showToast('Enter a squad name.'); return; }
    group.name = name.slice(0, 40);
    state.squadNameEditorOpen = null;
    persistGroups();
    showToast('Squad name updated.');
    render();
    return;
  }
  if (event.target.matches('[data-manage-group-form]')) {
    event.preventDefault();
    const group = groupById(event.target.dataset.groupId);
    if (!group || !canManageGroup(group)) return;
    const data = new FormData(event.target);
    const name = data.get('name')?.toString().trim();
    if (!name) return;
    group.name = name;
    group.description = data.get('description')?.toString().trim() || 'A Rovva community group.';
    group.visibility = data.get('visibility')?.toString() === 'private' ? 'private' : 'public';
    persistGroups();
    showToast('Group details saved.');
    render();
    return;
  }
  if (event.target.matches('[data-campaign-form]')) {
    event.preventDefault();
    const group = groupById(event.target.dataset.groupId);
    if (!group || !canManageGroup(group)) return;
    const data = new FormData(event.target);
    const name = data.get('name')?.toString().trim() || '';
    const startDate = data.get('startDate')?.toString() || '';
    const endDate = data.get('endDate')?.toString() || '';
    if (!name || !startDate || !endDate) return;
    if (endDate < startDate) { showToast('The campaign end date must be after the start date.'); return; }
    const metric = data.get('metric')?.toString() || 'profit';
    const metricLabel = { profit: 'Highest demo profit', roi: 'Best demo ROI', winRate: 'Highest win rate', points: 'Most points' }[metric] || 'Highest demo profit';
    const participants = data.getAll('participants').map((id) => id.toString());
    state.campaigns = [{ id: `CAM-${Date.now().toString(36).toUpperCase()}`, groupId: group.id, name, description: data.get('description')?.toString().trim() || '', startDate, endDate, metric, metricLabel, participants, status: 'draft', createdAt: new Date().toISOString() }, ...state.campaigns];
    persistGroups();
    showToast('Campaign created as a draft.');
    render();
    return;
  }
  if (event.target.matches('[data-group-code-form]')) {
    event.preventDefault();
    const code = new FormData(event.target).get('code')?.toString().trim().toUpperCase() || '';
    if (!code) return;
    const group = state.groups.find((item) => item.code.toUpperCase() === code);
    if (group) {
      if (!group.joined) { group.joined = true; group.memberCount += 1; persistGroups(); }
      state.groupCodeError = '';
      navigate(`/social/group/${group.id}`);
      return;
    }
    const post = state.groupPosts.find((item) => item.id.toUpperCase() === code);
    if (post) {
      state.selected = [normalizeSelection(post.selection)];
      state.stake = 0;
      state.groupCodeError = '';
      persistTicket();
      navigate(`/event/${post.selection.eventId}`);
      return;
    }
    joinSquadWithBackend(code)
      .then((squad) => {
        let joinedGroup = state.groups.find((item) => item.backendId === squad.id);
        if (!joinedGroup) { joinedGroup = mapBackendSquad(squad); state.groups.push(joinedGroup); }
        joinedGroup.joined = true;
        state.groupCodeError = '';
        persistGroups();
        navigate(`/social/group/${joinedGroup.id}`);
      })
      .catch(() => {
        state.groupCodeError = `No group or pick found for "${code}".`;
        render();
      });
  }
  if (event.target.matches('[data-group-post-form]')) {
    event.preventDefault();
    const groupId = event.target.dataset.groupId;
    const group = groupById(groupId);
    const selection = state.selected.at(-1);
    if (!group || !selection) return;
    const note = new FormData(event.target).get('note')?.toString().trim() || 'No comment.';
    const post = {
      id: generateGroupCode(),
      groupId,
      user: state.user?.name || 'You',
      selection: { ...selection },
      note,
      confidence: 'Medium confidence',
      reactions: 0,
      stake: state.stake > 0 ? state.stake : 100,
      createdAt: new Date().toISOString(),
    };
    state.groupPosts = [post, ...state.groupPosts];
    persistGroups();
    showToast('Pick posted to your group.');
  }
  if (event.target.matches('[data-group-chat-form]')) {
    event.preventDefault();
    const groupId = event.target.dataset.groupId;
    const group = groupById(groupId);
    const message = new FormData(event.target).get('message')?.toString().trim();
    const attached = state.chatAttachment?.groupId === groupId && group ? squadPositionsFor(group).find((item) => item.sourceId === state.chatAttachment.sourceId || item.id === state.chatAttachment.sourceId) : null;
    if (attached && group?.joined) {
      sendPositionToSquad(group, attached, message || '');
      state.chatAttachment = null;
      state.chatTypingGroupId = null;
      render();
      return;
    }
    if (!group?.joined || !message) return;
    const nextMessage = {
      id: `CHAT-${Date.now().toString(36).toUpperCase()}`,
      groupId,
      user: state.user?.name || 'You',
      message,
      reactions: { fire: 0, agree: 0 },
      createdAt: new Date().toISOString(),
    };
    if (group.backendId) {
      const pending = { ...nextMessage, id: `local-${nextMessage.id}`, status: 'sending' };
      squadPending.set(groupId, [...(squadPending.get(groupId) || []), pending]);
      sendSquadChat(group, pending);
    } else state.groupChat = [...state.groupChat, nextMessage];
    state.chatTypingGroupId = null;
    state.chatReadAt[groupId] = new Date().toISOString();
    persistGroups();
    render();
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Tab') {
    const dialog = document.querySelector('[role="dialog"][aria-modal="true"]');
    if (dialog) {
      const focusable = [...dialog.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
      if (focusable.length) {
        const first = focusable[0];
        const last = focusable.at(-1);
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    }
  }
  if (event.key === 'Escape' && state.casinoPreviewId) {
    const previousGameId = state.casinoPreviewId;
    state.casinoPreviewId = null;
    render();
    app.querySelector(`[data-casino-game="${CSS.escape(previousGameId)}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (event.key === 'Escape' && state.casinoFilterPanelOpen) {
    state.casinoFilterPanelOpen = false;
    render();
    app.querySelector('[data-casino-filter-open]')?.focus({ preventScroll: true });
    return;
  }
  if (event.key === 'Escape' && state.transactionDetailId) { state.transactionDetailId = null; render(); return; }
  if (event.key === 'Escape' && state.betException) { const returnPath = state.betExceptionReturnPath; state.betException = null; state.betExceptionReturnPath = null; if (returnPath && currentPath() !== returnPath) { navigate(returnPath); return; } render(); return; }
  if (event.key === 'Escape' && state.paymentModalOpen) { state.paymentModalOpen = false; render(); return; }
  if (event.key === 'Escape' && state.sportsFilterPanelOpen) { state.sportsFilterPanelOpen = false; render(); return; }
  if (event.key === 'Escape' && state.mobileSlipOpen) { state.mobileSlipOpen = false; render(); return; }
  if (event.key === 'Escape' && state.authModalOpen) { state.authModalOpen = false; state.authStep = 'providers'; state.authError = ''; render(); return; }
  if (event.key === 'Escape' && state.betReviewOpen) { state.betReviewOpen = false; render(); return; }
  if (event.key === 'Escape' && state.receipt) { state.receipt = null; render(); return; }
  if (event.key === 'Escape' && state.accountMenuOpen) { state.accountMenuOpen = false; render(); return; }
  if (event.key === 'Escape' && state.notificationsOpen) { state.notificationsOpen = false; render(); return; }
  if (event.key === 'Escape' && state.betFiltersOpen) { state.betFiltersOpen = false; render(); return; }
  if (event.key === 'Escape' && state.groupInviteOpen) { state.groupInviteOpen = null; render(); return; }
  if (event.key === 'Escape' && state.groupInviteSheetOpen) { state.groupInviteSheetOpen = null; render(); return; }
  if (event.key === 'Escape' && state.positionSharingPickerOpen) { state.positionSharingPickerOpen = null; render(); return; }
  if (event.key === 'Escape' && state.squadNameEditorOpen) { state.squadNameEditorOpen = null; render(); return; }
  if (event.key === 'Escape' && state.squadFriendsOpen) { state.squadFriendsOpen = null; render(); return; }
  if (event.key === 'Escape' && state.squadInviteOpen) { state.squadInviteOpen = false; render(); return; }
  if (event.key === 'Escape' && state.shareComposer) { state.shareComposer = null; render(); return; }
  if (event.key === 'Escape' && state.menuOpen) { state.menuOpen = false; render(); }
  if (event.key === '/' && !state.authModalOpen && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
    event.preventDefault();
    document.querySelector('.search input')?.focus();
  }
  if (event.key === 'Escape' && document.querySelector('.search-dropdown.open')) {
    document.querySelectorAll('.search-dropdown.open').forEach((node) => node.classList.remove('open'));
    document.activeElement?.blur();
  }
});

document.addEventListener('click', (event) => {
  if (state.menuOpen && !event.target.closest('.header-actions')) { state.menuOpen = false; render(); }
  if (state.accountMenuOpen && !event.target.closest('.header-actions')) { state.accountMenuOpen = false; render(); }
  if (state.notificationsOpen && !event.target.closest('.header-actions')) { state.notificationsOpen = false; render(); }
  if (state.betFiltersOpen && !event.target.closest('.bets-filter-wrap')) { state.betFiltersOpen = false; render(); }
  if (!event.target.closest('.search,.mobile-search-form')) {
    document.querySelectorAll('.search-dropdown.open').forEach((node) => node.classList.remove('open'));
  }
});

app.addEventListener('focusin', (event) => {
  if (!state.user && event.target.matches('.match-chat-composer input')) {
    state.authIntent = 'login';
    state.authModalOpen = true;
    state.authStep = 'providers';
    state.authError = '';
    render();
    return;
  }
  if (event.target.matches('[data-search-input]')) {
    event.target.closest('form')?.querySelector('.search-dropdown')?.classList.add('open');
  }
});

window.addEventListener('popstate', () => { syncSportsFilterFromRoute(); render(false); });
window.addEventListener('scroll', () => document.querySelector('[data-header]')?.classList.toggle('scrolled', window.scrollY > 4), { passive: true });
window.addEventListener('online', () => { state.online = true; schedulePositionRefresh(); render(); });
window.addEventListener('offline', () => { state.online = false; render(); });

syncSportsFilterFromRoute();
persistTicket();
render(false);
loadBackendEvents();
loadBackendSquads();
capturePendingSquadInvite();
bootstrapAuth();
schedulePositionRefresh();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) syncBetFeed();
  if (!document.hidden) { unchangedPolls = 0; refreshPositions(); if (matchChatEventId) pollMatchChat(matchChatEventId).then(() => scheduleMatchChat(matchChatEventId)); if (homeChatStarted) refreshHomeChatPreviews().then(scheduleHomeChat); if (squadChatGroupId) pollSquadChat(squadChatGroupId).then(() => scheduleSquadChat(squadChatGroupId)); }
  schedulePositionRefresh();
});

// Offline app shell and cached build files (production builds only; see public/sw.js).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}
navigator.connection?.addEventListener?.('change', schedulePositionRefresh);
