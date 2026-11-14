import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(root, 'src', 'assets', 'competition-logos');
const manifestPath = path.join(root, 'src', 'data', 'competitionLogoManifest.json');

// Rovva IDs are stable UI identities. ESPN league slugs are only source mappings;
// sportsbook providers must map their competition IDs to these Rovva IDs.
const competitions = [
  ['ethiopia-premier-league', 'football', 'Ethiopia Premier League', 'soccer', 'eth.1'],
  ['caf-champions-league', 'football', 'CAF Champions League', 'soccer', 'caf.champions'],
  ['premier-league', 'football', 'Premier League', 'soccer', 'eng.1'],
  ['la-liga', 'football', 'La Liga', 'soccer', 'esp.1'],
  ['ucl', 'football', 'UEFA Champions League', 'soccer', 'uefa.champions'],
  ['mls', 'football', 'MLS', 'soccer', 'usa.1'],
  ['bundesliga', 'football', 'Bundesliga', 'soccer', 'ger.1'],
  ['serie-a', 'football', 'Serie A', 'soccer', 'ita.1'],
  ['ncaa-soccer', 'football', "NCAA Men's Soccer", 'soccer', 'usa.ncaa.m.1'],
  ['friendlies', 'football', 'Friendlies', 'soccer', 'world.friendly'],
  ['liga-mx', 'football', 'Liga MX', 'soccer', 'mex.1'],
  ['usl-championship', 'football', 'USL Championship', 'soccer', 'usa.usl.2'],
  ['brasileirao', 'football', 'Brasileirão', 'soccer', 'bra.1'],
  ['paraguay', 'football', 'Paraguay Segunda', 'soccer', 'par.2'],
  ['botola-pro', 'football', 'Botola Pro', 'soccer', 'mar.1'],
  ['copa-do-brasil', 'football', 'Copa do Brasil', 'soccer', 'bra.copa'],
  ['ncaa-womens-soccer', 'football', "NCAA Women's Soccer", 'soccer', 'usa.ncaa.w.1'],
  ['ligue-1', 'football', 'Ligue 1', 'soccer', 'fra.1'],
  ['copa-libertadores', 'football', 'Copa Libertadores', 'soccer', 'conmebol.libertadores'],
  ['efl-championship', 'football', 'EFL Championship', 'soccer', 'eng.2'],
  ['taca-de-portugal', 'football', 'Taça de Portugal', 'soccer', 'por.cup'],
  ['uefa-nations-league', 'football', 'UEFA Nations League', 'soccer', 'uefa.nations'],
  ['concacaf', 'football', 'CONCACAF Nations League', 'soccer', 'concacaf.nations'],
  ['nba', 'basketball', 'NBA', 'basketball', 'nba'],
  ['wnba', 'basketball', 'WNBA', 'basketball', 'wnba'],
  ['cbb', 'basketball', 'CBB', 'basketball', 'mens-college-basketball'],
  ['basketball-bundesliga', 'basketball', 'Basketball Bundesliga', 'basketball', 'ger.bbl'],
  ['australia-nbl', 'basketball', 'Australia NBL', 'basketball', 'nbl'],
  ['spain-liga-acb', 'basketball', 'Spain Liga ACB', 'basketball', 'esp.acb'],
  ['lnbp', 'basketball', 'LNBP', 'basketball', 'mex.lnbp'],
  ['france-lnb-elite', 'basketball', 'France LNB Elite', 'basketball', 'fra.elite'],
  ['euroleague', 'basketball', 'EuroLeague', 'basketball', ' eur.euroleague'],
  ['vtb-united-league', 'basketball', 'VTB United League', 'basketball', 'vtb'],
  ['denmark-basketligaen', 'basketball', 'Denmark Basketligaen', 'basketball', 'den.basketligaen'],
  ['slovenia-liga-oti', 'basketball', 'Slovenia Liga OTP Banka', 'basketball', 'slo.1'],
  ['slovakia-sbl', 'basketball', 'Slovakia SBL', 'basketball', 'svk.sbl'],
  ['hungary-nb-ia', 'basketball', 'Hungary NB I/A', 'basketball', 'hun.1'],
  ['france-elite-2', 'basketball', 'France Elite 2', 'basketball', 'fra.prob'],
  ['turkey-bsl', 'basketball', 'Turkey BSL', 'basketball', 'tur.bsl'],
  ['italy-lba-serie-a', 'basketball', 'Italy LBA Serie A', 'basketball', 'ita.lba'],
  ['lithuania-lkl', 'basketball', 'Lithuania LKL', 'basketball', 'ltu.lkl'],
  ['japan-b-league', 'basketball', 'Japan B.League', 'basketball', 'jpn.b1'],
  ['british-super-league', 'basketball', 'Super League Basketball', 'basketball', 'gbr.slb'],
  ['nfl', 'american-football', 'NFL', 'football', 'nfl'],
  ['college-football', 'american-football', 'College football', 'football', 'college-football'],
  ['mlb', 'baseball', 'MLB', 'baseball', 'mlb'],
  ['nhl', 'hockey', 'NHL', 'hockey', 'nhl'],
  ['pga', 'golf', 'PGA', 'golf', 'pga'],
  ['formula-1', 'motorsports', 'Formula 1', 'racing', 'f1'],
  ['ufc', 'mma', 'UFC', 'mma', 'ufc'],
  ['atp', 'tennis', 'ATP', 'tennis', 'atp'],
  ['wta', 'tennis', 'WTA', 'tennis', 'wta'],
];

// Explicit, reviewed source mappings for competitions that ESPN does not expose
// in its league metadata. Artwork is cached locally for development; access to
// a public URL is not a license to ship a third-party mark.
const curatedImages = {
  cbb: ['https://a.espncdn.com/redesign/assets/img/icons/NCAASports_MensBasketball.png', 'https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard', 'ESPN public sports metadata and image CDN'],
  'basketball-bundesliga': ['https://upload.wikimedia.org/wikipedia/commons/thumb/4/47/HauptlogoBARMER2BasketballBundesliga.png/330px-HauptlogoBARMER2BasketballBundesliga.png', 'https://commons.wikimedia.org/wiki/File:HauptlogoBARMER2BasketballBundesliga.png', 'Wikimedia Commons file page'],
  'australia-nbl': ['https://a.espncdn.com/i/teamlogos/leagues/500/nbl.png', 'https://site.api.espn.com/apis/site/v2/sports/basketball/nbl/scoreboard', 'ESPN public sports metadata and image CDN'],
  'spain-liga-acb': ['https://www.acb.com/docs/descarga/logos/logo_acb/JPG/acb_positivo.jpg', 'https://www.acb.com/', 'Liga ACB official website'],
  lnbp: ['https://media0.giphy.com/avatars/LNBP/6h1SpXq7TrHb.png', 'https://giphy.com/stickers/LNBPoficial-basketball-baloncesto-lnbp-2yvLzY6OjWN1dAiwJG', 'LNBP official GIPHY account artwork'],
  'france-lnb-elite': ['https://assets.altrstat.xyz/images/Basketball/Competition/317/logoBlack/md.png', 'https://www.lnb.fr/betclic-elite/', 'LNB official website competition artwork'],
  euroleague: ['https://hub.euroleague.tech/uploads/communication/2025-07-01-11-54/2025-07-01-11-54-8280.png', 'https://mediacentre.euroleague.net/mediacentre/en/press_releases/single/23410/no?app=2', 'EuroLeague official media centre'],
  'vtb-united-league': ['https://cdn.ruwiki.ru/ruwiki/files/thumb/b/b5/Logo_VTB_united_league.png/640px-Logo_VTB_united_league.png', 'https://ru.ruwiki.ru/wiki/Единая_лига_ВТБ', 'VTB United League mark; cached copy from Ruwiki, cross-checked against official logo page'],
  'denmark-basketligaen': ['https://basketligaen.dk/assets/logo-default--2uj1OHZ.png', 'https://basketligaen.dk/', 'Basketligaen official website'],
  'slovenia-liga-oti': ['https://pbs.twimg.com/profile_images/1833174803861172224/DKhZOMGx_400x400.jpg', 'https://x.com/LigaOTPbanka', 'Liga OTP Banka official social account'],
  'slovakia-sbl': ['https://r2.thesportsdb.com/images/media/league/badgearchive/2toztq1745498743.png', 'https://www.thesportsdb.com/season/5122-slovak-basketball-league/2024-2025', 'TheSportsDB league badge archive'],
  'hungary-nb-ia': ['https://mkosz.hu/img/bajnoksag/hun.png?v=2', 'https://mkosz.hu/bajnoksag/x2425/hun', 'Hungarian Basketball Federation official website'],
  'france-elite-2': ['https://assets.altrstat.xyz/images/Basketball/Competition/318/logoBlack/md.png', 'https://www.lnb.fr/elite-2/', 'LNB official website competition artwork'],
  'turkey-bsl': ['https://www.tofasspor.com/images/tbl.png', 'https://www.tofasspor.com/takim', 'Tofas Spor Kulubu official website'],
  'italy-lba-serie-a': ['https://www.legabasket.it/_next/static/immutable/media/LogoFlatDarkSisal.0gjv5aajaim7u.svg', 'https://www.legabasket.it/', 'Lega Basket Serie A official website'],
  'lithuania-lkl': ['https://r2.thesportsdb.com/images/media/league/badge/7nrqn21745083569.png', 'https://www.thesportsdb.com/league/4478-lithuanian-lkl', 'TheSportsDB league catalog'],
  'japan-b-league': ['https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/B.League_logo.svg/330px-B.League_logo.svg.png', 'https://commons.wikimedia.org/wiki/File:B.League_logo.svg', 'Wikimedia Commons file page'],
  'british-super-league': ['https://www.hoopsfix.com/wp-content/uploads/2024/08/Super-League-Basketball-Logo.png', 'https://www.hoopsfix.com/2024/08/super-league-basketball-reveals-new-logo/', 'Hoopsfix announcement of Super League Basketball brand identity'],
};

function imageType(bytes, contentType) {
  if (contentType.includes('image/png') && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (contentType.includes('image/jpeg') && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpg';
  if (contentType.includes('image/webp') && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (contentType.includes('image/svg+xml') && /<svg[\s>]/i.test(bytes.toString('utf8', 0, Math.min(bytes.length, 4096))) && !/<script\b|<foreignObject\b/i.test(bytes.toString('utf8'))) return 'svg';
  return null;
}

await fs.mkdir(outputDirectory, { recursive: true });
const manifest = {};
const failures = [];

for (const [id, sportId, label, sourceSport, sourceLeagueRaw] of competitions) {
  const sourceLeague = sourceLeagueRaw.trim();
  const endpoint = `https://site.api.espn.com/apis/site/v2/sports/${sourceSport}/${sourceLeague}/scoreboard`;
  try {
    const curated = curatedImages[id];
    let league = null;
    let imageHref = curated?.[0];
    const sourcePage = curated?.[1] || endpoint;
    const source = curated?.[2] || 'ESPN public sports metadata and image CDN';
    if (!imageHref) {
      const metadataResponse = await fetch(endpoint, { headers: { accept: 'application/json' } });
      if (!metadataResponse.ok) throw new Error(`metadata HTTP ${metadataResponse.status}`);
      const metadata = await metadataResponse.json();
      league = metadata.leagues?.[0];
      const image = league?.logos?.find(item => item.rel?.includes('default')) || league?.logos?.[0];
      if (!image?.href) throw new Error('no competition logo in metadata response');
      imageHref = image.href;
    }
    const imageUrl = new URL(imageHref);
    if (imageUrl.protocol !== 'https:') throw new Error('image URL must use HTTPS');
    const imageResponse = await fetch(imageUrl);
    if (!imageResponse.ok) throw new Error(`image HTTP ${imageResponse.status}`);
    const bytes = Buffer.from(await imageResponse.arrayBuffer());
    if (bytes.length < 32 || bytes.length > 1_000_000) throw new Error('image size outside expected bounds');
    const extension = imageType(bytes, imageResponse.headers.get('content-type') || '');
    if (!extension) throw new Error('unrecognized image format');
    const filename = `${id}.${extension}`;
    await fs.writeFile(path.join(outputDirectory, filename), bytes);
    manifest[id] = {
      id,
      sportId,
      name: label,
      asset: filename,
      source,
      sourcePage,
      sourceSport,
      sourceLeagueSlug: sourceLeague,
      sourceLeagueId: String(league?.id || ''),
      sourceImage: imageHref,
      sourceImageUpdatedAt: curated ? null : league?.logos?.find(item => item.href === imageHref)?.lastUpdated || null,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      fetchedAt: new Date().toISOString(),
      rightsStatus: 'review-required-third-party-mark',
    };
    console.log(`saved ${id}`);
  } catch (error) {
    failures.push({ id, name: label, endpoint, reason: error.message });
    console.log(`missing ${id}: ${error.message}`);
  }
}

await fs.writeFile(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Competition logo coverage: ${Object.keys(manifest).length}/${competitions.length}; unresolved ${failures.length}`);
if (failures.length) console.log(JSON.stringify(failures, null, 2));
