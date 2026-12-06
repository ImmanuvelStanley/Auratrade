// Shared FX conversion helpers for multi-currency paper trading, pending orders, and alerts.
// Rates represent units of native currency per 1 USD (kept in sync with client/src/utils/currencyUtils.js).

const CANONICAL_FX_RATES = {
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

const CURRENCY_SYMBOL_MAP = {
  USD: '$',
  INR: '₹',
  GBP: '£',
  EUR: '€',
  AED: 'AED ',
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

function inferCurrencyCode(symbol = '', fallback = 'USD') {
  const s = String(symbol || '').toUpperCase().trim();
  if (!s) return fallback;
  if (s.endsWith('.NS') || s.endsWith('.BO') || s.endsWith('.MCX') || ['RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'BHARTIARTL', 'SBIN', 'LT', 'ITC', 'HINDUNILVR', 'BAJFINANCE'].includes(s)) {
    return 'INR';
  }
  if (s.endsWith('.L')) return 'GBP';
  if (s.endsWith('.DE') || s.endsWith('.PA') || s.endsWith('.AS') || s.endsWith('.MI') || s.endsWith('.MC')) return 'EUR';
  if (s.endsWith('.T')) return 'JPY';
  if (s.endsWith('.HK')) return 'HKD';
  if (s.endsWith('.TO')) return 'CAD';
  if (s.endsWith('.AX')) return 'AUD';
  if (s.endsWith('.SW')) return 'CHF';
  if (s.endsWith('.KS')) return 'KRW';
  if (s.endsWith('.TW')) return 'TWD';
  if (s.endsWith('.SR')) return 'SAR';
  if (s.endsWith('.SA')) return 'BRL';
  if (s.endsWith('.SI')) return 'SGD';
  return fallback;
}

function normalizeCurrency(currency, symbol = '') {
  const raw = String(currency || '').toUpperCase().trim();
  if (raw && CANONICAL_FX_RATES[raw]) return raw;
  return inferCurrencyCode(symbol, 'USD');
}

function getCurrencyPrefix(currency, symbol = '') {
  const code = normalizeCurrency(currency, symbol);
  return CURRENCY_SYMBOL_MAP[code] || '$';
}

// Returns multiplier converting 1 unit of native currency into USD (e.g., INR -> ~0.010703 USD)
function getFxRateToUsd(currency, symbol = '') {
  const code = normalizeCurrency(currency, symbol);
  const unitsPerUsd = CANONICAL_FX_RATES[code] || 1.0;
  return unitsPerUsd > 0 ? (1 / unitsPerUsd) : 1.0;
}

function convertNativeToUsd(amount, currency, symbol = '') {
  const val = Number(amount);
  if (!Number.isFinite(val)) return 0;
  return val * getFxRateToUsd(currency, symbol);
}

module.exports = {
  CANONICAL_FX_RATES,
  CURRENCY_SYMBOL_MAP,
  inferCurrencyCode,
  normalizeCurrency,
  getCurrencyPrefix,
  getFxRateToUsd,
  convertNativeToUsd
};
