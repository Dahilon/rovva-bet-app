import './style.css';

const matches = [
  { id: 1, league: 'Ethiopia Premier League', time: '18:00', date: 'TODAY', home: 'St. George', away: 'Ethiopia Bunna', homeOdds: 2.10, drawOdds: 3.20, awayOdds: 2.75, tag: 'Local focus' },
  { id: 2, league: 'Premier League', time: '20:00', date: 'TODAY', home: 'Manchester City', away: 'Arsenal', homeOdds: 1.85, drawOdds: 3.55, awayOdds: 4.10, tag: 'Featured' },
  { id: 3, league: 'Bundesliga', time: '21:30', date: 'TODAY', home: 'Bayern Munich', away: 'Dortmund', homeOdds: 1.72, drawOdds: 4.10, awayOdds: 4.65, tag: 'Popular' },
  { id: 4, league: 'La Liga', time: '22:00', date: 'TODAY', home: 'Real Madrid', away: 'Valencia', homeOdds: 1.48, drawOdds: 4.60, awayOdds: 6.40, tag: 'Top pick' },
  { id: 5, league: 'CAF Champions League', time: 'LIVE · 62\' ', date: 'LIVE', home: 'Al Ahly', away: 'Esperance', homeOdds: 1.95, drawOdds: 2.90, awayOdds: 3.60, tag: 'Live demo' },
];

const shelfGroups = [
  { title: 'Live now', detail: '3 simulated live matches', cards: [['Al Ahly', 'Esperance', 'CAF Champions League', '1.95', '3.60'], ['Sundowns', 'TP Mazembe', 'CAF Champions League', '1.72', '4.10'], ['Wolaita Dicha', 'Hawassa City', 'Ethiopia Premier League', '2.25', '2.90']] },
  { title: 'Ethiopia Premier League', detail: 'Today and upcoming', cards: [['Fasil Kenema', 'Adama City', 'Tomorrow · 16:00', '1.88', '3.75'], ['Sidama Bunna', 'Bahirdar Kenema', 'Tomorrow · 18:00', '2.35', '2.65'], ['Mekelle 70 Enderta', 'Hadiya Hossana', 'Fri · 15:00', '2.05', '3.10']] },
  { title: 'Premier League', detail: 'England', cards: [['Liverpool', 'Chelsea', 'Sat · 17:00', '1.76', '4.25'], ['Tottenham', 'Newcastle', 'Sun · 16:00', '2.18', '3.05'], ['Brighton', 'West Ham', 'Sun · 18:30', '2.04', '3.30']] },
  { title: 'CAF nights', detail: 'Continental football', cards: [['Raja Casablanca', 'AS FAR', 'Sat · 20:00', '2.10', '3.08'], ['Zamalek', 'USM Alger', 'Sun · 20:00', '1.82', '4.00'], ['Simba SC', 'Orlando Pirates', 'Sun · 18:00', '2.35', '2.80']] },
  { title: 'European football', detail: 'La Liga · Bundesliga · Serie A', cards: [['Barcelona', 'Sevilla', 'Sat · 22:00', '1.61', '5.10'], ['Inter Milan', 'Atalanta', 'Sun · 21:45', '1.90', '3.68'], ['Leverkusen', 'RB Leipzig', 'Sat · 19:30', '2.02', '3.35']] },
  { title: 'Weekend fixtures', detail: 'Most followed', cards: [['PSG', 'Lyon', 'Sat · 22:00', '1.54', '5.70'], ['Ajax', 'Feyenoord', 'Sun · 15:30', '2.40', '2.74'], ['Porto', 'Sporting CP', 'Sun · 21:30', '2.18', '3.15']] },
  { title: 'Goals and match specials', detail: 'Prototype markets', cards: [['Man City vs Arsenal', 'Over / Under 2.5', 'Premier League', '1.91', '1.91'], ['Real Madrid vs Valencia', 'Both teams to score', 'La Liga', '1.78', '2.00'], ['St. George vs Bunna', 'First team to score', 'Ethiopia Premier League', '1.72', '2.14']] },
];

const state = { selected: [], activeTab: 'All', stake: 100 };
let slowSidebarListenerBound = false;

const money = (value) => `ETB ${Number(value).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

function marketButton(match, label, odds, key) {
  const selected = state.selected.some((item) => item.matchId === match.id && item.key === key);
  return `<button class="odd-button ${selected ? 'selected' : ''}" data-match="${match.id}" data-key="${key}" data-odds="${odds}">
    <span>${label}</span><strong>${odds.toFixed(2)}</strong>
  </button>`;
}

function matchCard(match) {
  return `<article class="match-card">
    <div class="match-meta">
      <span class="league"><span class="league-dot"></span>${match.league}</span>
      <span class="match-tag ${match.date === 'LIVE' ? 'live-tag' : ''}">${match.tag}</span>
    </div>
    <div class="match-heading">
      <div><span class="match-date">${match.date}</span><span class="match-time">${match.time}</span></div>
      <button class="dots" aria-label="More match options">•••</button>
    </div>
    <div class="teams">
      <div class="team"><span class="team-mark">${match.home.slice(0, 1)}</span><span>${match.home}</span></div>
      <div class="versus">vs</div>
      <div class="team away"><span>${match.away}</span><span class="team-mark alt">${match.away.slice(0, 1)}</span></div>
    </div>
    <div class="market-label"><span>Match result</span><span class="market-status">Fixed odds</span></div>
    <div class="odds-grid">
      ${marketButton(match, 'Home', match.homeOdds, 'home')}
      ${marketButton(match, 'Draw', match.drawOdds, 'draw')}
      ${marketButton(match, 'Away', match.awayOdds, 'away')}
    </div>
    <div class="card-footer"><span>More markets</span><button class="arrow-button" data-match-more="${match.id}" aria-label="Open markets">↗</button></div>
  </article>`;
}

function shelfSection(group, index) {
  return `<section class="market-shelf"><div class="shelf-heading"><div><h2>${group.title}</h2><span>${group.detail}</span></div><div class="shelf-actions"><button class="view-all">View all <b>→</b></button><button class="carousel-arrow" data-carousel="${index}" data-direction="-1" aria-label="Previous ${group.title} matches">‹</button><button class="carousel-arrow" data-carousel="${index}" data-direction="1" aria-label="Next ${group.title} matches">›</button></div></div><div class="shelf-cards" data-shelf="${index}">${group.cards.map(([home, away, meta, homeOdds, awayOdds]) => `<article class="shelf-card"><div class="shelf-meta">${meta}<button aria-label="More options">•••</button></div><h3>${home}<span> vs </span>${away}</h3><div class="shelf-picks"><div><span>${home}</span><b>${homeOdds}</b></div><div><span>${away}</span><b>${awayOdds}</b></div></div><footer><span>Match result</span><em>Demo odds</em></footer></article>`).join('')}</div></section>`;
}

function render() {
  const selections = state.selected;
  const combinedOdds = selections.length ? selections.reduce((total, item) => total * item.odds, 1) : 0;
  const potential = state.stake * combinedOdds;
  document.querySelector('#app').innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="header-row">
          <a class="brand" href="#"><span class="brand-mark">R</span><span>ROVVA</span></a>
          <label class="search"><span>⌕</span><input aria-label="Search matches" placeholder="Search matches, teams, leagues" /><kbd>/</kbd></label>
          <div class="header-account"><div class="header-balance"><span>Balance</span><strong>ETB 0.00</strong></div><button class="deposit">Add funds</button><button class="bell" aria-label="Notifications">♧</button><button class="profile" aria-label="Profile">R</button></div>
        </div>
        <div class="header-nav-row"><nav class="desktop-nav"><a class="active" href="#football">Home</a><a href="#football-markets">Football</a><a href="#football-markets">Live</a><a href="#football-markets">Ethiopia</a><a href="#football-markets">Popular</a><a href="#football-markets">How it works</a></nav><div class="header-status"><span></span>Demo mode · Synthetic data</div><button class="menu" aria-label="Open menu">☰</button></div>
      </header>

      <main><div class="market-dashboard">
        <div class="market-main"><section class="market-home" id="football">
          <article class="featured-market"><div class="featured-head"><div><span class="market-kicker">Ethiopia Premier League · Today</span><h1>St. George <span>vs</span> Ethiopia Bunna</h1></div><div class="feature-controls"><button aria-label="Previous match">‹</button><button aria-label="Next match">›</button></div></div><div class="featured-body"><div class="team-column"><span class="featured-mark">S</span><strong>St. George</strong><small>Home</small></div><div class="featured-odds"><div><span>Home win</span><button class="feature-odd" data-match="1" data-key="home" data-odds="2.10">2.10</button></div><div><span>Draw</span><button class="feature-odd" data-match="1" data-key="draw" data-odds="3.20">3.20</button></div><div><span>Away win</span><button class="feature-odd" data-match="1" data-key="away" data-odds="2.75">2.75</button></div><p>Kickoff 18:00 · Addis Ababa</p></div><div class="team-column away-team"><span class="featured-mark light">E</span><strong>Ethiopia Bunna</strong><small>Away</small></div></div><div class="featured-footer"><span>Match result · Fixed odds</span><button data-scroll="football-markets">View all markets <b>→</b></button></div></article>
        </section>

        <section class="market-shelves" id="football-markets">
          <div class="shelf-area">${shelfGroups.map((group, index) => shelfSection(group, index)).join('')}</div>
        </section></div>
        <aside class="sidebar-track"><div class="sidebar-viewport"><div class="slow-sidebar">
            <button class="combo-button"><span>✦</span> Build a ticket</button>
            <div class="side-download"><span>ROVVA ON MOBILE</span><strong>Keep every match<br />within reach.</strong><button>Coming soon <b>→</b></button><i>R</i></div>
            <div class="side-card"><span class="rail-kicker">POPULAR LEAGUES</span><button class="side-list-row"><span class="league-icon">E</span><b>Ethiopia Premier League</b><em>12 ›</em></button><button class="side-list-row"><span class="league-icon blue">P</span><b>Premier League</b><em>36 ›</em></button><button class="side-list-row"><span class="league-icon gold">C</span><b>CAF Champions League</b><em>18 ›</em></button><button class="side-list-row"><span class="league-icon violet">L</span><b>La Liga</b><em>22 ›</em></button></div>
            <div class="side-card side-trending"><span class="rail-kicker">TRENDING MARKETS</span><div><strong>St. George vs Ethiopia Bunna</strong><span>Home win</span><b class="up">2.10</b></div><div><strong>Liverpool vs Chelsea</strong><span>Match result</span><b class="up">1.76</b></div><div><strong>Al Ahly vs Esperance</strong><span>Live match</span><b class="down">3.60</b></div><div><strong>Barcelona vs Sevilla</strong><span>Match result</span><b class="up">1.61</b></div></div>
            <div class="side-card side-note"><span>✦</span><p><strong>Demo environment</strong><br />Prices and markets are simulated while ROVVA is in product testing.</p></div>
        </div></div></aside>
      </div></main>
      <footer><span>ROVVA © 2026</span><span>Prototype interface · Not available for real-money play</span><span>Built for Ethiopia, designed for Africa</span></footer>
    </div>`;
  bindEvents();
}

function bindEvents() {
  document.querySelectorAll('[data-tab]').forEach((button) => button.addEventListener('click', () => { state.activeTab = button.dataset.tab; render(); }));
  document.querySelectorAll('[data-scroll]').forEach((button) => button.addEventListener('click', () => document.getElementById(button.dataset.scroll)?.scrollIntoView({ behavior: 'smooth' })));
  document.querySelectorAll('.odd-button, .feature-odd').forEach((button) => button.addEventListener('click', () => {
    const match = matches.find((item) => item.id === Number(button.dataset.match));
    const key = button.dataset.key;
    const existing = state.selected.findIndex((item) => item.matchId === match.id);
    if (existing > -1) state.selected.splice(existing, 1);
    state.selected.push({ matchId: match.id, key, label: key === 'home' ? 'Home win' : key === 'away' ? 'Away win' : 'Draw', odds: Number(button.dataset.odds), home: match.home, away: match.away });
    render();
  }));
  document.querySelector('[data-clear]')?.addEventListener('click', () => { state.selected = []; render(); });
  document.querySelectorAll('[data-remove]').forEach((button) => button.addEventListener('click', () => { state.selected.splice(Number(button.dataset.remove), 1); render(); }));
  document.querySelectorAll('[data-carousel]').forEach((button) => button.addEventListener('click', () => {
    const carousel = document.querySelector(`[data-shelf="${button.dataset.carousel}"]`);
    carousel?.scrollBy({ left: carousel.clientWidth * 0.73 * Number(button.dataset.direction), behavior: 'smooth' });
  }));
  document.querySelector('#stake')?.addEventListener('input', (event) => { state.stake = Math.max(0, Number(event.target.value) || 0); render(); document.querySelector('#stake')?.focus(); });
  document.querySelector('[data-preview]')?.addEventListener('click', () => alert('Demo mode: this would open an eligibility, payment, and confirmation flow once ROVVA is licensed and connected to approved providers.'));
  setupSlowSidebar();
}

function updateSlowSidebar() {
  const dashboard = document.querySelector('.market-dashboard');
  const viewport = document.querySelector('.sidebar-viewport');
  const sidebar = document.querySelector('.slow-sidebar');
  if (!dashboard || !viewport || !sidebar) return;
  if (!window.matchMedia('(min-width: 901px)').matches) { sidebar.style.transform = ''; return; }

  const dashboardTop = window.scrollY + dashboard.getBoundingClientRect().top;
  const travel = Math.max(0, sidebar.scrollHeight - viewport.clientHeight);
  const scrollRange = Math.max(1, dashboard.offsetHeight - viewport.clientHeight);
  const progress = Math.min(1, Math.max(0, (window.scrollY + 116 - dashboardTop) / scrollRange));
  sidebar.style.transform = `translate3d(0, ${-travel * progress}px, 0)`;
}

function setupSlowSidebar() {
  updateSlowSidebar();
  if (slowSidebarListenerBound) return;
  slowSidebarListenerBound = true;
  window.addEventListener('scroll', updateSlowSidebar, { passive: true });
  window.addEventListener('resize', updateSlowSidebar);
}

render();
