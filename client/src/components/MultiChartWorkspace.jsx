import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Maximize2,
  Crosshair,
  ShoppingCart,
  RefreshCw,
  Columns2,
  LayoutGrid,
  Activity
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { getCurrencyPrefix } from '../utils/currencyUtils';

const RANGES = ['1D', '1W', '1M', '1Y', '5Y'];

function computeEma(values, period) {
  const out = new Array(values.length).fill(null);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let sum = 0;
  for (let i = 0; i < period; i++) sum += values[i];
  let ema = sum / period;
  out[period - 1] = ema;
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function pearsonCorrelation(seriesA, seriesB) {
  if (!Array.isArray(seriesA) || !Array.isArray(seriesB)) return null;
  const len = Math.min(seriesA.length, seriesB.length);
  if (len < 10) return null;
  const a = seriesA.slice(-len);
  const b = seriesB.slice(-len);
  const rA = [];
  const rB = [];
  for (let i = 1; i < len; i++) {
    if (a[i - 1] > 0 && b[i - 1] > 0) {
      rA.push((a[i] - a[i - 1]) / a[i - 1]);
      rB.push((b[i] - b[i - 1]) / b[i - 1]);
    }
  }
  const n = rA.length;
  if (n < 6) return null;
  const meanA = rA.reduce((s, v) => s + v, 0) / n;
  const meanB = rB.reduce((s, v) => s + v, 0) / n;
  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let i = 0; i < n; i++) {
    const da = rA[i] - meanA;
    const db = rB[i] - meanB;
    cov += da * db;
    varA += da * da;
    varB += db * db;
  }
  const denom = Math.sqrt(varA * varB);
  if (denom < 1e-10) return null;
  return parseFloat(Math.max(-1, Math.min(1, cov / denom)).toFixed(2));
}

function MultiChartPane({
  pane,
  syncFrac,
  syncCrosshair,
  onHoverFrac,
  onUpdatePane,
  onBarsLoaded,
  onMaximize,
  onOpenTradeModal,
  isQuad
}) {
  const { quotes } = useSocket();
  const [bars, setBars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tickerDraft, setTickerDraft] = useState(pane.symbol);
  const [localHoverFrac, setLocalHoverFrac] = useState(null);
  const abortRef = useRef(null);

  useEffect(() => {
    setTickerDraft(pane.symbol);
  }, [pane.symbol]);

  const loadHistory = useCallback(async () => {
    if (abortRef.current) abortRef.current.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    try {
      const res = await fetch(
        `/api/stocks/history/${encodeURIComponent(pane.symbol)}?range=${encodeURIComponent(pane.range)}`,
        { signal: ctrl.signal }
      );
      const json = await res.json();
      if (ctrl.signal.aborted) return;
      const raw = Array.isArray(json.candles) ? json.candles : [];
      const normalized = raw.slice(-90).map((b, idx) => {
        const ts = b.timestamp ?? (typeof b.time === 'number' && b.time < 1e12 ? b.time * 1000 : Date.parse(b.time)) ?? (Date.now() - (raw.length - idx) * 86400000);
        const close = Number(b.close ?? b.price ?? 100);
        const open = Number(b.open ?? close);
        return {
          ts,
          label: pane.range === '1D'
            ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            : new Date(ts).toISOString().slice(0, 10),
          open,
          high: Math.max(open, close, Number(b.high ?? close)),
          low: Math.min(open, close, Number(b.low ?? close)),
          close
        };
      });
      setBars(normalized);
      onBarsLoaded?.(pane.id, pane.symbol, normalized.map((x) => x.close));
    } catch (err) {
      if (err?.name !== 'AbortError') setBars([]);
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, [pane.id, pane.symbol, pane.range, onBarsLoaded]);

  useEffect(() => {
    loadHistory();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [loadHistory]);

  const liveQ = quotes?.[pane.symbol];
  const currPrefix = getCurrencyPrefix(liveQ?.currency, pane.symbol);
  const lastBar = bars[bars.length - 1];
  const firstBar = bars[0];
  const livePrice = Number(liveQ?.price ?? lastBar?.close ?? 0);
  const periodChangePct = firstBar && firstBar.close > 0 && lastBar
    ? ((lastBar.close - firstBar.close) / firstBar.close) * 100
    : Number(liveQ?.changePercent || 0);
  const isUp = periodChangePct >= 0;

  const activeFrac = syncCrosshair ? syncFrac : localHoverFrac;
  const hoverIdx = activeFrac !== null && bars.length > 0
    ? Math.max(0, Math.min(bars.length - 1, Math.round(activeFrac * (bars.length - 1))))
    : null;
  const hoverBar = hoverIdx !== null ? bars[hoverIdx] : null;

  const closes = useMemo(() => bars.map((b) => b.close), [bars]);
  const ema9 = useMemo(() => (pane.showEma ? computeEma(closes, 9) : []), [closes, pane.showEma]);
  const ema21 = useMemo(() => (pane.showEma ? computeEma(closes, 21) : []), [closes, pane.showEma]);

  const width = 520;
  const height = isQuad ? 210 : 285;
  const padX = 12;
  const padY = 14;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const minPx = bars.length ? Math.min(...bars.map((b) => b.low)) * 0.994 : 0;
  const maxPx = bars.length ? Math.max(...bars.map((b) => b.high)) * 1.006 : 1;
  const span = Math.max(0.01, maxPx - minPx);
  const stepX = plotW / Math.max(1, bars.length);
  const toX = (i) => padX + (bars.length <= 1 ? plotW / 2 : (i / (bars.length - 1)) * plotW);
  const toY = (v) => padY + (1 - (v - minPx) / span) * plotH;

  const areaPath = useMemo(() => {
    if (bars.length < 2) return { line: '', area: '' };
    const line = bars.map((b, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(b.close).toFixed(1)}`).join(' ');
    const area = `${line} L ${toX(bars.length - 1).toFixed(1)} ${height - padY} L ${padX} ${height - padY} Z`;
    return { line, area };
  }, [bars, minPx, maxPx, height]);

  const makeLine = (arr) => {
    const pts = [];
    for (let i = 0; i < arr.length; i++) {
      if (arr[i] !== null && arr[i] !== undefined) {
        pts.push(`${pts.length === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(arr[i]).toFixed(1)}`);
      }
    }
    return pts.join(' ');
  };

  const handleSvgMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    if (syncCrosshair) onHoverFrac(frac);
    else setLocalHoverFrac(frac);
  };

  const handleSvgLeave = () => {
    if (syncCrosshair) onHoverFrac(null);
    else setLocalHoverFrac(null);
  };

  const submitTicker = (e) => {
    e.preventDefault();
    const clean = tickerDraft.trim().toUpperCase();
    if (clean && clean !== pane.symbol) {
      onUpdatePane(pane.id, { symbol: clean });
    }
  };

  return (
    <div className="glass-card mc-pane-card">
      <div className="mc-pane-head">
        <div className="mc-pane-left">
          <form onSubmit={submitTicker} className="mc-ticker-form">
            <input
              type="text"
              className="mc-ticker-input font-mono"
              value={tickerDraft}
              onChange={(e) => setTickerDraft(e.target.value.toUpperCase())}
              onBlur={submitTicker}
              aria-label={`Pane ${pane.id} symbol`}
            />
          </form>
          <span className="mc-pane-price font-mono">
            {livePrice > 0 ? `${currPrefix}${livePrice.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
          </span>
          <span className={`mc-pane-chg font-mono ${isUp ? 'text-bull' : 'text-bear'}`}>
            {isUp ? '+' : ''}{periodChangePct.toFixed(2)}%
          </span>
        </div>

        <div className="mc-pane-controls">
          <div className="mc-range-pills font-mono">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                className={pane.range === r ? 'is-active' : ''}
                onClick={() => onUpdatePane(pane.id, { range: r })}
              >
                {r}
              </button>
            ))}
          </div>
          <button
            type="button"
            className={`mc-mini-btn font-mono ${pane.chartType === 'candle' ? 'is-active' : ''}`}
            onClick={() => onUpdatePane(pane.id, { chartType: pane.chartType === 'candle' ? 'area' : 'candle' })}
            title="Toggle Candles / Area"
          >
            {pane.chartType === 'candle' ? 'OHLC' : 'Area'}
          </button>
          <button
            type="button"
            className={`mc-mini-btn font-mono ${pane.showEma ? 'is-active' : ''}`}
            onClick={() => onUpdatePane(pane.id, { showEma: !pane.showEma })}
            title="Toggle EMA 9 / 21"
          >
            EMA
          </button>
          {onOpenTradeModal && (
            <button
              type="button"
              className="mc-mini-btn"
              onClick={() => onOpenTradeModal(pane.symbol)}
              title={`Paper Trade ${pane.symbol}`}
            >
              <ShoppingCart size={12} />
            </button>
          )}
          <button
            type="button"
            className="mc-mini-btn"
            onClick={() => onMaximize(pane.symbol)}
            title="Open Full Single Chart"
          >
            <Maximize2 size={12} />
          </button>
        </div>
      </div>

      {/* Hover OHLC Readout Strip */}
      <div className="mc-ohlc-strip font-mono">
        {hoverBar ? (
          <>
            <span>{hoverBar.label}</span>
            <span>O {currPrefix}{hoverBar.open.toFixed(2)}</span>
            <span>H {currPrefix}{hoverBar.high.toFixed(2)}</span>
            <span>L {currPrefix}{hoverBar.low.toFixed(2)}</span>
            <strong className={hoverBar.close >= hoverBar.open ? 'text-bull' : 'text-bear'}>
              C {currPrefix}{hoverBar.close.toFixed(2)}
            </strong>
          </>
        ) : (
          <>
            <span>{pane.range} Window ({bars.length} bars)</span>
            <span>L {currPrefix}{minPx.toFixed(2)} · H {currPrefix}{maxPx.toFixed(2)}</span>
          </>
        )}
      </div>

      <div className="mc-svg-container">
        {loading && bars.length === 0 ? (
          <div className="mc-pane-loading">Loading {pane.symbol} ({pane.range})…</div>
        ) : (
          <svg
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            className="mc-pane-svg"
            style={{ height: `${height}px` }}
            onMouseMove={handleSvgMove}
            onMouseLeave={handleSvgLeave}
          >
            <defs>
              <linearGradient id={`mc-grad-${pane.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isUp ? '#10b981' : '#f43f5e'} stopOpacity="0.22" />
                <stop offset="100%" stopColor={isUp ? '#10b981' : '#f43f5e'} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {[0.25, 0.5, 0.75].map((f) => (
              <line key={f} x1={padX} y1={padY + plotH * f} x2={width - padX} y2={padY + plotH * f} stroke="var(--border-subtle)" strokeDasharray="3 4" strokeWidth="1" />
            ))}

            {pane.chartType === 'area' ? (
              <>
                <path d={areaPath.area} fill={`url(#mc-grad-${pane.id})`} />
                <path d={areaPath.line} fill="none" stroke={isUp ? '#10b981' : '#f43f5e'} strokeWidth="2" vectorEffect="non-scaling-stroke" />
              </>
            ) : (
              bars.map((b, i) => {
                const x = toX(i);
                const bull = b.close >= b.open;
                const col = bull ? '#10b981' : '#f43f5e';
                const cw = Math.max(2, Math.min(7, stepX * 0.6));
                const yO = toY(b.open);
                const yC = toY(b.close);
                return (
                  <g key={i}>
                    <line x1={x} y1={toY(b.high)} x2={x} y2={toY(b.low)} stroke={col} strokeWidth="1.1" />
                    <rect x={x - cw / 2} y={Math.min(yO, yC)} width={cw} height={Math.max(1.4, Math.abs(yC - yO))} fill={col} rx="0.8" />
                  </g>
                );
              })
            )}

            {pane.showEma && (
              <>
                <path d={makeLine(ema9)} fill="none" stroke="#efc66d" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
                <path d={makeLine(ema21)} fill="none" stroke="#818cf8" strokeWidth="1.3" vectorEffect="non-scaling-stroke" />
              </>
            )}

            {/* Synchronized Crosshair Vertical & Horizontal Guides */}
            {hoverIdx !== null && hoverBar && (
              <>
                <line
                  x1={toX(hoverIdx)}
                  y1={padY}
                  x2={toX(hoverIdx)}
                  y2={height - padY}
                  stroke="#efc66d"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
                <line
                  x1={padX}
                  y1={toY(hoverBar.close)}
                  x2={width - padX}
                  y2={toY(hoverBar.close)}
                  stroke="rgba(239, 198, 109, 0.45)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle cx={toX(hoverIdx)} cy={toY(hoverBar.close)} r="4" fill="#efc66d" stroke="#0c1016" strokeWidth="1.5" />
              </>
            )}
          </svg>
        )}
      </div>
    </div>
  );
}

export function MultiChartWorkspace({
  layout = 'quad', // 'split' | 'quad'
  activeSymbol = 'NVDA',
  onChangeLayout,
  onMaximizeSymbol,
  onOpenTradeModal
}) {
  const [syncCrosshair, setSyncCrosshair] = useState(true);
  const [syncFrac, setSyncFrac] = useState(null);
  const [seriesByPane, setSeriesByPane] = useState({});
  const [panes, setPanes] = useState(() => [
    { id: 1, symbol: activeSymbol || 'NVDA', range: '1D', chartType: 'candle', showEma: true },
    { id: 2, symbol: activeSymbol || 'NVDA', range: '1W', chartType: 'candle', showEma: true },
    { id: 3, symbol: activeSymbol || 'NVDA', range: '1M', chartType: 'area', showEma: true },
    { id: 4, symbol: activeSymbol || 'NVDA', range: '1Y', chartType: 'area', showEma: true }
  ]);

  const applyPreset = (presetId) => {
    const sym = activeSymbol || 'NVDA';
    if (presetId === 'mtf') {
      setPanes([
        { id: 1, symbol: sym, range: '1D', chartType: 'candle', showEma: true },
        { id: 2, symbol: sym, range: '1W', chartType: 'candle', showEma: true },
        { id: 3, symbol: sym, range: '1M', chartType: 'area', showEma: true },
        { id: 4, symbol: sym, range: '1Y', chartType: 'area', showEma: true }
      ]);
    } else if (presetId === 'us_tech') {
      setPanes([
        { id: 1, symbol: 'NVDA', range: '1M', chartType: 'candle', showEma: true },
        { id: 2, symbol: 'AAPL', range: '1M', chartType: 'candle', showEma: true },
        { id: 3, symbol: 'SPY', range: '1M', chartType: 'area', showEma: true },
        { id: 4, symbol: 'QQQ', range: '1M', chartType: 'area', showEma: true }
      ]);
    } else if (presetId === 'india') {
      setPanes([
        { id: 1, symbol: '^NSEI', range: '1M', chartType: 'candle', showEma: true },
        { id: 2, symbol: 'RELIANCE.NS', range: '1M', chartType: 'candle', showEma: true },
        { id: 3, symbol: 'HDFCBANK.NS', range: '1M', chartType: 'area', showEma: true },
        { id: 4, symbol: 'TCS.NS', range: '1M', chartType: 'area', showEma: true }
      ]);
    } else if (presetId === 'macro') {
      setPanes([
        { id: 1, symbol: 'GOLD', range: '1M', chartType: 'candle', showEma: true },
        { id: 2, symbol: 'SILVER', range: '1M', chartType: 'candle', showEma: true },
        { id: 3, symbol: 'SPY', range: '1M', chartType: 'area', showEma: true },
        { id: 4, symbol: 'BTC-USD', range: '1M', chartType: 'area', showEma: true }
      ]);
    }
  };

  const handleUpdatePane = useCallback((id, patch) => {
    setPanes((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  const handleBarsLoaded = useCallback((id, symbol, closes) => {
    setSeriesByPane((prev) => ({ ...prev, [id]: { symbol, closes } }));
  }, []);

  const visiblePanes = layout === 'split' ? panes.slice(0, 2) : panes;

  // Compute live pairwise Pearson correlation across distinct assets currently displayed
  const correlations = useMemo(() => {
    const entries = visiblePanes
      .map((p) => seriesByPane[p.id])
      .filter((e) => e && e.symbol && Array.isArray(e.closes) && e.closes.length >= 10);
    const pairs = [];
    const seen = new Set();
    for (let i = 0; i < entries.length; i++) {
      for (let j = i + 1; j < entries.length; j++) {
        if (entries[i].symbol === entries[j].symbol) continue;
        const key = [entries[i].symbol, entries[j].symbol].sort().join(':');
        if (seen.has(key)) continue;
        seen.add(key);
        const r = pearsonCorrelation(entries[i].closes, entries[j].closes);
        if (r !== null) {
          pairs.push({ pair: `${entries[i].symbol} / ${entries[j].symbol}`, r });
        }
      }
    }
    return pairs.slice(0, 4);
  }, [visiblePanes, seriesByPane]);

  return (
    <div className="mc-workspace-shell motion-entry">
      <div className="glass-card mc-toolbar">
        <div className="mc-toolbar-left">
          <span className="mc-toolbar-title">
            {layout === 'split' ? <Columns2 size={15} /> : <LayoutGrid size={15} />}
            <span>Multi-Chart Split Workspace</span>
          </span>
          <div className="mc-preset-btns font-mono">
            <button type="button" onClick={() => applyPreset('mtf')}>MTF ({activeSymbol})</button>
            <button type="button" onClick={() => applyPreset('us_tech')}>US Tech &amp; SPY</button>
            <button type="button" onClick={() => applyPreset('india')}>India NSE</button>
            <button type="button" onClick={() => applyPreset('macro')}>Macro &amp; Bullion</button>
          </div>
        </div>

        <div className="mc-toolbar-right">
          <button
            type="button"
            className={`btn btn-secondary mc-sync-btn font-mono ${syncCrosshair ? 'is-active' : ''}`}
            onClick={() => {
              setSyncCrosshair((v) => !v);
              setSyncFrac(null);
            }}
          >
            <Crosshair size={13} />
            <span>{syncCrosshair ? 'Crosshair Synced' : 'Sync Off'}</span>
          </button>

          <div className="opt-seg-group font-mono">
            <button type="button" onClick={() => onChangeLayout('single')}>Single</button>
            <button type="button" className={layout === 'split' ? 'is-active' : ''} onClick={() => onChangeLayout('split')}>1×2</button>
            <button type="button" className={layout === 'quad' ? 'is-active' : ''} onClick={() => onChangeLayout('quad')}>2×2</button>
          </div>
        </div>
      </div>

      {correlations.length > 0 && (
        <div className="glass-card mc-corr-strip font-mono">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--text-muted)', fontWeight: 800 }}>
            <Activity size={13} style={{ color: '#efc66d' }} /> LIVE CORRELATION (PEARSON r):
          </span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {correlations.map((c) => (
              <span key={c.pair} className="mc-corr-chip">
                {c.pair}:{' '}
                <strong className={c.r >= 0.5 ? 'text-bull' : c.r <= -0.3 ? 'text-bear' : ''}>
                  {c.r >= 0 ? '+' : ''}{c.r.toFixed(2)}
                </strong>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className={`mc-grid ${layout === 'split' ? 'is-split' : 'is-quad'}`}>
        {visiblePanes.map((pane) => (
          <MultiChartPane
            key={pane.id}
            pane={pane}
            syncFrac={syncFrac}
            syncCrosshair={syncCrosshair}
            onHoverFrac={setSyncFrac}
            onUpdatePane={handleUpdatePane}
            onBarsLoaded={handleBarsLoaded}
            onMaximize={(sym) => {
              onMaximizeSymbol?.(sym);
              onChangeLayout('single');
            }}
            onOpenTradeModal={onOpenTradeModal}
            isQuad={layout === 'quad'}
          />
        ))}
      </div>
    </div>
  );
}
export default MultiChartWorkspace;
