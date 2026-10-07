// How often to refresh market data. Mobile data is metered and slow, so polling stops when nobody is looking,
// slows on weak or data-saving connections, and relaxes when nothing is moving.
const BASE_MS = 10_000;
const MAX_MS = 60_000;

export function pollDelayMs({ hidden = false, online = true, replay = false, saveData = false, effectiveType = '', unchangedPolls = 0, quiet = false, baseMs = BASE_MS } = {}) {
  if (hidden || !online) return null;
  if (replay) return 1_000; // local replay tooling only
  let delay = baseMs;
  if (saveData || effectiveType === 'slow-2g' || effectiveType === '2g') delay = baseMs * 3;
  else if (effectiveType === '3g') delay = baseMs * 1.5;
  // Only back off when nothing is live and the user is not watching a single match, so live prices stay fresh.
  if (quiet) delay *= unchangedPolls >= 6 ? 3 : unchangedPolls >= 3 ? 2 : 1;
  return Math.min(delay, MAX_MS);
}
