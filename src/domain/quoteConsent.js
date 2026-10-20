// Local exact-price policy; future supplier adapters must preserve this boundary.
export function assertReviewedQuote(quote, reviewed, now = Date.now()) {
  if (!quote?.id || !Number.isFinite(Number(quote.odds)) || Number(quote.odds) <= 1) throw new Error('Invalid quote. Your bet was not placed.');
  if (!Number.isFinite(Date.parse(quote.expiresAt)) || Date.parse(quote.expiresAt) <= now) throw new Error('Quote expired. Review your slip and try again.');
  if (quote.eventId !== reviewed.eventId || quote.outcome !== reviewed.outcome
    || ['marketId', 'selectionId'].some(key => quote[key] != null && String(quote[key]) !== String(reviewed[key]))) {
    throw new Error('Quote selection mismatch. Your bet was not placed.');
  }
  if (['suspended', 'closed', 'finished', 'unavailable'].includes(quote.status) || quote.available === false) throw new Error('Market unavailable. Your bet was not placed.');
  if (Number(quote.odds) !== Number(reviewed.odds)) {
    const error = new Error(`Odds changed from ${Number(reviewed.odds).toFixed(2)}x to ${Number(quote.odds).toFixed(2)}x. Review the updated price and press Buy again to confirm.`);
    error.code = 'PRICE_REVIEW_REQUIRED';
    error.offeredOdds = String(quote.odds);
    throw error;
  }
  return quote;
}
