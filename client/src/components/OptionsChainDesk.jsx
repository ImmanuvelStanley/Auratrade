import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Activity,
  RefreshCw,
  Search,
  Sliders,
  ShieldAlert,
  TrendingUp,
  TrendingDown,
  Target,
  BarChart3,
  ArrowUpRight,
  Layers
} from 'lucide-react';
import { ModernSelect } from './ModernSelect';

const US_PRESETS = [
  { symbol: 'NVDA', label: 'NVDA' },
  { symbol: 'AAPL', label: 'AAPL' },
  { symbol: 'SPY', label: 'SPY' },
  { symbol: 'QQQ', label: 'QQQ' },
  { symbol: 'TSLA', label: 'TSLA' },
  { symbol: 'MSFT', label: 'MSFT' }
];

const IN_PRESETS = [
  { symbol: '^NSEI', label: 'NIFTY 50' },
  { symbol: '^NSEBANK', label: 'BANK NIFTY' },
  { symbol: 'RELIANCE.NS', label: 'RELIANCE' },
  { symbol: 'HDFCBANK.NS', label: 'HDFCBANK' },
  { symbol: 'TCS.NS', label: 'TCS' },
  { symbol: 'INFY.NS', label: 'INFY' }
];

function fmtCompactOi(n) {
  const v = Number(n || 0);
  if (v >= 1000000) return `${(v / 1000000).toFixed(2)}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
  return String(Math.round(v));
}

function PayoffChart({ spot, strike, callLtp, putLtp, strategy, lotSize, currencyPrefix }) {
  const points = useMemo(() => {
    const low = Math.max(0.01, Math.min(spot * 0.84, strike * 0.92));
    const high = Math.max(spot * 1.16, strike * 1.08);
    const steps = 40;
    const arr = [];
    for (let i = 0; i <= steps; i++) {
      const px = low + ((high - low) * i) / steps;
      let perShare = 0;
      if (strategy === 'LONG_CALL') perShare = Math.max(0, px - strike) - callLtp;
      else if (strategy === 'SHORT_CALL') perShare = callLtp - Math.max(0, px - strike);
      else if (strategy === 'LONG_PUT') perShare = Math.max(0, strike - px) - putLtp;
      else if (strategy === 'SHORT_PUT') perShare = putLtp - Math.max(0, strike - px);
      else if (strategy === 'LONG_STRADDLE') perShare = Math.max(0, px - strike) + Math.max(0, strike - px) - (callLtp + putLtp);
      arr.push({ px, pnl: perShare * lotSize });
    }
    return arr;
  }, [spot, strike, callLtp, putLtp, strategy, lotSize]);

  const width = 560;
  const height = 132;
  const padX = 16;
  const padY = 14;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const pnls = points.map((p) => p.pnl);
  const maxPnl = Math.max(1, ...pnls);
  const minPnl = Math.min(-1, ...pnls);
  const span = Math.max(1, maxPnl - minPnl);
  const lowPx = points[0]?.px || spot * 0.84;
  const highPx = points[points.length - 1]?.px || spot * 1.16;
  const pxSpan = Math.max(0.01, highPx - lowPx);

  const toX = (px) => padX + ((px - lowPx) / pxSpan) * plotW;
  const toY = (pnl) => padY + (1 - (pnl - minPnl) / span) * plotH;
  const zeroY = toY(0);
  const spotX = toX(spot);

  const lineD = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(p.px).toFixed(1)} ${toY(p.pnl).toFixed(1)}`).join(' ');
  const posFillD = `${lineD} L ${toX(highPx).toFixed(1)} ${zeroY.toFixed(1)} L ${toX(lowPx).toFixed(1)} ${zeroY.toFixed(1)} Z`;

  return (
    <div className="opt-payoff-svg-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="opt-payoff-svg">
        <defs>
          <clipPath id="opt-clip-pos">
            <rect x="0" y="0" width={width} height={Math.max(0, zeroY)} />
          </clipPath>
          <clipPath id="opt-clip-neg">
            <rect x="0" y={Math.max(0, zeroY)} width={width} height={Math.max(0, height - zeroY)} />
          </clipPath>
        </defs>
        <line x1={padX} y1={zeroY} x2={width - padX} y2={zeroY} stroke="var(--border-dashed)" strokeDasharray="4 3" strokeWidth="1" />
        <line x1={spotX} y1={padY} x2={spotX} y2={height - padY} stroke="#efc66d" strokeDasharray="3 3" strokeWidth="1.2" />
        <path d={posFillD} fill="rgba(16, 185, 129, 0.2)" clipPath="url(#opt-clip-pos)" />
        <path d={posFillD} fill="rgba(244, 63, 94, 0.18)" clipPath="url(#opt-clip-neg)" />
        <path d={lineD} fill="none" stroke="#10b981" strokeWidth="2.2" clipPath="url(#opt-clip-pos)" vectorEffect="non-scaling-stroke" />
        <path d={lineD} fill="none" stroke="#f43f5e" strokeWidth="2.2" clipPath="url(#opt-clip-neg)" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="opt-payoff-axis font-mono">
        <span>{currencyPrefix}{lowPx.toFixed(0)} (-16%)</span>
        <span className="opt-accent-gold" style={{ fontWeight: 700 }}>Spot {currencyPrefix}{spot.toFixed(2)}</span>
        <span>{currencyPrefix}{highPx.toFixed(0)} (+16%)</span>
      </div>
    </div>
  );
}

export function OptionsChainDesk({
  defaultSymbol = 'NVDA',
  isActive = true,
  onSelectSymbol,
  onOpenTradeModal
}) {
  const [symbol, setSymbol] = useState(defaultSymbol || 'NVDA');
  const [presetRegion, setPresetRegion] = useState(() =>
    IN_PRESETS.some((p) => p.symbol === (defaultSymbol || 'NVDA')) ? 'IN' : 'US'
  );
  const [searchInput, setSearchInput] = useState('');
  const [selectedExpiry, setSelectedExpiry] = useState('');
  const [strikeDepth, setStrikeDepth] = useState(8);
  const [showFullGreeks, setShowFullGreeks] = useState(true);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedStrike, setSelectedStrike] = useState(null);
  const [payoffStrategy, setPayoffStrategy] = useState('LONG_CALL');
  const fetchAbortRef = useRef(null);

  const fetchChain = useCallback(async (targetSym, expiry = '', depth = 8) => {
    if (fetchAbortRef.current) fetchAbortRef.current.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (expiry) params.set('expiry', expiry);
      params.set('strikes', String(depth));
      const res = await fetch(`/api/stocks/options-chain/${encodeURIComponent(targetSym)}?${params.toString()}`, {
        signal: controller.signal
      });
      const json = await res.json();
      if (controller.signal.aborted) return;
      if (!json.success) throw new Error(json.error || 'Failed to load options chain');
      setData(json);
      setSelectedExpiry(json.selectedExpiry?.date || '');
      setSelectedStrike((prev) => {
        if (prev && json.chain?.some((r) => r.strike === prev)) return prev;
        return json.analytics?.atmStrike || json.chain?.[Math.floor((json.chain?.length || 1) / 2)]?.strike || null;
      });
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err.message || 'Unable to load options chain right now.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!isActive) return;
    fetchChain(symbol, selectedExpiry, strikeDepth);
    return () => {
      if (fetchAbortRef.current) fetchAbortRef.current.abort();
    };
  }, [isActive, symbol, strikeDepth, fetchChain]);

  const handleSelectUnderlying = (nextSym) => {
    const clean = String(nextSym || '').toUpperCase().trim();
    if (!clean) return;
    if (IN_PRESETS.some((p) => p.symbol === clean) || clean.endsWith('.NS') || clean.startsWith('^NSE')) {
      setPresetRegion('IN');
    } else if (US_PRESETS.some((p) => p.symbol === clean)) {
      setPresetRegion('US');
    }
    setSelectedExpiry('');
    setSelectedStrike(null);
    setSymbol(clean);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    handleSelectUnderlying(searchInput.trim());
    setSearchInput('');
  };

  const handleSelectExpiry = (dateStr) => {
    setSelectedExpiry(dateStr);
    fetchChain(symbol, dateStr, strikeDepth);
  };

  const chainRows = data?.chain || [];
  const analytics = data?.analytics || {};
  const currPrefix = data?.currencyPrefix || '$';
  const lotSize = Number(data?.lotSize || 100);
  const maxOi = useMemo(() => {
    let m = 1;
    for (const r of chainRows) {
      m = Math.max(m, Number(r.call?.oi || 0), Number(r.put?.oi || 0));
    }
    return m;
  }, [chainRows]);

  const activeRow = useMemo(() => {
    if (!chainRows.length) return null;
    return chainRows.find((r) => r.strike === selectedStrike) || chainRows.find((r) => r.isAtm) || chainRows[0];
  }, [chainRows, selectedStrike]);

  const inspectorMetrics = useMemo(() => {
    if (!activeRow) return null;
    const K = activeRow.strike;
    const cLtp = Number(activeRow.call?.ltp || 0);
    const pLtp = Number(activeRow.put?.ltp || 0);
    if (payoffStrategy === 'LONG_CALL') {
      return {
        label: `Long ${K} Call`,
        premiumPerShare: cLtp,
        lotCost: cLtp * lotSize,
        breakeven: `${currPrefix}${(K + cLtp).toFixed(2)}`,
        maxProfit: 'Unlimited',
        maxLoss: `${currPrefix}${(cLtp * lotSize).toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
        greeks: activeRow.call
      };
    }
    if (payoffStrategy === 'SHORT_CALL') {
      return {
        label: `Short ${K} Call`,
        premiumPerShare: cLtp,
        lotCost: cLtp * lotSize,
        breakeven: `${currPrefix}${(K + cLtp).toFixed(2)}`,
        maxProfit: `${currPrefix}${(cLtp * lotSize).toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
        maxLoss: 'Unlimited',
        greeks: {
          delta: -(activeRow.call?.delta || 0),
          gamma: -(activeRow.call?.gamma || 0),
          theta: -(activeRow.call?.theta || 0),
          vega: -(activeRow.call?.vega || 0)
        }
      };
    }
    if (payoffStrategy === 'LONG_PUT') {
      return {
        label: `Long ${K} Put`,
        premiumPerShare: pLtp,
        lotCost: pLtp * lotSize,
        breakeven: `${currPrefix}${Math.max(0, K - pLtp).toFixed(2)}`,
        maxProfit: `${currPrefix}${Math.max(0, (K - pLtp) * lotSize).toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
        maxLoss: `${currPrefix}${(pLtp * lotSize).toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
        greeks: activeRow.put
      };
    }
    if (payoffStrategy === 'SHORT_PUT') {
      return {
        label: `Short ${K} Put`,
        premiumPerShare: pLtp,
        lotCost: pLtp * lotSize,
        breakeven: `${currPrefix}${Math.max(0, K - pLtp).toFixed(2)}`,
        maxProfit: `${currPrefix}${(pLtp * lotSize).toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
        maxLoss: `${currPrefix}${Math.max(0, (K - pLtp) * lotSize).toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
        greeks: {
          delta: -(activeRow.put?.delta || 0),
          gamma: -(activeRow.put?.gamma || 0),
          theta: -(activeRow.put?.theta || 0),
          vega: -(activeRow.put?.vega || 0)
        }
      };
    }
    const straddle = cLtp + pLtp;
    return {
      label: `Long ${K} Straddle`,
      premiumPerShare: straddle,
      lotCost: straddle * lotSize,
      breakeven: `${currPrefix}${Math.max(0, K - straddle).toFixed(2)} / ${currPrefix}${(K + straddle).toFixed(2)}`,
      maxProfit: 'Unlimited',
      maxLoss: `${currPrefix}${(straddle * lotSize).toLocaleString('en-US', { maximumFractionDigits: 2 })}`,
      greeks: {
        delta: parseFloat(((activeRow.call?.delta || 0) + (activeRow.put?.delta || 0)).toFixed(3)),
        gamma: parseFloat(((activeRow.call?.gamma || 0) + (activeRow.put?.gamma || 0)).toFixed(4)),
        theta: parseFloat(((activeRow.call?.theta || 0) + (activeRow.put?.theta || 0)).toFixed(2)),
        vega: parseFloat(((activeRow.call?.vega || 0) + (activeRow.put?.vega || 0)).toFixed(2))
      }
    };
  }, [activeRow, payoffStrategy, lotSize, currPrefix]);

  return (
    <div className="opt-desk-shell motion-entry">
      {/* Header & Underlying Switcher */}
      <div className="glass-card opt-hero-card">
        <div className="opt-hero-top">
          <div className="opt-hero-title-group">
            <div className="opt-hero-icon">
              <Layers size={19} />
            </div>
            <div>
              <div className="opt-hero-title-row">
                <h1>Options Chain &amp; Derivatives Desk</h1>
                {data?.provenance?.badge && (
                  <span className={`opt-prov-badge font-mono ${data.provenance.isLiveChain ? 'is-live' : 'is-model'}`}>
                    {data.provenance.badge}
                  </span>
                )}
              </div>
              <p className="opt-hero-sub">
                US Equity Options &amp; NSE F&amp;O Chain · Black-Scholes Greeks (Δ, Γ, Θ, ν), Put-Call Ratio, Max Pain &amp; Expiry Payoff Simulator
              </p>
            </div>
          </div>

          <div className="opt-hero-actions">
            <form onSubmit={handleSearchSubmit} className="opt-search-form">
              <Search size={14} className="opt-search-ico" />
              <input
                type="text"
                className="opt-search-input font-mono"
                placeholder="Search AMD, NIFTY, TCS..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary opt-search-go">Load</button>
            </form>
            <button
              type="button"
              className="btn btn-secondary opt-refresh-btn"
              onClick={() => fetchChain(symbol, selectedExpiry, strikeDepth)}
              disabled={loading}
              title="Refresh Options Chain"
            >
              <RefreshCw size={14} className={loading ? 'spin-icon' : ''} />
            </button>
          </div>
        </div>

        {/* Clean Unified Command Deck: Market Toggle + Active Presets | ModernSelect Controls */}
        <div className="opt-deck-bar">
          <div className="opt-deck-left">
            <div className="opt-seg-group font-mono" role="tablist" aria-label="Options Market">
              <button
                type="button"
                role="tab"
                aria-selected={presetRegion === 'US'}
                className={presetRegion === 'US' ? 'is-active' : ''}
                onClick={() => {
                  setPresetRegion('US');
                  if (!US_PRESETS.some((p) => p.symbol === symbol)) handleSelectUnderlying(US_PRESETS[0].symbol);
                }}
              >
                US Options
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={presetRegion === 'IN'}
                className={presetRegion === 'IN' ? 'is-active' : ''}
                onClick={() => {
                  setPresetRegion('IN');
                  if (!IN_PRESETS.some((p) => p.symbol === symbol)) handleSelectUnderlying(IN_PRESETS[0].symbol);
                }}
              >
                NSE F&amp;O
              </button>
            </div>

            <div className="opt-preset-group">
              {(presetRegion === 'IN' ? IN_PRESETS : US_PRESETS).map((p) => (
                <button
                  key={p.symbol}
                  type="button"
                  onClick={() => handleSelectUnderlying(p.symbol)}
                  className={`opt-preset-pill font-mono ${symbol === p.symbol ? 'is-active' : ''}`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="opt-deck-right">
            <ModernSelect
              variant="field"
              align="right"
              className="font-mono"
              ariaLabel="Options Expiry Date"
              menuTitle="Contract Expiry"
              menuWidth={218}
              style={{ minWidth: '176px', height: '36px' }}
              value={selectedExpiry || (data?.expirations?.[0]?.date || '')}
              onChange={(val) => handleSelectExpiry(val)}
              options={(data?.expirations || []).map((ex) => ({
                value: ex.date,
                label: ex.label,
                shortLabel: `${ex.label} · ${ex.dte}D`,
                badge: `${ex.dte}D`
              }))}
            />

            <ModernSelect
              variant="field"
              align="right"
              className="font-mono"
              ariaLabel="Strike Depth"
              menuTitle="Strike Range"
              menuWidth={154}
              style={{ minWidth: '124px', height: '36px' }}
              value={strikeDepth}
              onChange={(val) => setStrikeDepth(Number(val))}
              options={[
                { value: 6, label: '±6 Strikes' },
                { value: 8, label: '±8 Strikes' },
                { value: 12, label: '±12 Strikes' }
              ]}
            />

            <button
              type="button"
              onClick={() => setShowFullGreeks((v) => !v)}
              className={`btn btn-secondary opt-greeks-btn font-mono ${showFullGreeks ? 'is-active' : ''}`}
              style={{ height: '36px' }}
            >
              <Sliders size={13} />
              <span>{showFullGreeks ? 'Full Greeks' : 'Compact'}</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="glass-card" style={{ padding: '1rem 1.2rem', color: 'var(--bear-red)', borderColor: 'rgba(244, 63, 94, 0.35)' }}>
          {error}
        </div>
      )}

      {/* 6-Card Institutional Derivatives Telemetry Strip */}
      <div className="opt-kpi-grid">
        <div className="glass-card opt-kpi-card">
          <div className="opt-kpi-head">
            <span>{data?.name || symbol} Spot</span>
            <Activity size={14} style={{ color: '#efc66d' }} />
          </div>
          <div className="opt-kpi-val font-mono">
            {data ? `${currPrefix}${Number(data.spot).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
          </div>
          <div className="opt-kpi-sub font-mono">
            <span className={(data?.changePercent || 0) >= 0 ? 'text-bull' : 'text-bear'}>
              {(data?.changePercent || 0) >= 0 ? '+' : ''}{Number(data?.changePercent || 0).toFixed(2)}%
            </span>
            <span>· Lot {lotSize}</span>
          </div>
        </div>

        <div className="glass-card opt-kpi-card">
          <div className="opt-kpi-head">
            <span>Put-Call Ratio (PCR)</span>
            <BarChart3 size={14} style={{ color: 'var(--accent-cyan)' }} />
          </div>
          <div className="opt-kpi-val font-mono">
            {analytics.pcrOi !== undefined ? analytics.pcrOi.toFixed(2) : '—'}
          </div>
          <div className="opt-kpi-sub">
            <span className={analytics.pcrOi >= 1.05 ? 'text-bull' : analytics.pcrOi <= 0.78 ? 'text-bear' : ''}>
              {analytics.pcrSentiment || 'Calculating…'}
            </span>
          </div>
        </div>

        <div className="glass-card opt-kpi-card">
          <div className="opt-kpi-head">
            <span>Max Pain Strike</span>
            <Target size={14} style={{ color: '#efc66d' }} />
          </div>
          <div className="opt-kpi-val font-mono">
            {analytics.maxPainStrike ? `${currPrefix}${analytics.maxPainStrike.toLocaleString('en-US')}` : '—'}
          </div>
          <div className="opt-kpi-sub font-mono">
            {analytics.maxPainDiffPct !== undefined
              ? `${analytics.maxPainDiffPct >= 0 ? '+' : ''}${analytics.maxPainDiffPct}% vs spot`
              : 'Min buyer payout'}
          </div>
        </div>

        <div className="glass-card opt-kpi-card">
          <div className="opt-kpi-head">
            <span>ATM IV &amp; Implied Move</span>
            <ShieldAlert size={14} style={{ color: 'var(--warning-amber)' }} />
          </div>
          <div className="opt-kpi-val font-mono">
            {analytics.atmIvPct !== undefined ? `${analytics.atmIvPct.toFixed(1)}%` : '—'}
          </div>
          <div className="opt-kpi-sub font-mono">
            ±{analytics.expectedMovePct || 0}% ({currPrefix}{analytics.expectedMoveAbs || 0})
          </div>
        </div>

        <div className="glass-card opt-kpi-card">
          <div className="opt-kpi-head">
            <span>Call Wall (Resistance)</span>
            <TrendingDown size={14} style={{ color: 'var(--bear-red)' }} />
          </div>
          <div className="opt-kpi-val font-mono text-bear">
            {analytics.callWall ? `${currPrefix}${analytics.callWall.strike.toLocaleString('en-US')}` : '—'}
          </div>
          <div className="opt-kpi-sub font-mono">
            OI: {fmtCompactOi(analytics.callWall?.oi)} contracts
          </div>
        </div>

        <div className="glass-card opt-kpi-card">
          <div className="opt-kpi-head">
            <span>Put Wall (Support)</span>
            <TrendingUp size={14} style={{ color: 'var(--bull-green)' }} />
          </div>
          <div className="opt-kpi-val font-mono text-bull">
            {analytics.putWall ? `${currPrefix}${analytics.putWall.strike.toLocaleString('en-US')}` : '—'}
          </div>
          <div className="opt-kpi-sub font-mono">
            OI: {fmtCompactOi(analytics.putWall?.oi)} contracts
          </div>
        </div>
      </div>

      {/* Interactive Option Payoff & Greeks Inspector */}
      {activeRow && inspectorMetrics && (
        <div className="glass-card opt-inspector-card">
          <div className="opt-inspector-head">
            <div>
              <h3 className="opt-inspector-title">
                Payoff &amp; Greeks Inspector · Strike <span className="font-mono">{currPrefix}{activeRow.strike}</span>
              </h3>
              <span className="opt-inspector-sub">
                Click any strike in the chain below to inspect its expiry payoff profile, breakeven, and Greeks (1 lot = {lotSize} units)
              </span>
            </div>
            <div className="opt-inspector-leg-btns font-mono">
              {[
                { id: 'LONG_CALL', label: 'Long Call' },
                { id: 'SHORT_CALL', label: 'Short Call' },
                { id: 'LONG_PUT', label: 'Long Put' },
                { id: 'SHORT_PUT', label: 'Short Put' },
                { id: 'LONG_STRADDLE', label: 'Straddle' }
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPayoffStrategy(s.id)}
                  className={payoffStrategy === s.id ? 'is-active' : ''}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="opt-inspector-body">
            <PayoffChart
              spot={Number(data?.spot || activeRow.strike)}
              strike={activeRow.strike}
              callLtp={Number(activeRow.call?.ltp || 0)}
              putLtp={Number(activeRow.put?.ltp || 0)}
              strategy={payoffStrategy}
              lotSize={lotSize}
              currencyPrefix={currPrefix}
            />

            <div className="opt-inspector-stats">
              <div className="opt-stat-grid font-mono">
                <div className="opt-stat-cell">
                  <span>Strategy</span>
                  <strong>{inspectorMetrics.label}</strong>
                </div>
                <div className="opt-stat-cell">
                  <span>1-Lot Value</span>
                  <strong>{currPrefix}{inspectorMetrics.lotCost.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong>
                </div>
                <div className="opt-stat-cell">
                  <span>Breakeven</span>
                  <strong className="opt-accent-gold">{inspectorMetrics.breakeven}</strong>
                </div>
                <div className="opt-stat-cell">
                  <span>Max Profit / Loss</span>
                  <strong>{inspectorMetrics.maxProfit} / {inspectorMetrics.maxLoss}</strong>
                </div>
                <div className="opt-stat-cell">
                  <span>Delta (Δ)</span>
                  <strong>{Number(inspectorMetrics.greeks?.delta || 0).toFixed(3)}</strong>
                </div>
                <div className="opt-stat-cell">
                  <span>Gamma (Γ)</span>
                  <strong>{Number(inspectorMetrics.greeks?.gamma || 0).toFixed(4)}</strong>
                </div>
                <div className="opt-stat-cell">
                  <span>Theta (Θ / day)</span>
                  <strong className={Number(inspectorMetrics.greeks?.theta || 0) >= 0 ? 'text-bull' : 'text-bear'}>
                    {Number(inspectorMetrics.greeks?.theta || 0).toFixed(2)}
                  </strong>
                </div>
                <div className="opt-stat-cell">
                  <span>Vega (ν / 1% IV)</span>
                  <strong>{Number(inspectorMetrics.greeks?.vega || 0).toFixed(2)}</strong>
                </div>
              </div>

              <div className="opt-inspector-cta">
                {onSelectSymbol && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => onSelectSymbol(data?.symbol || symbol)}
                    style={{ fontSize: '0.75rem', padding: '0.4rem 0.75rem' }}
                  >
                    <span>Open Spot Chart</span>
                    <ArrowUpRight size={13} />
                  </button>
                )}
                {onOpenTradeModal && (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => onOpenTradeModal(data?.symbol || symbol)}
                    style={{ fontSize: '0.75rem', padding: '0.4rem 0.85rem' }}
                  >
                    <span>Paper Trade Underlying</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Symmetric CALLS | STRIKE | PUTS Options Chain T-Table */}
      <div className="glass-card opt-table-card">
        <div className="opt-table-banner">
          <span className="opt-side-tag is-call font-mono">CALLS (CE)</span>
          <span className="opt-center-note font-mono">
            {data?.symbol || symbol} · {data?.selectedExpiry?.label || 'Expiry'} ({data?.selectedExpiry?.dte || '—'} DTE) · Spot {currPrefix}{data?.spot || '—'}
          </span>
          <span className="opt-side-tag is-put font-mono">PUTS (PE)</span>
        </div>

        <div className="opt-table-scroll">
          <table className="opt-chain-table font-mono">
            <thead>
              <tr>
                <th>OI</th>
                <th>Vol</th>
                <th>IV%</th>
                {showFullGreeks && <th>Δ</th>}
                {showFullGreeks && <th>Θ</th>}
                <th>Bid / Ask</th>
                <th>Call LTP</th>
                <th className="opt-strike-th">STRIKE</th>
                <th>Put LTP</th>
                <th>Bid / Ask</th>
                {showFullGreeks && <th>Θ</th>}
                {showFullGreeks && <th>Δ</th>}
                <th>IV%</th>
                <th>Vol</th>
                <th>OI</th>
              </tr>
            </thead>
            <tbody>
              {loading && chainRows.length === 0 ? (
                <tr>
                  <td colSpan={showFullGreeks ? 15 : 11} style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
                    Computing live Black-Scholes options chain for {symbol}…
                  </td>
                </tr>
              ) : chainRows.map((row) => {
                const callOiPct = Math.min(100, Math.round((Number(row.call?.oi || 0) / maxOi) * 100));
                const putOiPct = Math.min(100, Math.round((Number(row.put?.oi || 0) / maxOi) * 100));
                const isSelected = activeRow?.strike === row.strike;
                return (
                  <tr
                    key={row.strike}
                    className={`opt-row ${row.isAtm ? 'is-atm' : ''} ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setSelectedStrike(row.strike)}
                  >
                    {/* CALL SIDE */}
                    <td className={`opt-oi-cell is-call ${row.call?.itm ? 'is-itm-call' : ''}`}>
                      <span className="opt-oi-bar is-call" style={{ width: `${callOiPct}%` }} />
                      <span className="opt-oi-val">{fmtCompactOi(row.call?.oi)}</span>
                    </td>
                    <td className={row.call?.itm ? 'is-itm-call' : ''}>{fmtCompactOi(row.call?.volume)}</td>
                    <td className={row.call?.itm ? 'is-itm-call' : ''}>{Number(row.call?.iv || 0).toFixed(1)}%</td>
                    {showFullGreeks && <td className={row.call?.itm ? 'is-itm-call' : ''}>{Number(row.call?.delta || 0).toFixed(2)}</td>}
                    {showFullGreeks && <td className={`opt-muted ${row.call?.itm ? 'is-itm-call' : ''}`}>{Number(row.call?.theta || 0).toFixed(2)}</td>}
                    <td className={`opt-muted ${row.call?.itm ? 'is-itm-call' : ''}`}>
                      {Number(row.call?.bid || 0).toFixed(2)}/{Number(row.call?.ask || 0).toFixed(2)}
                    </td>
                    <td
                      className={`opt-ltp-cell is-call ${row.call?.itm ? 'is-itm-call' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedStrike(row.strike);
                        setPayoffStrategy('LONG_CALL');
                      }}
                    >
                      {currPrefix}{Number(row.call?.ltp || 0).toFixed(2)}
                    </td>

                    {/* CENTER STRIKE */}
                    <td className="opt-strike-td">
                      <span>{currPrefix}{row.strike.toLocaleString('en-US')}</span>
                      {row.isAtm && <span className="opt-atm-tag">ATM</span>}
                    </td>

                    {/* PUT SIDE */}
                    <td
                      className={`opt-ltp-cell is-put ${row.put?.itm ? 'is-itm-put' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedStrike(row.strike);
                        setPayoffStrategy('LONG_PUT');
                      }}
                    >
                      {currPrefix}{Number(row.put?.ltp || 0).toFixed(2)}
                    </td>
                    <td className={`opt-muted ${row.put?.itm ? 'is-itm-put' : ''}`}>
                      {Number(row.put?.bid || 0).toFixed(2)}/{Number(row.put?.ask || 0).toFixed(2)}
                    </td>
                    {showFullGreeks && <td className={`opt-muted ${row.put?.itm ? 'is-itm-put' : ''}`}>{Number(row.put?.theta || 0).toFixed(2)}</td>}
                    {showFullGreeks && <td className={row.put?.itm ? 'is-itm-put' : ''}>{Number(row.put?.delta || 0).toFixed(2)}</td>}
                    <td className={row.put?.itm ? 'is-itm-put' : ''}>{Number(row.put?.iv || 0).toFixed(1)}%</td>
                    <td className={row.put?.itm ? 'is-itm-put' : ''}>{fmtCompactOi(row.put?.volume)}</td>
                    <td className={`opt-oi-cell is-put ${row.put?.itm ? 'is-itm-put' : ''}`}>
                      <span className="opt-oi-bar is-put" style={{ width: `${putOiPct}%` }} />
                      <span className="opt-oi-val">{fmtCompactOi(row.put?.oi)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {data?.provenance?.note && (
          <div className="opt-footnote">
            <span>{data.provenance.note}</span>
            <span className="font-mono">r = {data.riskFreeRatePct}% · Educational Derivatives Analytics</span>
          </div>
        )}
      </div>
    </div>
  );
}
export default OptionsChainDesk;
