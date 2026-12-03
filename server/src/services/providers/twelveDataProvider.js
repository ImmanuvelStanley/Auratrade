/**
 * Twelve Data market data provider adapter.
 * Docs: https://twelvedata.com/docs
 */
function mapSymbolForTwelveData(sym) {
  if (!sym) return 'AAPL';
  const upper = String(sym).trim().toUpperCase();
  if (upper.endsWith('.NS')) return `${upper.slice(0, -3)}:NSE`;
  if (upper.endsWith('.BO')) return `${upper.slice(0, -3)}:BSE`;
  if (upper === 'GOLD') return 'XAU/USD';
  if (upper === 'SILVER') return 'XAG/USD';
  if (upper === 'USD/INR') return 'USD/INR';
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

  const price = parseFloat(d.close ?? d.price);
  if (!Number.isFinite(price) || price <= 0) {
    throw new Error(`Invalid Twelve Data price for ${tdSym}`);
  }

  const prevClose = parseFloat(d.previous_close);
  const change = parseFloat(d.change);
  const changePct = parseFloat(d.percent_change);
  const tsMs = d.timestamp ? Number(d.timestamp) * 1000 : Date.now();

  return {
    symbol,
    price: parseFloat(price.toFixed(2)),
    previousClose: Number.isFinite(prevClose) && prevClose > 0 ? parseFloat(prevClose.toFixed(2)) : parseFloat(price.toFixed(2)),
    dayHigh: Number.isFinite(parseFloat(d.high)) ? parseFloat(parseFloat(d.high).toFixed(2)) : undefined,
    dayLow: Number.isFinite(parseFloat(d.low)) ? parseFloat(parseFloat(d.low).toFixed(2)) : undefined,
    volume: Number.isFinite(parseInt(d.volume, 10)) ? parseInt(d.volume, 10) : undefined,
    change: Number.isFinite(change) ? parseFloat(change.toFixed(2)) : undefined,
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
