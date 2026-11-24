import providerMappings from '../data/providerCompetitionMappings.json';

const aliases = new Map();
const add = (id, names) => names.forEach(name => aliases.set(normalizeCompetitionName(name), id));

export function normalizeCompetitionName(value = '') {
  return String(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}

const catalogEntries = [
  ['ethiopia-premier-league', ['Ethiopia Premier League', 'Ethiopian Premier League']],
  ['ethiopia-higher-league', ['Ethiopia Higher League', 'Ethiopian Higher League']],
  ['ethiopia-first-league', ['Ethiopia League 1', 'Ethiopian League 1', 'Ethiopia First League', 'Ethiopian First League']],
  ['caf-champions-league', ['CAF Champions League', 'CAF CL']],
  ['premier-league', ['Premier League', 'English Premier League', 'EPL']],
  ['la-liga', ['La Liga', 'LALIGA', 'Primera División']],
  ['ucl', ['UEFA Champions League', 'Champions League']],
  ['mls', ['MLS', 'Major League Soccer']],
  ['bundesliga', ['Bundesliga', 'German Bundesliga']],
  ['serie-a', ['Serie A', 'Italian Serie A']],
  ['ncaa-soccer', ["NCAA Men's Soccer", 'NCAA Soccer']],
  ['friendlies', ['Friendlies', 'International Friendlies']],
  ['liga-mx', ['Liga MX', 'Liga BBVA MX']],
  ['usl-championship', ['USL Championship']],
  ['brasileirao', ['Brasileirão', 'Campeonato Brasileiro Série A']],
  ['paraguay', ['Paraguay Segunda']],
  ['botola-pro', ['Botola Pro', 'Botola']],
  ['copa-do-brasil', ['Copa do Brasil']],
  ['ncaa-womens-soccer', ["NCAA Women's Soccer"]],
  ['ligue-1', ['Ligue 1', 'French Ligue 1']],
  ['copa-libertadores', ['Copa Libertadores', 'CONMEBOL Libertadores']],
  ['efl-championship', ['EFL Championship', 'Championship']],
  ['taca-de-portugal', ['Taça de Portugal', 'Taca de Portugal']],
  ['uefa-nations-league', ['UEFA Nations League']],
  ['concacaf', ['CONCACAF Nations League']],
  ['nba', ['NBA']], ['wnba', ['WNBA']], ['euroleague', ['EuroLeague']],
  ['nfl', ['NFL']], ['college-football', ['College Football', 'NCAA Football']],
  ['mlb', ['MLB']], ['nhl', ['NHL']], ['pga', ['PGA']], ['formula-1', ['Formula 1', 'F1']],
  ['ufc', ['UFC']], ['atp', ['ATP']], ['wta', ['WTA']],
  ['kbo', ['KBO']], ['npb', ['NPB']], ['cbb', ['CBB', "Men's College Basketball"]],
  ['basketball-bundesliga', ['Basketball Bundesliga']], ['australia-nbl', ['Australia NBL', 'NBL']],
  ['spain-liga-acb', ['Spain Liga ACB', 'Liga ACB']], ['lnbp', ['LNBP']],
  ['france-lnb-elite', ['France LNB Elite', 'LNB Elite']], ['vtb-united-league', ['VTB United League']],
  ['denmark-basketligaen', ['Denmark Basketligaen']], ['slovenia-liga-oti', ['Slovenia Liga OTI', 'Slovenia Liga OTP', 'Liga OTP Banka']],
  ['slovakia-sbl', ['Slovakia SBL']], ['hungary-nb-ia', ['Hungary NB I/A']], ['france-elite-2', ['France Elite 2']],
  ['turkey-bsl', ['Turkey BSL']], ['italy-lba-serie-a', ['Italy LBA Serie A', 'LBA Serie A']],
  ['lithuania-lkl', ['Lithuania LKL']], ['japan-b-league', ['Japan B.League']],
  ['odi-international-women', ['ODI Intl (W)', "Women's ODI International"]],
  ['odi-international-men', ['ODI Intl (M)', "Men's ODI International"]], ['county-championship', ['County Championship']],
  ['professional-darts', ['Professional Darts']], ['modus-super-series', ['MODUS Super Series']],
  ['ebattles-club-world', ['eBattles: Club World']], ['ebattles-world-cup', ['eBattles: World Cup']],
  ['ebattles-world-clubs', ['eBattles: World Clubs']], ['ebattles-premier', ['eBattles: Premier']], ['ebattles-serie-a', ['eBattles: Serie A']],
  ['league-of-legends', ['League of Legends', 'LoL']], ['cs2', ['CS2', 'Counter-Strike 2']],
  ['valorant', ['Valorant']], ['dota-2', ['Dota 2']], ['rainbow-six', ['Rainbow Six Siege']],
  ['pga-championship', ['PGA Championship']], ['presidents-cup', ['Presidents Cup']],
  ['nw-arkansas', ['NW Arkansas Championship']], ['open-de-france', ['Open de France']],
  ['british-super-league', ['British Super League', 'Super League Basketball', 'SLB']],
  ['khl', ['KHL']], ['del', ['DEL']], ['shl', ['SHL']], ['national-league', ['National League']], ['czech-extraliga', ['Czech Extraliga']],
  ['dana-whites-contender', ["Dana White's Contender Series"]], ['motogp', ['MotoGP']], ['nascar', ['NASCAR']],
  ['wtt', ['WTT']], ['setka-ukraine', ['Setka Cup Ukraine']], ['setka-moldova', ['Setka Cup Moldova']], ['setka-czech', ['Setka Cup Czechia']],
  ['itf-men', ['ITF Men']], ['itf-women', ['ITF Women']], ['wta-doubles', ['WTA Doubles']],
  ['atp-doubles', ['ATP Doubles']], ['utr', ['UTR']],
];

for (const [id, names] of catalogEntries) add(id, names);

function mappingKey(provider, sport, providerCompetitionId) {
  return [provider, sport, providerCompetitionId].map(value => String(value || '').trim().toLowerCase()).join(':');
}

export function resolveRovvaCompetitionId(event = {}) {
  const explicit = String(event.rovvaCompetitionId || '').trim();
  if (catalogEntries.some(([id]) => id === explicit)) return explicit;

  const provider = event.provider || event.providerName;
  const providerCompetitionId = event.providerCompetitionId || event.leagueId || event.competition?.id;
  const sport = event.sportId || event.sport || event.competition?.sport;
  if (provider && providerCompetitionId) {
    const mapped = providerMappings.mappings[mappingKey(provider, sport, providerCompetitionId)];
    if (catalogEntries.some(([id]) => id === mapped)) return mapped;
  }

  const direct = String(event.competitionId || '').trim();
  if (catalogEntries.some(([id]) => id === direct)) return direct;

  const label = event.competitionName || event.league || event.competition?.name || '';
  return aliases.get(normalizeCompetitionName(label)) || null;
}
