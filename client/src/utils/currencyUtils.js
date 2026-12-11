// Shared FX rates and currency display helpers across charts, alerts, portfolios, and desks

export const CANONICAL_FX_RATES = {
  USD: 1.0,
  INR: 93.43,
  GBP: 0.79,
  EUR: 0.92,
  AED: 3.6725,
  SGD: 1.34,
  AUD: 1.54,
  CAD: 1.38,
  CHF: 0.89,
  JPY: 154.2,
  SAR: 3.75,
  CNY: 7.23,
  HKD: 7.78,
  TWD: 32.15,
  KRW: 1385.0,
  BRL: 5.75,
  KWD: 0.308,
  QAR: 3.64
};

export const CURRENCY_SYMBOL_MAP = {
  USD: '$',
  INR: '₹',
  GBP: '£',
  EUR: '€',
  AED: 'د.إ ',
  SGD: 'S$',
  AUD: 'A$',
  CAD: 'CA$',
  CHF: 'CHF ',
  JPY: '¥',
  SAR: 'SAR ',
  CNY: '¥',
  HKD: 'HK$',
  TWD: 'NT$',
  KRW: '₩',
  BRL: 'R$',
  KWD: 'KD ',
  QAR: 'QR '
};

export function inferCurrencyCode(symbol = '', fallback = 'USD') {
  const s = String(symbol || '').toUpperCase().trim();
  if (!s) return fallback;
  if (s === 'VIX' || s === 'INDIA VIX' || s === 'DXY' || s.startsWith('^')) return fallback;
  if (s.endsWith('.NS') || s.endsWith('.BO') || s.endsWith('.MCX') || s === 'RELIANCE' || s === 'TCS' || s === 'HDFCBANK' || s === 'INFY') {
    return 'INR';
  }
  if (s.endsWith('.L')) return 'GBP';
  if (s.endsWith('.DE') || s.endsWith('.PA')) return 'EUR';
  if (s.endsWith('.T')) return 'JPY';
  if (s.endsWith('.HK')) return 'HKD';
  if (s.endsWith('.TO')) return 'CAD';
  if (s.endsWith('.AX')) return 'AUD';
  if (s.endsWith('.SW')) return 'CHF';
  if (s.endsWith('.KS')) return 'KRW';
  return fallback;
}

export function getCurrencyPrefix(currency, symbol = '') {
  const s = String(symbol || '').toUpperCase().trim();
  if (s === 'VIX' || s === 'INDIA VIX' || s === 'DXY') return '';
  const code = String(currency || inferCurrencyCode(s, 'USD')).toUpperCase().trim();
  return CURRENCY_SYMBOL_MAP[code] || '$';
}

export function getFxRate(currencyCode = 'USD', liveFxRates = null) {
  const code = String(currencyCode || 'USD').toUpperCase().trim();
  if (liveFxRates && Number(liveFxRates[code]) > 0) {
    return Number(liveFxRates[code]);
  }
  return CANONICAL_FX_RATES[code] || 1.0;
}

export function formatMoneyWithCurrency(value, currency, symbol = '', decimals = 2) {
  const num = Number(value);
  const prefix = getCurrencyPrefix(currency, symbol);
  if (!Number.isFinite(num)) return `${prefix}0.00`;
  const abs = Math.abs(num);
  const formatted = abs >= 1000
    ? abs.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : abs.toFixed(decimals);
  return num < 0 ? `-${prefix}${formatted}` : `${prefix}${formatted}`;
}
