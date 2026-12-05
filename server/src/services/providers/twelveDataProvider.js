/**
 * Twelve Data market data provider adapter.
 * Docs: https://twelvedata.com/docs
 */
const TD_NSE_BARE_SYMBOLS = new Set([
  'RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'BHARTIARTL', 'SBIN', 'ITC', 'LT', 'MARUTI',
  'HINDALCO', 'HCLTECH', 'WIPRO', 'TATAMOTORS', 'BAJFINANCE', 'SUNPHARMA', 'AXISBANK', 'KOTAKBANK',
  'TITAN', 'ADANIENT', 'ADANIPORTS', 'ASIANPAINT', 'ULTRACEMCO', 'NTPC', 'ONGC', 'POWERGRID',
  'TATASTEEL', 'JSWSTEEL', 'M&M', 'TECHM', 'BAJAJFINSV', 'BAJAJ-AUTO', 'NESTLEIND', 'HINDUNILVR',
  'ZOMATO', 'ETERNAL', 'DMART', 'TRENT', 'HAL', 'BEL', 'DIXON', 'VEDL', 'PIDILITIND', 'SIEMENS',
  'ABB', 'COALINDIA', 'GRASIM', 'INDUSINDBK', 'CIPLA', 'DRREDDY', 'EICHERMOT', 'DIVISLAB',
  'BPCL', 'HEROMOTOCO', 'APOLLOHOSP', 'BRITANNIA', 'HDFCLIFE', 'SBILIFE', 'SHRIRAMFIN', 'TATACONSUM'
]);

const TD_SUFFIX_MAP = [
  ['.NS', ':NSE'],
  ['.BO', ':BSE'],
  ['.L', ':LSE'],
  ['.DE', ':XETR'],
  ['.PA', ':EPA'],
  ['.AS', ':AMS'],
  ['.SW', ':SIX'],
  ['.MC', ':BME'],
  ['.MI', ':MTA'],
  ['.T', ':TSE'],
  ['.HK', ':HKEX'],
  ['.AX', ':ASX'],
  ['.KS', ':KRX'],
  ['.TW', ':TWSE'],
  ['.TO', ':TSX'],
  ['.SA', ':BVMF'],
  ['.SR', ':Tadawul']
];

function roundTdPrice(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.abs(n) < 5 ? parseFloat(n.toFixed(4)) : parseFloat(n.toFixed(2));
}

function mapSymbolForTwelveData(sym) {
  if (!sym) return 'AAPL';
  const upper = String(sym).trim().toUpperCase();
  if (upper === 'BRK_B' || upper === 'BRK-B') return 'BRK.B';
  for (const [sfx, tdEx] of TD_SUFFIX_MAP) {
    if (upper.endsWith(sfx)) return `${upper.slice(0, -sfx.length)}${tdEx}`;
  }
  if (TD_NSE_BARE_SYMBOLS.has(upper)) return `${upper}:NSE`;
  if (upper === 'GOLD') return 'XAU/USD';
  if (upper === 'SILVER') return 'XAG/USD';
  if (upper === 'USD/INR' || upper === 'USDINR') return 'USD/INR';
  if (upper === 'EURUSD' || upper === 'EUR/USD') return 'EUR/USD';
  if (upper === 'USDJPY' || upper === 'USD/JPY') return 'USD/JPY';
  if (['BTC', 'ETH', 'SOL', 'XRP', 'ADA', 'DOGE', 'AVAX'].includes(upper)) {
    return `${upper}/USD`;
  }
  return upper;
}

async function getQuote(symbol, apiKey, http) {
  const token = String(apiKey || '').trim();
  if (!token) {
    throw new Error('Twelve Data API key is not configured.');
  }
  const tdSym = mapSymbolForTwelveData(symbol);
  const url = `https://api.twelvedata.com/quote?symbol=${encodeURIComponent(tdSym)}&apikey=${encodeURIComponent(token)}`;
  const res = await http.get(url);
  const d = res.data;

  if (!d || d.status === 'error' || d.code >= 400) {
    throw new Error(d?.message || `Twelve Data quote unavailable for ${tdSym}`);
  }

  const rawCurrency = String(d.currency || '').trim();
  const isPence = rawCurrency === 'GBp' || rawCurrency === 'GBX';
  const div = isPence ? 100 : 1;
  const currency = isPence ? 'GBP' : (rawCurrency || undefined);

  const price = parseFloat(d.close ?? d.price) / div;
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error(`Invalid Twelve Data price for ${tdSym}`);
  }

  const prevClose = parseFloat(d.previous_close) / div;
  const change = parseFloat(d.change) / div;
  const changePct = parseFloat(d.percent_change);
  const rawHigh = parseFloat(d.high) / div;
  const rawLow = parseFloat(d.low) / div;
  const raw52High = parseFloat(d.fifty_two_week?.high) / div;
  const raw52Low = parseFloat(d.fifty_two_week?.low) / div;
  const tsMs = d.timestamp ? Number(d.timestamp) * 1000 : Date.now();

  return {
    symbol,
    ...(currency ? { currency } : {}),
    price: roundTdPrice(price),
    previousClose: Number.isFinite(prevClose) && prevClose > 0 ? roundTdPrice(prevClose) : roundTdPrice(price),
    dayHigh: Number.isFinite(rawHigh) && rawHigh > 0 ? roundTdPrice(rawHigh) : undefined,
    dayLow: Number.isFinite(rawLow) && rawLow > 0 ? roundTdPrice(rawLow) : undefined,
    high52: Number.isFinite(raw52High) && raw52High > 0 ? roundTdPrice(raw52High) : undefined,
    low52: Number.isFinite(raw52Low) && raw52Low > 0 ? roundTdPrice(raw52Low) : undefined,
    volume: Number.isFinite(parseInt(d.volume, 10)) ? parseInt(d.volume, 10) : undefined,
    change: Number.isFinite(change) ? roundTdPrice(change) : undefined,
    changePercent: Number.isFinite(changePct) ? parseFloat(changePct.toFixed(2)) : undefined,
    timestamp: tsMs,
    asOf: new Date(tsMs).toISOString(),
    source: 'TwelveData-Live',
    isDelayed: false,
    delayMinutes: 0,
    isSimulated: false
  };
}

module.exports = {
  mapSymbolForTwelveData,
  getQuote
};
