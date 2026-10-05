export function eventMarketSelectionState({ settlement, isWinner, unavailable, label, odds }) {
  const price = Number(odds);
  const disabled = Boolean(settlement || unavailable || !(price > 1));
  let buttonLabel;

  if (settlement?.status === 'void') buttonLabel = 'Void';
  else if (settlement) buttonLabel = isWinner ? '✓ Winner' : 'Closed';
  else if (unavailable) buttonLabel = 'Unavailable';
  else buttonLabel = `${label} ${price.toFixed(2)}`;

  return { disabled, buttonLabel };
}
