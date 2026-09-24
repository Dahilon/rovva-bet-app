import './style.css';
import { eventById, events, outcomeLabel, shelves } from './data.js';
import { translate } from './i18n.js';

const app = document.querySelector('#app');
const safeJson = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};
const savedTicket = safeJson('rovva-ticket', []);

const state = {
  locale: localStorage.getItem('rovva-locale') || 'en',
  selected: Array.isArray(savedTicket) ? savedTicket.slice(-1) : [],
  focusedMarket: null,
  stake: Number(localStorage.getItem('rovva-stake')) || 100,
  featuredIndex: 0,
  featuredDirection: null,
  menuOpen: false,
  settingsPanel: 'main',
  sportsFilter: 'live',
  expandedSports: [],
  toast: '',
  online: navigator.onLine,
};

let railObserver;
let toastTimer;

const navItems = [
  ['/', 'Home'],
  ['/sports/live', 'Live'],
  ['/sports', 'Sports'],
  ['/sports/football', 'Football'],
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

function syncSportsFilterFromRoute(path = currentPath()) {
  if (path === '/sports/live' || path === '/live' || path === '/sports') {
    state.sportsFilter = 'live';
    state.focusedMarket = null;
  }
  if (path === '/sports/football' || path === '/football') {
    state.sportsFilter = 'football';
    state.focusedMarket = null;
  }
}

function persistTicket() {
  localStorage.setItem('rovva-ticket', JSON.stringify(state.selected));
  localStorage.setItem('rovva-stake', String(state.stake));
}

function navigate(path, { replace = false } = {}) {
  state.menuOpen = false;
  state.settingsPanel = 'main';
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);
  syncSportsFilterFromRoute(new URL(path, window.location.origin).pathname);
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

function headerTemplate() {
  return `
    <header class="site-header" data-header>
      <div class="header-primary shell-width">
        <a class="brand" href="/" data-link aria-label="Rovva home"><span class="brand-mark">R</span><span>Rovva</span></a>
        <form class="search" data-search-form role="search">
          <span aria-hidden="true">⌕</span>
          <input name="q" aria-label="${t('Search matches, teams, leagues')}" placeholder="${t('Search matches, teams, leagues')}" autocomplete="off" />
          <kbd>/</kbd>
        </form>
        <div class="header-actions">
          <label class="language-select" aria-label="${t('Language')}">
            <span aria-hidden="true">🇪🇹</span>
            <select data-language>
              <option value="en" ${state.locale === 'en' ? 'selected' : ''}>English</option>
              <option value="am" ${state.locale === 'am' ? 'selected' : ''}>አማርኛ</option>
            </select>
          </label>
          <a class="login-button" href="/login" data-link>${t('Log in')}</a>
          <a class="signup-button" href="/signup" data-link>${t('Sign up')}</a>
          <button class="menu-button ${state.menuOpen ? 'is-open' : ''}" type="button" data-menu-toggle aria-expanded="${state.menuOpen}" aria-label="${t('Open menu')}"><i></i><i></i><i></i></button>
          ${state.menuOpen ? settingsMenuTemplate() : ''}
        </div>
      </div>
      <div class="header-secondary shell-width">
        <nav class="category-nav" aria-label="Primary">
          ${navItems.map(([path, label]) => `<a href="${path}" data-link ${activePath(path) ? 'class="active" aria-current="page"' : ''}>${t(label)}</a>`).join('')}
        </nav>
        <div class="demo-status"><span></span>${t('Demo mode · Synthetic data')}</div>
      </div>
    </header>`;
}

function settingsMenuTemplate() {
  if (state.settingsPanel === 'odds') {
    return `<div class="settings-menu odds-menu" role="dialog" aria-label="${t('Odds format')}">
      <div class="settings-menu-head"><button type="button" data-settings-back aria-label="${t('Previous')}">‹</button><strong>${t('Odds format')}</strong></div>
      <button class="format-option selected" type="button" data-decimal-format><span class="format-icon">1.50</span><span><b>${t('Decimal')}</b><small>Standard sportsbook odds</small></span><strong>✓</strong></button>
      <p>Rovva uses decimal prices for its fixed-odds simulation.</p>
    </div>`;
  }

  return `<div class="settings-menu" role="menu">
    <button class="settings-row" type="button" data-settings-odds><span>☷</span><b>${t('Odds format')}</b><em>${t('Decimal')} ›</em></button>
    <div class="settings-row settings-static"><span>◐</span><b>${t('Theme')}</b><em>${t('Dark')}</em></div>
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
    <div class="card-footer"><span class="market-icon">◫</span><span>${event.markets} ${t('markets')}</span><span>${t('Fixed demo odds')}</span></div>
  </article>`;
}

function shelfTemplate(shelf) {
  const shelfEvents = shelf.eventIds.map(eventById).filter(Boolean);
  return `<section class="market-shelf" aria-labelledby="shelf-${shelf.id}">
    <div class="shelf-heading">
      <div><h2 id="shelf-${shelf.id}">${t(shelf.title)}</h2><span>${t(shelf.detail)}</span></div>
      <div class="shelf-actions">
        <a href="/football?section=${shelf.id}" data-link>${t('View all')} <b>→</b></a>
        <button type="button" data-shelf-back="${shelf.id}" aria-label="${t('Previous')} ${t(shelf.title)}" disabled>‹</button>
        <button type="button" data-shelf-forward="${shelf.id}" aria-label="${t('Next')} ${t(shelf.title)}">›</button>
      </div>
    </div>
    <div class="shelf-track" data-shelf="${shelf.id}">${shelfEvents.map(eventCardTemplate).join('')}</div>
  </section>`;
}

const featuredEventIds = ['st-george-bunna', 'city-arsenal', 'al-ahly-esperance', 'sundowns-mazembe', 'wolaita-hawassa'];

function featuredTemplate() {
  const featuredEvents = featuredEventIds.map(eventById).filter(Boolean);
  const event = featuredEvents[state.featuredIndex % featuredEvents.length];
  const eventStatus = event.status === 'live' ? `${t('Live')} · ${event.startsAt.replace('Live · ', '')}` : event.startsAt;
  return `<section class="featured-wrap" aria-label="Featured match">
    <article class="featured-match ${state.featuredDirection ? `slide-${state.featuredDirection}` : ''}">
      <div class="featured-head">
        <div><span>${escapeHtml(event.league)} · ${escapeHtml(eventStatus)}</span><h1>${escapeHtml(event.home)} <em>vs</em> ${escapeHtml(event.away)}</h1></div>
        <div><button type="button" data-featured-previous aria-label="${t('Previous')}">‹</button><button type="button" data-featured-next aria-label="${t('Next')}">›</button></div>
      </div>
      <div class="featured-body">
        <div class="featured-team"><span>${escapeHtml(event.home.charAt(0))}</span><strong>${escapeHtml(event.home)}</strong><small>${t('Home')}</small></div>
        <div class="featured-prices">
          <div><span>${t('Home win')}</span>${oddsButton(event, 'home', true)}</div>
          <div><span>${t('Draw')}</span>${oddsButton(event, 'draw', true)}</div>
          <div><span>${t('Away win')}</span>${oddsButton(event, 'away', true)}</div>
          <small>${escapeHtml(eventStatus)} · ${escapeHtml(event.country)}</small>
        </div>
        <div class="featured-team"><span class="away">${escapeHtml(event.away.charAt(0))}</span><strong>${escapeHtml(event.away)}</strong><small>${t('Away')}</small></div>
      </div>
      <div class="featured-context"><span><b>1X2</b> ${t('Match result')}</span><span><b>${event.markets}</b> ${t('markets')}</span><span><b>Demo</b> Synthetic prices</span></div>
      <div class="featured-foot"><span>${t('Match result')} · ${t('Fixed demo odds')}</span><a href="/event/${event.id}" data-link>${t('View all markets')} →</a></div>
    </article>
    <div class="feature-dots" aria-label="Featured match ${state.featuredIndex + 1} of ${featuredEvents.length}">${featuredEvents.map((featuredEvent, index) => `<button class="${index === state.featuredIndex ? 'active' : ''}" type="button" data-featured-index="${index}" aria-label="Show ${escapeHtml(featuredEvent.home)} vs ${escapeHtml(featuredEvent.away)}"></button>`).join('')}</div>
  </section>`;
}

function ticketTemplate() {
  if (!state.selected.length) {
    return `<button class="build-ticket" type="button" data-ticket-empty><span>✦</span>${t('Build a ticket')}</button>`;
  }

  const combined = state.selected.reduce((total, selection) => total * Number(selection.odds), 1);
  return `<section class="ticket-card" aria-labelledby="ticket-heading">
    <div class="ticket-head"><div><span>${t('Selections')}</span><h2 id="ticket-heading">${t('Your demo ticket')}</h2></div><button type="button" data-clear-ticket>${t('Clear')}</button></div>
    <div class="ticket-selections">${state.selected.map((selection) => `<div class="ticket-selection"><div><strong>${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}</strong><span>${t(outcomeLabel(selection.outcome))} · <b>${selection.odds}</b></span></div><button type="button" data-remove-selection="${selection.eventId}" aria-label="Remove ${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}">×</button></div>`).join('')}</div>
    <label class="stake-label" for="stake">${t('Stake')}</label>
    <div class="stake-control"><span>ETB</span><input id="stake" data-stake type="number" min="0" step="10" value="${state.stake}" inputmode="decimal" /></div>
    <div class="ticket-total"><span>${t('Decimal odds')}</span><strong>${combined.toFixed(2)}</strong></div>
    <div class="ticket-total return"><span>${t('Potential return')}</span><strong>${currency(state.stake * combined)}</strong></div>
    <button class="place-demo" type="button" data-place-demo>${t('Place demo bet')}</button>
    <small>${t('Simulation only. No real-money wagering is available.')}</small>
  </section>`;
}

function railTemplate({ showTicket = true } = {}) {
  return `<aside class="rail-column" aria-label="Match tools"><div class="rail-sticky" data-rail>
    ${showTicket ? ticketTemplate() : ''}
    <section class="mobile-promo"><span>Rovva on mobile</span><strong>${t('Keep every match within reach.')}</strong><button type="button" data-coming-soon>${t('Coming soon')} →</button><i>R</i></section>
    <section class="rail-card"><h2>${t('Popular leagues')}</h2>
      ${[['E', 'Ethiopia Premier League', 12], ['P', 'Premier League', 36], ['C', 'CAF Champions League', 18], ['L', 'La Liga', 22]].map(([icon, name, count], index) => `<a href="/football?league=${encodeURIComponent(name)}" data-link><span class="rail-icon i${index}">${icon}</span><b>${name}</b><em>${count} ›</em></a>`).join('')}
    </section>
    <section class="rail-card trending"><h2>${t('Trending matches')}</h2>
      ${['st-george-bunna', 'liverpool-chelsea', 'al-ahly-esperance', 'barcelona-sevilla'].map((id, index) => { const event = eventById(id); return `<a href="/event/${event.id}" data-link><span><b>${event.home} vs ${event.away}</b><small>${index === 2 ? t('Live') : t('Match result')}</small></span><em class="${index === 2 ? 'negative' : ''}">${event.odds.home}</em></a>`; }).join('')}
    </section>
    <section class="demo-notice"><span>✦</span><p><strong>${t('Demo environment')}</strong>${t('Prices and markets are simulated while Rovva is in product testing.')}</p></section>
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
      <div class="main-feed">${featuredTemplate()}<div class="shelf-stack">${shelvesForRoute().map(shelfTemplate).join('')}</div></div>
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

function sportsEventTemplate(event) {
  return `<article class="sports-event ${event.status === 'live' ? 'is-live' : ''}">
    <a class="card-hit-area" href="/event/${event.id}" data-link aria-label="${escapeHtml(`${event.home} vs ${event.away}`)}"></a>
    <div class="sports-event-head">
      <div><h2>${escapeHtml(event.home)} <span>vs.</span> ${escapeHtml(event.away)}</h2><p>${event.status === 'live' ? `<b><i></i>${escapeHtml(event.startsAt.replace('Live · ', 'Live · '))}</b>` : escapeHtml(event.startsAt)} <span>·</span> ${escapeHtml(event.league)}</p></div>
      <span class="sports-market-count">${event.markets} ${t('markets')}</span>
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
    <div class="sports-event-foot"><span class="market-icon">◫</span><span>${event.markets} ${t('markets')}</span><span>${t('Fixed demo odds')}</span></div>
  </article>`;
}

function sportsTicketTemplate(filteredEvents) {
  const combined = state.selected.reduce((total, selection) => total * Number(selection.odds), 1);
  const focusedEvent = state.focusedMarket ? eventById(state.focusedMarket.eventId) : filteredEvents[0];
  const marketOption = (key) => {
    const selected = state.focusedMarket?.eventId === focusedEvent?.id && state.focusedMarket?.outcome === key;
    return focusedEvent ? `<button class="sports-slip-odd ${selected ? 'selected' : ''}" type="button" data-select-event="${focusedEvent.id}" data-outcome="${key}" aria-pressed="${selected}"><span>${t(outcomeLabel(key))}</span><strong>${focusedEvent.odds[key]}</strong></button>` : '';
  };
  return `<aside class="sports-bet-column" aria-label="${t('Demo bet ticket')}">
    <section class="sports-bet-slip">
      ${focusedEvent ? `<div class="sports-slip-event"><span class="team-badge">${escapeHtml(focusedEvent.home.charAt(0))}</span><div><small>${escapeHtml(focusedEvent.home)} vs ${escapeHtml(focusedEvent.away)}</small><strong>${t('Match result')}</strong></div></div><div class="sports-slip-odds">${marketOption('home')}${marketOption('draw')}${marketOption('away')}</div>` : `<div class="sports-slip-empty"><span>＋</span><div><strong>${t('No market selected')}</strong><small>${t('Choose a category with available events')}</small></div></div>`}
      <div class="sports-slip-section">
        <div class="sports-slip-label"><strong>${t('Selections')}</strong><span>${state.selected.length}</span></div>
        ${state.selected.length ? `<div class="sports-slip-selections">${state.selected.map((selection) => `<div><span><b>${escapeHtml(selection.home)} vs ${escapeHtml(selection.away)}</b><small>${t(outcomeLabel(selection.outcome))}</small></span><strong>${selection.odds}</strong><button type="button" data-remove-selection="${selection.eventId}" aria-label="Remove selection">×</button></div>`).join('')}</div>` : ''}
      </div>
      <div class="sports-slip-section sports-stake-section">
        <label for="sports-stake">${t('Stake')}</label>
        <div class="sports-stake-value"><span>ETB</span><input id="sports-stake" data-stake type="number" min="0" step="10" value="${state.stake}" inputmode="decimal" /></div>
        <div class="sports-stake-quick"><button type="button" data-add-stake="25">+25</button><button type="button" data-add-stake="50">+50</button><button type="button" data-add-stake="100">+100</button></div>
      </div>
      <div class="sports-slip-summary"><span><small>${t('Decimal odds')}</small><b>${state.selected.length ? combined.toFixed(2) : '—'}</b></span><span><small>${t('Potential return')}</small><strong>${state.selected.length ? currency(state.stake * combined) : 'ETB 0.00'}</strong></span></div>
      <a class="sports-login-to-bet ${state.selected.length ? '' : 'disabled'}" href="/login" data-link>${t('Log in to place demo bet')}</a>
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
        <div class="sports-feed-heading"><div><span>${t('Sportsbook')}</span><h1 id="sports-feed-title">${t(title)}</h1></div><span>${filtered.length} ${t('events')}</span></div>
        <div class="sports-event-list">${filtered.length ? filtered.map(sportsEventTemplate).join('') : `<div class="sports-empty"><h2>${t('No events available')}</h2><p>${t('Try another football filter.')}</p></div>`}</div>
      </section>
      ${sportsTicketTemplate(filtered)}
    </div>
  </main>`;
}

function searchTemplate() {
  const params = new URLSearchParams(window.location.search);
  const query = (params.get('q') || '').trim();
  const result = events.filter((event) => `${event.home} ${event.away} ${event.league} ${event.country}`.toLowerCase().includes(query.toLowerCase()));
  return `<main id="main-content" class="shell-width simple-page"><div class="page-title"><span>${t('Search results')}</span><h1>${query ? `“${escapeHtml(query)}”` : t('Search matches, teams, leagues')}</h1><p>${result.length} results from synthetic demo data</p></div><div class="result-grid">${result.length ? result.map(eventCardTemplate).join('') : `<div class="empty-state"><h2>${t('No matches found')}</h2><p>Try a team, league, or country name.</p><a href="/" data-link>${t('Back to home')}</a></div>`}</div></main>`;
}

function eventTemplate(id) {
  const event = eventById(id);
  if (!event) return notFoundTemplate();
  return `<main id="main-content" class="shell-width simple-page"><div class="event-layout"><section class="event-detail">
    <a class="back-link" href="/" data-link>← ${t('Back to home')}</a>
    <span class="event-league">${escapeHtml(event.league)} · ${escapeHtml(event.startsAt)}</span>
    <h1>${escapeHtml(event.home)} <em>vs</em> ${escapeHtml(event.away)}</h1>
    ${event.score ? `<div class="event-score"><strong>${event.score}</strong><span>${t('Live')} · synthetic score</span></div>` : ''}
    <div class="market-panel"><div><h2>${t('Match result')}</h2><span>${t('Fixed demo odds')}</span></div><div class="event-odds">${oddsButton(event, 'home')}${oddsButton(event, 'draw')}${oddsButton(event, 'away')}</div></div>
    <div class="event-placeholder"><div><span>01</span><h2>Match center</h2><p>Licensed scores, timelines and statistics will enter through the future data-provider boundary.</p></div><div><span>02</span><h2>More markets</h2><p>This prototype intentionally keeps one deterministic 1X2 market per event.</p></div></div>
  </section>${railTemplate()}</div></main>`;
}

function authTemplate(kind) {
  const signup = kind === 'signup';
  return `<main id="main-content" class="shell-width simple-page auth-page"><section><span>Rovva demo</span><h1>${t(signup ? 'Sign up' : 'Log in')}</h1><p>This is a frontend simulation. Identity, KYC and account creation are intentionally not connected yet.</p><form data-demo-auth><label>Email<input type="email" required placeholder="you@example.com" /></label><label>Password<input type="password" required minlength="8" placeholder="At least 8 characters" /></label><button type="submit">${t(signup ? 'Sign up' : 'Log in')}</button></form><a href="/" data-link>${t('Back to home')}</a></section></main>`;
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

function routeTemplate() {
  const path = currentPath();
  if (path === '/search') return searchTemplate();
  if (path.startsWith('/event/')) return eventTemplate(decodeURIComponent(path.split('/').pop()));
  if (path === '/login' || path === '/signup') return authTemplate(path.slice(1));
  if (['/how-it-works', '/responsible-play', '/help', '/terms', '/privacy'].includes(path)) return infoTemplate(path);
  if (['/sports', '/sports/live', '/sports/football', '/football', '/live'].includes(path)) return sportsTemplate();
  if (['/', '/ethiopia', '/popular'].includes(path)) return homeTemplate();
  return notFoundTemplate();
}

function footerTemplate() {
  return `<footer class="site-footer"><div class="shell-width">
    <div class="footer-grid"><div class="footer-brand"><a class="brand" href="/" data-link><span class="brand-mark">R</span><span>Rovva</span></a><p>Football, made clearer.</p><span>Web prototype · v0.1</span></div>
      <div><h2>${t('Markets')}</h2><a href="/football" data-link>${t('Football')}</a><a href="/live" data-link>${t('Live')}</a><a href="/ethiopia" data-link>${t('Ethiopia')}</a><a href="/popular" data-link>${t('Popular')}</a></div>
      <div><h2>${t('Support')}</h2><a href="/help" data-link>${t('Help center')}</a><a href="/responsible-play" data-link>${t('Responsible play')}</a><a href="/how-it-works" data-link>${t('How it works')}</a></div>
      <div><h2>${t('Company')}</h2><a href="/terms" data-link>${t('Terms')}</a><a href="/privacy" data-link>${t('Privacy')}</a><span>Roadmap</span></div></div>
    <div class="footer-legal"><span>Rovva © 2026</span><p>${t('Simulation only. No real-money wagering is available.')} Prices, scores and markets shown here are synthetic product-testing data.</p></div>
  </div></footer>`;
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
  if (back) back.disabled = track.scrollLeft <= 2;
  if (forward) forward.disabled = track.scrollLeft >= track.scrollWidth - track.clientWidth - 2;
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

function render(preserveScroll = true) {
  const y = preserveScroll ? window.scrollY : 0;
  document.documentElement.lang = state.locale === 'am' ? 'am' : 'en';
  document.title = `Rovva — ${currentPath() === '/' ? 'Football, made clearer' : currentPath().slice(1).replaceAll('-', ' ')}`;
  app.innerHTML = `${!state.online ? '<div class="offline-banner">Offline · showing saved synthetic data</div>' : ''}<a class="skip-link" href="#main-content">Skip to content</a>${headerTemplate()}${routeTemplate()}${footerTemplate()}${state.selected.length ? `<button class="mobile-ticket" type="button" data-mobile-ticket>✦ ${state.selected.length}</button>` : ''}${state.toast ? `<div class="toast" role="status">${escapeHtml(state.toast)}</div>` : ''}`;
  setupRail();
  setupShelves();
  setupFeaturedAnimation();
  document.querySelector('[data-header]')?.classList.toggle('scrolled', y > 4);
  if (preserveScroll) requestAnimationFrame(() => window.scrollTo(0, y));
}

app.addEventListener('click', (event) => {
  const link = event.target.closest('[data-link]');
  if (link && link.origin === window.location.origin) {
    event.preventDefault();
    navigate(`${link.pathname}${link.search}${link.hash}`);
    return;
  }

  const menu = event.target.closest('[data-menu-toggle]');
  if (menu) { state.menuOpen = !state.menuOpen; state.settingsPanel = 'main'; render(); return; }
  if (event.target.closest('[data-settings-odds]')) { state.settingsPanel = 'odds'; render(); return; }
  if (event.target.closest('[data-settings-back], [data-decimal-format]')) { state.settingsPanel = 'main'; render(); return; }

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
    if (['/', '/ethiopia', '/popular'].includes(currentPath())) {
      state.selected = [{ eventId: match.id, outcome, odds: match.odds[outcome], home: match.home, away: match.away }];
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
      const selection = { eventId: match.id, outcome, odds: match.odds[outcome], home: match.home, away: match.away };
      state.selected = [selection];
      state.focusedMarket = { eventId: match.id, outcome };
    }
    persistTicket();
    render();
    return;
  }

  const sportsFilter = event.target.closest('[data-sports-filter]');
  if (sportsFilter) { state.sportsFilter = sportsFilter.dataset.sportsFilter; state.focusedMarket = null; render(); return; }

  const sportsGroup = event.target.closest('[data-sports-group]');
  if (sportsGroup) {
    const group = sportsGroup.dataset.sportsGroup;
    state.expandedSports = state.expandedSports.includes(group) ? state.expandedSports.filter((id) => id !== group) : [...state.expandedSports, group];
    render();
    return;
  }

  const addStake = event.target.closest('[data-add-stake]');
  if (addStake) { state.stake += Number(addStake.dataset.addStake) || 0; persistTicket(); render(); return; }

  const remove = event.target.closest('[data-remove-selection]');
  if (remove) {
    state.selected = state.selected.filter((selection) => selection.eventId !== remove.dataset.removeSelection);
    if (state.focusedMarket?.eventId === remove.dataset.removeSelection) state.focusedMarket = null;
    persistTicket(); render(); return;
  }
  if (event.target.closest('[data-clear-ticket]')) { state.selected = []; state.focusedMarket = null; persistTicket(); render(); return; }
  if (event.target.closest('[data-ticket-empty]')) { showToast('Choose any decimal odds button to start a demo ticket.'); return; }
  if (event.target.closest('[data-coming-soon]')) { showToast('The mobile application is planned after the web simulation is validated.'); return; }
  if (event.target.closest('[data-mobile-ticket]')) { document.querySelector('.ticket-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }

  const shelfButton = event.target.closest('[data-shelf-back], [data-shelf-forward]');
  if (shelfButton) {
    const id = shelfButton.dataset.shelfBack || shelfButton.dataset.shelfForward;
    const direction = shelfButton.hasAttribute('data-shelf-back') ? -1 : 1;
    const track = document.querySelector(`[data-shelf="${id}"]`);
    const card = track?.querySelector('.event-card');
    track?.scrollBy({ left: direction * ((card?.getBoundingClientRect().width || 350) + 16), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    return;
  }

  if (event.target.closest('[data-place-demo]')) {
    const receipt = Object.freeze({ id: crypto.randomUUID(), createdAt: new Date().toISOString(), stake: state.stake, selections: structuredClone(state.selected), synthetic: true });
    const receipts = safeJson('rovva-demo-receipts', []);
    localStorage.setItem('rovva-demo-receipts', JSON.stringify([...receipts, receipt]));
    state.selected = [];
    state.focusedMarket = null;
    persistTicket();
    showToast(`Demo receipt ${receipt.id.slice(0, 8)} created. No money moved.`);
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
    if (card) card.querySelector('.ticket-total.return strong').textContent = currency(state.stake * combined);
    const sportsSlip = event.target.closest('.sports-bet-slip');
    if (sportsSlip && state.selected.length) sportsSlip.querySelector('.sports-slip-summary span:last-child strong').textContent = currency(state.stake * combined);
  }
});

app.addEventListener('submit', (event) => {
  if (event.target.matches('[data-search-form]')) {
    event.preventDefault();
    const query = new FormData(event.target).get('q')?.toString().trim() || '';
    navigate(`/search?q=${encodeURIComponent(query)}`);
  }
  if (event.target.matches('[data-demo-auth]')) {
    event.preventDefault();
    showToast('Authentication is intentionally disconnected in this simulation.');
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.menuOpen) { state.menuOpen = false; render(); }
  if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
    event.preventDefault();
    document.querySelector('.search input')?.focus();
  }
});

document.addEventListener('click', (event) => {
  if (state.menuOpen && !event.target.closest('.header-actions')) { state.menuOpen = false; render(); }
});

window.addEventListener('popstate', () => { syncSportsFilterFromRoute(); render(false); });
window.addEventListener('scroll', () => document.querySelector('[data-header]')?.classList.toggle('scrolled', window.scrollY > 4), { passive: true });
window.addEventListener('online', () => { state.online = true; render(); });
window.addEventListener('offline', () => { state.online = false; render(); });

syncSportsFilterFromRoute();
persistTicket();
render(false);
