export const outcomeKeysFor = event => event.outcomeKeys || ['home', 'draw', 'away'].filter(key => Number(event.odds?.[key]) > 1);
export function impliedProbabilities(event) {
  const values = ['home', 'draw', 'away'].map(key => Number(event.odds?.[key]) > 1 ? 1 / Number(event.odds[key]) : 0);
  const sum = values.reduce((a, b) => a + b, 0);
  return values.map(value => sum && value ? value / sum * 100 : null);
}
export function participantAsset(event, outcome) {
  const asset = event?.participants?.find(p => p.side === outcome)?.asset;
  return asset?.verified && (/^https:\/\//.test(asset.url || '') || /^\/api\/team-assets\/[a-f0-9]{64}\.(png|jpg|webp)$/.test(asset.url || '')) ? asset.url : null;
}
export function eventOutcomeColors(event) {
  const fallback = { home: '#4168F7', draw: '#8F9AAD', away: '#EF4765' };
  for (const side of ['home', 'away']) {
    const color = event?.participants?.find(p => p.side === side)?.color;
    if (typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color)) fallback[side] = color;
  }
  return fallback;
}
