import './style.css';
import depositCoin from './assets/deposit.webp';
import { createSelection, eventById, events, normalizeSelection, outcomeColors, outcomeLabel, rovvaDataProvider, shelves } from './data.js';
import { translate } from './i18n.js';
import { mountProbabilityChart } from './eventChart.js';

const app = document.querySelector('#app');
const safeJson = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const savedTicket = safeJson('rovva-ticket', []);
const savedSession = safeJson('rovva-session', null);
const savedBets = safeJson('rovva-bets', []);
const storedTransactions = safeJson('rovva-transactions', []);
const demoFundingTransactions = [
  {
    id: 'TX-DEMO-DEPOSIT-001', type: 'deposit', label: 'telebirr deposit', amount: 1200, fee: 0,
    status: 'completed', method: 'telebirr', maskedAccount: 'telebirr •••• 5678',
    providerReference: 'TBR-DEMO-8F3K2M', createdAt: '2026-09-22T17:14:00.000Z',
    authorizedAt: '2026-09-22T17:14:05.000Z', processedAt: '2026-09-22T17:14:11.000Z',
    description: 'Demo wallet funding from an Ethiopian mobile-money account.',
  },
  {
    id: 'TX-DEMO-WITHDRAWAL-001', type: 'withdrawal', label: 'CBE Birr withdrawal', amount: -200, fee: 0,
    status: 'completed', method: 'CBE Birr', maskedAccount: 'CBE Birr •••• 2041',
    providerReference: 'CBE-DEMO-47Q1PX', createdAt: '2026-09-23T19:26:00.000Z',
    authorizedAt: '2026-09-23T19:27:00.000Z', processedAt: '2026-09-23T19:34:00.000Z',
    description: 'Demo withdrawal sent to a verified Ethiopian mobile wallet.',
  },
];
const migratedTransactions = (Array.isArray(storedTransactions) ? storedTransactions : []).map((transaction) => {
  const label = String(transaction.label || '').toLowerCase();
  const type = transaction.type || (label.includes('stake') ? 'bet_stake' : label.includes('winning') ? 'winnings' : label.includes('void') ? 'refund' : transaction.amount >= 0 ? 'adjustment_credit' : 'adjustment_debit');
  return {
    fee: 0,
    status: 'completed',
    method: ['bet_stake', 'winnings', 'refund'].includes(type) ? 'Rovva wallet' : 'Manual adjustment',
    providerReference: transaction.betId || transaction.id,
    processedAt: transaction.createdAt,
    description: type === 'bet_stake' ? 'Stake reserved for an accepted demo bet.' : type === 'winnings' ? 'Winnings credited after demo settlement.' : type === 'refund' ? 'Stake returned after a void settlement.' : 'Demo wallet adjustment.',
    ...transaction,
    type,
  };
});
const existingTransactionIds = new Set(migratedTransactions.map((transaction) => transaction.id));
const savedTransactions = [...migratedTransactions, ...demoFundingTransactions.filter((transaction) => !existingTransactionIds.has(transaction.id))]
  .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
localStorage.setItem('rovva-transactions', JSON.stringify(savedTransactions));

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
const savedGroupIds = new Set(Array.isArray(savedGroups) ? savedGroups.map((group) => group.id) : []);
const hydratedGroups = Array.isArray(savedGroups) ? [...savedGroups, ...allDemoGroups.filter((group) => !savedGroupIds.has(group.id))] : allDemoGroups;

const state = {
  locale: localStorage.getItem('rovva-locale') || 'en',
  theme: localStorage.getItem('rovva-theme') === 'light' ? 'light' : 'dark',
  selected: Array.isArray(savedTicket) ? savedTicket.map(normalizeSelection).slice(-1) : [],
  focusedMarket: null,
  stake: Math.max(0, Number(localStorage.getItem('rovva-stake')) || 0),
  featuredIndex: 0,
  featuredDirection: null,
  authModalOpen: false,
  authIntent: 'login',
  authStep: 'providers',
  authPhone: '',
  authError: '',
  user: savedSession?.id ? savedSession : null,
  accountMenuOpen: false,
  paymentModalOpen: false,
  paymentMethod: 'telebirr',
  bets: Array.isArray(savedBets) ? savedBets : [],
  transactions: Array.isArray(savedTransactions) ? savedTransactions : [],
  transactionFilter: 'all',
  transactionDetailId: null,
  betReviewOpen: false,
  receipt: null,
  betException: null,
  betExceptionReturnPath: null,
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
  mobileSearchOpen: false,
  mobileSlipOpen: false,
  toast: '',
  online: navigator.onLine,
  groups: hydratedGroups,
  groupPosts: Array.isArray(savedGroupPosts) ? savedGroupPosts : demoGroupPosts,
  groupChat: Array.isArray(savedGroupChat) ? savedGroupChat : demoGroupChat,
  chatReadAt: savedChatReadAt && typeof savedChatReadAt === 'object' ? savedChatReadAt : {},
  chatTypingGroupId: null,
  liveRoomReactions: {},
  socialTab: 'discover',
  groupComposerOpen: false,
  groupCodeError: '',
  groupShareOpen: null,
  groupPanelTab: 'members',
  groupProfitPeriod: '24h',
  followedMembers: Array.isArray(savedFollowedMembers) ? savedFollowedMembers : [],
  dataStatus: 'ready',
  dataError: '',
};

let railObserver;
let toastTimer;
let featuredTimer;
let destroyEventChart = () => {};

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
  ['/social', 'Social'],
];


const t = (text) => translate(state.locale, text);
const escapeHtml = (value = '') => String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character]);
const currency = (value) => `ETB ${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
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
    const supportedCategory = ['football', 'basketball', 'boxing', 'cricket'].includes(category);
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
  state.authModalOpen = false;
  state.authStep = 'providers';
  state.authError = '';
  state.accountMenuOpen = false;
  state.menuOpen = false;
  state.settingsPanel = 'main';
  state.mobileSearchOpen = false;
  state.sportsFilterPanelOpen = false;
  state.groupComposerOpen = false;
  state.groupShareOpen = null;
  state.groupCodeError = '';
  if (!keepMobileSlip) state.mobileSlipOpen = false;
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  syncSportsFilterFromRoute(path);
  render(false);
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function showToast(message) {
  state.toast = message;
  render();
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    state.toast = '';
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
  localStorage.setItem('rovva-bets', JSON.stringify(state.bets));
  localStorage.setItem('rovva-transactions', JSON.stringify(state.transactions));
  persistSession();
}

function persistGroups() {
  localStorage.setItem('rovva-groups', JSON.stringify(state.groups));
  localStorage.setItem('rovva-group-posts', JSON.stringify(state.groupPosts));
  localStorage.setItem('rovva-group-chat', JSON.stringify(state.groupChat));
  localStorage.setItem('rovva-chat-read-at', JSON.stringify(state.chatReadAt));
}

function persistFollowedMembers() {
  localStorage.setItem('rovva-followed-members', JSON.stringify(state.followedMembers));
}

function dataStateTemplate() {
  if (state.dataStatus === 'loading') return '<div class="data-state-banner loading" role="status" aria-live="polite"><span class="loading-dot"></span>Loading saved demo data…</div>';
  if (state.dataStatus === 'error') return `<div class="data-state-banner error" role="alert"><strong>We could not load this demo view.</strong><span>${escapeHtml(state.dataError || 'The local data source returned an unexpected response.')}</span><button type="button" data-retry-data>Try again</button></div>`;
  return '';
}

function memberKey(groupId, memberId) {
  return `${groupId}:${memberId}`;
}

function groupById(id) {
  return state.groups.find((group) => group.id === id);
}

function groupPostsFor(id) {
  return state.groupPosts.filter((post) => post.groupId === id).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function groupChatFor(id) {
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

function formatFullTimestamp(value) {
  return value ? new Date(value).toLocaleString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }) : 'Not available';
}

function copyText(value, successMessage, failureMessage) {
  navigator.clipboard.writeText(value).then(() => showToast(successMessage)).catch(() => showToast(failureMessage));
}

function betStatusLabel(status) {
  return status === 'cashed_out' ? 'Cashed out' : `${status || 'open'}`.replace(/^./, (letter) => letter.toUpperCase());
}

function betReturnedAmount(bet) {
  return bet.status === 'won' ? bet.potentialReturn : bet.status === 'void' ? bet.stake : bet.status === 'cashed_out' ? bet.returnedAmount : 0;
}

function sortBets(list, sort) {
  const withReturn = (bet) => (['won', 'lost', 'void', 'cashed_out'].includes(bet.status) ? betReturnedAmount(bet) : bet.potentialReturn);
  const sorted = [...list];
  if (sort === 'oldest') sorted.sort((a, b) => new Date(a.acceptedAt) - new Date(b.acceptedAt));
  else if (sort === 'stake') sorted.sort((a, b) => Number(b.stake) - Number(a.stake));
  else if (sort === 'return') sorted.sort((a, b) => withReturn(b) - withReturn(a));
  else sorted.sort((a, b) => new Date(b.acceptedAt) - new Date(a.acceptedAt));
  return sorted;
}

function betTimelineTemplate(bet) {
  const match = eventById(bet.eventId);
  const settled = ['won', 'lost', 'void', 'cashed_out'].includes(bet.status);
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

function betTicketCardTemplate(bet) {
  const match = eventById(bet.eventId);
  const expanded = state.expandedBetId === bet.id;
  const settled = ['won', 'lost', 'void', 'cashed_out'].includes(bet.status);
  const returned = betReturnedAmount(bet);
  const returnValue = settled ? returned : bet.potentialReturn;
  const walletRecords = state.transactions.filter((transaction) => transaction.betId === bet.id);
  return `<article class="bet-ticket-card ${escapeHtml(bet.status)} ${expanded ? 'expanded' : ''}">
    <div class="bet-ticket-head">
      <span class="bet-ticket-status ${escapeHtml(bet.status)}">${bet.status === 'live' ? '<i class="bet-live-dot" aria-hidden="true"></i>' : ''}${escapeHtml(betStatusLabel(bet.status).toUpperCase())}</span>
      <span class="bet-ticket-id">Bet ${escapeHtml(bet.id)}</span>
    </div>
    <a class="bet-ticket-match" href="/event/${escapeHtml(bet.eventId)}" data-link>
      <strong>${escapeHtml(bet.home)} <em>vs</em> ${escapeHtml(bet.away)}</strong>
      <small>${escapeHtml(match?.league || 'Football')}</small>
    </a>
    <button type="button" class="bet-ticket-summary" data-toggle-bet-details="${escapeHtml(bet.id)}" aria-expanded="${expanded}">
      <div class="bet-ticket-row"><div><small>Selection</small><strong>${escapeHtml(bet.selectionLabel)}</strong></div><div><small>Accepted odds</small><strong>${Number(bet.odds).toFixed(2)}x</strong></div></div>
      <div class="bet-ticket-row"><div><small>Stake</small><strong>${currency(bet.stake)}</strong></div><div><small>${settled ? 'Returned' : 'Potential return'}</small><strong class="${returned > 0 ? 'positive' : ''}">${currency(returnValue)}</strong></div></div>
      <div class="bet-ticket-foot"><small>Accepted ${escapeHtml(formatTimestamp(bet.acceptedAt))}</small><span class="bet-ticket-toggle">${expanded ? 'Hide full record' : 'View full record'} <i>${expanded ? '−' : '+'}</i></span></div>
    </button>
    ${expanded ? `<div class="bet-ticket-expanded">
      ${betTimelineTemplate(bet)}
      <dl class="bet-ticket-fields">
        <div><dt>Bet ID</dt><dd>${escapeHtml(bet.id)}</dd></div>
        <div><dt>Event ID</dt><dd>${escapeHtml(bet.eventId)}</dd></div>
        <div><dt>Sport</dt><dd>Football</dd></div>
        <div><dt>Competition</dt><dd>${escapeHtml(match?.league || 'Not available')}</dd></div>
        <div><dt>Country</dt><dd>${escapeHtml(match?.country || 'Not available')}</dd></div>
        <div><dt>Market type</dt><dd>Match result</dd></div>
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
      <dl><div><dt>Bet ID</dt><dd>${escapeHtml(bet.id)}</dd></div><div><dt>Market</dt><dd>Match result</dd></div><div><dt>Selection</dt><dd>${escapeHtml(bet.selectionLabel)}</dd></div><div><dt>Accepted odds</dt><dd>${Number(bet.odds).toFixed(2)}x · Decimal</dd></div></dl>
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

function signInDemo(provider, identity = '') {
  const restoredBalance = state.transactions.length
    ? state.transactions.reduce((total, transaction) => total + Number(transaction.amount || 0), 0)
    : 1000;
  state.user = {
    id: 'rovva-demo-user',
    name: 'Demo Player',
    provider,
    identity,
    balance: Math.round(restoredBalance * 100) / 100,
    avatarGradient: randomAvatarGradientClass(),
  };
  state.authModalOpen = false;
  state.authStep = 'providers';
  state.authError = '';
  persistSession();
  showToast(`Signed in with ${provider}. Your demo balance is ${currency(state.user.balance)}.`);
}

function demoOpenBetsValue() {
  return state.bets
    .filter((bet) => ['pending', 'open', 'live'].includes(bet.status))
    .reduce((total, bet) => total + Number(bet.stake || 0), 0);
}

function headerTemplate() {
  const accountActions = state.user
    ? `<a class="account-summary open-bets" href="/my-bets" data-link><small>Open bets</small><strong>${currency(demoOpenBetsValue())}</strong></a>
       <a class="account-summary balance" href="/wallet" data-link><small>Balance</small><strong>${currency(state.user.balance)}</strong></a>
       <button class="deposit-button" type="button" data-demo-deposit>Deposit</button>
       <button class="notification-button" type="button" data-demo-notifications aria-label="Notifications"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg></button>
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
          <div class="search-dropdown"></div>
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
          ${navItems.map(([path, label]) => `<a href="${path}" data-link ${activePath(path) ? 'class="active" aria-current="page"' : ''}>${t(label)}</a>`).join('')}
        </nav>
        <div class="demo-status"><span></span>${t('Demo mode · Synthetic data')}<a href="/demo/states" data-link>Demo controls</a></div>
      </div>
    </header>`;
}

function themeOptionsTemplate() {
  return [['dark', 'Dark', '◐', 'Classic dark sportsbook interface'], ['light', 'Light', '☀', 'Bright, high-contrast interface']]
    .map(([value, label, icon, detail]) => `<button class="format-option ${state.theme === value ? 'selected' : ''}" type="button" data-set-theme="${value}"><span class="format-icon">${icon}</span><span><b>${t(label)}</b><small>${detail}</small></span>${state.theme === value ? '<strong>✓</strong>' : ''}</button>`).join('');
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
    <a class="account-menu-user" href="/profile" data-link role="menuitem"><span class="${userAvatarGradientClass()}">${escapeHtml(state.user.name.charAt(0))}</span><div><strong>${escapeHtml(state.user.name)}</strong><small>${currency(state.user.balance)}</small></div><i>›</i></a>
    <a href="/my-bets" data-link role="menuitem"><span>◎</span><b>My Bets</b></a>
    <a href="/wallet" data-link role="menuitem"><span>◫</span><b>Wallet</b><em>${currency(state.user.balance)}</em></a>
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
  const methods = [
    { id: 'telebirr', mark: 't', name: 'telebirr', detail: 'Ethio telecom mobile money' },
    { id: 'mpesa', mark: 'M', name: 'M-PESA', detail: 'Safaricom Ethiopia mobile money' },
    { id: 'cbebirr', mark: 'C', name: 'CBE Birr', detail: 'Commercial Bank of Ethiopia wallet' },
    { id: 'bank', mark: '▥', name: 'Ethiopian bank transfer', detail: 'Transfer from a supported local bank' },
    { id: 'card', mark: '▰', name: 'Debit card', detail: 'Supported Ethiopian-issued cards' },
  ];
  return `<div class="payment-modal-overlay" data-payment-overlay>
    <section class="payment-modal" role="dialog" aria-modal="true" aria-labelledby="payment-modal-title">
      <header><h2 id="payment-modal-title">Payments</h2><button type="button" data-payment-close aria-label="Close payments">×</button></header>
      <p>Choose how you would add ETB in Ethiopia.</p>
      <div class="payment-methods">
        ${methods.map((method) => `<button class="payment-method ${state.paymentMethod === method.id ? 'selected' : ''}" type="button" data-payment-method="${method.id}">
          <span class="payment-mark ${method.id}" aria-hidden="true">${method.mark}</span>
          <span><strong>${method.name}</strong><small>${method.detail}</small></span>
          <i aria-hidden="true">${state.paymentMethod === method.id ? '✓' : '›'}</i>
        </button>`).join('')}
      </div>
      <small>Demo interface only. No funds will move and provider connections are not active.</small>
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
  const status = transaction.status || 'completed';
  const statusLabel = status.charAt(0).toUpperCase() + status.slice(1);
  const timeline = [
    ['Initiated', transaction.createdAt],
    ['Authorized', transaction.authorizedAt],
    [status === 'completed' ? 'Completed' : 'Last updated', transaction.processedAt || transaction.createdAt],
  ].filter(([, timestamp]) => timestamp);
  return `<div class="transaction-detail-overlay" data-transaction-overlay>
    <section class="transaction-detail-modal" role="dialog" aria-modal="true" aria-labelledby="transaction-detail-title">
      <header><div><span>Transaction receipt</span><h2 id="transaction-detail-title">${escapeHtml(presentation.title)}</h2></div><button type="button" data-transaction-close aria-label="Close receipt">×</button></header>
      <div class="transaction-receipt-hero ${presentation.tone}"><span class="transaction-icon ${presentation.tone}">${presentation.icon}</span><div><small>${statusLabel}</small><strong>${amount >= 0 ? '+' : '−'}${currency(Math.abs(amount))}</strong><p>${escapeHtml(transaction.description || 'Wallet activity recorded in the Rovva demo ledger.')}</p></div></div>
      <dl class="transaction-facts">
        <div><dt>Transaction type</dt><dd>${escapeHtml(presentation.group.replace('_', ' '))}</dd></div>
        <div><dt>Status</dt><dd><span class="transaction-status ${status}">${escapeHtml(statusLabel)}</span></dd></div>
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
       <p id="auth-modal-description">We will send a simulated verification code for this demo.</p>
       <form class="phone-auth-form" data-phone-auth>
         <label><span>Phone number</span><div class="phone-input-wrap"><strong>🇪🇹 +251</strong><input name="phone" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="912 345 678" value="${escapeHtml(state.authPhone.replace('+251 ', ''))}" autofocus /></div></label>
         ${error}
         <button type="submit">Send verification code</button>
       </form>`
    : state.authStep === 'otp'
      ? `<h2 id="auth-modal-title">Check your phone</h2>
         <p id="auth-modal-description">Enter the six-digit code sent to <strong>${escapeHtml(state.authPhone)}</strong>.</p>
         <form class="phone-auth-form otp-form" data-otp-auth>
           <label><span>Verification code</span><input name="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="[0-9]{6}" placeholder="000000" autofocus /></label>
           <small>Demo code: <b>251251</b></small>
           ${error}
           <button type="submit">Verify and continue</button>
         </form>`
      : `<h2 id="auth-modal-title">Sign in to Rovva</h2>
         <p id="auth-modal-description">Continue to place demo bets, track your picks and use your fake ETB wallet.</p>
         <div class="auth-provider-list">
           <button class="auth-provider google" type="button" data-demo-provider="Google"><svg class="google-mark" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.4-.18-2.07H12v3.91h5.38a4.6 4.6 0 0 1-2 3.02v2.54h3.24c1.9-1.75 2.98-4.33 2.98-7.4Z"/><path fill="#34A853" d="M12 22c2.7 0 4.97-.9 6.62-2.37l-3.24-2.54c-.9.6-2.05.96-3.38.96-2.61 0-4.82-1.76-5.61-4.13H3.04v2.62A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.39 13.92A6.02 6.02 0 0 1 6.08 12c0-.67.11-1.32.31-1.92V7.46H3.04A10 10 0 0 0 2 12c0 1.61.39 3.13 1.04 4.54l3.35-2.62Z"/><path fill="#EA4335" d="M12 5.95c1.47 0 2.79.51 3.83 1.5L18.7 4.57A9.64 9.64 0 0 0 12 2a10 10 0 0 0-8.96 5.46l3.35 2.62C7.18 7.71 9.39 5.95 12 5.95Z"/></svg>Continue with Google</button>
           <button class="auth-provider apple" type="button" data-demo-provider="Apple"><span class="apple-mark" aria-hidden="true">&#63743;</span>Continue with Apple</button>
           <button class="auth-provider phone" type="button" data-phone-start><svg class="phone-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M7.2 3.5 9.6 8 7.8 9.7c1.2 2.5 3.2 4.5 5.7 5.7l1.7-1.8 4.5 2.4-.6 3.6c-.2.8-.9 1.4-1.8 1.4C9.4 21 3 14.6 3 6.7c0-.9.6-1.6 1.4-1.8l2.8-.6Z"/></svg>Continue with phone number</button>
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
  if (state.receipt) {
    const bet = state.receipt;
    const detailsMode = bet.receiptMode === 'details';
    const statusLabel = bet.status === 'cashed_out' ? 'Cashed out' : `${bet.status || 'open'}`.replace(/^./, (letter) => letter.toUpperCase());
    const returned = bet.status === 'won' ? bet.potentialReturn : bet.status === 'void' ? bet.stake : bet.status === 'cashed_out' ? bet.returnedAmount : 0;
    return `<div class="bet-flow-overlay" data-bet-flow-overlay>
      <section class="bet-flow-modal receipt-modal" role="dialog" aria-modal="true" aria-labelledby="receipt-title">
        <button class="bet-flow-close" type="button" data-close-receipt aria-label="Close bet receipt">×</button>
        <div class="receipt-check ${detailsMode ? 'details' : ''}" aria-hidden="true">${detailsMode ? '≡' : '✓'}</div>
        <span>${detailsMode ? 'Demo bet record' : 'Demo bet accepted'}</span>
        <h2 id="receipt-title">${detailsMode ? 'Bet details' : 'Your bet is confirmed'}</h2>
        <p>${escapeHtml(bet.home)} vs ${escapeHtml(bet.away)}</p>
        <div class="receipt-selection"><small>${escapeHtml(bet.selectionLabel)}</small><strong>${Number(bet.odds).toFixed(2)}x</strong></div>
        <dl><div><dt>Status</dt><dd class="receipt-status ${escapeHtml(bet.status)}">${escapeHtml(statusLabel)}</dd></div><div><dt>Stake</dt><dd>${currency(bet.stake)}</dd></div><div><dt>${returned > 0 ? 'Returned' : 'Potential return'}</dt><dd>${currency(returned || bet.potentialReturn)}</dd></div>${!detailsMode && Number.isFinite(bet.balanceAfter) ? `<div><dt>Available balance</dt><dd>${currency(bet.balanceAfter)}</dd></div>` : ''}<div><dt>Bet ID</dt><dd>${escapeHtml(bet.id)}</dd></div><div><dt>Accepted</dt><dd>${escapeHtml(formatTimestamp(bet.acceptedAt))}</dd></div></dl>
        ${detailsMode ? '' : '<button class="bet-flow-primary" type="button" data-view-my-bets>View in Portfolio</button>'}
        <button class="bet-flow-secondary" type="button" data-view-bet-match="${escapeHtml(bet.eventId)}">View match</button>
        <button class="receipt-tertiary" type="button" data-close-receipt>${detailsMode ? 'Back to My Bets' : 'Keep browsing'}</button>
        <small>Simulation only. No real-money wager was placed.</small>
      </section>
    </div>`;
  }
  if (!state.betReviewOpen) return '';
  const selection = state.selected.at(-1);
  if (!selection) return '';
  const event = eventById(selection.eventId);
  const selectionLabel = selection.outcome === 'home' ? selection.home : selection.outcome === 'away' ? selection.away : t('Draw');
  const potentialReturn = state.stake * Number(selection.odds);
  return `<div class="bet-flow-overlay" data-bet-flow-overlay>
    <section class="bet-flow-modal" role="dialog" aria-modal="true" aria-labelledby="bet-review-title">
      <button class="bet-flow-close" type="button" data-close-bet-review aria-label="Close bet review">×</button>
      <span>Review demo bet</span>
      <h2 id="bet-review-title">Confirm your selection</h2>
      <p>${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}</p>
      <div class="bet-review-pick"><div><small>Match result</small><strong>${escapeHtml(selectionLabel)}</strong></div><b>${Number(selection.odds).toFixed(2)}x</b></div>
      <dl><div><dt>Stake</dt><dd>${currency(state.stake)}</dd></div><div><dt>Potential return</dt><dd>${currency(potentialReturn)}</dd></div><div><dt>Balance after stake</dt><dd>${currency(state.user.balance - state.stake)}</dd></div><div><dt>Event status</dt><dd>${escapeHtml(event?.status === 'live' ? 'Live' : 'Scheduled')}</dd></div></dl>
      <p class="bet-review-note">The displayed odds will be recorded on the demo receipt and will not change after confirmation.</p>
      <button class="bet-flow-primary bet-review-primary" type="button" data-confirm-bet>Confirm ${currency(state.stake)} bet</button>
      <button class="bet-flow-secondary" type="button" data-close-bet-review>Go back</button>
      <small>Fake ETB only. No deposit, withdrawal or real-money wager is involved.</small>
    </section>
  </div>`;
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
  return `<button class="odds-button ${compact ? 'compact' : ''} ${selected ? 'selected' : ''}" type="button" data-select-event="${event.id}" data-outcome="${key}" aria-pressed="${selected}">
    ${compact ? '' : `<span>${t(outcomeLabel(key))}</span>`}<strong>${event.odds[key]}</strong>
  </button>`;
}

function eventCardTemplate(event) {
  return `<article class="event-card ${event.status === 'live' ? 'is-live' : ''}">
    <a class="card-hit-area" href="/event/${event.id}" data-link aria-label="${escapeHtml(`${event.home} vs ${event.away}`)}"></a>
    <div class="card-meta"><span>${event.status === 'live' ? `<b class="live-dot"></b>${t('Live')} · ${escapeHtml(event.startsAt.replace('Live · ', ''))}` : escapeHtml(event.startsAt)}</span><span>${escapeHtml(event.league)}</span></div>
    <h3>${escapeHtml(event.home)} <span>vs</span> ${escapeHtml(event.away)}</h3>
    ${event.score ? `<div class="live-score">${escapeHtml(event.score)}</div>` : ''}
    <div class="card-outcomes">
      <div><span class="team-badge">${escapeHtml(event.home.charAt(0))}</span><span>${escapeHtml(event.home)}</span>${oddsButton(event, 'home', true)}</div>
      <div><span class="team-badge alt">${escapeHtml(event.away.charAt(0))}</span><span>${escapeHtml(event.away)}</span>${oddsButton(event, 'away', true)}</div>
    </div>
    <div class="card-footer"><span>${t('Fixed demo odds')}</span></div>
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
  const shelfEvents = shelf.eventIds.map(eventById).filter(Boolean);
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
  const hubEvents = ['simba-pirates', 'city-arsenal', 'al-ahly-esperance', 'liverpool-chelsea', 'st-george-bunna', 'barcelona-sevilla'].map(eventById).filter(Boolean);
  return `<section class="football-hub" aria-labelledby="football-hub-title">
    <div class="football-hub-copy">
      <span>Rovva Football Hub</span>
      <h2 id="football-hub-title"><i aria-hidden="true">⚽</i> Football, all in one place.</h2>
      <p>African competitions, local fixtures and major leagues—organized around the matches you can bet on.</p>
      <a class="football-hub-cta" href="/sports/football" data-link>Explore football <b>→</b></a>
    </div>
    <div class="football-hub-events" aria-label="Featured football matches">
      <div class="football-hub-events-head"><span>Featured matches</span><div class="football-hub-events-tools"><small>Fixed demo odds</small><div class="shelf-actions"><button type="button" data-shelf-back="football-hub" aria-label="Previous featured football match" disabled>‹</button><button type="button" data-shelf-forward="football-hub" aria-label="Next featured football match">›</button></div></div></div>
      <div class="football-hub-preview-track" data-shelf="football-hub">${hubEvents.map((event) => `<article class="football-hub-market ${event.status === 'live' ? 'is-live' : ''}">
        <a class="card-hit-area" href="/event/${event.id}" data-link aria-label="${escapeHtml(`Open ${event.home} vs ${event.away}`)}"></a>
        <div class="card-meta"><span>${escapeHtml(event.startsAt)}</span><span>${escapeHtml(event.league)}</span></div>
        <h3>${escapeHtml(event.home)} <span>vs</span> ${escapeHtml(event.away)}</h3>
        <div class="football-hub-outcomes">
          <div><span class="team-badge">${escapeHtml(event.home.charAt(0))}</span><span>${escapeHtml(event.home)}</span>${oddsButton(event, 'home', true)}</div>
          <div><span class="team-badge alt">${escapeHtml(event.away.charAt(0))}</span><span>${escapeHtml(event.away)}</span>${oddsButton(event, 'away', true)}</div>
        </div>
        <div class="football-hub-market-foot"><span>${t('Fixed demo odds')}</span></div>
      </article>`).join('')}</div>
    </div>
  </section>`;
}

const featuredEventIds = ['st-george-bunna', 'city-arsenal', 'al-ahly-esperance', 'sundowns-mazembe', 'wolaita-hawassa'];

function featuredChartTemplate(event) {
  const source = demoProbabilityHistory(event);
  const stride = Math.max(1, Math.floor(source.length / 72));
  const history = source.filter((_, index) => index % stride === 0 || index === source.length - 1);
  const keys = Object.entries(outcomeColors);
  const values = history.flatMap((point) => keys.map(([key]) => Number(point[key])));
  let low = Math.max(0, Math.floor((Math.min(...values) - 4) / 5) * 5);
  let high = Math.min(100, Math.ceil((Math.max(...values) + 4) / 5) * 5);
  if (high - low < 20) { low = Math.max(0, low - 5); high = Math.min(100, high + 5); }
  const width = 392;
  const height = 174;
  const y = (value) => 8 + (high - value) / Math.max(1, high - low) * (height - 24);
  const x = (index) => index / Math.max(1, history.length - 1) * width;
  const pathFor = (key) => history.map((point, index) => {
    const px = x(index).toFixed(1);
    const py = y(Number(point[key])).toFixed(1);
    if (index === 0) return `M${px} ${py}`;
    const previousY = y(Number(history[index - 1][key])).toFixed(1);
    return `L${px} ${previousY}L${px} ${py}`;
  }).join('');
  const gridValues = [high, (high + low) / 2, low];
  const probabilities = eventProbabilities(event);
  const clipId = `featured-clip-${event.id}`;
  return `<div class="featured-chart-panel" data-featured-chart data-history="${escapeHtml(JSON.stringify(history))}" data-low="${low}" data-high="${high}" aria-label="Synthetic probability history for ${escapeHtml(`${event.home} vs ${event.away}`)}">
    <div class="featured-chart-head"><span>${t('Probability movement')}</span><small>${t('Synthetic history')}</small></div>
    <div class="featured-chart-legend">
      ${[['home', event.home, probabilities[0]], ['draw', t('Draw'), probabilities[1]], ['away', event.away, probabilities[2]]].map(([key, label, value]) => `<span data-featured-series="${key}"><i style="--series-color:${outcomeColors[key]}"></i><b>${escapeHtml(label)}</b><strong data-featured-value>${Math.round(value)}%</strong></span>`).join('')}
    </div>
    <svg class="featured-chart-svg" viewBox="0 0 440 174" role="img" aria-label="Interactive probability trend lines">
      <defs><clipPath id="${clipId}"><rect data-featured-clip x="0" y="0" width="392" height="174"/></clipPath></defs>
      ${gridValues.map((value) => `<line x1="0" x2="392" y1="${y(value).toFixed(1)}" y2="${y(value).toFixed(1)}"/><text x="438" y="${(y(value) + 4).toFixed(1)}" text-anchor="end">${Math.round(value)}%</text>`).join('')}
      ${keys.map(([key, color]) => `<path class="featured-chart-history" d="${pathFor(key)}" stroke="${color}"/><path class="featured-chart-active" d="${pathFor(key)}" stroke="${color}" clip-path="url(#${clipId})"/><circle data-featured-marker="${key}" cx="392" cy="${y(Number(history.at(-1)[key])).toFixed(1)}" r="3.5" fill="${color}"/>`).join('')}
      <line class="featured-chart-crosshair" data-featured-crosshair x1="392" x2="392" y1="8" y2="158"/>
      <rect class="featured-chart-scrub-area" x="0" y="0" width="392" height="174"/>
    </svg>
    <div class="featured-chart-tooltip" data-featured-tooltip aria-hidden="true"></div>
  </div>`;
}

function featuredTemplate() {
  const featuredEvents = featuredEventIds.map(eventById).filter(Boolean);
  const event = featuredEvents[state.featuredIndex % featuredEvents.length];
  const eventStatus = event.status === 'live' ? `${t('Live')} · ${event.startsAt.replace('Live · ', '')}` : event.startsAt;
  const probabilities = eventProbabilities(event);
  return `<section class="featured-wrap" aria-label="Featured match">
    <article class="featured-match ${state.featuredDirection ? `slide-${state.featuredDirection}` : ''}">
      <a class="featured-hit-area" href="/event/${event.id}" data-link data-open-event="${event.id}" aria-label="${escapeHtml(`Open ${event.home} vs ${event.away}`)}"></a>
      <div class="featured-head">
        <div><span>${escapeHtml(event.league)} · ${escapeHtml(eventStatus)}</span><h1>${escapeHtml(event.home)} <em>vs</em> ${escapeHtml(event.away)}</h1></div>
        <div><button type="button" data-featured-previous aria-label="${t('Previous')}">‹</button><button type="button" data-featured-next aria-label="${t('Next')}">›</button></div>
      </div>
      <div class="featured-body">
        <div class="featured-bet-panel">
          ${[['home', event.home, t('Home win'), probabilities[0]], ['draw', t('Draw'), t('Match result'), probabilities[1]], ['away', event.away, t('Away win'), probabilities[2]]].map(([key, label, detail, probability]) => {
            const selected = state.focusedMarket?.eventId === event.id && state.focusedMarket?.outcome === key;
            return `<div class="featured-bet-row"><span><b>${escapeHtml(label)}</b><small>${escapeHtml(detail)}</small></span><em>${Number(event.odds[key]).toFixed(2)}x</em><button class="${selected ? 'selected' : ''}" type="button" data-select-event="${event.id}" data-outcome="${key}" aria-pressed="${selected}">${Math.round(probability)}%</button></div>`;
          }).join('')}
          <small>${escapeHtml(eventStatus)} · ${escapeHtml(event.country)}</small>
        </div>
        ${featuredChartTemplate(event)}
      </div>
      <div class="featured-foot"><span>${t('Match result')} · ${t('Fixed demo odds')}</span><a href="/event/${event.id}" data-link>${t('Open match')} →</a></div>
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
  const quickOdds = contextEvent
    ? `<div class="ticket-live-market"><span>${t('Match result')}</span><div>${['home', 'draw', 'away'].map((outcome) => {
      const selected = activeSelection?.eventId === contextEvent.id && activeSelection?.outcome === outcome;
      const label = outcome === 'home' ? contextEvent.home : outcome === 'away' ? contextEvent.away : t('Draw');
      return `<button class="${selected ? 'selected' : ''}" type="button" data-select-event="${contextEvent.id}" data-outcome="${outcome}" aria-pressed="${selected}"><small>${escapeHtml(label)}</small><strong>${Number(contextEvent.odds[outcome]).toFixed(2)}x</strong></button>`;
    }).join('')}</div></div>`
    : '';
  return `<section class="ticket-card" aria-labelledby="ticket-heading">
    <div class="ticket-market-head">
      <span class="team-badge ${activeSelection?.outcome === 'away' ? 'alt' : ''}">${escapeHtml(selectedBadge)}</span>
      <div><small>${escapeHtml(matchupHome)} vs ${escapeHtml(matchupAway)}</small><h2 id="ticket-heading">${escapeHtml(selectedName)}</h2></div>
      ${activeSelection ? `<button type="button" data-clear-ticket>${t('Clear')}</button>` : ''}
    </div>
    ${quickOdds}
    ${activeSelection
      ? `<div class="ticket-selections">${state.selected.map((selection) => `<div class="ticket-selection"><div><strong>${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}</strong><span>${t(outcomeLabel(selection.outcome))} · <b>${Number(selection.odds).toFixed(2)}x</b></span></div><button type="button" data-remove-selection="${selection.eventId}" aria-label="Remove ${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}">×</button></div>`).join('')}</div>`
      : `<div class="ticket-empty-state"><strong>${t('No selection yet')}</strong><span>${t('Choose an outcome from this market.')}</span></div>`}
    <section class="ticket-amount-section ${activeSelection ? '' : 'disabled'}">
      <div class="ticket-amount-head"><label for="stake">${t('Stake')}</label><div><span>ETB</span><input id="stake" data-stake type="number" min="0" step="1" value="${activeSelection ? state.stake : 0}" inputmode="decimal" ${activeSelection ? '' : 'disabled'} aria-label="Stake in ETB" /></div></div>
      <div class="ticket-quick-stake">${[5, 10, 25].map((amount) => `<button type="button" data-add-stake="${amount}" ${activeSelection ? '' : 'disabled'}>+${amount}</button>`).join('')}</div>
    </section>
    <div class="ticket-return-panel"><span><b>${t('Potential return')}</b><small>${t('Decimal odds')} ${activeSelection ? `${combined.toFixed(2)}x` : '—'}</small></span><strong data-ticket-return>${activeSelection ? currency(state.stake * combined) : 'ETB 0.00'}</strong></div>
    ${activeSelection
      ? state.user
        ? `${noCash ? `<div class="bet-slip-cash-alert" role="status"><span aria-hidden="true">✓</span><div><strong>No cash available</strong><small>Deposit funds to continue.</small></div></div>` : ''}<button class="place-demo" type="button" data-review-bet>Review demo bet</button>`
        : `<button class="place-demo" type="button" data-auth-open="login">${t('Log in to place bet')}</button>`
      : `<button class="place-demo" type="button" disabled>${t('Select an outcome')}</button>`}
    <small>${t('Simulation only. No real-money wagering is available.')}</small>
  </section>`;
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

const popularSports = [
  { id: 'football', name: 'Football', icon: '⚽', markets: events.reduce((total, event) => total + Number(event.markets || 0), 0), href: '/sports/football' },
  { id: 'basketball', name: 'Basketball', icon: '🏀', markets: 184, href: '/sports?category=basketball' },
  { id: 'boxing', name: 'Boxing', icon: '🥊', markets: 27, href: '/sports?category=boxing' },
  { id: 'cricket', name: 'Cricket', icon: '🏏', markets: 96, href: '/sports?category=cricket' },
];

function popularSportsTemplate() {
  return `<section class="rail-card popular-sports"><h2>${t('Popular sports')}</h2>${popularSports.map(({ name, icon, markets, href }) => `<a href="${href}" data-link><span class="popular-sport-logo" aria-hidden="true">${icon}</span><b>${t(name)}</b><em>${markets} ${t('markets')}</em><i aria-hidden="true">›</i></a>`).join('')}</section>`;
}

function depositNudgeTemplate(extraClass = '') {
  const firstDepositComplete = localStorage.getItem('rovva-first-deposit-complete') === 'true';
  if (firstDepositComplete) return '';
  return `<section class="deposit-nudge ${extraClass}" aria-label="Deposit onboarding"><img class="deposit-nudge-mark" src="${depositCoin}" alt="" aria-hidden="true"><span><small>Almost there</small><strong>Make your first deposit</strong><i></i></span><button type="button" ${state.user ? 'data-demo-deposit' : 'data-auth-open="login"'}>Deposit</button></section>`;
}

function railTemplate({ showTicket = true } = {}) {
  return `<aside class="rail-column" aria-label="Match tools"><div class="rail-sticky ${showTicket ? 'bet-slip-rail' : 'discovery-rail'}" data-rail>
    ${showTicket ? ticketTemplate() : ''}
    ${showTicket ? '' : `<section class="mobile-promo"><span>Rovva on mobile</span><strong>${t('Keep every match within reach.')}</strong><button type="button" data-coming-soon>${t('Coming soon')} →</button><i>R</i></section>
    ${depositNudgeTemplate('desktop-deposit-nudge')}
    ${popularSportsTemplate()}
    <section class="rail-card trending"><h2>${t('Trending matches')}</h2>
      ${['st-george-bunna', 'liverpool-chelsea', 'al-ahly-esperance', 'barcelona-sevilla'].map((id, index) => { const event = eventById(id); return `<a href="/event/${event.id}" data-link><span><b>${event.home} vs ${event.away}</b><small>${index === 2 ? t('Live') : t('Match result')}</small></span><em class="${index === 2 ? 'negative' : ''}">${Number(event.odds.home).toFixed(2)}x</em><i aria-hidden="true">›</i></a>`; }).join('')}
    </section>
    <section class="demo-notice"><span>✦</span><p><strong>${t('Demo mode')}</strong>${t('Prices and markets are simulated while Rovva is in product testing.')}</p></section>`}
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
    { id: 'slovenia-liga-oti', label: 'Slovenia Liga OTI', icon: 'S' }, { id: 'slovakia-sbl', label: 'Slovakia SBL', icon: 'S' },
    { id: 'hungary-nb-ia', label: 'Hungary NB I/A', icon: 'H' }, { id: 'france-elite-2', label: 'France Elite 2', icon: 'F' },
    { id: 'turkey-bsl', label: 'Turkey BSL', icon: 'T' }, { id: 'italy-lba-serie-a', label: 'Italy LBA Serie A', icon: 'I' },
    { id: 'lithuania-lkl', label: 'Lithuania LKL', icon: 'L' }, { id: 'japan-b-league', label: 'Japan B.League', icon: 'J' },
    { id: 'british-super-league', label: 'British Super League', icon: 'B' },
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
  if (state.sportsFilter === 'ethiopia-premier-league') return events.filter((event) => event.league === 'Ethiopia Premier League');
  if (state.sportsFilter === 'caf-champions-league') return events.filter((event) => event.league === 'CAF Champions League');
  if (state.sportsFilter === 'premier-league') return events.filter((event) => event.league === 'Premier League');
  if (state.sportsFilter === 'la-liga') return events.filter((event) => event.league === 'La Liga');
  if (state.sportsFilter === 'football') return events;
  return [];
}

function sportsFilterTitle() {
  const catalogueItems = africaSportsCatalogue.flatMap((item) => [item, ...(item.children || [])]);
  return [...sportsFilters, ...catalogueItems].find((item) => item.id === state.sportsFilter)?.label || 'Sports';
}

function sportsNavigationTemplate() {
  const filterButton = ({ id, label, icon }, nested = false) => `<button class="sports-nav-item ${nested ? 'nested' : ''} ${state.sportsFilter === id ? 'active' : ''}" type="button" data-sports-filter="${id}" aria-pressed="${state.sportsFilter === id}"><span class="sports-nav-icon">${icon}</span><b>${t(label)}</b></button>`;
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
    <div class="sports-filter-pills">${pillItems.map(({ id, label, icon }) => `<button class="sports-filter-pill ${state.sportsFilter === id ? 'active' : ''}" type="button" data-sports-filter="${id}" aria-pressed="${state.sportsFilter === id}"><span aria-hidden="true">${icon}</span><b>${t(label)}</b></button>`).join('')}</div>
    <button class="sports-filter-open" type="button" data-sports-filter-open aria-label="Open all sports filters" aria-expanded="${state.sportsFilterPanelOpen}"><i></i><i></i><i></i></button>
  </div>`;
}

function sportsFilterPanelTemplate() {
  if (!state.sportsFilterPanelOpen) return '';
  const filterButton = ({ id, label, icon }, nested = false) => `<button class="sports-nav-item ${nested ? 'nested' : ''} ${state.sportsFilter === id ? 'active' : ''}" type="button" data-sports-filter="${id}" aria-pressed="${state.sportsFilter === id}"><span class="sports-nav-icon">${icon}</span><b>${t(label)}</b>${state.sportsFilter === id ? '<em aria-hidden="true">✓</em>' : ''}</button>`;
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
  if (!selection) return '';
  const match = eventById(selection.eventId);
  if (!match) return '';
  const selectionLabel = selection.outcome === 'home' ? selection.home : selection.outcome === 'away' ? selection.away : t('Draw');
  const potentialReturn = state.stake * Number(selection.odds);
  const noCash = Boolean(state.user && Number(state.user.balance) <= 0);
  const outcomeButton = (key) => {
    const label = key === 'home' ? match.home : key === 'away' ? match.away : t('Draw');
    const selected = selection.outcome === key;
    return `<button class="${selected ? 'selected' : ''}" type="button" data-select-event="${match.id}" data-outcome="${key}" aria-pressed="${selected}"><span>${escapeHtml(label)}</span><strong>${Number(match.odds[key]).toFixed(2)}x</strong></button>`;
  };
  if (!state.mobileSlipOpen) {
    if (state.mobileSearchOpen) return '';
    return `<button class="mobile-slip-bar" type="button" data-mobile-slip-open aria-label="Open bet slip with one selection"><span class="team-badge ${selection.outcome === 'away' ? 'alt' : ''}">${escapeHtml(selection.outcome === 'draw' ? 'X' : selectionLabel.charAt(0))}</span><span><small>Bet slip · 1 selection</small><strong>${escapeHtml(selectionLabel)} · ${Number(selection.odds).toFixed(2)}x</strong></span><b>${state.stake > 0 ? currency(potentialReturn) : 'Open'}</b><i aria-hidden="true">⌃</i></button>`;
  }
  return `<div class="mobile-slip-overlay" data-mobile-slip-overlay>
    <section class="mobile-slip-sheet" role="dialog" aria-modal="true" aria-labelledby="mobile-slip-title">
      <header><div><small>${escapeHtml(match.home)} vs ${escapeHtml(match.away)}</small><h2 id="mobile-slip-title">Bet slip</h2></div><button type="button" data-mobile-slip-close aria-label="Close bet slip">×</button></header>
      <div class="mobile-slip-scroll">
        <section class="mobile-slip-selection"><div><span class="team-badge ${selection.outcome === 'away' ? 'alt' : ''}">${escapeHtml(selection.outcome === 'draw' ? 'X' : selectionLabel.charAt(0))}</span><span><small>Match result</small><strong>${escapeHtml(selectionLabel)}</strong></span><b>${Number(selection.odds).toFixed(2)}x</b></div><button type="button" data-clear-ticket>Remove</button></section>
        <div class="mobile-slip-outcomes">${outcomeButton('home')}${outcomeButton('draw')}${outcomeButton('away')}</div>
        <section class="mobile-slip-stake"><div><label for="mobile-stake">Stake</label><span>Available ${state.user ? currency(state.user.balance) : 'after login'}</span></div><div class="mobile-slip-stake-input"><span>ETB</span><input id="mobile-stake" data-stake type="number" min="0" step="10" value="${state.stake}" inputmode="decimal" aria-label="Stake in ETB"></div><div class="mobile-slip-quick">${[5, 10, 25].map((amount) => `<button type="button" data-add-stake="${amount}">+${amount}</button>`).join('')}</div></section>
        <section class="mobile-slip-return"><span><small>Decimal odds</small><strong>${Number(selection.odds).toFixed(2)}x</strong></span><span><small>Potential return</small><strong data-mobile-slip-return>${currency(potentialReturn)}</strong></span></section>
        ${noCash ? `<div class="bet-slip-cash-alert mobile-slip-alert" role="status"><span aria-hidden="true">✓</span><div><strong>No cash available</strong><small>Deposit funds to continue.</small></div></div>` : ''}
        <button class="mobile-slip-review" type="button" ${state.user ? 'data-review-bet' : 'data-auth-open="login"'}>${state.user ? 'Review demo bet' : t('Log in to place bet')}</button>
        <small class="mobile-slip-disclaimer">Simulation only. No real-money wagering is available.</small>
      </div>
    </section>
  </div>`;
}

function sportsEventTemplate(event) {
  return `<article class="sports-event ${event.status === 'live' ? 'is-live' : ''}">
    <a class="card-hit-area" href="/event/${event.id}" data-link aria-label="${escapeHtml(`${event.home} vs ${event.away}`)}"></a>
    <div class="sports-event-head">
      <div><h2>${escapeHtml(event.home)} <span>vs.</span> ${escapeHtml(event.away)}</h2><p>${event.status === 'live' ? `<b><i></i>${escapeHtml(event.startsAt.replace('Live · ', 'Live · '))}</b>` : escapeHtml(event.startsAt)} <span>·</span> ${escapeHtml(event.league)}</p></div>
    </div>
    <div class="sports-market-labels"><span>${t('Match result')}</span><span>${t('Home')}</span><span>${t('Draw')}</span><span>${t('Away')}</span></div>
    <div class="sports-event-market">
      <div class="sports-matchup">
        <div><span class="team-badge">${escapeHtml(event.home.charAt(0))}</span><strong>${escapeHtml(event.home)}</strong>${event.score ? `<em>${escapeHtml(event.score.split('–')[0] || '')}</em>` : ''}</div>
        <div><span class="team-badge alt">${escapeHtml(event.away.charAt(0))}</span><strong>${escapeHtml(event.away)}</strong>${event.score ? `<em>${escapeHtml(event.score.split('–')[1] || '')}</em>` : ''}</div>
      </div>
      ${oddsButton(event, 'home', true)}
      ${oddsButton(event, 'draw', true)}
      ${oddsButton(event, 'away', true)}
    </div>
    <div class="sports-event-foot"><span>${t('Fixed demo odds')}</span></div>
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
  const marketOption = (key) => {
    const selected = state.focusedMarket?.eventId === focusedEvent?.id && state.focusedMarket?.outcome === key;
    return focusedEvent ? `<button class="sports-slip-odd ${selected ? 'selected' : ''}" type="button" data-select-event="${focusedEvent.id}" data-outcome="${key}" aria-pressed="${selected}"><span>${t(outcomeLabel(key))}</span><strong>${Number(focusedEvent.odds[key]).toFixed(2)}x</strong></button>` : '';
  };
  return `<aside class="sports-bet-column" aria-label="${t('Demo bet ticket')}">
    <section class="sports-bet-slip">
      ${focusedEvent ? `<div class="sports-slip-event"><span class="team-badge ${focusedSelection?.outcome === 'away' ? 'alt' : ''}">${escapeHtml(focusedBadge)}</span><div><small>${escapeHtml(focusedEvent.home)} vs ${escapeHtml(focusedEvent.away)}</small><strong>${escapeHtml(focusedName)}</strong></div></div><div class="sports-slip-odds">${marketOption('home')}${marketOption('draw')}${marketOption('away')}</div>` : `<div class="sports-slip-empty"><span>＋</span><div><strong>${t('No market selected')}</strong><small>${t('Choose a category with available events')}</small></div></div>`}
      <div class="sports-slip-section">
        <div class="sports-slip-label"><strong>${t('Selections')}</strong><span>${state.selected.length}</span></div>
        ${state.selected.length ? `<div class="sports-slip-selections">${state.selected.map((selection) => `<div><span><b>${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}</b><small>${t(outcomeLabel(selection.outcome))}</small></span><strong>${Number(selection.odds).toFixed(2)}x</strong><button type="button" data-remove-selection="${selection.eventId}" aria-label="Remove selection">×</button></div>`).join('')}</div>` : ''}
      </div>
      <div class="sports-slip-section sports-stake-section">
        <label for="sports-stake">${t('Stake')}</label>
        <div class="sports-stake-value"><span>ETB</span><input id="sports-stake" data-stake type="number" min="0" step="10" value="${state.stake}" inputmode="decimal" /></div>
        <div class="sports-stake-quick"><button type="button" data-add-stake="25">+25</button><button type="button" data-add-stake="50">+50</button><button type="button" data-add-stake="100">+100</button></div>
      </div>
      <div class="sports-slip-summary"><span><small>${t('Decimal odds')}</small><b>${state.selected.length ? `${combined.toFixed(2)}x` : '—'}</b></span><span><small>${t('Potential return')}</small><strong>${state.selected.length ? currency(state.stake * combined) : 'ETB 0.00'}</strong></span></div>
      ${state.user && noCash && state.selected.length ? `<div class="bet-slip-cash-alert sports-cash-alert" role="status"><span aria-hidden="true">✓</span><div><strong>No cash available</strong><small>Deposit funds to continue.</small></div></div>` : ''}
      <button class="sports-login-to-bet ${state.selected.length ? '' : 'disabled'}" type="button" ${state.user ? 'data-review-bet' : 'data-auth-open="login"'} ${state.selected.length ? '' : 'disabled'}>${state.user ? 'Review demo bet' : t('Log in to place bet')}</button>
      <p>${t('Simulation only. No real-money wagering is available.')}</p>
    </section>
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
        <div class="sports-event-list">${filtered.length ? filtered.map(sportsEventTemplate).join('') : `<div class="sports-empty"><h2>${t('No events available')}</h2><p>${t('Try another football filter.')}</p></div>`}</div>
      </section>
      ${sportsTicketTemplate(filtered)}
    </div>
  </main>`;
}

function runSearch(query, { limit } = {}) {
  const q = query.trim().toLowerCase();
  if (!q) return { matches: [], groups: [], people: [] };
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
  if (limit) {
    matches = matches.slice(0, limit);
    groups = groups.slice(0, limit);
    people = people.slice(0, limit);
  }
  return { matches, groups, people };
}

function searchMatchRowTemplate(event) {
  return `<a class="search-result-row" href="/event/${escapeHtml(event.id)}" data-link>
    <div class="group-badge">${escapeHtml(event.home.charAt(0))}</div>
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

function searchDropdownTemplate(query) {
  const trimmed = query.trim();
  if (!trimmed) return '';
  const { matches, groups, people } = runSearch(trimmed, { limit: 4 });
  if (!matches.length && !groups.length && !people.length) {
    return `<div class="search-dropdown-empty">No results for “${escapeHtml(trimmed)}”</div>`;
  }
  const section = (label, rows) => rows.length ? `<div class="search-dropdown-group"><span>${label}</span>${rows.join('')}</div>` : '';
  return `${section('Matches', matches.map(searchMatchRowTemplate))}${section('Groups', groups.map(searchGroupRowTemplate))}${section('People', people.map(searchPersonRowTemplate))}<a class="search-dropdown-footer" href="/search?q=${encodeURIComponent(trimmed)}" data-link>See all results for “${escapeHtml(trimmed)}” →</a>`;
}

function searchTemplate() {
  const params = new URLSearchParams(window.location.search);
  const query = (params.get('q') || '').trim();
  const { matches, groups, people } = runSearch(query);
  const total = matches.length + groups.length + people.length;
  return `<main id="main-content" class="shell-width simple-page">
    <div class="page-title"><span>${t('Search results')}</span><h1>${query ? `“${escapeHtml(query)}”` : t('Search matches, teams, leagues')}</h1><p>${total} results from synthetic demo data</p></div>
    ${total === 0
      ? `<div class="empty-state"><h2>${t('No matches found')}</h2><p>Try a team, league, group or person's name.</p><a href="/" data-link>${t('Back to home')}</a></div>`
      : `${matches.length ? `<section class="search-section"><h2>Matches <span>${matches.length}</span></h2><div class="result-grid">${matches.map(eventCardTemplate).join('')}</div></section>` : ''}
         ${groups.length ? `<section class="search-section"><h2>Groups <span>${groups.length}</span></h2><div class="search-result-list">${groups.map(searchGroupRowTemplate).join('')}</div></section>` : ''}
         ${people.length ? `<section class="search-section"><h2>People <span>${people.length}</span></h2><div class="search-result-list">${people.map(searchPersonRowTemplate).join('')}</div></section>` : ''}`}
  </main>`;
}

function eventSeed(id) {
  return [...id].reduce((total, character, index) => total + character.charCodeAt(0) * (index + 7), 0);
}

function eventProbabilities(event) {
  const raw = ['home', 'draw', 'away'].map((key) => 1 / Number(event.odds[key]));
  const total = raw.reduce((sum, value) => sum + value, 0);
  return raw.map((value) => value / total * 100);
}

function demoProbabilityHistory(event) {
  const seed = eventSeed(event.id);
  const current = eventProbabilities(event);
  const pointCount = 721;
  const stepSeconds = 60 * 60;
  const endTime = Math.floor(Date.now() / 3600000) * 3600;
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
    const updateRate = event.status === 'live' ? .56 : .29;
    const shouldUpdate = index === 0 || index === pointCount - 1 || random(index, 8) < updateRate;
    if (shouldUpdate) {
      const jump = random(index, 9) > .93 ? 8.5 : 2.8;
      const pullToCurrent = .045 + progress * .17;
      probabilities = normalize(probabilities.map((value, series) => {
        const shock = (random(index, series + 1) - .5) * jump;
        return value + shock + (current[series] - value) * pullToCurrent;
      }));
    }
    if (index === pointCount - 1) probabilities = [...current];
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
  const hasVerifiedHistory = Array.isArray(event.probabilityHistory) && event.probabilityHistory.length > 1;
  const allHistory = hasVerifiedHistory ? event.probabilityHistory : demoProbabilityHistory(event);
  const rangeSeconds = { '1D': 86400, '1W': 604800, '1M': 2592000 }[state.chartRange];
  const latestTime = allHistory.at(-1)?.time;
  const chartDate = latestTime ? new Intl.DateTimeFormat(state.locale === 'am' ? 'am-ET' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(latestTime * 1000)) : '';
  const history = rangeSeconds && latestTime ? allHistory.filter((point) => point.time >= latestTime - rangeSeconds) : allHistory;
  const current = eventProbabilities(event);
  const labels = [[event.home, current[0], 'home'], [t('Draw'), current[1], 'draw'], [event.away, current[2], 'away']]
    .map(([name, value, key]) => `<div><i style="--series:${outcomeColors[key]}"></i><span>${escapeHtml(name)}</span><strong data-chart-value="${key}">${Math.round(value)}%</strong></div>`).join('');
  return `<section class="event-chart-card ${event.status === 'live' ? 'is-live' : ''}" aria-labelledby="odds-movement-title">
    <div class="event-section-head"><div><span>${hasVerifiedHistory ? escapeHtml(event.historySource || 'Verified odds feed') : 'Demo price history'}</span><h2 id="odds-movement-title">${event.status === 'live' ? t('Live odds movement') : t('Win probability movement')}</h2></div><div class="chart-ranges" aria-label="Chart range">${['1D', '1W', '1M', 'ALL'].map((range) => `<button class="${state.chartRange === range ? 'active' : ''}" type="button" data-chart-range="${range}">${range === 'ALL' ? t('All') : range}</button>`).join('')}</div></div>
    <div class="chart-legend">${labels}</div>
    <div class="event-chart" data-probability-chart data-event-id="${event.id}" data-history='${escapeHtml(JSON.stringify(history))}' aria-label="${hasVerifiedHistory ? 'Verified' : 'Synthetic demo'} implied probability history for ${escapeHtml(event.home)}, draw and ${escapeHtml(event.away)}"></div>
    <div class="event-chart-date"><span aria-hidden="true">◷</span><time datetime="${new Date(latestTime * 1000).toISOString()}">${escapeHtml(chartDate)}</time></div>
    <p>${hasVerifiedHistory ? `Interactive chart rendered with TradingView Lightweight Charts. Source: ${escapeHtml(event.historySource || 'verified odds feed')}.` : 'Synthetic demo history for interface testing only. It is not provider or live market data.'}</p>
  </section>`;
}

function eventMarketTemplate(event) {
  const probabilities = eventProbabilities(event);
  const rows = [
    ['home', event.home, probabilities[0]],
    ['draw', t('Draw'), probabilities[1]],
    ['away', event.away, probabilities[2]],
  ];
  return `<section class="event-market-board ${event.status === 'live' ? 'is-live' : ''}" aria-label="${t('Match result')}">${rows.map(([key, label, probability]) => {
    const selected = state.focusedMarket?.eventId === event.id && state.focusedMarket?.outcome === key;
    return `<div class="event-market-row outcome-${key}"><span class="event-outcome-mark ${key}">${key === 'draw' ? 'X' : escapeHtml(label.charAt(0))}</span><strong>${escapeHtml(label)}</strong><b>${Math.round(probability)}%</b><em>${Number(event.odds[key]).toFixed(2)}x</em><button class="${selected ? 'selected' : ''}" type="button" data-select-event="${event.id}" data-outcome="${key}" aria-pressed="${selected}">${escapeHtml(label)} ${Number(event.odds[key]).toFixed(2)}</button></div>`;
  }).join('')}</section>`;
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
  const timeline = event.status === 'live'
    ? [[event.startsAt.replace('Live · ', ''), 'Match is live'], ['45′', 'Second half started'], [`${18 + seed % 20}′`, `${event.home} attacking spell`], ['0′', 'Kickoff']]
    : [['Now', 'Market prices updated'], ['Earlier', `${event.home} and ${event.away} confirmed for this fixture`], ['Opening', 'Synthetic market opened']];
  const overview = `<div class="event-overview-grid"><div class="event-stat-list">${stats.map(([label, home, away], index) => {
    const total = Number(home) + Number(away);
    const homeWidth = label === 'Possession' ? Number(home) : Number(home) / total * 100;
    return `<div class="event-stat"><span><b>${home}${index ? '' : '%'}</b>${label}<b>${away}${index ? '' : '%'}</b></span><i><em style="width:${homeWidth}%"></em></i></div>`;
  }).join('')}</div><div class="event-form"><span>${t('Match context')}</span><h3>${event.status === 'live' ? t('Live match center') : t('Pre-match overview')}</h3><p>${event.status === 'live' ? 'Score, timing and statistics are synthetic placeholders for the future licensed data feed.' : `Kickoff is listed as ${escapeHtml(event.startsAt)}. Prices and team information are synthetic for product testing.`}</p><div><span>${escapeHtml(event.country)}</span><span>${event.markets} ${t('markets')}</span><span>1X2</span></div></div></div>`;
  const timelinePanel = `<div class="event-timeline">${timeline.map(([time, text], index) => `<div><time>${escapeHtml(time)}</time><i class="${index === 0 ? 'active' : ''}"></i><span>${escapeHtml(text)}</span></div>`).join('')}</div>`;
  const statsPanel = `<div class="event-stats-table"><div><span>Team</span><span>Form</span><span>Rating</span></div><div><strong>${escapeHtml(event.home)}</strong><span class="form-dots"><i class="win"></i><i class="win"></i><i></i><i class="loss"></i><i class="win"></i></span><b>${(6.5 + seed % 20 / 10).toFixed(1)}</b></div><div><strong>${escapeHtml(event.away)}</strong><span class="form-dots"><i></i><i class="win"></i><i class="loss"></i><i class="win"></i><i></i></span><b>${(6.3 + (seed >> 2) % 20 / 10).toFixed(1)}</b></div></div>`;
  const content = state.eventTab === 'timeline' ? timelinePanel : state.eventTab === 'stats' ? statsPanel : overview;
  return `<section class="event-center-card"><div class="event-tabs" role="tablist">${[['overview', 'Overview'], ['timeline', 'Timeline'], ['stats', 'Stats']].map(([id, label]) => `<button class="${state.eventTab === id ? 'active' : ''}" type="button" data-event-tab="${id}" role="tab" aria-selected="${state.eventTab === id}">${t(label)}</button>`).join('')}</div><div class="event-tab-content">${content}</div></section>`;
}

function moreMarketsTemplate(event) {
  const home = Number(event.odds.home);
  const away = Number(event.odds.away);
  const markets = [
    ['Double chance', [['Home or draw', Math.max(1.18, home * .68)], ['Away or draw', Math.max(1.22, away * .64)]]],
    ['Total goals 2.5', [['Over', 1.82 + eventSeed(event.id) % 16 / 100], ['Under', 1.84 + eventSeed(event.id) % 13 / 100]]],
    ['Both teams to score', [['Yes', 1.72 + eventSeed(event.id) % 20 / 100], ['No', 1.86 + eventSeed(event.id) % 18 / 100]]],
  ];
  return `<section class="more-markets-card"><div class="event-section-head"><div><span>${event.markets} ${t('available markets')}</span><h2>${t('More markets')}</h2></div></div><div class="more-market-list">${markets.map(([title, options]) => `<div><strong>${t(title)}</strong><span>${options.map(([label, odds]) => `<button type="button" data-extra-market><span>${t(label)}</span><b>${odds.toFixed(2)}</b></button>`).join('')}</span></div>`).join('')}</div></section>`;
}

function eventTemplate(id) {
  const event = eventById(id);
  if (!event) return notFoundTemplate();
  const scoreParts = event.score?.split('–') || [];
  return `<main id="main-content" class="shell-width event-page"><div class="event-layout"><section class="event-detail">
    <section class="event-hero ${event.status === 'live' ? 'is-live' : 'is-scheduled'}">
      <div class="event-hero-top">
        <div class="event-breadcrumb"><a class="back-link" href="/sports/football" data-link><i aria-hidden="true">←</i><b>${t('Football')}</b></a><span>· ${escapeHtml(event.country)} · ${escapeHtml(event.league)}</span></div>
        <div class="event-share-actions">
          <button type="button" data-copy-event aria-label="Copy event link" title="Copy event link"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 13.4a4 4 0 0 0 5.7 0l2.1-2.1a4 4 0 0 0-5.7-5.7l-1.2 1.2M13.4 10.6a4 4 0 0 0-5.7 0l-2.1 2.1a4 4 0 0 0 5.7 5.7l1.2-1.2"/></svg></button>
          <button type="button" data-share-event data-share-title="${escapeHtml(`${event.home} vs ${event.away}`)}" aria-label="Share event" title="Share event"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V3m0 0L7.5 7.5M12 3l4.5 4.5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg></button>
        </div>
      </div>
      <h1>${escapeHtml(event.home)} <em>vs</em> ${escapeHtml(event.away)}</h1>
      ${event.status === 'live' ? `<div class="live-scoreboard">
        <div class="live-score-status"><i></i>${t('Live')} · ${escapeHtml(event.startsAt.replace('Live · ', ''))}</div>
        <div class="live-score-row"><span class="live-team-mark">${escapeHtml(event.home.charAt(0))}</span><strong>${escapeHtml(event.home)}</strong><b>${escapeHtml(scoreParts[0] || '0')}</b></div>
        <div class="live-score-row"><span class="live-team-mark away">${escapeHtml(event.away.charAt(0))}</span><strong>${escapeHtml(event.away)}</strong><b>${escapeHtml(scoreParts[1] || '0')}</b></div>
      </div>` : `<div class="scheduled-event-time"><span aria-hidden="true">◷</span><time>${escapeHtml(event.startsAt)}</time></div>`}
    </section>
    ${eventChartTemplate(event)}
    ${eventMarketTemplate(event)}
  </section>${railTemplate()}</div></main>`;
}

function authTemplate(kind) {
  const signup = kind === 'signup';
  const requestedReturn = new URLSearchParams(window.location.search).get('returnTo') || '';
  const returnTo = requestedReturn.startsWith('/') && !requestedReturn.startsWith('//') ? requestedReturn : '/';
  const hasSavedBet = state.selected.length > 0 && returnTo !== '/';
  return `<main id="main-content" class="shell-width simple-page auth-page"><section><span>Rovva demo</span><h1>${t(signup ? 'Sign up' : 'Log in')}</h1><p>${hasSavedBet ? 'Your bet slip and stake are saved. Continue to return to the same bet.' : 'Use Google, Apple or an Ethiopian phone number to enter the fake-money simulation.'}</p><button class="auth-page-open" type="button" data-auth-open="${signup ? 'signup' : 'login'}">Continue to Rovva</button><a href="${escapeHtml(returnTo)}" data-link>${hasSavedBet ? '← Back to bet' : t('Back to home')}</a></section></main>`;
}

function protectedAccountTemplate(type) {
  const titles = { '/wallet': 'Wallet', '/my-bets': 'My Bets', '/profile': 'Profile' };
  const title = titles[type] || 'Account';
  if (!state.user) {
    return `<main id="main-content" class="shell-width simple-page protected-page"><section><span>Rovva account</span><h1>${title}</h1><p>Sign in to access your fake-money ${title.toLowerCase()}.</p><button type="button" data-auth-open="login">Sign in to continue</button></section></main>`;
  }
  if (type === '/wallet') {
    const ledger = ledgerTransactions();
    const filteredTransactions = ledger.filter((transaction) => state.transactionFilter === 'all' || transactionPresentation(transaction).group === state.transactionFilter);
    const metrics = walletMetrics();
    const filters = [['all', 'All'], ['deposits', 'Deposits'], ['withdrawals', 'Withdrawals'], ['bets', 'Bets'], ['winnings', 'Winnings'], ['refunds', 'Refunds']];
    const transactions = filteredTransactions.length
      ? `<div class="transaction-list">${filteredTransactions.map((transaction) => {
          const presentation = transactionPresentation(transaction);
          const status = transaction.status || 'completed';
          return `<button class="wallet-transaction" type="button" data-transaction-detail="${escapeHtml(transaction.id)}">
            <span class="transaction-icon ${presentation.tone}">${presentation.icon}</span>
            <span class="transaction-copy"><strong>${escapeHtml(presentation.title)}</strong><small>${escapeHtml(formatTimestamp(transaction.createdAt))} · ${escapeHtml(transaction.id)}</small></span>
            <span class="transaction-status ${status}">${escapeHtml(status)}</span>
            <span class="transaction-amount ${presentation.tone}"><strong>${Number(transaction.amount) >= 0 ? '+' : '−'}${currency(Math.abs(transaction.amount))}</strong><small>Balance ${currency(transaction.closingBalance)}</small></span>
            <i aria-hidden="true">›</i>
          </button>`;
        }).join('')}</div>`
      : `<div class="wallet-empty"><strong>No ${state.transactionFilter === 'all' ? '' : state.transactionFilter} transactions</strong><p>Activity in this category will appear here with a complete receipt.</p></div>`;
    return `<main id="main-content" class="shell-width simple-page account-page wallet-page">
      <section class="account-page-head wallet-page-head"><div><span>Fake ETB wallet</span><h1>Wallet</h1><p>Track every demo deposit, withdrawal and bet movement from one auditable history.</p></div><div class="wallet-actions"><button type="button" data-demo-withdraw>Withdraw</button><button type="button" data-demo-deposit>Deposit</button></div></section>
      <section class="wallet-overview-grid">
        <article class="wallet-balance-card"><small>Available balance</small><strong>${currency(state.user.balance)}</strong><span>Available for simulated bets</span></article>
        <div class="wallet-metric-grid">
          <article><small>Open bets</small><strong>${currency(demoOpenBetsValue())}</strong><span>${state.bets.filter((bet) => ['pending', 'open', 'live'].includes(bet.status)).length} active</span></article>
          <article><small>Pending withdrawals</small><strong>${currency(metrics.pendingWithdrawals)}</strong><span>Nothing awaiting review</span></article>
          <article><small>Net deposits</small><strong>${metrics.netDeposits >= 0 ? '' : '−'}${currency(Math.abs(metrics.netDeposits))}</strong><span>Deposits minus withdrawals</span></article>
          <article><small>Betting P/L</small><strong class="${metrics.bettingProfit >= 0 ? 'positive' : 'negative'}">${metrics.bettingProfit >= 0 ? '+' : '−'}${currency(Math.abs(metrics.bettingProfit))}</strong><span>Settled and open activity</span></article>
        </div>
      </section>
      <section class="wallet-ledger">
        <header class="wallet-ledger-head"><div><h2>Transaction history</h2><p>${ledger.length} ledger records · newest first</p></div><button type="button" data-download-statement>Download statement</button></header>
        <nav class="wallet-filters" aria-label="Transaction categories">${filters.map(([value, label]) => `<button class="${state.transactionFilter === value ? 'active' : ''}" type="button" data-wallet-filter="${value}">${label}</button>`).join('')}</nav>
        ${transactions}
        <footer><span>● Demo mode</span> Local synthetic records only. No real funds moved.</footer>
      </section>
    </main>`;
  }
  if (type === '/my-bets') {
    const tabBets = state.bets.filter((bet) => state.betTab === 'open' ? ['pending', 'open', 'under_review'].includes(bet.status) : state.betTab === 'settled' ? ['won', 'lost', 'void', 'cashed_out'].includes(bet.status) : bet.status === state.betTab);
    const historyFiltered = state.betTab === 'settled' && state.betHistoryFilter !== 'all'
      ? tabBets.filter((bet) => bet.status === state.betHistoryFilter)
      : tabBets;
    const filteredBets = sortBets(historyFiltered, state.betSort);
    const activeBets = state.bets.filter((bet) => ['pending', 'open', 'live', 'under_review'].includes(bet.status));
    const openStake = activeBets.reduce((total, bet) => total + Number(bet.stake || 0), 0);
    const potentialReturns = activeBets.reduce((total, bet) => total + Number(bet.potentialReturn || 0), 0);
    const settledReturns = state.bets.filter((bet) => ['won', 'void', 'cashed_out'].includes(bet.status)).reduce((total, bet) => total + betReturnedAmount(bet), 0);
    const emptyState = `<section class="bets-empty"><div>◎</div><h2>No ${state.betTab} bets</h2><p>${state.betTab === 'open' ? 'Accepted bets waiting to start will appear here with their original odds and receipt ID.' : state.betTab === 'live' ? 'Bets move here when their match begins.' : 'Completed, voided and corrected bets will remain here as your permanent demo history.'}</p><a href="/sports/football" data-link>Explore football</a></section>`;
    const desktopTable = filteredBets.length
      ? `<div class="bets-table" role="table" aria-label="${state.betTab} demo bets">
          <div class="bets-table-head" role="row"><span>Match</span><span>Pick / odds</span><span>Stake</span><span>${state.betTab === 'settled' ? 'Returned' : 'Potential return'}</span><span>Status</span></div>
          ${filteredBets.map((bet) => {
            const returned = betReturnedAmount(bet);
            const returnValue = state.betTab === 'settled' ? returned : bet.potentialReturn;
            const expanded = state.expandedBetId === bet.id;
            return `<article class="bets-table-row ${bet.status}" role="row">
              <div class="bets-match-cell"><span>${escapeHtml(bet.home.charAt(0))}</span><div><a href="/event/${escapeHtml(bet.eventId)}" data-link>${escapeHtml(bet.home)} <em>vs</em> ${escapeHtml(bet.away)}</a><small>${escapeHtml(formatTimestamp(bet.acceptedAt))} · ${escapeHtml(bet.id)}</small><button type="button" data-toggle-bet-details="${escapeHtml(bet.id)}" aria-expanded="${expanded}">${expanded ? 'Hide full record' : 'View full record'} <i>${expanded ? '−' : '+'}</i></button></div></div>
              <div class="bets-pick-cell"><strong>${escapeHtml(bet.selectionLabel)}</strong><small>${Number(bet.odds).toFixed(2)}x accepted</small></div>
              <strong class="bets-money-cell">${currency(bet.stake)}</strong>
              <strong class="bets-money-cell ${returned > 0 ? 'positive' : ''}">${currency(returnValue)}</strong>
              <div class="bets-status-cell"><span class="${bet.status}">${betStatusLabel(bet.status)}</span>${['pending', 'open', 'live'].includes(bet.status) ? `<details><summary>Demo controls</summary><div>${bet.status !== 'live' ? `<button type="button" data-live-bet="${bet.id}">Live</button>` : ''}<button type="button" data-settle-bet="${bet.id}" data-result="won">Win</button><button type="button" data-settle-bet="${bet.id}" data-result="lost">Loss</button><button type="button" data-settle-bet="${bet.id}" data-result="void">Void</button><button type="button" data-settle-bet="${bet.id}" data-result="cashed_out">Cash out</button></div></details>` : `<small>${bet.settledAt ? escapeHtml(formatTimestamp(bet.settledAt)) : 'Recorded'}</small>`}</div>
              ${expanded ? betAuditTemplate(bet) : ''}
            </article>`;
          }).join('')}
        </div>`
      : emptyState;
    const mobileCards = filteredBets.length
      ? `<div class="bet-ticket-list">${filteredBets.map((bet) => betTicketCardTemplate(bet)).join('')}</div>`
      : emptyState;
    const historyFilters = [['all', 'All'], ['won', 'Won'], ['lost', 'Lost'], ['void', 'Void'], ['cashed_out', 'Cashed out']];
    const sortOptions = [['newest', 'Newest'], ['oldest', 'Oldest'], ['stake', 'Highest stake'], ['return', 'Highest return']];
    return `<main id="main-content" class="shell-width simple-page my-bets-page">
      <aside class="bets-account-sidebar">
        <section class="bets-profile-card"><div class="bets-profile-head"><span class="${userAvatarGradientClass()}">${escapeHtml(state.user.name.charAt(0))}</span><div><h2>${escapeHtml(state.user.name)}</h2><p>Demo member</p></div></div><dl><div><dt>Available balance</dt><dd>${currency(state.user.balance)}</dd></div><div><dt>Total demo bets</dt><dd>${state.bets.length}</dd></div></dl><button type="button" data-demo-deposit>Deposit</button><button type="button" data-demo-withdraw>Withdraw</button></section>
        <section class="bets-safety-card"><span>DEMO ACCOUNT</span><h3>Play with clarity.</h3><p>No real money moves here. Every bet, settlement and wallet entry uses synthetic ETB.</p><a href="/responsible-play" data-link>Responsible play →</a></section>
      </aside>
      <section class="bets-portfolio-main">
        <header class="bets-page-title"><span>Fake-money activity</span><h1>My Bets</h1><p>Accepted odds and settlement records stay attached to every bet.</p></header>
        <header class="bets-mobile-summary">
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
        <section class="bets-summary" aria-label="Betting summary"><article><small>Open stake</small><strong>${currency(openStake)}</strong></article><article><small>Potential return</small><strong>${currency(potentialReturns)}</strong></article><article><small>Available balance</small><strong>${currency(state.user.balance)}</strong></article><article><small>Returned</small><strong>${currency(settledReturns)}</strong></article></section>
        <nav class="bets-tabs" aria-label="Bet status">${[['open', 'Open bets'], ['live', 'Live'], ['settled', 'History']].map(([tab, label]) => `<button class="${state.betTab === tab ? 'active' : ''}" type="button" data-bet-tab="${tab}">${label}<span>${state.bets.filter((bet) => tab === 'open' ? ['pending', 'open', 'under_review'].includes(bet.status) : tab === 'settled' ? ['won', 'lost', 'void', 'cashed_out'].includes(bet.status) : bet.status === tab).length}</span></button>`).join('')}</nav>
        <div class="bets-desktop-view">${desktopTable}</div>
        <div class="bets-mobile-view">${mobileCards}</div>
      </section>
    </main>`;
  }
  return `<main id="main-content" class="shell-width simple-page account-page"><section class="account-page-head"><span>Demo account</span><h1>Profile</h1><p>Your local simulation identity and sign-in method.</p></section><section class="profile-card"><span class="${userAvatarGradientClass()}">${escapeHtml(state.user.name.charAt(0))}</span><div><h2>${escapeHtml(state.user.name)}</h2><p>Signed in with ${escapeHtml(state.user.provider)}${state.user.identity ? ` · ${escapeHtml(state.user.identity)}` : ''}</p><small>Fake-money account · No KYC connected</small></div></section></main>`;
}

function selectionLabelFor(selection) {
  return selection.outcome === 'home' ? selection.home : selection.outcome === 'away' ? selection.away : 'Draw';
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

function groupChatTemplate(group, messages) {
  const canChat = group.joined;
  const latest = messages.at(-1);
  const readAt = state.chatReadAt[group.id];
  const unread = messages.filter((message) => message.user !== (state.user?.name || 'You') && (!readAt || new Date(message.createdAt) > new Date(readAt))).length;
  return `<section class="group-chat" aria-labelledby="group-chat-title">
    <header class="section-head compact group-chat-head"><div><span>Group conversation</span><h2 id="group-chat-title">Chat ${unread ? `<b class="chat-unread-badge">${unread} new</b>` : ''}</h2></div><div class="group-chat-head-actions"><small><i></i>${group.memberCount} members</small>${unread ? `<button type="button" data-mark-chat-read="${escapeHtml(group.id)}">Mark read</button>` : ''}${latest ? `<button type="button" data-chat-latest="${escapeHtml(group.id)}">Latest ↓</button>` : ''}</div></header>
    <div class="group-chat-messages" aria-live="polite">
      ${messages.length ? messages.map((message) => {
        const reactions = message.reactions || { fire: 0, agree: 0 };
        const author = `<a class="chat-author" href="/social/member/${encodeURIComponent(group.id)}/${encodeURIComponent(message.user)}" data-link>${escapeHtml(message.user)}</a>`;
        const content = message.kind === 'pick'
          ? `<div class="group-chat-pick-card"><small>Shared pick · ${escapeHtml(message.confidence || 'Medium confidence')}</small><strong>${escapeHtml(message.pick?.selection ? selectionLabelFor(message.pick.selection) : message.message)}</strong><span>${escapeHtml(message.pick?.selection?.home || '')} vs ${escapeHtml(message.pick?.selection?.away || '')} · ${Number(message.pick?.selection?.odds || 0).toFixed(2)}x</span>${message.message ? `<p>${escapeHtml(message.message)}</p>` : ''}<button type="button" data-load-chat-pick="${escapeHtml(message.id)}">Review pick</button></div>`
          : `<p>${escapeHtml(message.message)}</p>`;
        return `<article class="group-chat-message ${message.user === (state.user?.name || 'You') ? 'mine' : ''}" data-chat-message-id="${escapeHtml(message.id)}"><span class="avatar-sm ${groupPersonAvatarGradientClass(group, message.user)}">${escapeHtml(message.user.charAt(0))}</span><div><header><strong>${author}</strong><small>${escapeHtml(formatTimestamp(message.createdAt))}</small></header>${content}<footer class="chat-reactions"><button type="button" data-react-chat="${escapeHtml(message.id)}" data-reaction="fire">🔥 ${reactions.fire || 0}</button><button type="button" data-react-chat="${escapeHtml(message.id)}" data-reaction="agree">Agree ${reactions.agree || 0}</button></footer></div></article>`;
      }).join('') : '<p class="group-chat-empty">No messages yet. Start the conversation around the next match.</p>'}
    </div>
    <div class="group-chat-typing ${state.chatTypingGroupId === group.id ? 'visible' : ''}" data-chat-typing>Someone is typing…</div>
    ${canChat
      ? `<form class="group-chat-form" data-group-chat-form data-group-id="${escapeHtml(group.id)}"><input type="text" name="message" data-group-chat-input maxlength="240" placeholder="Write a message to the group" aria-label="Write a message to the group" required /><select name="confidence" aria-label="Pick confidence"><option>Medium confidence</option><option>High confidence</option><option>Low confidence</option></select><button type="button" class="chat-share-pick" data-share-pick-chat="${escapeHtml(group.id)}" ${state.selected.length ? '' : 'disabled'}>Share pick</button><button type="submit">Send</button></form>`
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
        <strong class="positive">${currency(returnValue)}</strong>
      </div>`;
    }).join('')}
  </div>`;
}

function groupPulseTemplate(group) {
  const pulse = groupPulseFor(group);
  const labels = { home: pulse.event.home, draw: 'Draw', away: pulse.event.away };
  return `<section class="group-pulse panel-inset"><header class="section-head compact"><div><span>Group pulse</span><h2>${escapeHtml(pulse.event.home)} vs ${escapeHtml(pulse.event.away)}</h2><small>${escapeHtml(pulse.event.league)} · ${escapeHtml(pulse.event.startsAt)}</small></div><button type="button" class="social-secondary-button" data-open-live-room="${escapeHtml(group.id)}">Open live room</button></header><div class="group-pulse-bars">${Object.entries(pulse.counts).map(([outcome, count]) => { const percent = Math.round((count / pulse.totalVotes) * 100); return `<div class="group-pulse-row"><div><strong>${escapeHtml(labels[outcome])}</strong><span>${count} members · ${percent}%</span></div><div class="group-pulse-track"><i style="width:${percent}%"></i></div></div>`; }).join('')}</div><p class="group-pulse-note">Most members currently lean toward <strong>${escapeHtml(labels[pulse.leader])}</strong>. Pulse is synthetic demo data and updates as picks are shared.</p></section>`;
}

function memberProfileTemplate(groupId, memberId) {
  const group = groupById(groupId);
  const member = group?.members?.find((item) => item.id === memberId || item.name === memberId);
  if (!group || !member) return notFoundTemplate();
  const profile = memberProfileFor(group, member);
  const picks = profile.picks.length ? profile.picks : [{ id: 'synthetic-1', selection: { home: 'Manchester City', away: 'Arsenal', outcome: 'away', odds: '4.10' }, note: 'Form and matchup edge.', createdAt: '2026-09-26T18:00:00.000Z' }, { id: 'synthetic-2', selection: { home: 'St. George', away: 'Ethiopia Bunna', outcome: 'home', odds: '2.10' }, note: 'Home control and better recent form.', createdAt: '2026-09-24T16:30:00.000Z' }];
  return `<main id="main-content" class="shell-width simple-page member-profile-page"><a class="demo-back-link" href="/social/group/${encodeURIComponent(group.id)}" data-link>← Back to ${escapeHtml(group.name)}</a><section class="member-profile-hero"><div class="avatar-xl ${avatarGradientClass(member.id || member.name)}">${escapeHtml(member.name.charAt(0))}</div><div><span>GROUP MEMBER · VERIFIED DEMO RECORD</span><h1>${escapeHtml(member.name)}</h1><p>${escapeHtml(member.handle)} · ${escapeHtml(profile.specialty)}</p></div><button type="button" class="member-follow-button ${state.followedMembers.includes(memberKey(group.id, member.id)) ? 'following' : ''}" data-follow-member="${escapeHtml(group.id)}" data-member-id="${escapeHtml(member.id)}">${state.followedMembers.includes(memberKey(group.id, member.id)) ? '✓ Following' : '+ Follow'}</button></section><section class="member-profile-stats"><div><strong>${profile.winRate}%</strong><span>Win rate</span></div><div><strong>${profile.roi}</strong><span>Demo ROI</span></div><div><strong>${escapeHtml(profile.streak)}</strong><span>Current streak</span></div><div><strong>${profile.total}</strong><span>Recorded picks</span></div></section><section class="member-profile-grid"><div class="panel-card"><div class="section-head compact"><div><span>Recent record</span><h2>Past picks</h2></div></div><div class="member-pick-list">${picks.slice(0, 6).map((pick) => `<article><span class="avatar-sm ${avatarGradientClass(pick.id)}">${escapeHtml((pick.selection?.outcome || 'p').charAt(0).toUpperCase())}</span><div><strong>${escapeHtml(selectionLabelFor(pick.selection))}</strong><small>${escapeHtml(pick.selection.home)} vs ${escapeHtml(pick.selection.away)} · ${escapeHtml(formatTimestamp(pick.createdAt))}</small></div><b>${Number(pick.selection.odds).toFixed(2)}x</b></article>`).join('')}</div></div><aside class="panel-card member-profile-note"><span>About this record</span><h2>Transparent by design.</h2><p>Every result shown here is synthetic demo data. Picks, timing, odds and group context stay attached so members can evaluate a track record instead of a headline.</p></aside></section></main>`;
}

function liveRoomTemplate(groupId) {
  const group = groupById(groupId);
  if (!group) return notFoundTemplate();
  const pulse = groupPulseFor(group);
  const event = pulse.event.status === 'live' ? pulse.event : eventById('al-ahly-esperance');
  return `<main id="main-content" class="shell-width simple-page live-room-page"><a class="demo-back-link" href="/social/group/${encodeURIComponent(group.id)}" data-link>← Back to ${escapeHtml(group.name)}</a><section class="live-room-hero"><div><span>LIVE ROOM · SYNTHETIC MATCH DATA</span><h1>${escapeHtml(event.home)} <em>vs</em> ${escapeHtml(event.away)}</h1><p><i></i>${escapeHtml(event.startsAt)} · ${escapeHtml(event.league)}</p></div><strong class="live-room-score">${escapeHtml(event.score || '0–0')}</strong></section><section class="live-room-grid"><div class="panel-card"><div class="section-head compact"><div><span>Group sentiment</span><h2>How ${escapeHtml(group.name)} is leaning</h2></div><small>${pulse.totalVotes} signals</small></div>${groupPulseTemplate(group)}<div class="live-reactions"><span>React to the room</span><button type="button" data-live-room-reaction="${escapeHtml(group.id)}">🔥 ${state.liveRoomReactions?.[group.id] || 0}</button><button type="button" data-live-room-reaction="${escapeHtml(group.id)}">👏</button><button type="button" data-live-room-reaction="${escapeHtml(group.id)}">⚡</button></div></div><div class="panel-card live-room-chat-panel">${groupChatTemplate(group, groupChatFor(group.id))}</div></section></main>`;
}

function socialTemplate() {
  const mine = state.groups.filter((group) => group.joined);
  const discover = state.groups.filter((group) => !group.joined && group.visibility === 'public');
  const list = state.socialTab === 'discover' ? discover : mine;
  const period = state.groupProfitPeriod;
  const ranked = [...list].sort((a, b) => Number(b.profit?.[period] ?? 0) - Number(a.profit?.[period] ?? 0));
  const totalPicks = state.groupPosts.length;
  const strongestGroup = [...state.groups].sort((a, b) => Number(b.winRate || 0) - Number(a.winRate || 0))[0];
  const emptyState = state.socialTab === 'discover'
    ? '<p class="social-empty">No more public groups to discover right now.</p>'
    : '<p class="social-empty">You have not joined a group yet. Create one, or discover a public group to join.</p>';
  return `<main id="main-content" class="shell-width simple-page social-page">
    <section class="social-hero social-hero-card">
      <div class="social-hero-copy">
        <span>Rovva community</span>
        <h1>Follow the people behind the picks.</h1>
        <p>Build a trusted football group, share a pick with a code, and keep a transparent record of every demo call.</p>
      </div>
      <div class="social-hero-actions">
        <button type="button" class="social-primary-button" data-toggle-group-composer>Create a group</button>
        <form class="group-code-form" data-group-code-form>
          <input type="text" name="code" placeholder="Enter group or pick code" maxlength="20" />
          <button type="submit">Open</button>
        </form>
      </div>
      <div class="social-hero-metrics" aria-label="Community overview">
        <div><strong>${mine.length}</strong><span>Your groups</span></div>
        <div><strong>${totalPicks}</strong><span>Shared picks</span></div>
        <div><strong>${strongestGroup ? `${strongestGroup.winRate}%` : '—'}</strong><span>Top win rate</span></div>
      </div>
    </section>
    ${state.groupCodeError ? `<p class="group-code-error">${escapeHtml(state.groupCodeError)}</p>` : ''}
    ${state.groupComposerOpen ? groupComposerTemplate() : ''}

    <nav class="social-tabs" aria-label="Social tabs">
      <button type="button" class="${state.socialTab === 'mine' ? 'active' : ''}" data-social-tab="mine">My groups<span>${mine.length}</span></button>
      <button type="button" class="${state.socialTab === 'discover' ? 'active' : ''}" data-social-tab="discover">Discover<span>${discover.length}</span></button>
    </nav>

    <section class="social-section social-directory">
      <div class="section-head compact">
        <div><span>Ranked by demo profit</span><h2>${state.socialTab === 'discover' ? 'Find a group to follow' : 'Your group standings'}</h2></div>
        <nav class="period-toggle">${['24h', '7d', '30d', 'all'].map((p) => `<button type="button" class="${period === p ? 'active' : ''}" data-group-period="${p}">${p.toUpperCase()}</button>`).join('')}</nav>
      </div>
      <div class="group-leaderboard-list">
        ${ranked.length ? ranked.map((group, index) => groupLeaderboardRowTemplate(group, index + 1)).join('') : emptyState}
      </div>
    </section>
  </main>`;
}

function groupDetailTemplate(groupId) {
  const group = groupById(groupId);
  if (!group) return notFoundTemplate();
  const posts = groupPostsFor(group.id);
  const messages = groupChatFor(group.id);
  const members = group.members || [];
  const period = state.groupProfitPeriod;
  const profit = Number(group.profit?.[period] ?? 0);
  const periodLabel = { '24h': 'past 24h', '7d': 'past 7 days', '30d': 'past 30 days' }[period];
  return `<main id="main-content" class="shell-width simple-page social-page group-detail-page">
    <a class="demo-back-link" href="/social" data-link>← Back to Social</a>
    <section class="group-detail-hero ${escapeHtml(group.tone)}">
      <div class="group-badge large">${escapeHtml(group.name.charAt(0))}</div>
      <div class="group-detail-head">
        <div class="group-detail-title"><h1>${escapeHtml(group.name)}</h1><span class="group-visibility-badge ${group.visibility}">${group.visibility === 'public' ? 'Public' : 'Private'}</span></div>
        <p>${escapeHtml(group.description)}</p>
        <small>${group.memberCount} members</small>
      </div>
      <div class="group-detail-actions">
        ${group.joined
          ? `<button type="button" data-toggle-group-share="${escapeHtml(group.id)}">Share group</button>${group.owner ? `<button type="button" data-toggle-group-visibility="${escapeHtml(group.id)}">${group.visibility === 'public' ? 'Make private' : 'Make public'}</button>` : `<button type="button" data-leave-group="${escapeHtml(group.id)}">Leave group</button>`}`
          : group.visibility === 'public'
            ? `<button type="button" data-join-group="${escapeHtml(group.id)}">Join group</button>`
            : '<span class="group-private-note">Private group — ask a member for the invite code.</span>'}
      </div>
    </section>
    ${state.groupShareOpen === group.id ? groupShareTemplate(group) : ''}
    <section class="group-detail-stats">
      <div><strong>${group.winRate}%</strong><span>Win rate</span></div>
      <div><strong>${escapeHtml(group.streak)}</strong><span>Streak</span></div>
      <div><strong>${posts.length}</strong><span>Active picks</span></div>
      <div><strong>${escapeHtml(group.code)}</strong><span>Invite code</span></div>
    </section>
    <section class="social-section two-column group-detail-layout">
      <div class="panel-card">
        <div class="section-head compact">
          <div><span>Group profit</span><h2 class="group-profit-value ${profit >= 0 ? 'positive' : 'negative'}">${profit >= 0 ? '+' : '−'}${currency(Math.abs(profit))}</h2><p class="group-profit-caption">${periodLabel}</p></div>
          <nav class="period-toggle">${['24h', '7d', '30d'].map((p) => `<button type="button" class="${period === p ? 'active' : ''}" data-group-period="${p}">${p.toUpperCase()}</button>`).join('')}</nav>
        </div>
        ${topMembersTemplate(group)}
        ${groupPulseTemplate(group)}
        ${groupChatTemplate(group, messages)}
      </div>
      <aside class="panel-card side-panel">
        <nav class="group-panel-tabs">
          <button type="button" class="active">Members</button>
          ${members.length > 1 ? `<button type="button" class="follow-all-link" data-follow-all-members="${escapeHtml(group.id)}">Follow all</button>` : ''}
        </nav>
        <p class="group-member-count">${members.length} members</p><ul class="group-member-list">${members.map((member) => memberRowTemplate(group, member)).join('')}</ul>
      </aside>
    </section>
  </main>`;
}

function infoTemplate(type) {
  const content = {
    '/how-it-works': ['How the simulation works', 'Choose a synthetic event, add fixed decimal odds to a demo ticket, enter a fake stake and create a local receipt. No money moves.'],
    '/responsible-play': ['Responsible play', 'Rovva is being designed with limits, clear receipts, self-exclusion hooks and auditable controls as first-class requirements.'],
    '/help': ['Help center', 'This prototype demonstrates navigation, market discovery and fake-money ticket creation.'],
    '/terms': ['Terms', 'Prototype terms will be replaced after qualified legal and regulatory review.'],
    '/privacy': ['Privacy', 'This prototype stores language, ticket selections and demo receipts locally in your browser.'],
  }[type] || ['Rovva', 'A fixed-odds sportsbook simulation.'];
  return `<main id="main-content" class="shell-width simple-page info-page"><section><span>Rovva</span><h1>${content[0]}</h1><p>${content[1]}</p><a href="/" data-link>${t('Back to home')}</a></section></main>`;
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
    ${bettingStateLabTemplate()}
  </main>`;
}

function routeTemplate() {
  const path = currentPath();
  if (path === '/demo/states') return demoStatePageTemplate();
  if (path === '/search') return searchTemplate();
  if (path.startsWith('/event/')) return eventTemplate(decodeURIComponent(path.split('/').pop()));
  if (path === '/login' || path === '/signup') return authTemplate(path.slice(1));
  if (['/wallet', '/my-bets', '/profile'].includes(path)) return protectedAccountTemplate(path);
  if (path.startsWith('/social/group/')) {
    const parts = path.split('/').filter(Boolean);
    if (parts[2] === 'live') return liveRoomTemplate(decodeURIComponent(parts[1]));
    if (parts[3] === 'live') return liveRoomTemplate(decodeURIComponent(parts[2]));
    return groupDetailTemplate(decodeURIComponent(parts[2]));
  }
  if (path.startsWith('/social/member/')) {
    const parts = path.split('/').filter(Boolean);
    return memberProfileTemplate(decodeURIComponent(parts[2]), decodeURIComponent(parts[3] || ''));
  }
  if (path === '/social') return socialTemplate();
  if (['/how-it-works', '/responsible-play', '/help', '/terms', '/privacy'].includes(path)) return infoTemplate(path);
  if (['/sports', '/sports/live', '/sports/football', '/football', '/live'].includes(path)) return sportsTemplate();
  if (['/', '/ethiopia', '/popular'].includes(path)) return homeTemplate();
  return notFoundTemplate();
}

function footerTemplate() {
  return `<footer class="site-footer"><div class="shell-width">
    <div class="footer-grid"><div class="footer-brand"><a class="brand" href="/" data-link><span>Rovva</span></a><p>Football, made clearer.</p><span>Web prototype · v0.1</span></div>
      <div><h2>${t('Markets')}</h2><a href="/football" data-link>${t('Football')}</a><a href="/live" data-link>${t('Live')}</a><a href="/ethiopia" data-link>${t('Ethiopia')}</a><a href="/popular" data-link>${t('Popular')}</a></div>
      <div><h2>${t('Support')}</h2><a href="/help" data-link>${t('Help center')}</a><a href="/responsible-play" data-link>${t('Responsible play')}</a><a href="/how-it-works" data-link>${t('How it works')}</a></div>
      <div><h2>${t('Company')}</h2><a href="/terms" data-link>${t('Terms')}</a><a href="/privacy" data-link>${t('Privacy')}</a><span>Roadmap</span></div></div>
    <div class="footer-legal"><span>Rovva © 2026</span><p>${t('Simulation only. No real-money wagering is available.')} Prices, scores and markets shown here are synthetic product-testing data.</p><details class="legal-disclosure"><summary>Simulation disclosure</summary><span>Demo balances, odds, results, group records and identity data are stored locally in this browser. No deposits, withdrawals, KYC, settlement or real-money wagering are connected.</span></details></div>
  </div></footer>`;
}

function mobileNavTemplate() {
  const portfolioPath = state.user ? '/my-bets' : '/login';
  const portfolioAttrs = state.user ? 'data-link' : 'data-auth-open="login"';
  const portfolioValue = state.user ? `ETB ${Math.round(state.user.balance).toLocaleString('en-US')}` : 'ETB 0';
  return `${state.mobileSearchOpen ? `<div class="mobile-search-panel"><form class="mobile-search-form" data-search-form role="search"><span aria-hidden="true">⌕</span><input name="q" data-search-input aria-label="Search matches, teams, leagues" placeholder="Search matches, teams, leagues" autocomplete="off" autofocus><button type="button" data-mobile-search-close aria-label="Close search">×</button><div class="search-dropdown"></div></form></div>` : ''}<nav class="mobile-nav" aria-label="Mobile navigation">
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

function setupFeaturedChart() {
  const panel = document.querySelector('[data-featured-chart]');
  const svg = panel?.querySelector('.featured-chart-svg');
  if (!panel || !svg) return;
  let history;
  try { history = JSON.parse(panel.dataset.history || '[]'); } catch { return; }
  if (!history.length) return;
  const keys = ['home', 'draw', 'away'];
  const colors = outcomeColors;
  const low = Number(panel.dataset.low);
  const high = Number(panel.dataset.high);
  const clip = panel.querySelector('[data-featured-clip]');
  const crosshair = panel.querySelector('[data-featured-crosshair]');
  const tooltip = panel.querySelector('[data-featured-tooltip]');
  const markers = Object.fromEntries(keys.map((key) => [key, panel.querySelector(`[data-featured-marker="${key}"]`)]));
  const y = (value) => 8 + (high - value) / Math.max(1, high - low) * 150;
  const setPoint = (index, pointX) => {
    const point = history[index];
    clip?.setAttribute('width', pointX.toFixed(1));
    crosshair?.setAttribute('x1', pointX.toFixed(1));
    crosshair?.setAttribute('x2', pointX.toFixed(1));
    crosshair?.classList.add('visible');
    const rows = keys.map((key) => {
      const value = Number(point[key]);
      const series = panel.querySelector(`[data-featured-series="${key}"]`);
      const label = series?.querySelector('b')?.textContent || key;
      const display = series?.querySelector('[data-featured-value]');
      if (display) display.textContent = `${Math.round(value)}%`;
      markers[key]?.setAttribute('cx', pointX.toFixed(1));
      markers[key]?.setAttribute('cy', y(value).toFixed(1));
      markers[key]?.classList.add('scrubbing');
      return `<span><i style="--series-color:${colors[key]}"></i><b>${escapeHtml(label)}</b><strong>${Math.round(value)}%</strong></span>`;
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
      if (display) display.textContent = `${Math.round(Number(latest[key]))}%`;
      markers[key]?.setAttribute('cx', '392');
      markers[key]?.setAttribute('cy', y(Number(latest[key])).toFixed(1));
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

function setupFeaturedAutoplay() {
  window.clearTimeout(featuredTimer);
  const featured = document.querySelector('.featured-wrap');
  if (!featured) return;
  const schedule = () => {
    window.clearTimeout(featuredTimer);
    featuredTimer = window.setTimeout(() => {
      if (document.hidden) { schedule(); return; }
      state.featuredDirection = 'next';
      state.featuredIndex = (state.featuredIndex + 1) % featuredEventIds.length;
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

function render(preserveScroll = true) {
  const y = preserveScroll ? window.scrollY : 0;
  destroyEventChart();
  destroyEventChart = () => {};
  document.documentElement.lang = state.locale === 'am' ? 'am' : 'en';
  document.title = `Rovva — ${currentPath() === '/' ? 'Football, made clearer' : currentPath().slice(1).replaceAll('-', ' ')}`;
  let page = '';
  try {
    page = routeTemplate();
  } catch (error) {
    console.error('Rovva render error', error);
    state.dataStatus = 'error';
    state.dataError = 'Refresh the demo data and try again.';
    page = errorStateTemplate('This view is temporarily unavailable.', state.dataError);
  }
  app.setAttribute('aria-busy', state.dataStatus === 'loading' ? 'true' : 'false');
  app.innerHTML = `${!state.online ? '<div class="offline-banner" role="status" aria-live="polite">Offline · showing saved synthetic data</div>' : ''}${dataStateTemplate()}<a class="skip-link" href="#main-content">Skip to content</a>${headerTemplate()}${page}${footerTemplate()}${mobileNavTemplate()}${mobileBetSlipTemplate()}${state.toast ? `<div class="toast" role="status">${escapeHtml(state.toast)}</div>` : ''}${authModalTemplate()}${betFlowModalTemplate()}${bettingExceptionModalTemplate()}${paymentModalTemplate()}${transactionReceiptTemplate()}${sportsFilterPanelTemplate()}`;
  document.body.classList.toggle('mobile-slip-ready', Boolean(state.selected.length));
  document.body.classList.toggle('modal-open', state.authModalOpen || state.paymentModalOpen || state.betReviewOpen || state.mobileSlipOpen || state.sportsFilterPanelOpen || Boolean(state.receipt) || Boolean(state.transactionDetailId) || Boolean(state.betException));
  setupRail();
  setupShelves();
  setupFeaturedAnimation();
  setupFeaturedChart();
  setupFeaturedAutoplay();
  const chartElement = document.querySelector('[data-probability-chart]');
  if (chartElement) {
    try { destroyEventChart = mountProbabilityChart(chartElement, JSON.parse(chartElement.dataset.history || '[]')); }
    catch { chartElement.replaceChildren(); chartElement.classList.add('failed'); }
  }
  document.querySelector('[data-header]')?.classList.toggle('scrolled', y > 4);
  if (state.authModalOpen) requestAnimationFrame(() => (document.querySelector('[autofocus]') || document.querySelector('[data-auth-close]'))?.focus());
  if (state.paymentModalOpen) requestAnimationFrame(() => document.querySelector('[data-payment-close]')?.focus());
  if (state.betException) requestAnimationFrame(() => document.querySelector('[data-exception-close]')?.focus());
  if (state.transactionDetailId) requestAnimationFrame(() => document.querySelector('[data-transaction-close]')?.focus());
  if (state.betReviewOpen || state.receipt) requestAnimationFrame(() => document.querySelector('.bet-flow-modal button')?.focus());
  if (preserveScroll) requestAnimationFrame(() => window.scrollTo(0, y));
}

app.addEventListener('click', (event) => {
  if (event.target.closest('[data-retry-data]')) {
    state.dataStatus = 'loading';
    state.dataError = '';
    render();
    Promise.resolve().then(() => rovvaDataProvider.getEvents()).then(() => {
      state.dataStatus = 'ready';
      render();
    }).catch(() => {
      state.dataStatus = 'error';
      state.dataError = 'The configured demo provider is unavailable.';
      render();
    });
    return;
  }
  if (event.target.closest('[data-mobile-search]')) {
    state.mobileSearchOpen = true;
    render();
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
        if (selection && state.user && state.stake > 0) state.betReviewOpen = true;
      } else if (exceptionId === 'insufficient-balance') {
        state.paymentModalOpen = true;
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
  const demoProvider = event.target.closest('[data-demo-provider]');
  if (demoProvider) {
    signInDemo(demoProvider.dataset.demoProvider);
    return;
  }
  if (event.target.closest('[data-demo-logout]')) {
    state.user = null;
    state.accountMenuOpen = false;
    persistSession();
    showToast('You have logged out of the demo account.');
    return;
  }
  if (event.target.closest('[data-account-toggle]')) {
    state.accountMenuOpen = !state.accountMenuOpen;
    state.menuOpen = false;
    if (state.accountMenuOpen) state.settingsPanel = 'main';
    render();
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
    state.accountMenuOpen = false;
    render();
    return;
  }
  if (event.target.closest('[data-demo-withdraw]')) {
    showToast('Demo withdrawals are shown in history, but initiating a new withdrawal is not active yet.');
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
  if (event.target.closest('[data-demo-notifications]')) {
    showToast('You have no new demo notifications.');
    return;
  }
  if (event.target.closest('[data-review-bet]')) {
    if (!state.selected.length) { showToast('Choose an outcome before reviewing your demo bet.'); return; }
    if (state.user && Number(state.user.balance) <= 0) {
      state.paymentModalOpen = true;
      state.accountMenuOpen = false;
      render();
      return;
    }
    if (state.stake < 10) { state.betException = 'minimum-stake'; render(); return; }
    if (state.stake > 500) { state.betException = 'maximum-stake'; render(); return; }
    if (state.stake > state.user.balance) { state.betException = 'insufficient-balance'; render(); return; }
    state.mobileSlipOpen = false;
    state.betReviewOpen = true;
    render();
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
    const selection = state.selected.at(-1);
    if (!selection || !state.user || state.stake <= 0 || state.stake > state.user.balance) {
      state.betReviewOpen = false;
      showToast('The demo bet could not be confirmed. Check the selection, stake and balance.');
      return;
    }
    const acceptedAt = new Date().toISOString();
    const selectionLabel = selection.outcome === 'home' ? selection.home : selection.outcome === 'away' ? selection.away : t('Draw');
    const bet = {
      id: `RV-${Date.now().toString(36).toUpperCase()}`,
      eventId: selection.eventId,
      home: selection.home,
      away: selection.away,
      outcome: selection.outcome,
      selectionLabel,
      odds: Number(selection.odds),
      stake: Math.round(state.stake * 100) / 100,
      potentialReturn: Math.round(state.stake * Number(selection.odds) * 100) / 100,
      status: 'open',
      acceptedAt,
    };
    state.user.balance = Math.round((state.user.balance - bet.stake) * 100) / 100;
    bet.balanceAfter = state.user.balance;
    state.bets = [bet, ...state.bets];
    state.transactions = [{
      id: `TX-${Date.now().toString(36).toUpperCase()}`, betId: bet.id, type: 'bet_stake', label: `${bet.selectionLabel} stake`, amount: -bet.stake,
      fee: 0, status: 'completed', method: 'Rovva wallet', providerReference: bet.id, createdAt: acceptedAt, processedAt: acceptedAt,
      description: 'Stake reserved for an accepted demo bet.',
    }, ...state.transactions];
    state.selected = [];
    state.focusedMarket = null;
    state.stake = 0;
    state.betReviewOpen = false;
    state.receipt = { ...bet, receiptMode: 'confirmed' };
    persistTicket();
    persistAccountActivity();
    render();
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
  const viewBetDetails = event.target.closest('[data-view-bet-details]');
  if (viewBetDetails) {
    const bet = state.bets.find((item) => item.id === viewBetDetails.dataset.viewBetDetails);
    if (!bet) return;
    state.receipt = { ...bet, receiptMode: 'details' };
    render();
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
    state.betTab = 'live';
    persistAccountActivity();
    showToast('Demo bet moved to Live.');
    return;
  }
  const settlement = event.target.closest('[data-settle-bet]');
  if (settlement) {
    const bet = state.bets.find((item) => item.id === settlement.dataset.settleBet);
    const result = settlement.dataset.result;
    if (!bet || !['pending', 'open', 'live'].includes(bet.status) || !['won', 'lost', 'void', 'cashed_out'].includes(result)) return;
    bet.status = result;
    bet.settledAt = new Date().toISOString();
    bet.settlementReason = result === 'won' ? 'Official demo result recorded' : result === 'lost' ? 'Official demo result recorded' : result === 'void' ? 'Event voided in demo controls' : 'Cash-out accepted in demo controls';
    const credit = result === 'won' ? bet.potentialReturn : result === 'void' ? bet.stake : result === 'cashed_out' ? Math.round(bet.stake * .9 * 100) / 100 : 0;
    if (result === 'cashed_out') bet.returnedAmount = credit;
    if (credit > 0) {
      state.user.balance = Math.round((state.user.balance + credit) * 100) / 100;
      state.transactions = [{
        id: `TX-${Date.now().toString(36).toUpperCase()}`, betId: bet.id, type: result === 'won' ? 'winnings' : 'refund',
        label: result === 'won' ? `${bet.selectionLabel} winnings` : result === 'cashed_out' ? `${bet.selectionLabel} cash-out return` : `${bet.selectionLabel} void return`, amount: credit,
        fee: 0, status: 'completed', method: 'Rovva wallet', providerReference: bet.id, createdAt: bet.settledAt, processedAt: bet.settledAt,
        description: result === 'won' ? 'Winnings credited after demo settlement.' : result === 'cashed_out' ? 'Demo cash-out value returned before final settlement.' : 'Stake returned after a void settlement.',
      }, ...state.transactions];
    }
    state.betTab = 'settled';
    persistAccountActivity();
    showToast(`Demo bet settled as ${result === 'cashed_out' ? 'cashed out' : result}.`);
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
      return [transaction.id, formatFullTimestamp(transaction.createdAt), presentation.group, transaction.status || 'completed', transaction.method || 'Rovva wallet', Number(transaction.amount || 0).toFixed(2), Number(transaction.fee || 0).toFixed(2), transaction.openingBalance.toFixed(2), transaction.closingBalance.toFixed(2), transaction.providerReference || ''].join('\t');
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
      `Status: ${transaction.status || 'completed'}`,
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
      state.featuredIndex = (state.featuredIndex - 1 + featuredEventIds.length) % featuredEventIds.length;
    } else {
      state.featuredDirection = 'next';
      state.featuredIndex = (state.featuredIndex + 1) % featuredEventIds.length;
    }
    state.focusedMarket = null;
    render();
    return;
  }

  const select = event.target.closest('[data-select-event]');
  if (select) {
    const match = eventById(select.dataset.selectEvent);
    if (!match) return;
    const outcome = select.dataset.outcome;
    const isMobile = window.matchMedia('(max-width: 700px)').matches;
    const isMobileSlipOutcome = Boolean(select.closest('.mobile-slip-sheet'));
    const usesStackedBetSlip = window.matchMedia('(max-width: 1151px)').matches;
    const compactMarketNavigation = usesStackedBetSlip && !currentPath().startsWith('/event/');
    // In the open mobile slip, selecting the active outcome must not remove the
    // ticket. The generic market-card behavior toggles an active selection off,
    // which made the sheet disappear and immediately return as the compact bar.
    if (isMobileSlipOutcome) {
      const current = state.selected.at(-1);
      if (current?.eventId === match.id && current.outcome === outcome) return;
      state.selected = [createSelection(match.id, outcome)];
      state.focusedMarket = { eventId: match.id, outcome };
      state.mobileSlipOpen = true;
      persistTicket();
      render();
      return;
    }
    if (compactMarketNavigation) {
      state.stake = 0;
      state.selected = [createSelection(match.id, outcome)];
      state.focusedMarket = { eventId: match.id, outcome };
      state.mobileSlipOpen = isMobile;
      persistTicket();
      navigate(`/event/${match.id}`, { keepMobileSlip: isMobile });
      return;
    }
    if (['/', '/ethiopia', '/popular'].includes(currentPath())) {
      state.stake = 0;
      state.selected = [createSelection(match.id, outcome)];
      state.focusedMarket = { eventId: match.id, outcome };
      persistTicket();
      navigate(`/event/${match.id}`);
      return;
    }
    const existing = state.selected.findIndex((selection) => selection.eventId === match.id);
    const sameSelection = existing >= 0 && state.selected[existing].outcome === outcome;
    const currentlyFocused = state.focusedMarket?.eventId === match.id && state.focusedMarket?.outcome === outcome;
    if (sameSelection && currentlyFocused) {
      state.selected.splice(existing, 1);
      state.focusedMarket = null;
    } else if (sameSelection) {
      state.focusedMarket = { eventId: match.id, outcome };
    } else {
      if (!state.selected.length) state.stake = 0;
      const selection = createSelection(match.id, outcome);
      state.selected = [selection];
      state.focusedMarket = { eventId: match.id, outcome };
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
    state.expandedSports = state.expandedSports.includes(group) ? state.expandedSports.filter((id) => id !== group) : [...state.expandedSports, group];
    render();
    return;
  }

  const addStake = event.target.closest('[data-add-stake]');
  if (addStake) { state.stake += Number(addStake.dataset.addStake) || 0; persistTicket(); render(); return; }

  if (event.target.closest('[data-mobile-slip-open]')) { state.mobileSlipOpen = true; render(); return; }
  if (event.target.closest('[data-mobile-slip-close]') || event.target.matches('[data-mobile-slip-overlay]')) { state.mobileSlipOpen = false; render(); return; }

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
  const shareEvent = event.target.closest('[data-share-event]');
  if (shareEvent) {
    const shareData = { title: shareEvent.dataset.shareTitle || 'Rovva event', url: window.location.href };
    if (navigator.share) navigator.share(shareData).catch(() => {});
    else copyText(window.location.href, 'Event link copied.', 'Could not share this event.');
    return;
  }
  if (event.target.closest('[data-coming-soon]')) { showToast('The mobile application is planned after the web simulation is validated.'); return; }

  const socialTab = event.target.closest('[data-social-tab]');
  if (socialTab) { state.socialTab = socialTab.dataset.socialTab; render(); return; }
  if (event.target.closest('[data-toggle-group-composer]')) {
    state.groupComposerOpen = !state.groupComposerOpen;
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
    if (!group) return;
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
  const loadChatPick = event.target.closest('[data-load-chat-pick]');
  if (loadChatPick) {
    const message = state.groupChat.find((item) => item.id === loadChatPick.dataset.loadChatPick);
    if (!message?.pick?.selection) return;
    state.selected = [normalizeSelection(message.pick.selection)];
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

app.addEventListener('change', (event) => {
  if (event.target.matches('[data-language]')) {
    state.locale = event.target.value;
    localStorage.setItem('rovva-locale', state.locale);
    render();
  }
});

app.addEventListener('input', (event) => {
  if (event.target.matches('[data-stake]')) {
    state.stake = Math.max(0, Number(event.target.value) || 0);
    persistTicket();
    const card = event.target.closest('.ticket-card');
    const combined = state.selected.reduce((total, selection) => total * Number(selection.odds), 1);
    if (card) card.querySelector('[data-ticket-return]').textContent = currency(state.stake * combined);
    const sportsSlip = event.target.closest('.sports-bet-slip');
    if (sportsSlip && state.selected.length) sportsSlip.querySelector('.sports-slip-summary span:last-child strong').textContent = currency(state.stake * combined);
    const mobileSlip = event.target.closest('.mobile-slip-sheet');
    if (mobileSlip && state.selected.length) mobileSlip.querySelector('[data-mobile-slip-return]').textContent = currency(state.stake * combined);
  }
  if (event.target.matches('[data-search-input]')) {
    const dropdown = event.target.closest('form')?.querySelector('.search-dropdown');
    if (!dropdown) return;
    const value = event.target.value;
    dropdown.innerHTML = searchDropdownTemplate(value);
    dropdown.classList.toggle('open', value.trim().length > 0);
  }
  if (event.target.matches('[data-group-chat-input]')) {
    const groupId = event.target.closest('[data-group-chat-form]')?.dataset.groupId;
    state.chatTypingGroupId = event.target.value.trim() ? groupId : null;
    const indicator = event.target.closest('.group-chat')?.querySelector('[data-chat-typing]');
    indicator?.classList.toggle('visible', Boolean(state.chatTypingGroupId));
    window.clearTimeout(window.__rovvaTypingTimer);
    window.__rovvaTypingTimer = window.setTimeout(() => {
      state.chatTypingGroupId = null;
      indicator?.classList.remove('visible');
    }, 1400);
  }
});

app.addEventListener('submit', (event) => {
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
    signInDemo('Phone number', state.authPhone);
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
      profit: { '24h': 0, '7d': 0, '30d': 0, all: 0 },
      members: [{ id: 'you', name: state.user?.name || 'You', handle: '@you', pnl: 0 }],
    };
    state.groups = [group, ...state.groups];
    state.groupComposerOpen = false;
    persistGroups();
    navigate(`/social/group/${group.id}`);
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
    state.groupCodeError = `No group or pick found for "${code}".`;
    render();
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
    if (!group?.joined || !message) return;
    state.groupChat = [...state.groupChat, {
      id: `CHAT-${Date.now().toString(36).toUpperCase()}`,
      groupId,
      user: state.user?.name || 'You',
      message,
      reactions: { fire: 0, agree: 0 },
      createdAt: new Date().toISOString(),
    }];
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
  if (event.key === 'Escape' && state.transactionDetailId) { state.transactionDetailId = null; render(); return; }
  if (event.key === 'Escape' && state.betException) { const returnPath = state.betExceptionReturnPath; state.betException = null; state.betExceptionReturnPath = null; if (returnPath && currentPath() !== returnPath) { navigate(returnPath); return; } render(); return; }
  if (event.key === 'Escape' && state.paymentModalOpen) { state.paymentModalOpen = false; render(); return; }
  if (event.key === 'Escape' && state.sportsFilterPanelOpen) { state.sportsFilterPanelOpen = false; render(); return; }
  if (event.key === 'Escape' && state.mobileSlipOpen) { state.mobileSlipOpen = false; render(); return; }
  if (event.key === 'Escape' && state.authModalOpen) { state.authModalOpen = false; state.authStep = 'providers'; state.authError = ''; render(); return; }
  if (event.key === 'Escape' && state.betReviewOpen) { state.betReviewOpen = false; render(); return; }
  if (event.key === 'Escape' && state.receipt) { state.receipt = null; render(); return; }
  if (event.key === 'Escape' && state.accountMenuOpen) { state.accountMenuOpen = false; render(); return; }
  if (event.key === 'Escape' && state.betFiltersOpen) { state.betFiltersOpen = false; render(); return; }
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
  if (state.betFiltersOpen && !event.target.closest('.bets-filter-wrap')) { state.betFiltersOpen = false; render(); }
  if (!event.target.closest('.search,.mobile-search-form')) {
    document.querySelectorAll('.search-dropdown.open').forEach((node) => node.classList.remove('open'));
  }
});

app.addEventListener('focusin', (event) => {
  if (event.target.matches('[data-search-input]') && event.target.value.trim()) {
    event.target.closest('form')?.querySelector('.search-dropdown')?.classList.add('open');
  }
});

window.addEventListener('popstate', () => { syncSportsFilterFromRoute(); render(false); });
window.addEventListener('scroll', () => document.querySelector('[data-header]')?.classList.toggle('scrolled', window.scrollY > 4), { passive: true });
window.addEventListener('online', () => { state.online = true; render(); });
window.addEventListener('offline', () => { state.online = false; render(); });

syncSportsFilterFromRoute();
persistTicket();
render(false);
