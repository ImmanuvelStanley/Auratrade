import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  FlaskConical,
  Play,
  Pause,
  SkipForward,
  RotateCcw,
  FastForward,
  Search,
  TrendingUp,
  TrendingDown,
  ShieldAlert,
  Award,
  Activity,
  FileDown,
  ArrowUpRight,
  Layers,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { getCurrencyPrefix } from '../utils/currencyUtils';
import { runClientFallbackBacktest } from '../services/clientFallbackData';

const QUICK_SYMBOLS = [
  { symbol: 'NVDA', label: 'NVDA' },
  { symbol: 'AAPL', label: 'AAPL' },
  { symbol: 'SPY', label: 'SPY' },
  { symbol: 'TSLA', label: 'TSLA' },
  { symbol: 'MSFT', label: 'MSFT' },
  { symbol: 'RELIANCE.NS', label: 'RELIANCE' },
  { symbol: 'TCS.NS', label: 'TCS' },
  { symbol: 'GOLD', label: 'GOLD' }
];

const STRATEGY_DEFS = [
  { id: 'ema_crossover', name: 'EMA Crossover', desc: 'Buy when Fast EMA crosses above Slow EMA; exit on reverse cross or SL/TP.' },
  { id: 'rsi_mean_reversion', name: 'RSI Mean Reversion', desc: 'Buy Wilder RSI(14) recovery from oversold zone; take profit near overbought.' },
  { id: 'macd_momentum', name: 'MACD Momentum', desc: 'Capture momentum swings on MACD(12,26,9) histogram zero-line flips.' },
  { id: 'bollinger_breakout', name: 'Bollinger Bounce', desc: 'Mean-reversion entry on lower 2σ band reclaim; exit at upper band.' },
  { id: 'donchian_trend', name: 'Donchian Breakout', desc: 'Turtle-style trend breakout above N-bar high; exit on N/2-bar low break.' }
];

function computeLocalEma(values, period) {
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

function EquityCurveChart({ curve, initialCapital, currencyPrefix = '$' }) {
  const [hoverIdx, setHoverIdx] = useState(null);
  if (!Array.isArray(curve) || curve.length < 2) return null;
  const width = 760;
  const height = 196;
  const ddHeight = 62;
  const padX = 14;
  const padY = 14;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const allEq = curve.flatMap((c) => [c.equity, c.buyHoldEquity, initialCapital]);
  const minEq = Math.min(...allEq) * 0.985;
  const maxEq = Math.max(...allEq) * 1.015;
  const spanEq = Math.max(1, maxEq - minEq);

  const toX = (i) => padX + (i / Math.max(1, curve.length - 1)) * plotW;
  const toY = (v) => padY + (1 - (v - minEq) / spanEq) * plotH;

  const stratD = curve.map((c, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(c.equity).toFixed(1)}`).join(' ');
  const bhD = curve.map((c, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(c.buyHoldEquity).toFixed(1)}`).join(' ');
  const areaD = `${stratD} L ${toX(curve.length - 1).toFixed(1)} ${height - padY} L ${padX} ${height - padY} Z`;

  const last = curve[curve.length - 1];
  const isGain = last.equity >= initialCapital;
  const stroke = isGain ? '#10b981' : '#f43f5e';

  // Peak equity, worst drawdown bar, and time-in-market approximation
  let peakBar = curve[0];
  let worstDdBar = curve[0];
  let movingBars = 0;
  for (let i = 0; i < curve.length; i++) {
    if (curve[i].equity > peakBar.equity) peakBar = curve[i];
    if (curve[i].drawdownPct < worstDdBar.drawdownPct) worstDdBar = curve[i];
    if (i > 0 && Math.abs(curve[i].equity - curve[i - 1].equity) > 0.01) movingBars++;
  }
  const timeInMarketPct = Math.round((movingBars / Math.max(1, curve.length - 1)) * 100);

  // Underwater drawdown curve
  const minDd = Math.min(-2, worstDdBar.drawdownPct);
  const ddSpan = Math.max(2, Math.abs(minDd));
  const ddToY = (dd) => 6 + (Math.abs(Math.min(0, dd)) / ddSpan) * (ddHeight - 12);
  const ddLine = curve.map((c, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${ddToY(c.drawdownPct).toFixed(1)}`).join(' ');
  const ddArea = `${ddLine} L ${toX(curve.length - 1).toFixed(1)} 6 L ${padX} 6 Z`;

  const activePoint = hoverIdx !== null && curve[hoverIdx] ? curve[hoverIdx] : last;
  const activeStratRet = initialCapital > 0 ? ((activePoint.equity - initialCapital) / initialCapital) * 100 : 0;
  const activeBhRet = initialCapital > 0 ? ((activePoint.buyHoldEquity - initialCapital) / initialCapital) * 100 : 0;
  const activeSpread = activeStratRet - activeBhRet;

  const handlePointerMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const idx = Math.round(relX * (curve.length - 1));
    setHoverIdx(idx);
  };

  return (
    <div className="bt-chart-wrap">
      <div className="bt-chart-legend font-mono" style={{ flexWrap: 'wrap', gap: '0.65rem' }}>
        <span style={{ color: stroke, fontWeight: 800 }}>
          ● Strategy Equity (${activePoint.equity.toLocaleString('en-US')} · {activeStratRet >= 0 ? '+' : ''}{activeStratRet.toFixed(1)}%)
        </span>
        <span style={{ color: '#818cf8', fontWeight: 700 }}>
          --- Buy &amp; Hold (${activePoint.buyHoldEquity.toLocaleString('en-US')} · {activeBhRet >= 0 ? '+' : ''}{activeBhRet.toFixed(1)}%)
        </span>
        <span style={{ color: activeSpread >= 0 ? 'var(--bull-green)' : 'var(--warning-amber)', fontWeight: 700 }}>
          Spread: {activeSpread >= 0 ? '+' : ''}{activeSpread.toFixed(1)}%
        </span>
        <span style={{ color: 'var(--text-muted)' }}>
          {hoverIdx !== null ? `Inspecting ${activePoint.date} · Close ${currencyPrefix}${Number(activePoint.close || 0).toFixed(2)}` : `Baseline $${Number(initialCapital).toLocaleString('en-US')} · Hover chart to inspect`}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="bt-equity-svg"
        onMouseMove={handlePointerMove}
        onMouseLeave={() => setHoverIdx(null)}
        style={{ cursor: 'crosshair' }}
      >
        <defs>
          <linearGradient id="bt-eq-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.24" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <line x1={padX} y1={toY(initialCapital)} x2={width - padX} y2={toY(initialCapital)} stroke="var(--border-dashed)" strokeDasharray="4 4" strokeWidth="1" />
        <path d={areaD} fill="url(#bt-eq-grad)" />
        <path d={bhD} fill="none" stroke="#818cf8" strokeWidth="1.7" strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />
        <path d={stratD} fill="none" stroke={stroke} strokeWidth="2.3" vectorEffect="non-scaling-stroke" />
        {hoverIdx !== null && curve[hoverIdx] && (
          <>
            <line x1={toX(hoverIdx)} y1={padY} x2={toX(hoverIdx)} y2={height - padY} stroke="rgba(239, 198, 109, 0.55)" strokeDasharray="3 3" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            <circle cx={toX(hoverIdx)} cy={toY(curve[hoverIdx].equity)} r="4" fill={stroke} stroke="#ffffff" strokeWidth="1.4" />
            <circle cx={toX(hoverIdx)} cy={toY(curve[hoverIdx].buyHoldEquity)} r="3.5" fill="#818cf8" stroke="#ffffff" strokeWidth="1.2" />
          </>
        )}
      </svg>

      <div className="bt-dd-header font-mono" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
        <span>Underwater Drawdown (Peak-to-Trough Pullback)</span>
        <span className="text-bear">
          {hoverIdx !== null
            ? `${activePoint.date}: ${activePoint.drawdownPct.toFixed(2)}% from peak`
            : `Max DD: ${worstDdBar.drawdownPct.toFixed(2)}% (on ${worstDdBar.date})`}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${ddHeight}`}
        preserveAspectRatio="none"
        className="bt-dd-svg"
        onMouseMove={handlePointerMove}
        onMouseLeave={() => setHoverIdx(null)}
        style={{ cursor: 'crosshair' }}
      >
        <line x1={padX} y1={6} x2={width - padX} y2={6} stroke="var(--border-subtle)" strokeWidth="1" />
        <path d={ddArea} fill="rgba(244, 63, 94, 0.2)" />
        <path d={ddLine} fill="none" stroke="#f43f5e" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        {hoverIdx !== null && curve[hoverIdx] && (
          <line x1={toX(hoverIdx)} y1={4} x2={toX(hoverIdx)} y2={ddHeight - 4} stroke="rgba(239, 198, 109, 0.55)" strokeDasharray="3 3" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        )}
      </svg>

      <div className="bt-axis-row font-mono">
        <span>{curve[0]?.date}</span>
        <span>Peak Equity: ${peakBar.equity.toLocaleString('en-US')} ({peakBar.date}) · Time in Market: ~{timeInMarketPct}%</span>
        <span>{last?.date}</span>
      </div>

      {/* Clear Guide: How to Read Equity Curve & Drawdown */}
      <div
        style={{
          marginTop: '0.75rem',
          paddingTop: '0.75rem',
          borderTop: '1px solid var(--border-subtle)',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.65rem'
        }}
      >
        <div style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: stroke, marginBottom: '0.2rem' }}>
            1. Strategy Equity (Solid Line)
          </div>
          <p style={{ margin: 0, fontSize: '0.71rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            Tracks your account balance over time. <strong>Flat horizontal segments</strong> mean the strategy is sitting safely in cash while waiting for the next buy signal.
          </p>
        </div>

        <div style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#818cf8', marginBottom: '0.2rem' }}>
            2. Buy &amp; Hold Benchmark (Dashed)
          </div>
          <p style={{ margin: 0, fontSize: '0.71rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            Shows what investing the same capital on day 1 and holding passively would return. Staying above this line means your rules generated positive <strong>Alpha</strong>.
          </p>
        </div>

        <div style={{ padding: '0.6rem 0.75rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#f43f5e', marginBottom: '0.2rem' }}>
            3. Underwater Drawdown (Red Panel)
          </div>
          <p style={{ margin: 0, fontSize: '0.71rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            Measures how far equity dropped below its highest peak so far. Shallower, shorter dips indicate tighter risk control and faster loss recovery.
          </p>
        </div>
      </div>
    </div>
  );
}

function ReplayCandleChart({ bars, visibleCount, markers, currencyPrefix }) {
  const windowSize = 68;
  const endIdx = Math.max(1, Math.min(bars.length, visibleCount));
  const startIdx = Math.max(0, endIdx - windowSize);
  const visible = bars.slice(startIdx, endIdx);

  const closesAll = bars.slice(0, endIdx).map((b) => b.close);
  const ema9All = useMemo(() => computeLocalEma(closesAll, 9), [closesAll]);
  const ema21All = useMemo(() => computeLocalEma(closesAll, 21), [closesAll]);

  if (visible.length < 2) return null;

  const width = 760;
  const height = 240;
  const padX = 16;
  const padY = 16;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;

  const lows = visible.map((b) => b.low);
  const highs = visible.map((b) => b.high);
  const minPx = Math.min(...lows) * 0.992;
  const maxPx = Math.max(...highs) * 1.008;
  const span = Math.max(0.01, maxPx - minPx);

  const stepX = plotW / Math.max(1, visible.length);
  const candleW = Math.max(3, Math.min(10, stepX * 0.62));
  const toX = (localIdx) => padX + localIdx * stepX + stepX * 0.5;
  const toY = (px) => padY + (1 - (px - minPx) / span) * plotH;

  const buildEmaPath = (emaArr) => {
    const pts = [];
    for (let i = 0; i < visible.length; i++) {
      const val = emaArr[startIdx + i];
      if (val !== null && val !== undefined) {
        pts.push(`${pts.length === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(val).toFixed(1)}`);
      }
    }
    return pts.join(' ');
  };

  const ema9Path = buildEmaPath(ema9All);
  const ema21Path = buildEmaPath(ema21All);
  const currentBar = visible[visible.length - 1];
  const prevBar = visible.length > 1 ? visible[visible.length - 2] : currentBar;
  const barChgPct = prevBar?.close > 0 ? ((currentBar.close - prevBar.close) / prevBar.close) * 100 : 0;
  const currEma9 = ema9All[endIdx - 1];
  const currEma21 = ema21All[endIdx - 1];
  const trendBias = currEma9 !== null && currEma21 !== null
    ? (currEma9 >= currEma21 ? 'Bullish (EMA 9 > EMA 21)' : 'Bearish (EMA 9 < EMA 21)')
    : 'Warming up EMAs';

  return (
    <div className="bt-replay-canvas-wrap">
      <div className="bt-chart-legend font-mono" style={{ flexWrap: 'wrap', gap: '0.6rem' }}>
        <span style={{ color: 'var(--text-primary)', fontWeight: 800 }}>
          {currentBar.date} · O {currencyPrefix}{currentBar.open.toFixed(2)} · H {currencyPrefix}{currentBar.high.toFixed(2)} · L {currencyPrefix}{currentBar.low.toFixed(2)} · C {currencyPrefix}{currentBar.close.toFixed(2)}
        </span>
        <span className={barChgPct >= 0 ? 'text-bull' : 'text-bear'} style={{ fontWeight: 800 }}>
          {barChgPct >= 0 ? '+' : ''}{barChgPct.toFixed(2)}%
        </span>
        <span style={{ color: '#efc66d' }}>
          — EMA 9{currEma9 !== null ? ` (${currencyPrefix}${currEma9.toFixed(2)})` : ''}
        </span>
        <span style={{ color: '#818cf8' }}>
          — EMA 21{currEma21 !== null ? ` (${currencyPrefix}${currEma21.toFixed(2)})` : ''}
        </span>
        <span style={{ color: currEma9 !== null && currEma21 !== null ? (currEma9 >= currEma21 ? 'var(--bull-green)' : 'var(--bear-red)') : 'var(--text-muted)', fontWeight: 700 }}>
          {trendBias}
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="bt-replay-svg">
        {/* Horizontal price gridlines */}
        {[0.2, 0.5, 0.8].map((frac) => (
          <line key={frac} x1={padX} y1={padY + plotH * frac} x2={width - padX} y2={padY + plotH * frac} stroke="var(--border-subtle)" strokeDasharray="3 4" strokeWidth="1" />
        ))}
        {/* Candlesticks */}
        {visible.map((b, i) => {
          const x = toX(i);
          const isUp = b.close >= b.open;
          const color = isUp ? '#10b981' : '#f43f5e';
          const yHigh = toY(b.high);
          const yLow = toY(b.low);
          const yOpen = toY(b.open);
          const yClose = toY(b.close);
          const bodyTop = Math.min(yOpen, yClose);
          const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));
          return (
            <g key={b.date + i}>
              <line x1={x} y1={yHigh} x2={x} y2={yLow} stroke={color} strokeWidth="1.2" />
              <rect x={x - candleW / 2} y={bodyTop} width={candleW} height={bodyH} fill={color} rx="1" />
            </g>
          );
        })}
        {/* EMA Overlays */}
        {ema9Path && <path d={ema9Path} fill="none" stroke="#efc66d" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
        {ema21Path && <path d={ema21Path} fill="none" stroke="#818cf8" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />}
        {/* Trade Entry / Exit Markers */}
        {(markers || []).filter((m) => m.barIndex >= startIdx && m.barIndex < endIdx).map((m, idx) => {
          const localI = m.barIndex - startIdx;
          const cx = toX(localI);
          const cy = toY(m.price);
          return (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r="5"
              fill={m.side === 'BUY' ? '#10b981' : '#f43f5e'}
              stroke="#ffffff"
              strokeWidth="1.5"
            />
          );
        })}
      </svg>
      <div className="bt-axis-row font-mono" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
        <span>{visible[0]?.date}</span>
        <span>Window Range: {currencyPrefix}{minPx.toFixed(2)} – {currencyPrefix}{maxPx.toFixed(2)} · Green dot = Buy · Red dot = Sell</span>
        <span>{currentBar.date} (Future bars hidden)</span>
      </div>
    </div>
  );
}

export function BacktestReplayDesk({
  defaultSymbol = 'NVDA',
  isActive = true,
  onSelectSymbol
}) {
  const [mode, setMode] = useState('backtest'); // 'backtest' | 'replay'
  const [symbol, setSymbol] = useState(defaultSymbol || 'NVDA');
  const [searchInput, setSearchInput] = useState('');

  // Backtester State
  const [range, setRange] = useState('1Y');
  const [strategy, setStrategy] = useState('ema_crossover');
  const [initialCapital, setInitialCapital] = useState(10000);
  const [stopLossPct, setStopLossPct] = useState(5);
  const [takeProfitPct, setTakeProfitPct] = useState(12);
  const [feeBps, setFeeBps] = useState(5);
  const [fastPeriod, setFastPeriod] = useState(9);
  const [slowPeriod, setSlowPeriod] = useState(21);
  const [rsiOversold, setRsiOversold] = useState(32);
  const [rsiOverbought, setRsiOverbought] = useState(68);
  const [channelPeriod, setChannelPeriod] = useState(20);
  const [btResult, setBtResult] = useState(null);
  const [btLoading, setBtLoading] = useState(false);
  const [btError, setBtError] = useState('');
  const [runMeta, setRunMeta] = useState(null);
  const [lastRunSignature, setLastRunSignature] = useState('');
  const [resultsFlash, setResultsFlash] = useState(false);
  const btAbortRef = useRef(null);
  const resultsRef = useRef(null);

  const currentConfigSignature = `${symbol}|${range}|${strategy}|${initialCapital}|${stopLossPct}|${takeProfitPct}|${feeBps}|${fastPeriod}|${slowPeriod}|${rsiOversold}|${rsiOverbought}|${channelPeriod}`;
  const hasUnappliedChanges = Boolean(lastRunSignature && lastRunSignature !== currentConfigSignature);

  // Replay State
  const [replayBars, setReplayBars] = useState([]);
  const [replayIdx, setReplayIdx] = useState(35);
  const [isPlaying, setIsPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState(1); // 1 | 2 | 4
  const [replayLoading, setReplayLoading] = useState(false);
  const [replayCash, setReplayCash] = useState(10000);
  const [replayPos, setReplayPos] = useState(null); // { shares, avgPrice }
  const [replayRealized, setReplayRealized] = useState(0);
  const [replayMarkers, setReplayMarkers] = useState([]);
  const [replayTrades, setReplayTrades] = useState([]);

  const runBacktestNow = useCallback(async (overrideSym = null, { scrollToResults = false } = {}) => {
    const targetSym = String(overrideSym || symbol || 'NVDA').toUpperCase().trim();
    if (btAbortRef.current) btAbortRef.current.abort();
    const controller = new AbortController();
    btAbortRef.current = controller;

    const payload = {
      symbol: targetSym,
      range,
      strategy,
      initialCapital: Number(initialCapital) || 10000,
      stopLossPct: Number(stopLossPct) || 0,
      takeProfitPct: Number(takeProfitPct) || 0,
      feeBps: Number(feeBps) || 0,
      params: {
        fastPeriod: Number(fastPeriod) || 9,
        slowPeriod: Number(slowPeriod) || 21,
        rsiOversold: Number(rsiOversold) || 32,
        rsiOverbought: Number(rsiOverbought) || 68,
        channelPeriod: Number(channelPeriod) || 20
      }
    };
    const sig = `${targetSym}|${range}|${strategy}|${initialCapital}|${stopLossPct}|${takeProfitPct}|${feeBps}|${fastPeriod}|${slowPeriod}|${rsiOversold}|${rsiOverbought}|${channelPeriod}`;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    setBtLoading(true);
    setBtError('');
    try {
      const res = await fetch('/api/stocks/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (controller.signal.aborted) return;

      const resolved = (json && json.success && json.metrics)
        ? json
        : runClientFallbackBacktest(payload);

      if (!resolved?.metrics) throw new Error(json?.error || 'Backtest execution failed');

      const elapsed = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
      setBtResult(resolved);
      setLastRunSignature(sig);
      setRunMeta((prev) => ({
        runCount: (prev?.runCount || 0) + 1,
        durationMs: elapsed,
        ranAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      }));

      if (scrollToResults) {
        setResultsFlash(true);
        setTimeout(() => setResultsFlash(false), 750);
        setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 40);
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
      try {
        const localFallback = runClientFallbackBacktest(payload);
        const elapsed = Math.max(1, Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0));
        setBtResult(localFallback);
        setLastRunSignature(sig);
        setRunMeta((prev) => ({
          runCount: (prev?.runCount || 0) + 1,
          durationMs: elapsed,
          ranAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        }));
      } catch {
        setBtError(err.message || 'Unable to execute backtest right now.');
      }
    } finally {
      if (!controller.signal.aborted) setBtLoading(false);
    }
  }, [symbol, range, strategy, initialCapital, stopLossPct, takeProfitPct, feeBps, fastPeriod, slowPeriod, rsiOversold, rsiOverbought, channelPeriod]);

  // Run initial backtest cleanly when tab activates or symbol/strategy/range changes
  useEffect(() => {
    if (!isActive || mode !== 'backtest') return;
    runBacktestNow();
    return () => {
      if (btAbortRef.current) btAbortRef.current.abort();
    };
  }, [isActive, mode, symbol, range, strategy]);

  // Load real historical candles for Chart Replay when switching to Replay mode or changing symbol
  useEffect(() => {
    if (!isActive || mode !== 'replay') return;
    let cancelled = false;
    setReplayLoading(true);
    setIsPlaying(false);
    fetch(`/api/stocks/history/${encodeURIComponent(symbol)}?range=1Y`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        const raw = Array.isArray(json.candles) ? json.candles : [];
        const normalized = raw.map((b, idx) => {
          const ts = b.timestamp ?? (typeof b.time === 'number' && b.time < 1e12 ? b.time * 1000 : Date.parse(b.time)) ?? (Date.now() - (raw.length - idx) * 86400000);
          const close = Number(b.close ?? b.price ?? 100);
          const open = Number(b.open ?? close);
          return {
            date: new Date(ts).toISOString().slice(0, 10),
            open,
            high: Math.max(open, close, Number(b.high ?? close)),
            low: Math.min(open, close, Number(b.low ?? close)),
            close
          };
        });
        setReplayBars(normalized);
        setReplayIdx(Math.min(Math.max(25, Math.floor(normalized.length * 0.35)), Math.max(1, normalized.length - 1)));
        setReplayCash(10000);
        setReplayPos(null);
        setReplayRealized(0);
        setReplayMarkers([]);
        setReplayTrades([]);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReplayLoading(false);
      });
    return () => { cancelled = true; };
  }, [isActive, mode, symbol]);

  // Playback timer for Bar-by-Bar Replay
  useEffect(() => {
    if (!isPlaying || mode !== 'replay' || !isActive) return;
    const ms = replaySpeed === 4 ? 180 : replaySpeed === 2 ? 380 : 750;
    const id = setInterval(() => {
      setReplayIdx((prev) => {
        if (prev >= replayBars.length) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, ms);
    return () => clearInterval(id);
  }, [isPlaying, replaySpeed, replayBars.length, mode, isActive]);

  const handleSymbolSearch = (e) => {
    e.preventDefault();
    const clean = searchInput.trim().toUpperCase();
    if (!clean) return;
    setSymbol(clean);
    setSearchInput('');
  };

  const currPrefix = btResult?.currencyPrefix || getCurrencyPrefix(undefined, symbol);
  const currentReplayBar = replayBars[Math.max(0, Math.min(replayBars.length - 1, replayIdx - 1))] || null;
  const replayUnrealized = replayPos && currentReplayBar
    ? (currentReplayBar.close - replayPos.avgPrice) * replayPos.shares
    : 0;
  const replayEquity = replayCash + (replayPos && currentReplayBar ? replayPos.shares * currentReplayBar.close : 0);

  const handleReplayBuy = (allocFrac) => {
    if (!currentReplayBar || replayCash < 10) return;
    const spend = replayCash * allocFrac;
    const px = currentReplayBar.close;
    const qty = spend / px;
    setReplayCash((c) => Math.max(0, parseFloat((c - spend).toFixed(2))));
    setReplayPos((prev) => {
      if (!prev) return { shares: qty, avgPrice: px };
      const nextSh = prev.shares + qty;
      return { shares: nextSh, avgPrice: ((prev.shares * prev.avgPrice) + spend) / nextSh };
    });
    setReplayMarkers((m) => [...m, { barIndex: replayIdx - 1, price: px, side: 'BUY' }]);
  };

  const handleReplaySellAll = () => {
    if (!currentReplayBar || !replayPos) return;
    const px = currentReplayBar.close;
    const proceeds = replayPos.shares * px;
    const pnl = (px - replayPos.avgPrice) * replayPos.shares;
    const pnlPct = replayPos.avgPrice > 0 ? ((px - replayPos.avgPrice) / replayPos.avgPrice) * 100 : 0;
    setReplayCash((c) => parseFloat((c + proceeds).toFixed(2)));
    setReplayRealized((r) => parseFloat((r + pnl).toFixed(2)));
    setReplayMarkers((m) => [...m, { barIndex: replayIdx - 1, price: px, side: 'SELL' }]);
    setReplayTrades((t) => [
      { id: t.length + 1, date: currentReplayBar.date, entry: replayPos.avgPrice, exit: px, shares: replayPos.shares, pnl, pnlPct },
      ...t
    ]);
    setReplayPos(null);
  };

  const handleResetReplay = () => {
    setIsPlaying(false);
    setReplayIdx(Math.min(Math.max(25, Math.floor(replayBars.length * 0.35)), Math.max(1, replayBars.length - 1)));
    setReplayCash(10000);
    setReplayPos(null);
    setReplayRealized(0);
    setReplayMarkers([]);
    setReplayTrades([]);
  };

  const handleExportBacktestCsv = () => {
    if (!btResult?.trades?.length) return;
    const headers = ['Trade#', 'Symbol', 'Strategy', 'EntryDate', 'ExitDate', 'EntryPrice', 'ExitPrice', 'Shares', 'PnL_USD', 'PnL_Pct', 'Fees_USD', 'HoldBars', 'ExitReason'];
    const rows = btResult.trades.map((t) => [
      t.id, btResult.symbol, btResult.strategy, t.entryDate, t.exitDate, t.entryPrice, t.exitPrice, t.shares, t.pnlUsd, t.pnlPct, t.feesUsd, t.holdBars, t.exitReason
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `auratrade_backtest_${btResult.symbol}_${btResult.strategy}_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const metrics = btResult?.metrics || null;

  return (
    <div className="bt-desk-shell motion-entry">
      {/* Header & Mode Switcher */}
      <div className="glass-card bt-hero-card">
        <div className="bt-hero-top">
          <div className="bt-hero-title-group">
            <div className="bt-hero-icon">
              <FlaskConical size={19} />
            </div>
            <div>
              <div className="bt-hero-title-row">
                <h1>Strategy Backtester &amp; Bar-by-Bar Replay</h1>
                <span className="bt-badge font-mono">ZERO LOOKAHEAD</span>
              </div>
              <p className="bt-hero-sub">
                Test indicator rules against historical OHLCV data with SL/TP &amp; fees, or practice discretionary entries bar-by-bar in Chart Replay.
              </p>
            </div>
          </div>

          <div className="bt-mode-tabs">
            <button
              type="button"
              className={`bt-mode-tab ${mode === 'backtest' ? 'is-active' : ''}`}
              onClick={() => setMode('backtest')}
            >
              <FlaskConical size={14} />
              <span>Strategy Backtester</span>
            </button>
            <button
              type="button"
              className={`bt-mode-tab ${mode === 'replay' ? 'is-active' : ''}`}
              onClick={() => setMode('replay')}
            >
              <Play size={14} />
              <span>Chart Replay Trainer</span>
            </button>
          </div>
        </div>

        {/* Shared Underlying Ticker Selector */}
        <div className="bt-ticker-bar">
          <div className="bt-quick-pills">
            {QUICK_SYMBOLS.map((q) => (
              <button
                key={q.symbol}
                type="button"
                onClick={() => setSymbol(q.symbol)}
                className={`bt-ticker-pill font-mono ${symbol === q.symbol ? 'is-active' : ''}`}
              >
                {q.label}
              </button>
            ))}
          </div>
          <form onSubmit={handleSymbolSearch} className="bt-search-form">
            <Search size={13} className="opt-search-ico" />
            <input
              type="text"
              className="bt-search-input font-mono"
              placeholder="Any ticker (e.g. AMD, INFY.NS)..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary opt-search-go">Load</button>
          </form>
        </div>
      </div>

      {/* MODE 1: QUANTITATIVE STRATEGY BACKTESTER */}
      {mode === 'backtest' && (
        <>
          <div className="glass-card bt-config-card">
            <div className="bt-strategy-pills">
              {STRATEGY_DEFS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setStrategy(s.id)}
                  className={`bt-strat-card ${strategy === s.id ? 'is-active' : ''}`}
                >
                  <strong>{s.name}</strong>
                  <span>{s.desc}</span>
                </button>
              ))}
            </div>

            <div className="bt-params-row">
              <div className="bt-field">
                <label>Horizon</label>
                <div className="opt-seg-group font-mono">
                  {['3M', '6M', '1Y', '5Y'].map((r) => (
                    <button key={r} type="button" className={range === r ? 'is-active' : ''} onClick={() => setRange(r)}>{r}</button>
                  ))}
                </div>
              </div>

              <div className="bt-field">
                <label>Capital ($)</label>
                <input type="number" className="bt-num-input font-mono" value={initialCapital} min={100} max={10000000} step={500} onChange={(e) => setInitialCapital(e.target.value)} />
              </div>

              <div className="bt-field">
                <label>Stop-Loss %</label>
                <input type="number" className="bt-num-input font-mono" value={stopLossPct} min={0} max={50} step={0.5} onChange={(e) => setStopLossPct(e.target.value)} />
              </div>

              <div className="bt-field">
                <label>Take-Profit %</label>
                <input type="number" className="bt-num-input font-mono" value={takeProfitPct} min={0} max={200} step={1} onChange={(e) => setTakeProfitPct(e.target.value)} />
              </div>

              <div className="bt-field">
                <label>Fees + Slip (bps)</label>
                <input type="number" className="bt-num-input font-mono" value={feeBps} min={0} max={100} step={1} onChange={(e) => setFeeBps(e.target.value)} />
              </div>

              {strategy === 'ema_crossover' && (
                <>
                  <div className="bt-field">
                    <label>Fast EMA</label>
                    <input type="number" className="bt-num-input font-mono" value={fastPeriod} min={3} max={40} onChange={(e) => setFastPeriod(e.target.value)} />
                  </div>
                  <div className="bt-field">
                    <label>Slow EMA</label>
                    <input type="number" className="bt-num-input font-mono" value={slowPeriod} min={8} max={120} onChange={(e) => setSlowPeriod(e.target.value)} />
                  </div>
                </>
              )}

              {strategy === 'rsi_mean_reversion' && (
                <>
                  <div className="bt-field">
                    <label>RSI Buy ≤</label>
                    <input type="number" className="bt-num-input font-mono" value={rsiOversold} min={15} max={45} onChange={(e) => setRsiOversold(e.target.value)} />
                  </div>
                  <div className="bt-field">
                    <label>RSI Exit ≥</label>
                    <input type="number" className="bt-num-input font-mono" value={rsiOverbought} min={55} max={85} onChange={(e) => setRsiOverbought(e.target.value)} />
                  </div>
                </>
              )}

              {(strategy === 'bollinger_breakout' || strategy === 'donchian_trend') && (
                <div className="bt-field">
                  <label>Lookback Bars</label>
                  <input type="number" className="bt-num-input font-mono" value={channelPeriod} min={5} max={60} onChange={(e) => setChannelPeriod(e.target.value)} />
                </div>
              )}

              <button
                type="button"
                className={`btn btn-primary bt-run-btn${hasUnappliedChanges ? ' is-dirty' : ''}`}
                disabled={btLoading}
                onClick={() => runBacktestNow(null, { scrollToResults: true })}
              >
                <Play size={14} />
                <span>{btLoading ? 'Simulating…' : hasUnappliedChanges ? 'Apply & Run Backtest' : 'Run Backtest'}</span>
              </button>
            </div>

            {hasUnappliedChanges && (
              <div style={{ marginTop: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.75rem', color: 'var(--warning-amber)', fontWeight: 600 }}>
                <AlertCircle size={13} />
                <span>Parameters edited — click &ldquo;Apply &amp; Run Backtest&rdquo; to simulate with your updated capital, risk, or indicator settings.</span>
              </div>
            )}
          </div>

          {btError && (
            <div className="glass-card" style={{ padding: '0.9rem 1.2rem', color: 'var(--bear-red)' }}>
              {btError}
            </div>
          )}

          {btLoading && !metrics && (
            <div className="glass-card" style={{ padding: '1.6rem 1.2rem', textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
              Simulating {STRATEGY_DEFS.find((s) => s.id === strategy)?.name || strategy} on <strong>{symbol}</strong> ({range})…
            </div>
          )}

          {metrics && (
            <div
              ref={resultsRef}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.9rem',
                transition: 'box-shadow 0.35s ease',
                borderRadius: '14px',
                boxShadow: resultsFlash ? '0 0 0 2px rgba(239, 198, 109, 0.55)' : 'none'
              }}
            >
              {/* Plain-English Backtest Verdict & Purpose Summary */}
              {(() => {
                const stratName = STRATEGY_DEFS.find((s) => s.id === btResult.strategy)?.name || btResult.strategy;
                const beatBh = metrics.alphaPct >= 0;
                const noTrades = metrics.totalTrades === 0;
                const verdictLabel = noTrades
                  ? 'NO ENTRY SIGNALS'
                  : beatBh
                    ? `BEAT BUY & HOLD (+${metrics.alphaPct}%)`
                    : `TRAILED BUY & HOLD (${metrics.alphaPct}%)`;
                const verdictBg = noTrades
                  ? 'rgba(148, 163, 184, 0.14)'
                  : beatBh
                    ? 'rgba(16, 185, 129, 0.14)'
                    : 'rgba(245, 158, 11, 0.14)';
                const verdictColor = noTrades
                  ? 'var(--text-secondary)'
                  : beatBh
                    ? 'var(--bull-green)'
                    : 'var(--warning-amber)';
                return (
                  <div
                    className="glass-card"
                    style={{
                      padding: '0.85rem 1.15rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.75rem',
                      borderLeft: `3px solid ${verdictColor}`
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem', flex: '1 1 420px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <CheckCircle2 size={14} style={{ color: verdictColor }} />
                        <strong style={{ fontSize: '0.82rem', color: 'var(--text-primary)' }}>
                          Backtest Summary — {btResult.symbol} · {stratName} ({btResult.range})
                        </strong>
                        <span
                          className="font-mono"
                          style={{
                            fontSize: '0.68rem',
                            fontWeight: 800,
                            padding: '0.16rem 0.5rem',
                            borderRadius: '999px',
                            background: verdictBg,
                            color: verdictColor
                          }}
                        >
                          {verdictLabel}
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: '0.77rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                        {noTrades ? (
                          <>
                            With <strong className="font-mono">${metrics.initialCapital.toLocaleString('en-US')}</strong> across <strong className="font-mono">{btResult.barsAnalyzed}</strong> bars, no buy signals matched these thresholds. Try a longer horizon (<strong>1Y / 5Y</strong>) or wider indicator settings and click <strong>Run Backtest</strong> again.
                          </>
                        ) : (
                          <>
                            Starting with <strong className="font-mono">${metrics.initialCapital.toLocaleString('en-US')}</strong> across <strong className="font-mono">{btResult.barsAnalyzed}</strong> historical bars (SL {btResult.config?.stopLossPct ?? stopLossPct}% · TP {btResult.config?.takeProfitPct ?? takeProfitPct}% · Fees {btResult.config?.feeBps ?? feeBps} bps), this rule executed <strong className="font-mono">{metrics.totalTrades}</strong> {metrics.totalTrades === 1 ? 'trade' : 'trades'} (<strong className="font-mono">{metrics.winRatePct}%</strong> win rate) and finished at <strong className="font-mono">${metrics.finalEquity.toLocaleString('en-US')}</strong> (<strong className="font-mono">{metrics.totalReturnPct >= 0 ? '+' : ''}{metrics.totalReturnPct}%</strong>) vs <strong className="font-mono">${metrics.buyHoldFinalEquity.toLocaleString('en-US')}</strong> (<strong className="font-mono">{metrics.buyAndHoldReturnPct >= 0 ? '+' : ''}{metrics.buyAndHoldReturnPct}%</strong>) for Buy &amp; Hold.
                          </>
                        )}
                      </p>
                    </div>
                    {runMeta && (
                      <div className="font-mono" style={{ fontSize: '0.7rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        Run #{runMeta.runCount} · {runMeta.durationMs}ms · {runMeta.ranAt}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="opt-kpi-grid">
                <div className="glass-card opt-kpi-card">
                  <div className="opt-kpi-head">
                    <span>Strategy Return</span>
                    <TrendingUp size={14} style={{ color: metrics.totalReturnPct >= 0 ? 'var(--bull-green)' : 'var(--bear-red)' }} />
                  </div>
                  <div className={`opt-kpi-val font-mono ${metrics.totalReturnPct >= 0 ? 'text-bull' : 'text-bear'}`}>
                    {metrics.totalReturnPct >= 0 ? '+' : ''}{metrics.totalReturnPct}%
                  </div>
                  <div className="opt-kpi-sub font-mono">
                    <span>Buy &amp; Hold: {metrics.buyAndHoldReturnPct >= 0 ? '+' : ''}{metrics.buyAndHoldReturnPct}%</span>
                  </div>
                </div>

                <div className="glass-card opt-kpi-card">
                  <div className="opt-kpi-head">
                    <span>Alpha vs B&amp;H</span>
                    <Award size={14} style={{ color: '#efc66d' }} />
                  </div>
                  <div className={`opt-kpi-val font-mono ${metrics.alphaPct >= 0 ? 'text-bull' : 'text-bear'}`}>
                    {metrics.alphaPct >= 0 ? '+' : ''}{metrics.alphaPct}%
                  </div>
                  <div className="opt-kpi-sub font-mono">CAGR: {metrics.cagrPct}% p.a.</div>
                </div>

                <div className="glass-card opt-kpi-card">
                  <div className="opt-kpi-head">
                    <span>Sharpe / Sortino</span>
                    <Activity size={14} style={{ color: 'var(--accent-cyan)' }} />
                  </div>
                  <div className="opt-kpi-val font-mono">
                    {metrics.sharpeRatio.toFixed(2)} <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>/ {metrics.sortinoRatio.toFixed(2)}</span>
                  </div>
                  <div className="opt-kpi-sub font-mono">Rf = 4.25% annualized</div>
                </div>

                <div className="glass-card opt-kpi-card">
                  <div className="opt-kpi-head">
                    <span>Max Drawdown</span>
                    <ShieldAlert size={14} style={{ color: 'var(--bear-red)' }} />
                  </div>
                  <div className="opt-kpi-val font-mono text-bear">{metrics.maxDrawdownPct}%</div>
                  <div className="opt-kpi-sub font-mono">Final: ${metrics.finalEquity.toLocaleString('en-US')}</div>
                </div>

                <div className="glass-card opt-kpi-card">
                  <div className="opt-kpi-head">
                    <span>Win Rate &amp; PF</span>
                    <Layers size={14} style={{ color: 'var(--bull-green)' }} />
                  </div>
                  <div className="opt-kpi-val font-mono">
                    {metrics.winRatePct}% <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>· PF {metrics.profitFactor}</span>
                  </div>
                  <div className="opt-kpi-sub font-mono">{metrics.winningTrades}W / {metrics.losingTrades}L</div>
                </div>

                <div className="glass-card opt-kpi-card">
                  <div className="opt-kpi-head">
                    <span>Expectancy / Trade</span>
                    <TrendingDown size={14} style={{ color: 'var(--warning-amber)' }} />
                  </div>
                  <div className={`opt-kpi-val font-mono ${metrics.expectancyUsd >= 0 ? 'text-bull' : 'text-bear'}`}>
                    {metrics.expectancyUsd >= 0 ? '+' : '-'}${Math.abs(metrics.expectancyUsd).toFixed(2)}
                  </div>
                  <div className="opt-kpi-sub font-mono">Avg {metrics.avgHoldBars} bars · Fees ${metrics.totalFeesUsd}</div>
                </div>
              </div>

              <div className="glass-card" style={{ padding: '1rem 1.2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {btResult.symbol} Equity Curve &amp; Drawdown ({btResult.barsAnalyzed} bars · {btResult.startDate} → {btResult.endDate})
                    </h3>
                  </div>
                  {onSelectSymbol && (
                    <button type="button" className="btn btn-secondary" onClick={() => onSelectSymbol(btResult.symbol)} style={{ fontSize: '0.72rem', padding: '0.28rem 0.65rem' }}>
                      <span>Open Live Chart</span>
                      <ArrowUpRight size={13} />
                    </button>
                  )}
                </div>
                <EquityCurveChart curve={btResult.equityCurve} initialCapital={metrics.initialCapital} currencyPrefix={currPrefix} />
              </div>

              <div className="glass-card" style={{ padding: '1rem 1.2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Backtest Trade Ledger ({btResult.trades.length} executed {btResult.trades.length === 1 ? 'trade' : 'trades'})
                  </h3>
                  <button type="button" className="btn btn-secondary" onClick={handleExportBacktestCsv} disabled={!btResult.trades.length} style={{ fontSize: '0.72rem', padding: '0.3rem 0.65rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <FileDown size={13} />
                    <span>Export Trades CSV</span>
                  </button>
                </div>

                {btResult.trades.length === 0 ? (
                  <div style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                    No entry signals triggered with the current parameter combination. Try adjusting lookback periods or horizon.
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table className="custom-table font-mono" style={{ fontSize: '0.74rem' }}>
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Entry Date</th>
                          <th>Exit Date</th>
                          <th style={{ textAlign: 'right' }}>Entry Px</th>
                          <th style={{ textAlign: 'right' }}>Exit Px</th>
                          <th style={{ textAlign: 'right' }}>Hold</th>
                          <th>Exit Reason</th>
                          <th style={{ textAlign: 'right' }}>Net P&amp;L</th>
                        </tr>
                      </thead>
                      <tbody>
                        {btResult.trades.map((t) => (
                          <tr key={t.id}>
                            <td style={{ color: 'var(--text-muted)' }}>{t.id}</td>
                            <td>{t.entryDate}</td>
                            <td>{t.exitDate}</td>
                            <td style={{ textAlign: 'right' }}>{currPrefix}{t.entryPrice.toFixed(2)}</td>
                            <td style={{ textAlign: 'right' }}>{currPrefix}{t.exitPrice.toFixed(2)}</td>
                            <td style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>{t.holdBars}b</td>
                            <td>
                              <span className={`bt-reason-pill ${t.exitReason === 'TAKE_PROFIT' ? 'is-tp' : t.exitReason === 'STOP_LOSS' ? 'is-sl' : 'is-sig'}`}>
                                {t.exitReason.replace('_', ' ')}
                              </span>
                            </td>
                            <td className={t.pnlUsd >= 0 ? 'text-bull' : 'text-bear'} style={{ textAlign: 'right', fontWeight: 800 }}>
                              {t.pnlUsd >= 0 ? '+' : '-'}${Math.abs(t.pnlUsd).toFixed(2)} ({t.pnlPct >= 0 ? '+' : ''}{t.pnlPct}%)
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* MODE 2: BAR-BY-BAR CHART REPLAY TRAINER */}
      {mode === 'replay' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {/* Process & Purpose Guide for Chart Replay Trainer */}
          <div
            className="glass-card"
            style={{
              padding: '0.85rem 1.1rem',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '0.7rem'
            }}
          >
            <div style={{ padding: '0.55rem 0.7rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 800, color: '#efc66d', marginBottom: '0.2rem' }}>
                Step 1 · Read Blind Price Action
              </div>
              <p style={{ margin: 0, fontSize: '0.71rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                Future candles are hidden so you cannot peek ahead. Watch candlestick structure alongside <strong>EMA 9</strong> (short-term momentum) and <strong>EMA 21</strong> (trend baseline).
              </p>
            </div>
            <div style={{ padding: '0.55rem 0.7rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 800, color: 'var(--bull-green)', marginBottom: '0.2rem' }}>
                Step 2 · Size Entries &amp; Step Bars
              </div>
              <p style={{ margin: 0, fontSize: '0.71rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                Click <strong>Buy 25% / 50% / 100%</strong> on the Execution Pad to deploy your virtual $10,000, then press <strong>Play</strong>, <strong>+1 Bar</strong>, or <strong>+5 Bars</strong> to test your timing.
              </p>
            </div>
            <div style={{ padding: '0.55rem 0.7rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 800, color: '#818cf8', marginBottom: '0.2rem' }}>
                Step 3 · Close &amp; Benchmark Skill
              </div>
              <p style={{ margin: 0, fontSize: '0.71rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                Every entry/exit marks a green or red dot on the chart and logs realized P&amp;L. Compare your <strong>Replay Return</strong> against passive Buy &amp; Hold over the exact same bars.
              </p>
            </div>
          </div>

          <div className="bt-replay-grid">
          <div className="glass-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div className="bt-replay-controls">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setIsPlaying((p) => !p)}
                  disabled={replayLoading || replayBars.length === 0}
                  style={{ padding: '0.38rem 0.85rem', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setReplayIdx((i) => Math.min(replayBars.length, i + 1))}
                  disabled={replayIdx >= replayBars.length}
                  style={{ padding: '0.38rem 0.65rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <SkipForward size={13} /> +1 Bar
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setReplayIdx((i) => Math.min(replayBars.length, i + 5))}
                  disabled={replayIdx >= replayBars.length}
                  style={{ padding: '0.38rem 0.65rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <FastForward size={13} /> +5 Bars
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleResetReplay}
                  style={{ padding: '0.38rem 0.65rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                >
                  <RotateCcw size={13} /> Reset
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <div className="opt-seg-group font-mono">
                  {[1, 2, 4].map((spd) => (
                    <button key={spd} type="button" className={replaySpeed === spd ? 'is-active' : ''} onClick={() => setReplaySpeed(spd)}>
                      {spd}x
                    </button>
                  ))}
                </div>
                <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                  Bar {replayIdx} / {replayBars.length}
                </span>
              </div>
            </div>

            {replayBars.length > 0 && (
              <input
                type="range"
                min={20}
                max={replayBars.length}
                value={replayIdx}
                onChange={(e) => {
                  setIsPlaying(false);
                  setReplayIdx(Number(e.target.value));
                }}
                style={{ width: '100%', accentColor: '#efc66d', cursor: 'pointer' }}
              />
            )}

            {replayLoading ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading historical bars for {symbol}…</div>
            ) : (
              <ReplayCandleChart bars={replayBars} visibleCount={replayIdx} markers={replayMarkers} currencyPrefix={currPrefix} />
            )}
          </div>

          {/* Replay Paper Execution Pad */}
          <div className="glass-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <h3 style={{ margin: 0, fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Replay Execution Pad ({symbol})
              </h3>
              {(() => {
                const startIdxBase = Math.min(Math.max(25, Math.floor(replayBars.length * 0.35)), Math.max(1, replayBars.length - 1));
                const startClose = replayBars[Math.max(0, startIdxBase - 1)]?.close || 0;
                const bhPct = startClose > 0 && currentReplayBar ? ((currentReplayBar.close - startClose) / startClose) * 100 : 0;
                const userPct = ((replayEquity - 10000) / 10000) * 100;
                return (
                  <span className="font-mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                    You <strong className={userPct >= 0 ? 'text-bull' : 'text-bear'}>{userPct >= 0 ? '+' : ''}{userPct.toFixed(1)}%</strong> · B&amp;H <strong style={{ color: '#818cf8' }}>{bhPct >= 0 ? '+' : ''}{bhPct.toFixed(1)}%</strong>
                  </span>
                );
              })()}
            </div>

            <div className="bt-replay-stats font-mono">
              <div className="opt-stat-cell">
                <span>Replay Equity</span>
                <strong className={replayEquity >= 10000 ? 'text-bull' : 'text-bear'}>${replayEquity.toFixed(2)}</strong>
              </div>
              <div className="opt-stat-cell">
                <span>Cash Balance</span>
                <strong>${replayCash.toFixed(2)}</strong>
              </div>
              <div className="opt-stat-cell">
                <span>Open P&amp;L</span>
                <strong className={replayUnrealized >= 0 ? 'text-bull' : 'text-bear'}>
                  {replayUnrealized >= 0 ? '+' : '-'}${Math.abs(replayUnrealized).toFixed(2)}
                </strong>
              </div>
              <div className="opt-stat-cell">
                <span>Realized P&amp;L</span>
                <strong className={replayRealized >= 0 ? 'text-bull' : 'text-bear'}>
                  {replayRealized >= 0 ? '+' : '-'}${Math.abs(replayRealized).toFixed(2)}
                </strong>
              </div>
            </div>

            {replayPos && currentReplayBar && (
              <div className="font-mono" style={{ fontSize: '0.72rem', padding: '0.45rem 0.65rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>
                  Holding <strong>{replayPos.shares.toFixed(3)}</strong> sh @ {currPrefix}{replayPos.avgPrice.toFixed(2)}
                </span>
                <span className={replayUnrealized >= 0 ? 'text-bull' : 'text-bear'} style={{ fontWeight: 800 }}>
                  {replayPos.avgPrice > 0 ? `${((currentReplayBar.close - replayPos.avgPrice) / replayPos.avgPrice * 100 >= 0 ? '+' : '')}${(((currentReplayBar.close - replayPos.avgPrice) / replayPos.avgPrice) * 100).toFixed(2)}%` : '0.00%'}
                </span>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
              {[0.25, 0.5, 1.0].map((frac) => (
                <button
                  key={frac}
                  type="button"
                  className="btn btn-bull"
                  disabled={!currentReplayBar || replayCash < 10}
                  onClick={() => handleReplayBuy(frac)}
                  style={{ fontSize: '0.73rem', padding: '0.45rem 0.4rem', fontWeight: 800 }}
                >
                  Buy {frac * 100}%
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-bear"
              disabled={!replayPos || !currentReplayBar}
              onClick={handleReplaySellAll}
              style={{ width: '100%', fontSize: '0.78rem', padding: '0.52rem', fontWeight: 800 }}
            >
              {replayPos ? `Close ${replayPos.shares.toFixed(3)} ${symbol} @ ${currPrefix}${currentReplayBar?.close?.toFixed(2)}` : 'No Open Replay Position'}
            </button>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.65rem' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.4rem', textTransform: 'uppercase' }}>
                Session Trades ({replayTrades.length})
              </div>
              {replayTrades.length === 0 ? (
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Step forward and practice entries/exits without seeing future bars.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '180px', overflowY: 'auto' }}>
                  {replayTrades.map((t) => (
                    <div key={t.id} className="font-mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', padding: '0.35rem 0.5rem', borderRadius: '6px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                      <span>{t.date}</span>
                      <span className={t.pnl >= 0 ? 'text-bull' : 'text-bear'} style={{ fontWeight: 800 }}>
                        {t.pnl >= 0 ? '+' : '-'}${Math.abs(t.pnl).toFixed(2)} ({t.pnlPct >= 0 ? '+' : ''}{t.pnlPct.toFixed(1)}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default BacktestReplayDesk;
