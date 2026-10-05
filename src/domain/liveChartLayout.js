const LIVE_PLOT_SHARE = 0.75;

export function liveProbabilityVisibleRange(pointCount, previousVisibleDuration = null) {
  const last = Number(pointCount) - 1;
  if (!Number.isFinite(last) || last <= 0) return null;

  const previousDuration = Number(previousVisibleDuration);
  const visibleDuration = Number.isFinite(previousDuration) && previousDuration >= last
    ? previousDuration
    : last / LIVE_PLOT_SHARE;
  const dataShare = visibleDuration * LIVE_PLOT_SHARE;
  return { from: last - dataShare, to: last + visibleDuration * (1 - LIVE_PLOT_SHARE) };
}
