// Decimal bookmaker odds imply a probability, not an executable sale quote.
export function positionValuation(bet, event) {
  const entryOdds = Number(bet.odds);
  const odds = Number(event?.odds?.[bet.outcome]);
  const entry = entryOdds > 1 && Number.isFinite(entryOdds) ? 1 / entryOdds : null;
  const quoteUnavailable = event?.marketAvailable === false || ['settled', 'finished', 'cancelled', 'suspended', 'stale', 'unavailable'].includes(event?.marketStatus);
  const now = odds > 1 && Number.isFinite(odds) && !quoteUnavailable && !['settled', 'finished', 'cancelled', 'suspended'].includes(event?.status) ? 1 / odds : null;
  const payout = Number(bet.potentialReturn);
  const current = now !== null && Number.isFinite(payout) && payout >= 0 ? Math.round(payout * now * 100) / 100 : null;
  const profit = current === null ? null : Math.round((current - Number(bet.stake)) * 100) / 100;
  return { entry, now, currentOdds: now === null ? null : odds, current, profit, percent: profit !== null && Number(bet.stake) > 0 ? profit / Number(bet.stake) * 100 : null };
}
