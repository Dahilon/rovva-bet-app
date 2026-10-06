// How often to refresh market data. Mobile data is metered and slow, so polling stops when nobody is looking,
// slows on weak or data-saving connections, and relaxes when nothing is moving.
const BASE_MS = 10_000;
const MAX_MS = 60_000;

export function pollDelayMs({ hidden = false, online = true, replay = false, saveData = false, effectiveType = '', unchangedPolls = 0, quiet = false } = {}) {
  if (hidden || !online) return null;
  if (replay) return 1_000; // local replay tooling only
  let delay = BASE_MS;
  if (saveData || effectiveType === 'slow-2g' || effectiveType === '2g') delay = 30_000;
  else if (effectiveType === '3g') delay = 15_000;
  // Only back off when nothing is live and the user is not watching a single match, so live prices stay fresh.
  if (quiet) delay *= unchangedPolls >= 6 ? 3 : unchangedPolls >= 3 ? 2 : 1;
  return Math.min(delay, MAX_MS);
}
