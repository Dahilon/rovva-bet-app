export const events = [
  { id: 'st-george-bunna', league: 'Ethiopia Premier League', country: 'Ethiopia', startsAt: 'Today · 18:00', status: 'scheduled', home: 'St. George', away: 'Ethiopia Bunna', markets: 12, odds: { home: '2.10', draw: '3.20', away: '2.75' } },
  { id: 'al-ahly-esperance', league: 'CAF Champions League', country: 'Africa', startsAt: "Live · 62'", status: 'live', score: '1–1', home: 'Al Ahly', away: 'Esperance', markets: 18, odds: { home: '1.95', draw: '2.90', away: '3.60' } },
  { id: 'sundowns-mazembe', league: 'CAF Champions League', country: 'Africa', startsAt: "Live · 54'", status: 'live', score: '2–0', home: 'Sundowns', away: 'TP Mazembe', markets: 16, odds: { home: '1.72', draw: '3.75', away: '4.10' } },
  { id: 'wolaita-hawassa', league: 'Ethiopia Premier League', country: 'Ethiopia', startsAt: "Live · 31'", status: 'live', score: '0–0', home: 'Wolaita Dicha', away: 'Hawassa City', markets: 9, odds: { home: '2.25', draw: '2.85', away: '2.90' } },
  { id: 'fasil-adama', league: 'Ethiopia Premier League', country: 'Ethiopia', startsAt: 'Tomorrow · 16:00', status: 'scheduled', home: 'Fasil Kenema', away: 'Adama City', markets: 11, odds: { home: '1.88', draw: '3.10', away: '3.75' } },
  { id: 'sidama-bahirdar', league: 'Ethiopia Premier League', country: 'Ethiopia', startsAt: 'Tomorrow · 18:00', status: 'scheduled', home: 'Sidama Bunna', away: 'Bahirdar Kenema', markets: 10, odds: { home: '2.35', draw: '3.00', away: '2.65' } },
  { id: 'mekelle-hadiya', league: 'Ethiopia Premier League', country: 'Ethiopia', startsAt: 'Friday · 15:00', status: 'scheduled', home: 'Mekelle 70 Enderta', away: 'Hadiya Hossana', markets: 8, odds: { home: '2.05', draw: '3.10', away: '3.10' } },
  { id: 'liverpool-chelsea', league: 'Premier League', country: 'England', startsAt: 'Saturday · 17:00', status: 'scheduled', home: 'Liverpool', away: 'Chelsea', markets: 36, odds: { home: '1.76', draw: '3.80', away: '4.25' } },
  { id: 'tottenham-newcastle', league: 'Premier League', country: 'England', startsAt: 'Sunday · 16:00', status: 'scheduled', home: 'Tottenham', away: 'Newcastle', markets: 32, odds: { home: '2.18', draw: '3.40', away: '3.05' } },
  { id: 'brighton-west-ham', league: 'Premier League', country: 'England', startsAt: 'Sunday · 18:30', status: 'scheduled', home: 'Brighton', away: 'West Ham', markets: 29, odds: { home: '2.04', draw: '3.50', away: '3.30' } },
  { id: 'raja-as-far', league: 'CAF Confederation Cup', country: 'Africa', startsAt: 'Saturday · 20:00', status: 'scheduled', home: 'Raja Casablanca', away: 'AS FAR', markets: 15, odds: { home: '2.10', draw: '2.95', away: '3.08' } },
  { id: 'zamalek-usm', league: 'CAF Confederation Cup', country: 'Africa', startsAt: 'Sunday · 20:00', status: 'scheduled', home: 'Zamalek', away: 'USM Alger', markets: 14, odds: { home: '1.82', draw: '3.25', away: '4.00' } },
  { id: 'simba-pirates', league: 'CAF Champions League', country: 'Africa', startsAt: 'Sunday · 18:00', status: 'scheduled', home: 'Simba SC', away: 'Orlando Pirates', markets: 13, odds: { home: '2.35', draw: '3.00', away: '2.80' } },
  { id: 'barcelona-sevilla', league: 'La Liga', country: 'Spain', startsAt: 'Saturday · 22:00', status: 'scheduled', home: 'Barcelona', away: 'Sevilla', markets: 31, odds: { home: '1.61', draw: '4.10', away: '5.10' } },
  { id: 'inter-atalanta', league: 'Serie A', country: 'Italy', startsAt: 'Sunday · 21:45', status: 'scheduled', home: 'Inter Milan', away: 'Atalanta', markets: 28, odds: { home: '1.90', draw: '3.68', away: '3.68' } },
  { id: 'leverkusen-leipzig', league: 'Bundesliga', country: 'Germany', startsAt: 'Saturday · 19:30', status: 'scheduled', home: 'Leverkusen', away: 'RB Leipzig', markets: 27, odds: { home: '2.02', draw: '3.55', away: '3.35' } },
  { id: 'psg-lyon', league: 'Ligue 1', country: 'France', startsAt: 'Saturday · 22:00', status: 'scheduled', home: 'PSG', away: 'Lyon', markets: 24, odds: { home: '1.54', draw: '4.30', away: '5.70' } },
  { id: 'ajax-feyenoord', league: 'Eredivisie', country: 'Netherlands', startsAt: 'Sunday · 15:30', status: 'scheduled', home: 'Ajax', away: 'Feyenoord', markets: 22, odds: { home: '2.40', draw: '3.25', away: '2.74' } },
  { id: 'porto-sporting', league: 'Primeira Liga', country: 'Portugal', startsAt: 'Sunday · 21:30', status: 'scheduled', home: 'Porto', away: 'Sporting CP', markets: 21, odds: { home: '2.18', draw: '3.15', away: '3.15' } },
  { id: 'city-arsenal', league: 'Premier League', country: 'England', startsAt: 'Today · 20:00', status: 'scheduled', home: 'Manchester City', away: 'Arsenal', markets: 41, odds: { home: '1.85', draw: '3.55', away: '4.10' } },
];

export const shelves = [
  { id: 'live', title: 'Live now', detail: '3 simulated live matches', eventIds: ['al-ahly-esperance', 'sundowns-mazembe', 'wolaita-hawassa'] },
  { id: 'ethiopia', title: 'Ethiopia Premier League', detail: 'Today and upcoming', eventIds: ['fasil-adama', 'sidama-bahirdar', 'mekelle-hadiya'] },
  { id: 'premier-league', title: 'Premier League', detail: 'England', eventIds: ['liverpool-chelsea', 'tottenham-newcastle', 'brighton-west-ham'] },
  { id: 'caf', title: 'CAF nights', detail: 'Continental football', eventIds: ['raja-as-far', 'zamalek-usm', 'simba-pirates'] },
  { id: 'europe', title: 'European football', detail: 'La Liga · Bundesliga · Serie A', eventIds: ['barcelona-sevilla', 'inter-atalanta', 'leverkusen-leipzig'] },
  { id: 'weekend', title: 'Weekend fixtures', detail: 'Most followed', eventIds: ['psg-lyon', 'ajax-feyenoord', 'porto-sporting'] },
  { id: 'popular', title: 'Popular matches', detail: 'Most selected in the demo', eventIds: ['city-arsenal', 'st-george-bunna', 'liverpool-chelsea'] },
  { id: 'more-ethiopia', title: 'More from Ethiopia', detail: 'Local focus', eventIds: ['st-george-bunna', 'wolaita-hawassa', 'fasil-adama'] },
];

export const eventById = (id) => events.find((event) => event.id === id);

export const createSelection = (eventId, outcome) => {
  const event = eventById(eventId);
  if (!event || !event.odds[outcome]) return null;
  return { eventId: event.id, outcome, odds: String(event.odds[outcome]), home: event.home, away: event.away, league: event.league, status: event.status };
};

export const normalizeSelection = (selection = {}) => {
  const event = eventById(selection.eventId);
  if (!event) return selection;
  return { ...createSelection(event.id, selection.outcome), ...selection, odds: String(selection.odds ?? event.odds[selection.outcome]) };
};

export const rovvaDataProvider = {
  mode: 'demo',
  live: false,
  async getEvents() { return events.map((event) => ({ ...event, odds: { ...event.odds } })); },
  async getEvent(id) { return eventById(id) || null; },
  async submitBet() { throw new Error('Demo provider only: bet submission is local and synthetic.'); },
};

export const outcomeLabel = (key) => ({ home: 'Home win', draw: 'Draw', away: 'Away win' })[key] || key;

export const outcomeColors = { home: '#f3bd31', draw: '#8f9aad', away: '#ef4765' };
