// Accepted ticket terms, never current market odds. ETB values for display only.
export const isSettledBetStatus = status => ['won', 'lost', 'void', 'cancelled', 'cashed_out', 'corrected'].includes(status);

export function settlementReturn(bet) {
  if (bet.status === 'won') return Number(bet.potentialReturn);
  if (['void', 'cancelled'].includes(bet.status)) return Number(bet.stake);
  if (bet.status === 'cashed_out') return Number(bet.returnedAmount);
  return 0;
}
