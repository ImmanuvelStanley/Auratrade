import React, { useMemo, useState, useEffect } from 'react';
import {
  TrendingUp,
  TrendingDown,
  BarChart3,
  Sparkles,
  Globe,
  ArrowUpRight,
  Zap,
  Activity
} from 'lucide-react';

function getCurr(currency = 'USD', symbol = '') {
  const s = String(symbol || '').toUpperCase();
  const c = String(currency || 'USD').toUpperCase();
  if (c === 'INR' || s.endsWith('.NS') || s.endsWith('.BO') || s.endsWith('.MCX') || s.includes('NIFTY') || s.includes('SENSEX')) return '₹';
  if (c === 'EUR') return '€';
  if (c === 'GBP') return '£';
  if (c === 'JPY' || c === 'CNY') return '¥';
  return '$';
}

function fmtPrice(val, currency = 'USD', symbol = '') {
  const n = Number(val);
  if (!Number.isFinite(n)) return '—';
  const cs = getCurr(currency, symbol);
  return `${cs}${n.toLocaleString(cs === '₹' ? 'en-IN' : 'en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtPct(val) {
  const n = Number(val || 0);
  return `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
}

function buildSparkPoints(seed = 1, negative = false, count = 22) {
  return Array.from({ length: count }, (_, i) => {
    const base = 36 - i * 0.95 + Math.sin(i * 1.9 + seed) * 3.6 + Math.sin(i * 0.55 + seed) * 4.4;
    const y = Math.max(4, Math.min(42, negative ? 46 - base : base));
    return `${((i * 100) / (count - 1)).toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
}

function buildOverviewSeries(periodKey, isPositive, basePrice) {
  const seedMap = { '1D': 1.1, '5D': 2.4, '1M': 3.7, '3M': 5.1, '1Y': 6.8 };
  const seed = seedMap[periodKey] || 1.1;
  const count = 48;
  const pts = [];
  for (let i = 0; i < count; i++) {
    const x = 44 + (i * 536) / (count - 1);
    const trend = isPositive ? -i * 1.45 : i * 1.15;
    const wave = Math.sin(i * 0.42 + seed) * 11 + Math.sin(i * 1.65 + seed) * 4.2;
    const rawY = (isPositive ? 128 : 54) + trend + wave;
    const y = Math.max(18, Math.min(144, rawY));
    pts.push({ x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) });
  }
  const poly = pts.map((p) => `${p.x},${p.y}`).join(' ');
  const last = pts[pts.length - 1];
  const step = Math.max(1, basePrice * (periodKey === '1D' ? 0.004 : periodKey === '1Y' ? 0.06 : 0.015));
  const yLabels = [0, 1, 2, 3, 4].map((idx) => {
    const val = basePrice + (2 - idx) * step;
    return val >= 1000 ? Math.round(val).toLocaleString('en-US') : val.toFixed(1);
  });
  const xLabelsMap = {
    '1D': ['09:15', '10:30', '11:45', '13:00', '14:15', '15:30'],
    '5D': ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Now'],
    '1M': ['W1', 'W2', 'W3', 'W4', 'Mid', 'Now'],
    '3M': ['M-3', 'M-2', 'M-1', 'Curr', 'Mid', 'Now'],
    '1Y': ['Q1', 'Q2', 'Q3', 'Q4', 'YTD', 'Now']
  };
  return { poly, last, yLabels, xLabels: xLabelsMap[periodKey] || xLabelsMap['1D'] };
}

export const ProMarketCommandBoard = React.memo(function ProMarketCommandBoard({
  quotes = {},
  rawCompanies = [],
  liveOverview = {},
  watchlistSymbols = [],
  onSelectSymbol,
  onSelectSector,
  onOpenAlertModal,
  onNavigateTab,
  onOpenAutoPredictor,
  onFocusScreener
}) {
  const [chartPeriod, setChartPeriod] = useState('1D');
  const [activeBenchmarkIdx, setActiveBenchmarkIdx] = useState(0);
  const [moverTab, setMoverTab] = useState('gainers'); // 'gainers' | 'losers' | 'watchlist'
  const [pulseSummary, setPulseSummary] = useState(null);

  useEffect(() => {
    let active = true;
    fetch('/api/stocks/market-pulse-summary')
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (active && json?.success && json?.data) {
          setPulseSummary(json.data);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  // Live Benchmark Indices strip (NIFTY 50, SENSEX, S&P 500)
  const benchmarks = useMemo(() => {
    const pick = (candidates, fallback) => {
      for (const sym of candidates) {
        if (quotes?.[sym]?.price) return { ...fallback, ...quotes[sym], displaySymbol: fallback.displaySymbol, targetSymbol: fallback.targetSymbol };
        const found = (rawCompanies || []).find((c) => String(c?.symbol || '').toUpperCase() === sym);
        if (found?.price) return { ...fallback, ...found, displaySymbol: fallback.displaySymbol, targetSymbol: fallback.targetSymbol };
      }
      return fallback;
    };

    return [
      pick(['^NSEI', 'NIFTY 50', 'NIFTY50'], {
        displaySymbol: 'NIFTY 50',
        targetSymbol: '^NSEI',
        price: 24856.35,
        changePercent: 0.82,
        currency: 'INR'
      }),
      pick(['^BSESN', 'SENSEX'], {
        displaySymbol: 'SENSEX',
        targetSymbol: '^BSESN',
        price: 81626.40,
        changePercent: 0.76,
        currency: 'INR'
      }),
      pick(['^GSPC', 'S&P 500', 'SPY'], {
        displaySymbol: 'S&P 500',
        targetSymbol: 'SPY',
        price: 5984.20,
        changePercent: 0.54,
        currency: 'USD'
      })
    ];
  }, [quotes, rawCompanies]);

  const activeBenchmark = benchmarks[activeBenchmarkIdx] || benchmarks[0];

  // Live Market Sentiment & Breadth
  const sentiment = useMemo(() => {
    if (liveOverview?.advancingCount !== undefined && liveOverview?.decliningCount !== undefined) {
      const adv = Number(liveOverview.advancingCount);
      const dec = Number(liveOverview.decliningCount);
      const tot = Math.max(1, adv + dec);
      const pct = Math.round((adv / tot) * 100);
      return {
        bullishPct: pct,
        advancing: adv,
        declining: dec,
        label: pct >= 60 ? 'Bullish' : pct >= 45 ? 'Neutral' : 'Cautious'
      };
    }
    if (pulseSummary?.sentiment) {
      const pct = pulseSummary.sentiment.bullishPct;
      return {
        ...pulseSummary.sentiment,
        label: pct >= 60 ? 'Bullish' : pct >= 45 ? 'Neutral' : 'Cautious'
      };
    }
    return { bullishPct: 68, advancing: 210, declining: 99, label: 'Bullish' };
  }, [liveOverview, pulseSummary]);

  // Live Sector Performance (from live companies merged with backend summary)
  const sectorRows = useMemo(() => {
    if (Array.isArray(rawCompanies) && rawCompanies.length > 0) {
      const map = new Map();
      for (const c of rawCompanies) {
        const sec = String(c?.sector || '').trim();
        if (!sec) continue;
        const q = quotes?.[String(c.symbol || '').toUpperCase()];
        const chg = Number(q?.changePercent ?? c.changePercent ?? 0);
        if (!map.has(sec)) map.set(sec, { sector: sec, sum: 0, count: 0 });
        const b = map.get(sec);
        b.sum += chg;
        b.count += 1;
      }
      const computed = Array.from(map.values())
        .filter((s) => s.count >= 2)
        .map((s) => ({
          sector: s.sector,
          avgChangePercent: Number((s.sum / s.count).toFixed(2)),
          count: s.count
        }))
        .sort((a, b) => b.avgChangePercent - a.avgChangePercent)
        .slice(0, 5);
      if (computed.length >= 3) return computed;
    }
    return (pulseSummary?.sectors || []).slice(0, 5);
  }, [rawCompanies, quotes, pulseSummary]);

  const maxAbsSector = useMemo(
    () => Math.max(1.2, ...sectorRows.map((s) => Math.abs(s.avgChangePercent))),
    [sectorRows]
  );

  // Live Top Movers & Watchlist Snapshot
  const moverList = useMemo(() => {
    const merged = (rawCompanies || []).map((c) => {
      const q = quotes?.[String(c?.symbol || '').toUpperCase()];
      return {
        symbol: c.symbol,
        name: c.name,
        price: Number(q?.price ?? c.price ?? 0),
        changePercent: Number(q?.changePercent ?? c.changePercent ?? 0),
        currency: q?.currency || c.currency || 'USD'
      };
    }).filter((c) => c.symbol && c.price > 0);

    if (moverTab === 'watchlist') {
      const watchSet = new Set((watchlistSymbols || []).map((s) => String(s).toUpperCase()));
      const list = merged.filter((c) => watchSet.has(String(c.symbol).toUpperCase())).slice(0, 4);
      if (list.length > 0) return list;
    }

    const sorted = [...merged].sort((a, b) => b.changePercent - a.changePercent);
    if (moverTab === 'losers') {
      return sorted.slice(-4).reverse();
    }
    return sorted.slice(0, 4);
  }, [rawCompanies, quotes, moverTab, watchlistSymbols]);

  const overviewChart = useMemo(
    () => buildOverviewSeries(chartPeriod, Number(activeBenchmark.changePercent || 0) >= 0, Number(activeBenchmark.price || 1000)),
    [chartPeriod, activeBenchmark.changePercent, activeBenchmark.price]
  );

  const topSector = sectorRows[0];
  const topAi = liveOverview?.topConviction || { symbol: 'NVDA', forecastGain: 14.2 };

  // Live Cross-Asset Macro & Commodities Pulse (Gold, Silver, USD/INR, VIX)
  const macroTiles = useMemo(() => {
    const lookup = (symbols, fallback) => {
      for (const sym of symbols) {
        const up = String(sym).toUpperCase();
        if (quotes?.[up]?.price) {
          return {
            ...fallback,
            price: Number(quotes[up].price),
            changePercent: Number(quotes[up].changePercent ?? fallback.changePercent)
          };
        }
        const found = (rawCompanies || []).find((c) => String(c?.symbol || '').toUpperCase() === up);
        if (found?.price) {
          return {
            ...fallback,
            price: Number(found.price),
            changePercent: Number(found.changePercent ?? fallback.changePercent)
          };
        }
      }
      return fallback;
    };

    const gold = lookup(['GOLD', 'GC=F', 'XAUUSD'], { label: 'Gold', symbol: 'GOLD', price: 3695.4, changePercent: 0.64, prefix: '$', decimals: 0 });
    const silver = lookup(['SILVER', 'SI=F', 'XAGUSD'], { label: 'Silver', symbol: 'SILVER', price: 44.85, changePercent: 0.92, prefix: '$', decimals: 2 });
    const usdInr = lookup(['USDINR', 'INR=X'], { label: 'USD / INR', symbol: 'USDINR', price: 84.45, changePercent: 0.12, prefix: '₹', decimals: 2 });
    const vix = lookup(['VIX', '^VIX'], { label: 'VIX', symbol: 'VIX', price: 15.24, changePercent: -1.85, prefix: '', decimals: 2 });

    return [
      { ...gold, onClick: () => (onNavigateTab ? onNavigateTab('gold-silver') : onSelectSymbol?.('GOLD')), title: 'Open Gold & Silver Bullion Desk' },
      { ...silver, onClick: () => (onNavigateTab ? onNavigateTab('gold-silver') : onSelectSymbol?.('SILVER')), title: 'Open Gold & Silver Bullion Desk' },
      { ...usdInr, onClick: () => (onNavigateTab ? onNavigateTab('nse-india') : onSelectSymbol?.('USDINR')), title: 'Open NSE India & INR FX Desk' },
      { ...vix, onClick: () => onSelectSymbol?.('VIX'), title: 'Inspect CBOE Volatility Index (VIX) Chart' }
    ];
  }, [quotes, rawCompanies, onNavigateTab, onSelectSymbol]);

  return (
    <section className="pro-command-board" aria-label="Institutional Market Overview and Intelligence">
      {/* Row 1: 4-Card Live Benchmark KPI Strip + Market Sentiment Semi-Circle Gauge */}
      <div className="pro-kpi-strip">
        {benchmarks.map((bm, idx) => {
          const isPos = Number(bm.changePercent || 0) >= 0;
          const isSelected = idx === activeBenchmarkIdx;
          return (
            <button
              key={bm.displaySymbol}
              type="button"
              className={`glass-card pro-kpi-card${isSelected ? ' is-selected' : ''}`}
              onClick={() => setActiveBenchmarkIdx(idx)}
              onDoubleClick={() => onSelectSymbol?.(bm.targetSymbol)}
              title={`Click to chart ${bm.displaySymbol} below • Double-click to open Workstation`}
            >
              <div className="pro-kpi-left">
                <span className="pro-kpi-name">{bm.displaySymbol}</span>
                <strong className="pro-kpi-price font-mono">
                  {fmtPrice(bm.price, bm.currency, bm.displaySymbol)}
                </strong>
                <span className={`pro-kpi-change font-mono ${isPos ? 'is-bull' : 'is-bear'}`}>
                  {isPos ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  {fmtPct(bm.changePercent)}
                </span>
              </div>
              <svg className={`pro-kpi-spark ${isPos ? 'is-bull' : 'is-bear'}`} viewBox="0 0 100 46" aria-hidden="true">
                <polyline
                  points={buildSparkPoints(idx + 1, !isPos)}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>
            </button>
          );
        })}

        {/* Card 4: Market Sentiment / Breadth Arc Gauge */}
        <div className="glass-card pro-sentiment-card">
          <div className="pro-sentiment-head">
            <span className="pro-kpi-name">Market Sentiment</span>
            <span className="pro-sentiment-sub font-mono">
              {sentiment.advancing}↑ / {sentiment.declining}↓
            </span>
          </div>
          <svg className="pro-sentiment-svg" viewBox="0 0 160 88" role="img" aria-label={`Market sentiment ${sentiment.bullishPct}% ${sentiment.label}`}>
            <path
              d="M 18 76 A 62 62 0 0 1 142 76"
              fill="none"
              stroke="var(--border-subtle)"
              strokeWidth="11"
              strokeLinecap="round"
            />
            <path
              d="M 18 76 A 62 62 0 0 1 142 76"
              fill="none"
              stroke={sentiment.bullishPct >= 50 ? 'var(--bull-green)' : 'var(--bear-red)'}
              strokeWidth="11"
              strokeLinecap="round"
              pathLength="100"
              strokeDasharray={`${Math.max(6, Math.min(100, sentiment.bullishPct))} 100`}
            />
            <text x="80" y="61" textAnchor="middle" fill="var(--text-primary)" fontSize="22" fontWeight="800" fontFamily="var(--font-mono)">
              {sentiment.bullishPct}%
            </text>
            <text
              x="80"
              y="79"
              textAnchor="middle"
              fill={sentiment.bullishPct >= 50 ? 'var(--bull-green)' : 'var(--bear-red)'}
              fontSize="11.5"
              fontWeight="700"
            >
              {sentiment.label}
            </text>
          </svg>
        </div>
      </div>

      {/* Row 2A: 3-Column Balanced Row (Market Overview | Sector Performance | AI Market Insights) */}
      <div className="pro-intel-row-primary">
        {/* Market Overview Interactive Area Chart Card */}
        <div className="glass-card pro-panel-card pro-overview-card">
          <div className="pro-panel-header">
            <div className="pro-panel-title-wrap">
              <BarChart3 size={15} className="pro-panel-icon" />
              <h2 className="pro-panel-title">Market Overview</h2>
            </div>
            <div className="pro-period-tabs" role="tablist" aria-label="Market overview timeframe">
              {['1D', '5D', '1M', '3M', '1Y'].map((p) => (
                <button
                  key={p}
                  type="button"
                  role="tab"
                  aria-selected={chartPeriod === p}
                  className={`pro-period-tab${chartPeriod === p ? ' is-active' : ''}`}
                  onClick={() => setChartPeriod(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div className="pro-overview-meta">
            <div className="pro-overview-meta-left">
              <span className="pro-overview-sym">{activeBenchmark.displaySymbol}</span>
              <strong className="pro-overview-val font-mono">
                {fmtPrice(activeBenchmark.price, activeBenchmark.currency, activeBenchmark.displaySymbol)}
              </strong>
              <span className={`pro-overview-delta font-mono ${Number(activeBenchmark.changePercent || 0) >= 0 ? 'is-bull' : 'is-bear'}`}>
                {fmtPct(activeBenchmark.changePercent)}
              </span>
            </div>
            <button
              type="button"
              className="pro-link-btn"
              onClick={() => onSelectSymbol?.(activeBenchmark.targetSymbol)}
            >
              <span>Full Chart</span>
              <ArrowUpRight size={13} />
            </button>
          </div>

          <svg className="pro-overview-svg" viewBox="0 0 600 172" role="img" aria-label={`${activeBenchmark.displaySymbol} ${chartPeriod} price trend`}>
            <defs>
              <linearGradient id="proOverviewAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={Number(activeBenchmark.changePercent || 0) >= 0 ? 'var(--bull-green)' : 'var(--bear-red)'}
                  stopOpacity="0.34"
                />
                <stop
                  offset="100%"
                  stopColor={Number(activeBenchmark.changePercent || 0) >= 0 ? 'var(--bull-green)' : 'var(--bear-red)'}
                  stopOpacity="0"
                />
              </linearGradient>
            </defs>
            {[22, 54, 86, 118, 148].map((y, i) => (
              <g key={y}>
                <line x1="44" y1={y} x2="582" y2={y} stroke="var(--border-subtle)" strokeDasharray="2 3" />
                <text x="0" y={y + 3} fill="var(--text-muted)" fontSize="9.5" fontFamily="var(--font-mono)">
                  {overviewChart.yLabels[i]}
                </text>
              </g>
            ))}
            <polygon points={`44,148 ${overviewChart.poly} 580,148`} fill="url(#proOverviewAreaGrad)" />
            <polyline
              points={overviewChart.poly}
              fill="none"
              stroke={Number(activeBenchmark.changePercent || 0) >= 0 ? 'var(--bull-green)' : 'var(--bear-red)'}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {overviewChart.last && (
              <circle
                cx={overviewChart.last.x}
                cy={overviewChart.last.y}
                r="4"
                fill={Number(activeBenchmark.changePercent || 0) >= 0 ? 'var(--bull-green)' : 'var(--bear-red)'}
                stroke="var(--bg-card)"
                strokeWidth="2"
              />
            )}
            {overviewChart.xLabels.map((lbl, i) => (
              <text
                key={lbl}
                x={44 + (i * 536) / (overviewChart.xLabels.length - 1)}
                y="166"
                textAnchor="middle"
                fill="var(--text-muted)"
                fontSize="9.5"
                fontFamily="var(--font-mono)"
              >
                {lbl}
              </text>
            ))}
          </svg>
        </div>

        {/* Sector Performance Live Bars Card */}
        <div className="glass-card pro-panel-card pro-sector-card">
          <div className="pro-panel-header">
            <div className="pro-panel-title-wrap">
              <Activity size={15} className="pro-panel-icon" />
              <h2 className="pro-panel-title">Sector Performance</h2>
            </div>
            <button
              type="button"
              className="pro-link-btn"
              onClick={() => {
                onSelectSector?.('all');
                onFocusScreener?.();
              }}
            >
              <span>All Sectors</span>
              <ArrowUpRight size={13} />
            </button>
          </div>

          <div className="pro-sector-list">
            {sectorRows.map((row) => {
              const isPos = row.avgChangePercent >= 0;
              const widthPct = Math.max(12, Math.min(100, (Math.abs(row.avgChangePercent) / maxAbsSector) * 100));
              return (
                <button
                  key={row.sector}
                  type="button"
                  className="pro-sector-row"
                  onClick={() => {
                    onSelectSector?.(row.sector);
                    onFocusScreener?.();
                  }}
                  title={`Filter Stock Screener by ${row.sector}`}
                >
                  <span className="pro-sector-name">{row.sector}</span>
                  <div className="pro-sector-track">
                    <span
                      className={`pro-sector-fill ${isPos ? 'is-bull' : 'is-bear'}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                  <span className={`pro-sector-pct font-mono ${isPos ? 'is-bull' : 'is-bear'}`}>
                    {fmtPct(row.avgChangePercent)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* AI Market Insights */}
        <div className="glass-card pro-panel-card pro-ai-card">
          <div className="pro-panel-header">
            <div className="pro-panel-title-wrap">
              <Sparkles size={15} className="pro-panel-icon" />
              <h2 className="pro-panel-title">AI Market Insights</h2>
            </div>
            <span className="pro-ai-pill">AI</span>
          </div>

          <ul className="pro-ai-points">
            <li>
              <TrendingUp size={13} className="is-bull" />
              <span>
                Session breadth is <strong>{sentiment.label} ({sentiment.bullishPct}%)</strong> across {sentiment.advancing + sentiment.declining} live assets.
              </span>
            </li>
            {topSector && (
              <li>
                <Zap size={13} className="pro-accent-icon" />
                <span>
                  <strong>{topSector.sector}</strong> leads momentum at <strong>{fmtPct(topSector.avgChangePercent)}</strong> average move.
                </span>
              </li>
            )}
            <li>
              <Sparkles size={13} className="pro-accent-icon" />
              <span>
                Top 30D model pick: <strong>{topAi.symbol}</strong> (+{Math.abs(Number(topAi.forecastGain || 14.2)).toFixed(1)}% projected upside).
              </span>
            </li>
          </ul>

          <button
            type="button"
            className="btn btn-primary pro-wide-btn"
            onClick={() => (onOpenAutoPredictor ? onOpenAutoPredictor() : onSelectSymbol?.(topAi.symbol))}
          >
            <span>Generate Full Analysis</span>
            <ArrowUpRight size={14} />
          </button>
        </div>
      </div>

      {/* Row 2B: Balanced 2-Column Strip (Top Movers / Watchlist | Quick Actions) */}
      <div className="pro-intel-row-secondary">
        <div className="glass-card pro-panel-card pro-movers-card">
          <div className="pro-panel-header">
            <div className="pro-panel-title-wrap">
              <TrendingUp size={15} className="pro-panel-icon" />
              <h2 className="pro-panel-title">Top Movers</h2>
            </div>
            <div className="pro-period-tabs" role="tablist" aria-label="Top movers filter">
              {[
                { id: 'gainers', label: 'Gainers' },
                { id: 'losers', label: 'Losers' },
                { id: 'watchlist', label: 'Watchlist' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={moverTab === t.id}
                  className={`pro-period-tab${moverTab === t.id ? ' is-active' : ''}`}
                  onClick={() => setMoverTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pro-movers-grid">
            {moverList.map((item) => {
              const isPos = item.changePercent >= 0;
              return (
                <button
                  key={item.symbol}
                  type="button"
                  className="pro-mover-chip"
                  onClick={() => onSelectSymbol?.(item.symbol)}
                  title={`Open ${item.symbol} in Workstation`}
                >
                  <div className="pro-mover-top">
                    <div className="pro-mover-ident">
                      <span className="pro-mover-coin">{String(item.symbol).slice(0, 1)}</span>
                      <span className="pro-mover-sym">{item.symbol}</span>
                    </div>
                    <span className={`pro-mover-pct font-mono ${isPos ? 'is-bull' : 'is-bear'}`}>
                      {fmtPct(item.changePercent)}
                    </span>
                  </div>
                  <div className="pro-mover-bottom">
                    <span className="pro-mover-px font-mono">{fmtPrice(item.price, item.currency, item.symbol)}</span>
                    <ArrowUpRight size={12} className="pro-mover-arrow" />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="glass-card pro-panel-card pro-actions-card">
          <div className="pro-panel-header">
            <div className="pro-panel-title-wrap">
              <Globe size={14} className="pro-panel-icon" />
              <h2 className="pro-panel-title">Macro &amp; Commodities</h2>
            </div>
            <span className="pro-macro-live-tag font-mono">
              <span className="pro-macro-live-dot" />
              LIVE
            </span>
          </div>
          <div className="pro-quick-grid pro-quick-grid--four">
            {macroTiles.map((item) => {
              const isPos = Number(item.changePercent || 0) >= 0;
              const formattedVal = `${item.prefix}${Number(item.price || 0).toLocaleString('en-US', {
                minimumFractionDigits: item.decimals,
                maximumFractionDigits: item.decimals
              })}`;
              return (
                <button
                  key={item.symbol}
                  type="button"
                  className="pro-quick-tile pro-macro-tile"
                  onClick={item.onClick}
                  title={item.title}
                >
                  <span className="pro-macro-label">{item.label}</span>
                  <strong className="pro-macro-val font-mono">{formattedVal}</strong>
                  <span className={`pro-macro-chg font-mono ${isPos ? 'is-bull' : 'is-bear'}`}>
                    {fmtPct(item.changePercent)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
});

export default ProMarketCommandBoard;
