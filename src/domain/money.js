/**
 * ETB money is represented as integer minor units throughout the domain.
 * The UI may still display decimal ETB values, but domain calculations never
 * add or subtract floating-point wallet amounts.
 */
export const MINOR_UNITS_PER_ETB = 100;

export function toMinorUnits(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) throw new Error('Money amount must be finite.');
  return Math.round(value * MINOR_UNITS_PER_ETB);
}

export function fromMinorUnits(amountMinor) {
  if (!Number.isInteger(amountMinor)) throw new Error('Minor-unit money must be an integer.');
  return amountMinor / MINOR_UNITS_PER_ETB;
}

export function addMoney(...amountsMinor) {
  return amountsMinor.reduce((sum, amount) => {
    if (!Number.isInteger(amount)) throw new Error('Minor-unit money must be an integer.');
    return sum + amount;
  }, 0);
}

export function multiplyMoney(amountMinor, multiplier) {
  if (!Number.isInteger(amountMinor) || !Number.isFinite(Number(multiplier))) {
    throw new Error('Money multiplication requires an integer amount and finite multiplier.');
  }
  return Math.round(amountMinor * Number(multiplier));
}

export function formatMinorUnits(amountMinor, currency = 'ETB') {
  return `${currency} ${fromMinorUnits(amountMinor).toFixed(2)}`;
}

export function formatMoneyAmount(amount, locale = 'en-US') {
  const value = Number(amount);
  if (!Number.isFinite(value)) return '0.00';
  return value.toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Keep money fields easy to edit while preventing precision that the ETB
// ledger (integer cents) cannot represent.
export function normalizeMoneyInput(value) {
  const input = String(value ?? '').replace(/[^\d.]/g, '');
  const decimalIndex = input.indexOf('.');
  if (decimalIndex < 0) return input;
  const whole = input.slice(0, decimalIndex);
  const fraction = input.slice(decimalIndex + 1).replaceAll('.', '').slice(0, 2);
  return `${whole}.${fraction}`;
}

export function fixedMoneyInput(value) {
  const normalized = normalizeMoneyInput(value);
  if (!normalized || normalized === '.') return '';
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount.toFixed(2) : '';
}
