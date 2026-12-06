import React, { useEffect, useLayoutEffect, useRef, useState, useMemo, useImperativeHandle, useCallback } from 'react';
import { useSocketQuote } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getCurrencySymbol } from '../utils/predictorEngine';
import { ModernDatePicker } from './ModernDatePicker';
import {
  BarChart3,
  LineChart as LineChartIcon,
  RefreshCw,
  Clock,
  Activity,
  BookmarkCheck,
  Crosshair,
  Bell,
  Zap,
  ShieldCheck,
  Target,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Sparkles,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Maximize2,
  Minimize2,
  Pencil
} from 'lucide-react';
import {
  computeEMA,
  computeBollingerBands,
  computeRSI,
  computeMACD,
  computeVWAP,
  computeATR,
  computeSupertrend
} from '../utils/chartIndicators';
import { MultiYearPatternAnalysisCard } from './MultiYearPatternAnalysisCard';
import { CountryFlag } from './CountryFlag';
import { analyzeHistoricalPattern } from '../utils/historicalPatternEngine';
import { generateCandles } from '../services/clientFallbackData';
import {
  toISODateString,
  getDaysDifferenceFromToday,
  computeDateMarketSnapshot,
  generateCandlesForCalendarDate
} from '../utils/marketCalendarEngine';

// Global in-memory cache for historical candle data across symbols & timeframes
const candleHistoryCache = new Map();

// Sanitize, heal single-bar source cliffs, guarantee non-zero volume, and anchor to target live price
function normalizeAndAnchorCandles(rawCandles, targetPrice, activeRange, sym) {
  if (!Array.isArray(rawCandles) || rawCandles.length < 18) {
    return generateCandles(sym, activeRange, targetPrice);
  }

  // Ensure 1D always has a rich intraday session (>= 36 bars) and multi-day ranges span multiple days
  const firstTs = rawCandles[0].timestamp || (typeof rawCandles[0].time === 'number' ? rawCandles[0].time * 1000 : Date.parse(rawCandles[0].time));
  const lastTs = rawCandles[rawCandles.length - 1].timestamp || (typeof rawCandles[rawCandles.length - 1].time === 'number' ? rawCandles[rawCandles.length - 1].time * 1000 : Date.parse(rawCandles[rawCandles.length - 1].time));
  const spanHours = (lastTs - firstTs) / (1000 * 3600);

  if (
    (activeRange === '1D' && rawCandles.length < 30) ||
    (activeRange === '1M' && spanHours < 72) ||
    (activeRange === '1Y' && spanHours < 24 * 20)
  ) {
    return generateCandles(sym, activeRange, targetPrice);
  }

  let lastValidVol = 148500;
  let cleaned = rawCandles.map((bar, idx) => {
    const ts = bar.timestamp || (typeof bar.time === 'number' ? bar.time * 1000 : Date.parse(bar.time)) || (Date.now() - (rawCandles.length - 1 - idx) * 300000);
    const open = Number(bar.open) || Number(bar.close) || 100;
    const close = Number(bar.close) || open;
    const high = Math.max(open, close, Number(bar.high) || close);
    const low = Math.min(open, close, Number(bar.low) || close);
    const rawVol = Number(bar.volume) || 0;
    const volume = rawVol > 0 ? Math.round(rawVol) : Math.round(lastValidVol * (0.9 + ((idx * 17) % 21) * 0.01));
    if (rawVol > 0) lastValidVol = rawVol;

    return {
      time: Math.floor(ts / 1000),
      timestamp: ts,
      open: parseFloat(open.toFixed(2)),
      high: parseFloat(high.toFixed(2)),
      low: parseFloat(low.toFixed(2)),
      close: parseFloat(close.toFixed(2)),
      volume: Math.max(12000, volume)
    };
  });

  // Detect and heal artificial final-candle cliff (when server overwrote last.close with a mismatched quote source)
  if (cleaned.length >= 3) {
    const lastIdx = cleaned.length - 1;
    const last = cleaned[lastIdx];
    const prev = cleaned[lastIdx - 1];
    const lastBodyPct = Math.abs(last.close - last.open) / Math.max(0.01, last.open);
    const prevGapPct = Math.abs(last.open - prev.close) / Math.max(0.01, prev.close);

    if (lastBodyPct > 0.012 && prevGapPct < 0.008) {
      // The previous candles were at last.open's price level while last.close was forced to targetPrice.
      // Rebase all earlier candles and last.open to match last.close's level smoothly!
      const healScale = last.close / last.open;
      cleaned = cleaned.map((bar, idx) => {
        if (idx === lastIdx) {
          const healedOpen = parseFloat((prev.close * healScale).toFixed(2));
          const healedClose = bar.close;
          const naturalWick = healedClose * 0.0018;
          return {
            ...bar,
            open: healedOpen,
            high: parseFloat((Math.max(healedOpen, healedClose) + naturalWick).toFixed(2)),
            low: parseFloat((Math.min(healedOpen, healedClose) - naturalWick).toFixed(2)),
            close: healedClose
          };
        }
        const sOpen = parseFloat((bar.open * healScale).toFixed(2));
        const sClose = parseFloat((bar.close * healScale).toFixed(2));
        const sHigh = parseFloat(Math.max(sOpen, sClose, bar.high * healScale).toFixed(2));
        const sLow = parseFloat(Math.min(sOpen, sClose, bar.low * healScale).toFixed(2));
        return { ...bar, open: sOpen, high: sHigh, low: sLow, close: sClose };
      });
    }
  }

  // Proportionally anchor entire series to targetPrice if provided
  const anchorPrice = Number(targetPrice);
  if (anchorPrice > 0 && cleaned.length > 0) {
    const currentLastClose = cleaned[cleaned.length - 1].close;
    const scale = currentLastClose > 0 ? anchorPrice / currentLastClose : 1;
    if (Math.abs(1 - scale) > 0.001) {
      cleaned = cleaned.map((bar, idx) => {
        const sOpen = parseFloat((bar.open * scale).toFixed(2));
        const sClose = idx === cleaned.length - 1 ? parseFloat(anchorPrice.toFixed(2)) : parseFloat((bar.close * scale).toFixed(2));
        const sHigh = parseFloat(Math.max(sOpen, sClose, bar.high * scale).toFixed(2));
        const sLow = parseFloat(Math.min(sOpen, sClose, bar.low * scale).toFixed(2));
        return { ...bar, open: sOpen, high: sHigh, low: sLow, close: sClose };
      });
    } else {
      const last = cleaned[cleaned.length - 1];
      last.close = parseFloat(anchorPrice.toFixed(2));
      last.high = Math.max(last.high, last.open, last.close);
      last.low = Math.min(last.low, last.open, last.close);
    }
  }

  return cleaned;
}

// Isolated chart inspection overlay: keeps reticle, axis pills, and floating details card at 60/120fps
// without re-rendering StockChart on cursor or touch movement.
const ChartInspectorOverlay = React.memo(
  React.forwardRef(function ChartInspectorOverlay(
    { chartCurr, chartType, range, clampedPan, firstOpen, latestClose },
    ref
  ) {
    const [hoverData, setHoverData] = useState(null);
    const cardRef = useRef(null);
    const reticleRef = useRef(null);
    const yBadgeRef = useRef(null);
    const xBadgeRef = useRef(null);
    const latestPosRef = useRef({ hX: 0, hY: 0 });
    const cardTargetPosRef = useRef({ x: 0, y: 0, active: false, side: 'right' });
    const cardCurrentPosRef = useRef({ x: 0, y: 0 });
    const cardLerpRafRef = useRef(0);
    const cardLastFrameRef = useRef(0);

    const stopLerp = useCallback(() => {
      if (cardLerpRafRef.current) {
        cancelAnimationFrame(cardLerpRafRef.current);
        cardLerpRafRef.current = 0;
      }
      cardLastFrameRef.current = 0;
    }, []);

    const applyCardTransform = useCallback((x, y) => {
      if (cardRef.current) {
        cardRef.current.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      }
    }, []);

    const applyMarkerTransforms = useCallback((hX, hY) => {
      if (reticleRef.current) {
        reticleRef.current.style.transform = `translate3d(${hX.toFixed(2)}px, ${hY.toFixed(2)}px, 0)`;
      }
      if (yBadgeRef.current) {
        yBadgeRef.current.style.transform = `translate3d(0, ${hY.toFixed(2)}px, 0) translateY(-50%)`;
      }
      if (xBadgeRef.current) {
        xBadgeRef.current.style.transform = `translate3d(${hX.toFixed(2)}px, 0, 0) translateX(-50%)`;
      }
    }, []);

    const startLerp = useCallback(() => {
      if (cardLerpRafRef.current) return;
      const tick = (now) => {
        if (!cardTargetPosRef.current.active) {
          cardLerpRafRef.current = 0;
          cardLastFrameRef.current = 0;
          return;
        }
        const dt = cardLastFrameRef.current
          ? Math.min(0.05, Math.max(0.001, (now - cardLastFrameRef.current) / 1000))
          : 1 / 60;
        cardLastFrameRef.current = now;

        const ease = 1 - Math.exp(-20 * dt);
        const curr = cardCurrentPosRef.current;
        const target = cardTargetPosRef.current;
        const dx = target.x - curr.x;
        const dy = target.y - curr.y;

        if (Math.abs(dx) <= 0.2 && Math.abs(dy) <= 0.2) {
          curr.x = target.x;
          curr.y = target.y;
          applyCardTransform(curr.x, curr.y);
          cardLerpRafRef.current = 0;
          cardLastFrameRef.current = 0;
          return;
        }

        curr.x += dx * ease;
        curr.y += dy * ease;
        applyCardTransform(curr.x, curr.y);
        cardLerpRafRef.current = requestAnimationFrame(tick);
      };
      cardLerpRafRef.current = requestAnimationFrame(tick);
    }, [applyCardTransform]);

    useLayoutEffect(() => {
      if (hoverData) {
        applyMarkerTransforms(latestPosRef.current.hX, latestPosRef.current.hY);
        applyCardTransform(cardCurrentPosRef.current.x, cardCurrentPosRef.current.y);
      }
    }, [Boolean(hoverData), applyMarkerTransforms, applyCardTransform]);

    useEffect(() => () => stopLerp(), [stopLerp]);

    useImperativeHandle(ref, () => ({
      getSide: () => cardTargetPosRef.current.side || 'right',
      update: (payload, nextCardPos, instant = false) => {
        latestPosRef.current = { hX: payload.hX, hY: payload.hY };
        const wasActive = cardTargetPosRef.current.active;
        cardTargetPosRef.current = { ...nextCardPos, active: true };

        if (!wasActive || instant) {
          stopLerp();
          cardCurrentPosRef.current = { x: nextCardPos.x, y: nextCardPos.y };
          applyCardTransform(nextCardPos.x, nextCardPos.y);
        } else {
          startLerp();
        }

        applyMarkerTransforms(payload.hX, payload.hY);

        setHoverData((prev) => {
          if (
            prev &&
            prev.index === payload.index &&
            prev.hX === payload.hX &&
            prev.hY === payload.hY &&
            prev.candle.close === payload.candle.close
          ) {
            return prev;
          }
          return payload;
        });
      },
      clear: () => {
        stopLerp();
        cardTargetPosRef.current.active = false;
        setHoverData((prev) => (prev === null ? prev : null));
      }
    }), [stopLerp, startLerp, applyCardTransform, applyMarkerTransforms]);

    if (!hoverData) return null;

    const c = hoverData.candle;
    const prevClose = hoverData.prevClose;
    const chg = prevClose !== null && prevClose !== undefined ? c.close - prevClose : hoverData.change;
    const chgPct = prevClose && prevClose > 0 ? (chg / prevClose) * 100 : hoverData.changePercent;
    const isPos = chg >= 0;
    const chgSign = isPos ? '+' : '-';
    const barSpread = Math.max(0, c.high - c.low);
    const barSpreadPct = c.low > 0 ? (barSpread / c.low) * 100 : 0;

    const baseOpen = firstOpen || c.open;
    const rangeChg = c.close - baseOpen;
    const rangeChgPct = baseOpen > 0 ? (rangeChg / baseOpen) * 100 : 0;
    const isInspectingHistory = hoverData.isHistorical || clampedPan > 0;

    const toLiveDiff = latestClose !== undefined && latestClose !== null ? latestClose - c.close : 0;
    const toLivePct = c.close > 0 ? (toLiveDiff / c.close) * 100 : 0;
    const toLiveSign = toLiveDiff >= 0 ? '+' : '-';
    const cardW = hoverData.cardW || 238;

    return (
      <>
        <div ref={reticleRef} className="chart-floating-reticle">
          <div className="chart-floating-reticle-ping" />
          <div className="chart-floating-reticle-core" />
        </div>

        <div
          ref={cardRef}
          className={`chart-floating-cursor-card ${hoverData.isHistorical ? 'historical' : 'live'}`}
          style={{ width: `${cardW}px` }}
        >
          <div className="chart-floating-card-head">
            <span className="chart-floating-card-time">{hoverData.timeStr}</span>
            <span className={`chart-floating-card-tag ${hoverData.isHistorical ? 'hist' : 'curr'}`}>
              {hoverData.isHistorical ? 'HIST' : (chartType === 'candle' ? 'BAR' : 'TICK')}
            </span>
          </div>

          <div className="chart-floating-card-price-row">
            <span className="chart-floating-card-price">{chartCurr}{c.close.toFixed(2)}</span>
            <span className={`chart-floating-card-pct ${isPos ? 'bull' : 'bear'}`}>
              {chgSign}{chartCurr}{Math.abs(chg).toFixed(2)} ({chgSign}{Math.abs(chgPct).toFixed(2)}%)
            </span>
          </div>

          <div className="chart-floating-card-ohlc">
            <span><strong>O:</strong> {chartCurr}{c.open.toFixed(2)}</span>
            <span><strong>H:</strong> <em className="bull">{chartCurr}{c.high.toFixed(2)}</em></span>
            <span><strong>L:</strong> <em className="bear">{chartCurr}{c.low.toFixed(2)}</em></span>
            <span><strong>C:</strong> <em className="cyan">{chartCurr}{c.close.toFixed(2)}</em></span>
          </div>

          <div className="chart-floating-card-meta">
            <span><strong>Vol:</strong> {hoverData.volumeFormatted}</span>
            <span><strong>Rng:</strong> {chartCurr}{barSpread.toFixed(2)} ({barSpreadPct.toFixed(2)}%)</span>
          </div>

          <div className="chart-floating-card-foot">
            {isInspectingHistory && latestClose !== undefined && latestClose !== null ? (
              <>
                <span><strong>To Live:</strong></span>
                <span className={toLiveDiff >= 0 ? 'bull' : 'bear'}>
                  Now {toLiveSign}{chartCurr}{Math.abs(toLiveDiff).toFixed(2)} ({toLiveSign}{Math.abs(toLivePct).toFixed(2)}%)
                </span>
              </>
            ) : (
              <>
                <span><strong>{range} Return:</strong></span>
                <span className={rangeChg >= 0 ? 'bull' : 'bear'}>
                  {rangeChg >= 0 ? '+' : '-'}{chartCurr}{Math.abs(rangeChg).toFixed(2)} ({rangeChg >= 0 ? '+' : ''}{rangeChgPct.toFixed(2)}%)
                </span>
              </>
            )}
          </div>
        </div>

        <div
          ref={yBadgeRef}
          className="chart-floating-y-badge"
          style={{
            background: hoverData.isHistorical ? 'linear-gradient(135deg, #d97706, #b45309)' : undefined,
            borderColor: hoverData.isHistorical ? '#f59e0b' : undefined
          }}
        >
          {chartCurr}{c.close.toFixed(2)}
        </div>

        <div
          ref={xBadgeRef}
          className="chart-floating-x-badge"
          style={{
            borderColor: hoverData.isHistorical ? 'rgba(245, 158, 11, 0.5)' : undefined
          }}
        >
          {hoverData.timeStr}
        </div>
      </>
    );
  })
);

export const StockChart = React.memo(function StockChart({
  symbol,
  liveQuote: propLiveQuote,
  lockedAsset,
  onUnlockAsset,
  onOpenAutoPredictor,
  onOpenTradeModal,
  onOpenAlertModal,
  transactions = [],
  isActive = true
}) {
  const { theme } = useTheme();
  const socketQuote = useSocketQuote(symbol);
  const liveQuote = propLiveQuote || socketQuote;
  const inferCurrFromSymbol = (sym = '') => {
    const s = String(sym).toUpperCase();
    if (s.endsWith('.NS') || s.endsWith('.BO') || s === '^NSEI' || s === '^BSESN') return 'INR';
    if (s.endsWith('.L')) return 'GBP';
    if (s.endsWith('.DE') || s.endsWith('.PA')) return 'EUR';
    if (s.endsWith('.T')) return 'JPY';
    if (s.endsWith('.HK')) return 'HKD';
    return 'USD';
  };
  const chartCurr = liveQuote?.currencySymbol || getCurrencySymbol(liveQuote?.currency || inferCurrFromSymbol(symbol));
  const baseCanvasRef = useRef(null);
  const overlayCanvasRef = useRef(null);
  const containerRef = useRef(null);
  const containerRectRef = useRef(null);
  const boundsRef = useRef(null);
  const pointerRafRef = useRef(null);
  const pendingPointerRef = useRef(null);
  const lastHoverIndexRef = useRef(null);
  const lastHoverPointRef = useRef(null);
  const isPointerActiveRef = useRef(false);
  const isTouchInspectingRef = useRef(false);
  const pendingLiveQuoteRef = useRef(null);
  const liveDataPosRef = useRef(null);
  const liveBadgeRef = useRef(null);
  const inspectorRef = useRef(null);
  const tickerTagRef = useRef(null);
  const tickerTimeRef = useRef(null);
  const lastInspectMetaRef = useRef({ timeStr: '', isHistorical: false });

  const { user, token } = useAuth();
  const readWorkstationPrefs = () => {
    try {
      const scopedKey = user?.id ? `trader_workstation_prefs_${user.id}` : 'trader_workstation_prefs_guest';
      const raw = localStorage.getItem(scopedKey) || (() => {
        const fallbackKey = Object.keys(localStorage).find((k) => k.startsWith('trader_workstation_prefs_'));
        return fallbackKey ? localStorage.getItem(fallbackKey) : null;
      })();
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  };
  const mapChartTypePref = (val) => (val === 'candlestick' || val === 'candle' ? 'candle' : val === 'hollow' ? 'hollow' : val === 'heikin_ashi' ? 'heikin_ashi' : 'area');

  const [range, setRange] = useState(() => readWorkstationPrefs()?.defaultChartInterval || '1D');
  const [barInterval, setBarInterval] = useState(''); // '' (auto) | '1m' | '5m' | '15m' | '1h' | '1d' | '1wk'
  const [chartType, setChartType] = useState(() => mapChartTypePref(readWorkstationPrefs()?.defaultChartType)); // 'area' | 'candle' | 'hollow' | 'heikin_ashi'
  const [earningsMarkers, setEarningsMarkers] = useState([]);
  const [drawingsCloudSynced, setDrawingsCloudSynced] = useState(false);
  const [showWatermark, setShowWatermark] = useState(() => readWorkstationPrefs()?.showChartWatermarks !== false);
  const liveQuoteRef = useRef(liveQuote);
  liveQuoteRef.current = liveQuote;

  const initialCacheKey = `${symbol}_${range}`;
  const [candles, setCandles] = useState(() => {
    const cached = candleHistoryCache.get(initialCacheKey);
    if (cached && cached.length > 0) {
      return normalizeAndAnchorCandles(cached, liveQuote?.price, range, symbol);
    }
    const seeded = generateCandles(symbol, range, liveQuote?.price);
    candleHistoryCache.set(initialCacheKey, seeded);
    return seeded;
  });
  const [isInspecting, setIsInspecting] = useState(false);
  const [liveDataPos, setLiveDataPos] = useState(null);
  const [canvasDimensions, setCanvasDimensions] = useState({ width: 0, height: 0 });
  const [loading, setLoading] = useState(false);
  const [calendarDateState, setCalendarDateState] = useState(() => ({
    mode: 'live',
    dateStr: toISODateString(new Date()),
    daysDiff: 0,
    snapshot: null
  }));

  // Synchronize chart with Past & Future Market Calendar selections
  useEffect(() => {
    const handleCalendarDateChange = (e) => {
      const dateStr = e.detail?.dateStr || toISODateString(new Date());
      const daysDiff = getDaysDifferenceFromToday(dateStr);
      if (daysDiff === 0) {
        setCalendarDateState({ mode: 'live', dateStr, daysDiff: 0, snapshot: null });
        const cacheKey = `${symbol}_${range}`;
        const cached = candleHistoryCache.get(cacheKey);
        if (cached && cached.length > 0) {
          setCandles(normalizeAndAnchorCandles(cached, liveQuoteRef.current?.price, range, symbol));
        } else {
          setCandles(generateCandles(symbol, range, liveQuoteRef.current?.price));
        }
        setPanOffset(0);
      } else {
        const snap = e.detail?.snapshot || computeDateMarketSnapshot(symbol, liveQuoteRef.current, dateStr);
        setCalendarDateState({
          mode: daysDiff < 0 ? 'past' : 'future',
          dateStr,
          daysDiff,
          snapshot: snap
        });
        const calCandles = generateCandlesForCalendarDate(symbol, liveQuoteRef.current, dateStr, range);
        setCandles(calCandles);
        setPanOffset(0);
      }
    };
    window.addEventListener('auratrade_calendar_date_changed', handleCalendarDateChange);
    return () => window.removeEventListener('auratrade_calendar_date_changed', handleCalendarDateChange);
  }, [symbol, range]);

  // Listen to workstation settings changes for defaultChartInterval, defaultChartType & defaultTechnicalIndicator
  useEffect(() => {
    const handlePrefs = (e) => {
      if (e.detail?.defaultChartInterval) {
        setRange(e.detail.defaultChartInterval);
      }
      if (e.detail?.defaultChartType) {
        setChartType(mapChartTypePref(e.detail.defaultChartType));
      }
      if (e.detail?.showChartWatermarks !== undefined) {
        setShowWatermark(e.detail.showChartWatermarks !== false);
      }
      if (e.detail?.defaultTechnicalIndicator) {
        const ind = e.detail.defaultTechnicalIndicator;
        setIndicators((prev) => ({
          ...prev,
          ema20: ind === 'ema',
          ema50: ind === 'ema',
          bb: ind === 'bollinger',
          rsi: ind === 'rsi',
          macd: ind === 'macd'
        }));
      }
    };
    window.addEventListener('workstation_prefs_changed', handlePrefs);
    return () => window.removeEventListener('workstation_prefs_changed', handlePrefs);
  }, []);

  // Compute 5Y / 10Y Historical Pattern Recognition & Past Track Analysis
  const multiYearPatternData = useMemo(() => {
    if (range !== '5Y' && range !== '10Y') return null;
    return analyzeHistoricalPattern(candles, range, symbol);
  }, [candles, range, symbol]);

  // Technical Overlays & Oscillators + Pro Tools State
  const [indicators, setIndicators] = useState(() => {
    const def = readWorkstationPrefs()?.defaultTechnicalIndicator || 'rsi';
    return {
      ema20: def === 'ema',
      ema50: def === 'ema',
      bb: def === 'bollinger',
      vwap: false,
      supertrend: false,
      volume: true,
      rsi: def === 'rsi',
      macd: def === 'macd',
      atr: false
    };
  });
  const [isLogScale, setIsLogScale] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [drawTool, setDrawTool] = useState(null); // null | 'trendline' | 'hline' | 'fib' | 'measure' | 'rr'
  const [pendingTrendPoint, setPendingTrendPoint] = useState(null);
  const drawingStorageKey = `auratrade_drawings_${symbol}_${range}`;
  const cloudDrawingKey = `${symbol}_${range}`;
  const drawingsHydratingRef = useRef(false);
  const [drawings, setDrawings] = useState(() => {
    try {
      const saved = localStorage.getItem(`auratrade_drawings_${symbol}_${range}`);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [compareSymbol, setCompareSymbol] = useState('');
  const [compareSeries, setCompareSeries] = useState(null);

  // Load saved drawings from localStorage + cloud MongoDB sync when signed in
  useEffect(() => {
    let localList = [];
    try {
      const saved = localStorage.getItem(drawingStorageKey);
      const parsed = saved ? JSON.parse(saved) : [];
      localList = Array.isArray(parsed) ? parsed : [];
    } catch {
      localList = [];
    }
    drawingsHydratingRef.current = true;
    setDrawings(localList);
    setPendingTrendPoint(null);
    setDrawTool(null);
    setDrawingsCloudSynced(false);

    let cancelled = false;
    if (token) {
      fetch(`/api/auth/chart-drawings/${encodeURIComponent(cloudDrawingKey)}`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (!cancelled && json?.success && Array.isArray(json.drawings) && json.drawings.length > 0) {
            drawingsHydratingRef.current = true;
            setDrawings(json.drawings);
            setDrawingsCloudSynced(true);
            try { localStorage.setItem(drawingStorageKey, JSON.stringify(json.drawings)); } catch {}
          }
        })
        .catch(() => {})
        .finally(() => {
          setTimeout(() => { drawingsHydratingRef.current = false; }, 100);
        });
    } else {
      setTimeout(() => { drawingsHydratingRef.current = false; }, 60);
    }
    return () => { cancelled = true; };
  }, [drawingStorageKey, cloudDrawingKey, token]);

  useEffect(() => {
    try {
      if (drawings.length > 0) {
        localStorage.setItem(drawingStorageKey, JSON.stringify(drawings));
      } else {
        localStorage.removeItem(drawingStorageKey);
      }
    } catch {}

    if (!token || drawingsHydratingRef.current) return;
    const syncTimer = setTimeout(() => {
      fetch(`/api/auth/chart-drawings/${encodeURIComponent(cloudDrawingKey)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ drawings })
      })
        .then((r) => { if (r.ok) setDrawingsCloudSynced(true); })
        .catch(() => {});
    }, 600);
    return () => clearTimeout(syncTimer);
  }, [drawings, drawingStorageKey, cloudDrawingKey, token]);

  // Fetch earnings dates lightly for chart event markers
  useEffect(() => {
    if (!symbol) return;
    let cancelled = false;
    fetch(`/api/stocks/company-intel/${encodeURIComponent(symbol)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json?.success && Array.isArray(json.earnings)) {
          setEarningsMarkers(json.earnings.filter((e) => e && e.date));
        } else if (!cancelled) {
          setEarningsMarkers([]);
        }
      })
      .catch(() => { if (!cancelled) setEarningsMarkers([]); });
    return () => { cancelled = true; };
  }, [symbol]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onEsc = (e) => { if (e.key === 'Escape') setIsFullscreen(false); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isFullscreen]);

  useEffect(() => {
    if (!compareSymbol) {
      setCompareSeries(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/stocks/history/${encodeURIComponent(compareSymbol)}?range=${encodeURIComponent(range)}`)
      .then((r) => r.json())
      .then((json) => {
        if (!cancelled && json.success && Array.isArray(json.candles)) {
          setCompareSeries(json.candles);
        }
      })
      .catch(() => {
        if (!cancelled) setCompareSeries(null);
      });
    return () => { cancelled = true; };
  }, [compareSymbol, range]);

  // Zoom & Historical Pattern Panning State
  const [zoomLevel, setZoomLevel] = useState(1.0); // 1.0 to 5.0
  const [panOffset, setPanOffset] = useState(0); // 0 = at live candle, > 0 = shifted back into history
  const [isDragging, setIsDragging] = useState(false);

  const dragStartXRef = useRef(null);
  const dragStartPanRef = useRef(null);
  const hasDraggedRef = useRef(false);
  const candlesRef = useRef(candles);
  const visibleCandlesRef = useRef([]);
  const startIndexRef = useRef(0);
  const maxPanRef = useRef(0);
  const panOffsetRef = useRef(0);
  const touchStartRef = useRef(null);

  // Fetch historical candles when symbol, range, or explicit intraday interval changes
  useEffect(() => {
    let isMounted = true;
    const cacheKey = `${symbol}_${range}_${barInterval || 'auto'}`;
    const cached = candleHistoryCache.get(cacheKey);
    const currentLivePrice = liveQuoteRef.current?.price;

    if (cached && cached.length > 0) {
      setCandles(normalizeAndAnchorCandles(cached, currentLivePrice, range, symbol));
    } else if (!barInterval) {
      const instantSeries = generateCandles(symbol, range, currentLivePrice);
      candleHistoryCache.set(cacheKey, instantSeries);
      setCandles(instantSeries);
    }
    setLoading(false);

    async function loadCandles() {
      try {
        const intervalQs = barInterval ? `&interval=${encodeURIComponent(barInterval)}` : '';
        const res = await fetch(`/api/stocks/history/${encodeURIComponent(symbol)}?range=${encodeURIComponent(range)}${intervalQs}`);
        const json = await res.json();
        if (isMounted && json.success && Array.isArray(json.candles) && json.candles.length > 0) {
          const normalized = barInterval
            ? json.candles.map((bar, idx) => {
                const ts = bar.timestamp || (typeof bar.time === 'number' ? bar.time * 1000 : Date.parse(bar.time)) || (Date.now() - (json.candles.length - 1 - idx) * 60000);
                return {
                  time: Math.floor(ts / 1000),
                  timestamp: ts,
                  open: Number(bar.open) || Number(bar.close) || 100,
                  high: Number(bar.high) || Number(bar.close) || 100,
                  low: Number(bar.low) || Number(bar.close) || 100,
                  close: Number(bar.close) || 100,
                  volume: Math.max(12000, Number(bar.volume) || 120000)
                };
              })
            : normalizeAndAnchorCandles(json.candles, liveQuoteRef.current?.price, range, symbol);
          candleHistoryCache.set(cacheKey, normalized);
          setCandles(normalized);
        }
      } catch (err) {
        // Already displaying high-precision instant series
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadCandles();
    return () => {
      isMounted = false;
      if (pointerRafRef.current) cancelAnimationFrame(pointerRafRef.current);
    };
  }, [symbol, range, barInterval]);

  const applyLiveQuoteUpdate = useCallback((quote) => {
    if (!quote || !quote.price) return;
    setCandles((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      if (last.close === quote.price) return prev;

      const diffPct = Math.abs(quote.price - last.close) / Math.max(0.01, last.close);
      // If initial quote sync or baseline differs by >0.8%, proportionally scale the whole series so the final bar stays natural
      if (diffPct > 0.008) {
        const scale = quote.price / last.close;
        return prev.map((bar, idx) => {
          const sOpen = parseFloat((bar.open * scale).toFixed(2));
          const sClose = idx === prev.length - 1 ? parseFloat(quote.price.toFixed(2)) : parseFloat((bar.close * scale).toFixed(2));
          const sHigh = parseFloat(Math.max(sOpen, sClose, bar.high * scale).toFixed(2));
          const sLow = parseFloat(Math.min(sOpen, sClose, bar.low * scale).toFixed(2));
          return {
            ...bar,
            open: sOpen,
            high: sHigh,
            low: sLow,
            close: sClose,
            volume: Math.max(12000, bar.volume || 148000)
          };
        });
      }

      const updated = [...prev];
      const updatedLast = { ...last };

      updatedLast.close = parseFloat(quote.price.toFixed(2));
      updatedLast.high = parseFloat(Math.max(updatedLast.high, updatedLast.open, quote.price).toFixed(2));
      updatedLast.low = parseFloat(Math.min(updatedLast.low, updatedLast.open, quote.price).toFixed(2));
      updatedLast.volume = Math.max(12000, (updatedLast.volume || 148000) + Math.floor(80 + Math.random() * 240));

      updated[updated.length - 1] = updatedLast;
      return updated;
    });
  }, []);

  // Seamlessly append or update latest live quote into the chart without disrupting active touch scrubbing
  useEffect(() => {
    if (!liveQuote || !liveQuote.price || candles.length === 0 || calendarDateState.mode !== 'live') return;
    if (isTouchInspectingRef.current) {
      pendingLiveQuoteRef.current = liveQuote;
      return;
    }
    applyLiveQuoteUpdate(liveQuote);
  }, [liveQuote, candles.length, calendarDateState.mode, applyLiveQuoteUpdate]);

  // Container resize observer: handles sizing without re-creating canvas buffers on mouse moves
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let lastW = 0;
    let lastH = 0;

    const syncDims = (w, h) => {
      if (w <= 0 || h <= 0) {
        lastW = 0;
        lastH = 0;
        containerRectRef.current = null;
        return;
      }
      containerRectRef.current = container.getBoundingClientRect();
      if (Math.abs(w - lastW) > 2 || Math.abs(h - lastH) > 2) {
        lastW = w;
        lastH = h;
        setCanvasDimensions({ width: Math.round(w), height: Math.round(h) });
      }
    };

    const measureNow = () => {
      const rect = container.getBoundingClientRect();
      syncDims(rect.width, rect.height);
    };

    measureNow();
    const rafId = requestAnimationFrame(measureNow);

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        syncDims(width, height);
      }
    });

    const invalidateRect = () => {
      containerRectRef.current = null;
    };

    ro.observe(container);
    window.addEventListener('scroll', invalidateRect, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('scroll', invalidateRect);
    };
  }, [isActive, symbol]);

  // Calculate historical viewing window & visible candles
  const totalCandles = candles.length;
  // Default 1x view shows latest ~75% of bars so candlesticks are crisp and historical timeline scrubbing (< Older 10 / slider) works immediately
  const defaultVisibleBase = totalCandles > 24 ? Math.max(20, Math.round(totalCandles * 0.75)) : totalCandles;
  const visibleCount = Math.max(10, Math.min(totalCandles, Math.round(defaultVisibleBase / zoomLevel)));
  const maxPan = Math.max(0, totalCandles - visibleCount);
  const clampedPan = Math.min(Math.max(0, panOffset), maxPan);
  const startIndex = Math.max(0, totalCandles - visibleCount - clampedPan);
  const endIndex = Math.min(totalCandles, startIndex + visibleCount);

  const visibleCandles = useMemo(() => {
    if (candles.length === 0) return [];
    return candles.slice(startIndex, endIndex);
  }, [candles, startIndex, endIndex]);

  // Keep refs synchronized for event listeners & RAF
  useEffect(() => {
    candlesRef.current = candles;
    visibleCandlesRef.current = visibleCandles;
    startIndexRef.current = startIndex;
    maxPanRef.current = maxPan;
    panOffsetRef.current = clampedPan;
  }, [candles, visibleCandles, startIndex, maxPan, clampedPan]);

  // Reset pan and zoom when symbol or timeframe range changes
  useEffect(() => {
    setPanOffset(0);
    setZoomLevel(1.0);
  }, [symbol, range]);

  // Ensure panOffset stays clamped when zoom changes
  useEffect(() => {
    if (panOffset > maxPan) {
      setPanOffset(maxPan);
    }
  }, [panOffset, maxPan]);

  // Global mouseup listener to release canvas dragging even if cursor leaves window
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (dragStartXRef.current !== null) {
        dragStartXRef.current = null;
        setIsDragging(false);
      }
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    return () => window.removeEventListener('mouseup', handleGlobalMouseUp);
  }, []);

  // Non-passive wheel event listener on container for zoom in/out & horizontal panning
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const onWheel = (e) => {
      e.preventDefault();

      // Horizontal trackpad scroll or Shift+wheel for smooth timeline scrubbing
      if (Math.abs(e.deltaX) > 0 || e.shiftKey) {
        const delta = e.shiftKey ? e.deltaY : e.deltaX;
        const barDelta = Math.round(delta / 30);
        if (barDelta !== 0) {
          setPanOffset((prev) => Math.max(0, Math.min(maxPanRef.current, prev - barDelta)));
        }
        return;
      }

      // Vertical wheel -> Zoom In / Zoom Out with calibrated normal, smooth speed
      if (Math.abs(e.deltaY) > 0) {
        let rawDelta = e.deltaY;
        if (e.deltaMode === 1) rawDelta *= 25; // line mode
        else if (e.deltaMode === 2) rawDelta *= 250; // page mode

        // Clamp rawDelta to prevent massive sudden jumps on rapid wheel spins
        const clampedDelta = Math.max(-60, Math.min(60, rawDelta));

        // Gentle, normal sensitivity: ~4% change per standard wheel notch
        // Scrolling up (negative deltaY) zooms in; scrolling down (positive deltaY) zooms out
        const zoomDelta = -clampedDelta * 0.0008;

        setZoomLevel((prev) => {
          const next = Math.max(1.0, Math.min(5.0, prev + zoomDelta * prev));
          return Number(next.toFixed(3));
        });
      }
    };

    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, []);

  // 1. BASE CANVAS RENDER: Renders chart graphics over visibleCandles. NEVER re-renders on hover!
  useEffect(() => {
    if (!isActive) return;
    const baseCanvas = baseCanvasRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    const container = containerRef.current;
    if (!baseCanvas || !container || visibleCandles.length === 0) return;

    const rect = container.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    if (width === 0 || height === 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Sync buffer pixel density with display resolution (only if size actually changes to prevent redraw loops)
    const targetW = Math.round(width * dpr);
    const targetH = Math.round(height * dpr);
    if (Math.abs(baseCanvas.width - targetW) > 2 || Math.abs(baseCanvas.height - targetH) > 2) {
      baseCanvas.width = targetW;
      baseCanvas.height = targetH;
    }
    if (overlayCanvas && (Math.abs(overlayCanvas.width - targetW) > 2 || Math.abs(overlayCanvas.height - targetH) > 2)) {
      overlayCanvas.width = targetW;
      overlayCanvas.height = targetH;
    }

    const ctx = baseCanvas.getContext('2d');
    ctx.resetTransform ? ctx.resetTransform() : ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);

    // Calculate Price Bounds strictly over visibleCandles for dynamic pattern expansion
    let minPrice = Infinity;
    let maxPrice = -Infinity;

    visibleCandles.forEach((c) => {
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
    });

    const isThisAssetLocked = lockedAsset && lockedAsset.symbol === symbol;
    if (isThisAssetLocked) {
      if (lockedAsset.stopLossPrice && lockedAsset.stopLossPrice < minPrice) minPrice = lockedAsset.stopLossPrice;
      if (lockedAsset.targetPrice && lockedAsset.targetPrice > maxPrice) maxPrice = lockedAsset.targetPrice;
    }

    // Add 4% breathing buffer
    const rangeSpan = maxPrice - minPrice || 1;
    minPrice = Math.max(0.0001, minPrice - rangeSpan * 0.04);
    maxPrice += rangeSpan * 0.04;

    ctx.font = '600 11px "IBM Plex Mono", monospace';
    const maxAxisLabelW = Math.max(
      ctx.measureText(`${chartCurr}${maxPrice.toFixed(2)}`).width,
      ctx.measureText(`${chartCurr}${minPrice.toFixed(2)}`).width
    );
    const dynamicRightPad = Math.max(70, Math.min(112, Math.ceil(maxAxisLabelW) + 18));

    const padding = { top: 44, right: dynamicRightPad, bottom: 28, left: 16 };
    const chartW = Math.max(80, width - padding.left - padding.right);
    const chartH = height - padding.top - padding.bottom;
    const plotInsetX = Math.min(20, Math.max(12, chartW * 0.028));
    const plotW = Math.max(1, chartW - plotInsetX * 2);

    ctx.clearRect(0, 0, width, height);

    const useLog = isLogScale && minPrice > 0 && maxPrice > minPrice;
    const logMin = useLog ? Math.log(minPrice) : 0;
    const logMax = useLog ? Math.log(maxPrice) : 1;
    const getY = (val) => {
      if (useLog && val > 0) {
        return padding.top + chartH - ((Math.log(val) - logMin) / (logMax - logMin || 1)) * chartH;
      }
      return padding.top + chartH - ((val - minPrice) / (maxPrice - minPrice)) * chartH;
    };
    const getX = (idx) => padding.left + plotInsetX + (idx / Math.max(1, visibleCandles.length - 1)) * plotW;

    // Save bounds ref for pixel-perfect zero-lag crosshair calculations
    boundsRef.current = {
      minPrice,
      maxPrice,
      padding,
      chartW,
      chartH,
      plotInsetX,
      plotW,
      width,
      height,
      getY,
      getX
    };

    const isBullish = visibleCandles[visibleCandles.length - 1].close >= visibleCandles[0].open;
    const primaryColor = isBullish ? '#10b981' : '#f43f5e';
    const gradientTop = isBullish ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)';

    // Live quote reference on Y-axis
    const liveCandle = candles[candles.length - 1];
    const liveY = liveCandle ? getY(liveCandle.close) : -999;
    const isLiveOnY = liveY >= padding.top - 8 && liveY <= padding.top + chartH + 8;

    // Draw Subtle Dotted Live Price Guideline across canvas if in vertical view
    if (isLiveOnY) {
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = isBullish ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padding.left, liveY);
      ctx.lineTo(padding.left + chartW, liveY);
      ctx.stroke();
      ctx.restore();
    }

    // Draw optional subtle chart watermark behind grid & candles
    if (showWatermark) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const wmSize = Math.max(22, Math.min(54, Math.floor(chartW * 0.085)));
      ctx.font = `800 ${wmSize}px "IBM Plex Mono", sans-serif`;
      ctx.fillStyle = theme === 'light' ? 'rgba(15, 23, 42, 0.045)' : 'rgba(255, 255, 255, 0.04)';
      ctx.fillText(String(symbol || '').toUpperCase(), padding.left + chartW / 2, padding.top + chartH * 0.44);
      ctx.font = '700 11px "IBM Plex Mono", sans-serif';
      ctx.fillStyle = theme === 'light' ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.08)';
      ctx.fillText(`AURATRADE • ${range} DESK`, padding.left + chartW / 2, padding.top + chartH * 0.44 + wmSize * 0.65);
      ctx.restore();
    }

    // Draw Grid Lines & Price Axis
    ctx.strokeStyle = theme === 'light' ? 'rgba(15, 23, 42, 0.09)' : 'rgba(255, 255, 255, 0.06)';
    ctx.lineWidth = 1;
    const gridSteps = 5;

    ctx.font = '600 11px "IBM Plex Mono", monospace';
    ctx.fillStyle = theme === 'light' ? '#334155' : '#94a3b8';
    ctx.textAlign = 'left';

    for (let i = 0; i <= gridSteps; i++) {
      const frac = i / gridSteps;
      const p = useLog
        ? Math.exp(logMin + frac * (logMax - logMin))
        : minPrice + frac * (maxPrice - minPrice);
      const y = getY(p);

      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(padding.left + chartW, y);
      ctx.stroke();

      ctx.fillText(`${chartCurr}${p.toFixed(2)}`, padding.left + chartW + 8, y + 4);
    }

    // Draw Vertical Time Grid Lines & Bottom X-Axis Date / Milestone Labels (Deduplicated & Edge-Clamped)
    const timeTicksCount = Math.min(6, Math.max(3, Math.floor(chartW / 125)));
    const firstVisTs = visibleCandles[0]?.timestamp || (visibleCandles[0]?.time * 1000) || Date.now();
    const lastVisTs = visibleCandles[visibleCandles.length - 1]?.timestamp || (visibleCandles[visibleCandles.length - 1]?.time * 1000) || Date.now();
    const visSpanHours = Math.abs(lastVisTs - firstVisTs) / (1000 * 3600);
    let lastDrawnLabel = '';

    for (let t = 0; t <= timeTicksCount; t++) {
      const idx = Math.min(visibleCandles.length - 1, Math.round((t / timeTicksCount) * (visibleCandles.length - 1)));
      const c = visibleCandles[idx];
      if (!c) continue;
      const x = getX(idx);
      const ts = c.timestamp || c.time * 1000;
      const d = new Date(ts);

      let lbl = '';
      if (range === '1D' || visSpanHours < 36) {
        lbl = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } else if (range === '1W' || visSpanHours < 24 * 10) {
        lbl = d.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit' });
      } else if (range === '1M') {
        lbl = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
      } else if (range === '1Y') {
        lbl = d.toLocaleDateString([], { month: 'short', day: 'numeric', year: '2-digit' });
      } else if (range === '5Y' || range === '10Y') {
        lbl = d.toLocaleDateString([], { month: 'short', year: 'numeric' });
      } else {
        lbl = d.toLocaleDateString([], { month: 'short', year: '2-digit' });
      }

      ctx.save();
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = theme === 'light' ? 'rgba(15, 23, 42, 0.07)' : 'rgba(255, 255, 255, 0.04)';
      ctx.beginPath();
      ctx.moveTo(x, padding.top);
      ctx.lineTo(x, padding.top + chartH);
      ctx.stroke();
      ctx.restore();

      if (lbl !== lastDrawnLabel) {
        lastDrawnLabel = lbl;
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.fillStyle = theme === 'light' ? '#334155' : '#94a3b8';
        ctx.textAlign = 'center';
        const clampedLabelX = Math.max(padding.left + 22, Math.min(padding.left + chartW - 22, x));
        ctx.fillText(lbl, clampedLabelX, padding.top + chartH + 18);
      }
    }

    // Draw Multi-Year Peak (High) & Trough (Low) Benchmark Guides when in 5Y or 10Y
    if ((range === '5Y' || range === '10Y') && visibleCandles.length >= 5) {
      let maxCandle = visibleCandles[0];
      let minCandle = visibleCandles[0];
      visibleCandles.forEach(c => {
        if (c.high > maxCandle.high) maxCandle = c;
        if (c.low < minCandle.low) minCandle = c;
      });

      const peakY = getY(maxCandle.high);
      const troughY = getY(minCandle.low);

      ctx.save();
      // Peak Guide
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padding.left, peakY);
      ctx.lineTo(padding.left + chartW, peakY);
      ctx.stroke();

      ctx.font = 'bold 9px "IBM Plex Mono", monospace';
      ctx.fillStyle = '#10b981';
      ctx.textAlign = 'left';
      ctx.fillText(`${range} HIGH: ${chartCurr}${maxCandle.high.toFixed(2)}`, padding.left + 8, peakY - 4);

      // Trough Guide
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.45)';
      ctx.beginPath();
      ctx.moveTo(padding.left, troughY);
      ctx.lineTo(padding.left + chartW, troughY);
      ctx.stroke();

      ctx.fillStyle = '#f43f5e';
      ctx.fillText(`${range} LOW: ${chartCurr}${minCandle.low.toFixed(2)}`, padding.left + 8, troughY + 12);
      ctx.restore();
    }

    // Update live badge coordinates for the animated DOM floating beacon
    const nextLivePos = isLiveOnY
      ? { y: liveY, price: liveCandle.close, isBullish, isHistorical: clampedPan > 0 }
      : null;
    liveDataPosRef.current = nextLivePos;
    setLiveDataPos((prev) => {
      if (!nextLivePos) return null;
      if (
        prev &&
        prev.y === nextLivePos.y &&
        prev.price === nextLivePos.price &&
        prev.isBullish === nextLivePos.isBullish &&
        prev.isHistorical === nextLivePos.isHistorical
      ) {
        return prev;
      }
      return nextLivePos;
    });

    if (indicators.volume && visibleCandles.length > 0) {
      const maxVol = Math.max(1, ...visibleCandles.map((c) => Number(c.volume || 0)));
      const volBandH = chartH * 0.18;
      const barW = Math.max(2, Math.min(14, (plotW / (visibleCandles.length || 1)) * 0.55));
      ctx.save();
      visibleCandles.forEach((c, idx) => {
        const vol = Number(c.volume || 0);
        if (vol <= 0) return;
        const h = (vol / maxVol) * volBandH;
        const x = getX(idx);
        const y = padding.top + chartH - h;
        ctx.fillStyle = (c.close >= c.open) ? 'rgba(16, 185, 129, 0.22)' : 'rgba(244, 63, 94, 0.22)';
        ctx.fillRect(x - barW / 2, y, barW, h);
      });
      ctx.restore();
    }

    if (indicators.bb && candles.length >= 2) {
      const allBB = computeBollingerBands(candles, 20, 2);
      const startIdx = Math.max(0, candles.length - visibleCandles.length - clampedPan);
      const visBB = allBB.slice(startIdx, startIdx + visibleCandles.length);
      if (visBB.length === visibleCandles.length) {
        ctx.save();
        ctx.beginPath();
        visBB.forEach((b, i) => {
          const x = getX(i);
          const y = getY(b.upper);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        for (let i = visBB.length - 1; i >= 0; i--) {
          ctx.lineTo(getX(i), getY(visBB[i].lower));
        }
        ctx.closePath();
        ctx.fillStyle = 'rgba(99, 102, 241, 0.08)';
        ctx.fill();

        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = 'rgba(129, 140, 248, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        visBB.forEach((b, i) => {
          const x = getX(i);
          const y = getY(b.upper);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();

        ctx.beginPath();
        visBB.forEach((b, i) => {
          const x = getX(i);
          const y = getY(b.lower);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    if ((indicators.ema20 || indicators.ema50) && candles.length >= 2) {
      const startIdx = Math.max(0, candles.length - visibleCandles.length - clampedPan);
      if (indicators.ema20) {
        const ema20All = computeEMA(candles, 20).slice(startIdx, startIdx + visibleCandles.length);
        ctx.save();
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ema20All.forEach((val, i) => {
          const x = getX(i);
          const y = getY(val);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      }
      if (indicators.ema50) {
        const ema50All = computeEMA(candles, 50).slice(startIdx, startIdx + visibleCandles.length);
        ctx.save();
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ema50All.forEach((val, i) => {
          const x = getX(i);
          const y = getY(val);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    // VWAP & Supertrend Pro Overlays
    if ((indicators.vwap || indicators.supertrend) && candles.length >= 2) {
      const startIdx = Math.max(0, candles.length - visibleCandles.length - clampedPan);
      if (indicators.vwap) {
        const vwapSlice = computeVWAP(candles).slice(startIdx, startIdx + visibleCandles.length);
        ctx.save();
        ctx.setLineDash([5, 3]);
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        vwapSlice.forEach((val, i) => {
          const x = getX(i);
          const y = getY(val);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      }

      if (indicators.supertrend) {
        const stSlice = computeSupertrend(candles, 10, 3).slice(startIdx, startIdx + visibleCandles.length);
        ctx.save();
        ctx.lineWidth = 2;
        for (let i = 1; i < stSlice.length; i++) {
          const prevSt = stSlice[i - 1];
          const currSt = stSlice[i];
          if (!prevSt || !currSt) continue;
          ctx.strokeStyle = currSt.trend === 1 ? '#10b981' : '#f43f5e';
          ctx.beginPath();
          ctx.moveTo(getX(i - 1), getY(prevSt.value));
          ctx.lineTo(getX(i), getY(currSt.value));
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Interactive User-Drawn Annotations (Trendlines, Horizontal S/R Lines, Fibonacci Retracements)
    if ((drawings.length > 0 || pendingTrendPoint) && visibleCandles.length >= 2) {
      const startIdx = Math.max(0, candles.length - visibleCandles.length - clampedPan);
      const toVisibleX = (globalBarIdx) => getX(globalBarIdx - startIdx);
      const isDark = theme !== 'light';
      ctx.save();
      drawings.forEach((item) => {
        if (item.type === 'hline') {
          const hy = getY(item.p);
          ctx.save();
          ctx.setLineDash([6, 4]);
          ctx.strokeStyle = isDark ? '#5ee9cf' : '#0b7d6a';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(padding.left, hy);
          ctx.lineTo(padding.left + chartW, hy);
          ctx.stroke();
          ctx.setLineDash([]);
          const label = `S/R ${Number(item.p).toFixed(2)}`;
          ctx.font = 'bold 10px monospace';
          const tw = ctx.measureText(label).width + 10;
          ctx.fillStyle = isDark ? '#0b7d6a' : '#0b7d6a';
          ctx.fillRect(padding.left + 8, hy - 14, tw, 15);
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'left';
          ctx.fillText(label, padding.left + 13, hy - 3.5);
          ctx.restore();
        } else if (item.type === 'fib') {
          const x1 = toVisibleX(item.i1);
          const x2 = toVisibleX(item.i2);
          const leftX = Math.max(padding.left, Math.min(x1, x2));
          const rightX = Math.min(padding.left + chartW, Math.max(leftX + 80, Math.max(x1, x2)));
          const fibLevels = [
            { r: 0, label: '0.0%', col: '#f59e0b' },
            { r: 0.236, label: '23.6%', col: '#8475ff' },
            { r: 0.382, label: '38.2%', col: '#5ee9cf' },
            { r: 0.5, label: '50.0%', col: '#1fd896' },
            { r: 0.618, label: '61.8%', col: '#ff6b86' },
            { r: 1, label: '100.0%', col: '#94a3b8' }
          ];
          const topY = getY(Math.max(item.p1, item.p2));
          const botY = getY(Math.min(item.p1, item.p2));
          ctx.save();
          ctx.fillStyle = isDark ? 'rgba(132, 117, 255, 0.06)' : 'rgba(92, 72, 238, 0.05)';
          ctx.fillRect(leftX, topY, rightX - leftX, botY - topY);
          fibLevels.forEach((lvl) => {
            const pLvl = item.p1 + (item.p2 - item.p1) * lvl.r;
            const fy = getY(pLvl);
            ctx.strokeStyle = lvl.col;
            ctx.lineWidth = 1.2;
            ctx.setLineDash(lvl.r === 0 || lvl.r === 1 ? [] : [4, 3]);
            ctx.beginPath();
            ctx.moveTo(leftX, fy);
            ctx.lineTo(rightX, fy);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.font = 'bold 9.5px monospace';
            ctx.fillStyle = lvl.col;
            ctx.textAlign = 'left';
            ctx.fillText(`${lvl.label} (${pLvl.toFixed(2)})`, leftX + 6, fy - 3);
          });
          ctx.restore();
        } else if (item.type === 'measure') {
          const x1 = toVisibleX(item.i1);
          const y1 = getY(item.p1);
          const x2 = toVisibleX(item.i2);
          const y2 = getY(item.p2);
          const diff = Number(item.p2) - Number(item.p1);
          const pct = Number(item.p1) > 0 ? (diff / Number(item.p1)) * 100 : 0;
          const barsSpan = Math.abs(Math.round(item.i2 - item.i1));
          const isUp = diff >= 0;
          const leftX = Math.min(x1, x2);
          const topY = Math.min(y1, y2);
          const boxW = Math.max(6, Math.abs(x2 - x1));
          const boxH = Math.max(6, Math.abs(y2 - y1));
          ctx.save();
          ctx.fillStyle = isUp ? 'rgba(16, 185, 129, 0.14)' : 'rgba(244, 63, 94, 0.14)';
          ctx.strokeStyle = isUp ? '#10b981' : '#f43f5e';
          ctx.lineWidth = 1.4;
          ctx.fillRect(leftX, topY, boxW, boxH);
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(leftX, topY, boxW, boxH);
          ctx.setLineDash([]);
          const txt = `${diff >= 0 ? '+' : ''}${chartCurr}${diff.toFixed(2)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%) • ${barsSpan} bars`;
          ctx.font = 'bold 10px monospace';
          const tw = ctx.measureText(txt).width + 12;
          const pillX = Math.min(padding.left + chartW - tw - 4, Math.max(padding.left + 4, leftX + boxW / 2 - tw / 2));
          const pillY = Math.max(padding.top + 4, topY - 20);
          ctx.fillStyle = isUp ? '#059669' : '#e11d48';
          ctx.fillRect(pillX, pillY, tw, 17);
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'left';
          ctx.fillText(txt, pillX + 6, pillY + 12);
          ctx.restore();
        } else if (item.type === 'rr') {
          const x1 = toVisibleX(item.i1);
          const x2 = toVisibleX(item.i2);
          const leftX = Math.max(padding.left, Math.min(x1, x2));
          const rightX = Math.min(padding.left + chartW, Math.max(leftX + 70, Math.max(x1, x2)));
          const entry = Number(item.p1);
          const target = Number(item.p2);
          const reward = target - entry;
          const stop = entry - reward * 0.5;
          const entryY = getY(entry);
          const targetY = getY(target);
          const stopY = getY(stop);
          const rewardPct = entry > 0 ? Math.abs((target - entry) / entry) * 100 : 0;
          const riskPct = entry > 0 ? Math.abs((entry - stop) / entry) * 100 : 0;
          const rrRatio = riskPct > 0 ? rewardPct / riskPct : 2.0;
          ctx.save();
          // Green Reward Zone
          ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
          ctx.fillRect(leftX, Math.min(entryY, targetY), rightX - leftX, Math.abs(targetY - entryY));
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(leftX, Math.min(entryY, targetY), rightX - leftX, Math.abs(targetY - entryY));
          // Red Risk Zone
          ctx.fillStyle = 'rgba(244, 63, 94, 0.16)';
          ctx.fillRect(leftX, Math.min(entryY, stopY), rightX - leftX, Math.abs(stopY - entryY));
          ctx.strokeStyle = '#f43f5e';
          ctx.strokeRect(leftX, Math.min(entryY, stopY), rightX - leftX, Math.abs(stopY - entryY));
          // Entry Line
          ctx.strokeStyle = '#e2e8f0';
          ctx.beginPath();
          ctx.moveTo(leftX, entryY);
          ctx.lineTo(rightX, entryY);
          ctx.stroke();
          // R:R Label Pill
          const rrTxt = `R:R ${rrRatio.toFixed(2)} | TP ${chartCurr}${target.toFixed(2)} (+${rewardPct.toFixed(1)}%) | SL ${chartCurr}${stop.toFixed(2)} (-${riskPct.toFixed(1)}%)`;
          ctx.font = 'bold 9.5px monospace';
          const tw = ctx.measureText(rrTxt).width + 10;
          const pillX = Math.min(padding.left + chartW - tw - 4, leftX);
          const pillY = Math.max(padding.top + 4, Math.min(targetY, stopY) - 18);
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(pillX, pillY, tw, 16);
          ctx.strokeStyle = '#38bdf8';
          ctx.strokeRect(pillX, pillY, tw, 16);
          ctx.fillStyle = '#f8fafc';
          ctx.textAlign = 'left';
          ctx.fillText(rrTxt, pillX + 5, pillY + 11.5);
          ctx.restore();
        } else {
          const x1 = toVisibleX(item.i1);
          const y1 = getY(item.p1);
          const x2 = toVisibleX(item.i2);
          const y2 = getY(item.p2);
          ctx.strokeStyle = isDark ? '#7b6bff' : '#5c48ee';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          [{ x: x1, y: y1 }, { x: x2, y: y2 }].forEach((pt) => {
            ctx.fillStyle = isDark ? '#5ee9cf' : '#5c48ee';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
            ctx.fill();
          });
        }
      });
      if (pendingTrendPoint) {
        const ax = toVisibleX(pendingTrendPoint.i);
        const ay = getY(pendingTrendPoint.p);
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(ax, ay, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    if (compareSeries && compareSeries.length >= 2 && visibleCandles.length >= 2) {
      const sliceLen = Math.min(compareSeries.length, visibleCandles.length);
      const cmpSlice = compareSeries.slice(-sliceLen);
      const baseAnchor = visibleCandles[visibleCandles.length - sliceLen]?.close || visibleCandles[0].close;
      const cmpAnchor = Number(cmpSlice[0]?.close || 1);
      ctx.save();
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      cmpSlice.forEach((c, i) => {
        const normPrice = (Number(c.close || cmpAnchor) / Math.max(0.01, cmpAnchor)) * baseAnchor;
        const x = getX(visibleCandles.length - sliceLen + i);
        const y = getY(normPrice);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    if (chartType === 'area') {
      // Area gradient path
      const grad = ctx.createLinearGradient(0, padding.top, 0, padding.top + chartH);
      grad.addColorStop(0, gradientTop);
      grad.addColorStop(1, theme === 'light' ? 'rgba(248, 250, 252, 0.0)' : 'rgba(15, 23, 42, 0.0)');

      ctx.beginPath();
      visibleCandles.forEach((c, idx) => {
        const x = getX(idx);
        const y = getY(c.close);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });

      // Close polygon for gradient fill
      ctx.lineTo(getX(visibleCandles.length - 1), padding.top + chartH);
      ctx.lineTo(getX(0), padding.top + chartH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Main line stroke
      ctx.beginPath();
      visibleCandles.forEach((c, idx) => {
        const x = getX(idx);
        const y = getY(c.close);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Pulse dot on the latest visible candle
      const lastX = getX(visibleCandles.length - 1);
      const lastY = getY(visibleCandles[visibleCandles.length - 1].close);

      ctx.beginPath();
      ctx.arc(lastX, lastY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = primaryColor;
      ctx.fill();
      ctx.strokeStyle = theme === 'light' ? '#ffffff' : '#0f172a';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else {
      // Candlestick rendering (Standard, Hollow Candles, or Heikin-Ashi)
      const candleW = Math.max(3, Math.min(22, (plotW / (visibleCandles.length || 1)) * 0.68));
      const renderBars = chartType === 'heikin_ashi'
        ? visibleCandles.reduce((acc, bar, idx) => {
            const haClose = (bar.open + bar.high + bar.low + bar.close) / 4;
            const haOpen = idx === 0 ? (bar.open + bar.close) / 2 : (acc[idx - 1].open + acc[idx - 1].close) / 2;
            const haHigh = Math.max(bar.high, haOpen, haClose);
            const haLow = Math.min(bar.low, haOpen, haClose);
            acc.push({ ...bar, open: haOpen, high: haHigh, low: haLow, close: haClose });
            return acc;
          }, [])
        : visibleCandles;

      renderBars.forEach((c, idx) => {
        const x = getX(idx);
        const yOpen = getY(c.open);
        const yClose = getY(c.close);
        const yHigh = getY(c.high);
        const yLow = getY(c.low);

        const bull = c.close >= c.open;
        const color = bull ? '#10b981' : '#f43f5e';

        // Draw Wick
        ctx.beginPath();
        ctx.moveTo(x, yHigh);
        ctx.lineTo(x, yLow);
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.2, Math.min(2.5, candleW * 0.15));
        ctx.stroke();

        // Draw Candle Body
        const top = Math.min(yOpen, yClose);
        const barH = Math.max(2, Math.abs(yClose - yOpen));

        if (chartType === 'hollow' && bull) {
          ctx.fillStyle = theme === 'light' ? '#ffffff' : '#0b1220';
          ctx.fillRect(x - candleW / 2, top, candleW, barH);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.6;
          ctx.strokeRect(x - candleW / 2, top, candleW, barH);
        } else {
          ctx.fillStyle = color;
          ctx.fillRect(x - candleW / 2, top, candleW, barH);
        }

        // Real-time pulse dot on the active live candle (only when at live edge)
        if (idx === renderBars.length - 1 && clampedPan === 0) {
          ctx.beginPath();
          ctx.arc(x, yClose, 4.5, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = theme === 'light' ? '#ffffff' : '#0f172a';
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }
      });
    }

    // Trade Execution Markers (B/S) & Earnings Event Markers (E) on Chart Timeline
    if (visibleCandles.length >= 2) {
      const symUpper = String(symbol || '').toUpperCase();
      const firstMs = visibleCandles[0].timestamp || visibleCandles[0].time * 1000;
      const lastMs = visibleCandles[visibleCandles.length - 1].timestamp || visibleCandles[visibleCandles.length - 1].time * 1000;
      const findNearestCandleIdx = (targetMs) => {
        if (!Number.isFinite(targetMs) || targetMs < firstMs - 86400000 || targetMs > lastMs + 86400000) return -1;
        let bestIdx = 0;
        let bestDiff = Infinity;
        for (let i = 0; i < visibleCandles.length; i++) {
          const cMs = visibleCandles[i].timestamp || visibleCandles[i].time * 1000;
          const d = Math.abs(cMs - targetMs);
          if (d < bestDiff) { bestDiff = d; bestIdx = i; }
        }
        return bestIdx;
      };

      const matchingTxs = Array.isArray(transactions)
        ? transactions.filter((t) => String(t?.symbol || '').toUpperCase() === symUpper && (t.type === 'BUY' || t.type === 'SELL')).slice(0, 12)
        : [];
      if (matchingTxs.length > 0) {
        ctx.save();
        matchingTxs.forEach((tx) => {
          const txMs = Date.parse(tx.timestamp || '');
          const idx = findNearestCandleIdx(txMs);
          if (idx < 0) return;
          const bar = visibleCandles[idx];
          const mx = getX(idx);
          const isBuy = tx.type === 'BUY';
          const my = isBuy ? Math.min(padding.top + chartH - 12, getY(bar.low) + 14) : Math.max(padding.top + 12, getY(bar.high) - 14);
          ctx.beginPath();
          ctx.arc(mx, my, 7.5, 0, Math.PI * 2);
          ctx.fillStyle = isBuy ? '#10b981' : '#f43f5e';
          ctx.fill();
          ctx.strokeStyle = theme === 'light' ? '#ffffff' : '#0f172a';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.font = 'bold 9px monospace';
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.fillText(isBuy ? 'B' : 'S', mx, my + 3);
        });
        ctx.restore();
      }

      if (Array.isArray(earningsMarkers) && earningsMarkers.length > 0) {
        ctx.save();
        earningsMarkers.forEach((em) => {
          const eMs = Date.parse(em.date);
          const idx = findNearestCandleIdx(eMs);
          if (idx < 0) return;
          const mx = getX(idx);
          const my = padding.top + chartH - 11;
          ctx.beginPath();
          ctx.arc(mx, my, 7.5, 0, Math.PI * 2);
          ctx.fillStyle = '#f59e0b';
          ctx.fill();
          ctx.font = 'bold 9px monospace';
          ctx.fillStyle = '#0f172a';
          ctx.textAlign = 'center';
          ctx.fillText('E', mx, my + 3);
        });
        ctx.restore();
      }
    }

    // Draw Locked Profit Target, Protective Stop Loss Floor & Asymmetric Shaded Corridor
    if (isThisAssetLocked && lockedAsset && lockedAsset.targetPrice && lockedAsset.stopLossPrice) {
      const targetY = getY(lockedAsset.targetPrice);
      const stopY = getY(lockedAsset.stopLossPrice);

      ctx.save();

      // 1. Shaded Profit Corridor (Between current price and target)
      ctx.fillStyle = 'rgba(16, 185, 129, 0.08)';
      ctx.fillRect(padding.left, Math.min(liveY, targetY), chartW, Math.abs(liveY - targetY));

      // Shaded Defensive Buffer (Between stop loss and current price)
      ctx.fillStyle = 'rgba(244, 63, 94, 0.05)';
      ctx.fillRect(padding.left, Math.min(liveY, stopY), chartW, Math.abs(stopY - liveY));

      // 2. Dashed Target Lock Line (Green Target)
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(padding.left, targetY);
      ctx.lineTo(padding.left + chartW, targetY);
      ctx.stroke();

      // Target Label Pill on right Y-axis
      const planCurr = lockedAsset.currencySymbol || '$';
      const targetTxt = `GOAL TARGET ${planCurr}${lockedAsset.targetPrice.toFixed(2)} (+${lockedAsset.profitGainPercent}%)`;
      ctx.font = 'bold 10px "IBM Plex Mono", monospace';
      const tW = ctx.measureText(targetTxt).width + 14;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.95)';
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(padding.left + chartW - tW - 4, targetY - 10, tW, 20, 4);
        ctx.fill();
      } else {
        ctx.fillRect(padding.left + chartW - tW - 4, targetY - 10, tW, 20);
      }
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(targetTxt, padding.left + chartW - tW + 3, targetY + 3.5);

      // 3. Dashed Stop Loss Floor Line (Red Stop Loss)
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(padding.left, stopY);
      ctx.lineTo(padding.left + chartW, stopY);
      ctx.stroke();

      // Stop Loss Label Pill on right Y-axis
      const stopCurr = lockedAsset.currencySymbol || '$';
      const stopTxt = `RISK FLOOR ${stopCurr}${lockedAsset.stopLossPrice.toFixed(2)} (-${lockedAsset.maxLossPercent}%)`;
      const sW = ctx.measureText(stopTxt).width + 14;
      ctx.fillStyle = 'rgba(244, 63, 94, 0.95)';
      if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(padding.left + chartW - sW - 4, stopY - 10, sW, 20, 4);
        ctx.fill();
      } else {
        ctx.fillRect(padding.left + chartW - sW - 4, stopY - 10, sW, 20);
      }
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'left';
      ctx.fillText(stopTxt, padding.left + chartW - sW + 3, stopY + 3.5);

      ctx.restore();
    }
  }, [visibleCandles, chartType, lockedAsset, symbol, range, canvasDimensions.width, canvasDimensions.height, theme, clampedPan, indicators, compareSeries, candles, showWatermark, isLogScale, drawings, pendingTrendPoint, isFullscreen, isActive, transactions, earningsMarkers]);

  // Imperative overlay crosshair renderer: runs in <0.05ms directly inside pointer rAF with zero React delay
  const drawOverlayCrosshair = useCallback((point) => {
    const overlayCanvas = overlayCanvasRef.current;
    const b = boundsRef.current;
    if (!overlayCanvas || !b) return;

    const ctx = overlayCanvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = b.width;
    const height = b.height;
    if (!width || !height) return;

    ctx.resetTransform ? ctx.resetTransform() : ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    if (!point) return;

    const { hX, hY, yOpen, yClose, isHistorical } = point;
    const { padding, chartW, chartH, plotW = chartW } = b;

    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = isHistorical ? 'rgba(245, 158, 11, 0.55)' : 'rgba(56, 189, 248, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hX, padding.top);
    ctx.lineTo(hX, padding.top + chartH);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(padding.left, hY);
    ctx.lineTo(padding.left + chartW, hY);
    ctx.stroke();
    ctx.restore();

    if (chartType === 'area') {
      ctx.beginPath();
      ctx.arc(hX, hY, 8, 0, Math.PI * 2);
      ctx.fillStyle = isHistorical ? 'rgba(245, 158, 11, 0.25)' : 'rgba(56, 189, 248, 0.25)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(hX, hY, 4, 0, Math.PI * 2);
      ctx.fillStyle = isHistorical ? '#f59e0b' : '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      const candleW = Math.max(3, Math.min(22, (plotW / (visibleCandlesRef.current.length || 1)) * 0.68));
      const top = Math.min(yOpen, yClose);
      const barH = Math.max(2, Math.abs(yClose - yOpen));

      ctx.strokeStyle = isHistorical ? 'rgba(245, 158, 11, 0.8)' : 'rgba(56, 189, 248, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(hX - candleW / 2 - 2, top - 2, candleW + 4, barH + 4);

      ctx.beginPath();
      ctx.arc(hX, hY, 4, 0, Math.PI * 2);
      ctx.fillStyle = isHistorical ? '#f59e0b' : '#38bdf8';
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }, [chartType]);

  // Redraw overlay crosshair if chart dimensions or candle view changes while inspecting
  useEffect(() => {
    drawOverlayCrosshair(lastHoverPointRef.current);
  }, [drawOverlayCrosshair, visibleCandles.length, canvasDimensions.width, canvasDimensions.height]);

  // Mouse Down for Drag-to-Pan OR Chart Drawing Annotations (Trendline / H-Line / Fibonacci)
  const handleMouseDown = (e) => {
    if (e.button !== 0) return; // Left mouse button only
    if (drawTool && containerRef.current && boundsRef.current && visibleCandlesRef.current.length > 0) {
      const rect = containerRef.current.getBoundingClientRect();
      const b = boundsRef.current;
      const relX = e.clientX - rect.left - (b.padding.left + b.plotInsetX);
      const relY = e.clientY - rect.top;
      const fracX = Math.max(0, Math.min(1, relX / Math.max(1, b.plotW)));
      const visIdx = Math.round(fracX * Math.max(0, visibleCandlesRef.current.length - 1));
      const globalIdx = startIndexRef.current + visIdx;
      const fracY = Math.max(0, Math.min(1, (b.padding.top + b.chartH - relY) / Math.max(1, b.chartH)));
      const priceVal = isLogScale && b.minPrice > 0 && b.maxPrice > b.minPrice
        ? Math.exp(Math.log(b.minPrice) + fracY * (Math.log(b.maxPrice) - Math.log(b.minPrice)))
        : b.minPrice + fracY * (b.maxPrice - b.minPrice);

      if (drawTool === 'hline') {
        setDrawings((prev) => [...prev, { type: 'hline', p: priceVal }]);
        setDrawTool(null);
        setPendingTrendPoint(null);
      } else if (!pendingTrendPoint) {
        setPendingTrendPoint({ i: globalIdx, p: priceVal });
      } else {
        setDrawings((prev) => [
          ...prev,
          { type: drawTool, i1: pendingTrendPoint.i, p1: pendingTrendPoint.p, i2: globalIdx, p2: priceVal }
        ]);
        setPendingTrendPoint(null);
        setDrawTool(null);
      }
      return;
    }
    dragStartXRef.current = e.clientX;
    dragStartPanRef.current = panOffsetRef.current;
    hasDraggedRef.current = false;
    setIsDragging(true);
  };

  const handleMouseUp = () => {
    dragStartXRef.current = null;
    setIsDragging(false);
  };

  const computeFloatingCardTarget = useCallback((cursorX, cursorY, containerW, containerH, panBars) => {
    const isCompact = containerW < 460;
    const cardW = isCompact ? Math.min(198, Math.max(168, containerW - 96)) : 238;
    const cardH = isCompact ? 116 : 136;
    const minLeft = 8;
    const maxRight = Math.max(cardW + 16, containerW - 76);
    const minTop = panBars > 0 ? 44 : 8;
    const maxBottom = Math.max(minTop + cardH + 8, containerH - 32);

    const prevSide = inspectorRef.current ? inspectorRef.current.getSide() : 'right';

    if (isCompact) {
      // On narrow mobile screens, park compact card in opposite corner away from thumb with center hysteresis
      let side = prevSide;
      if (cursorX < containerW * 0.42) side = 'right';
      else if (cursorX > containerW * 0.58) side = 'left';
      const x = side === 'right' ? maxRight - cardW : minLeft;
      const y = cursorY < containerH * 0.48
        ? Math.max(minTop, maxBottom - cardH)
        : minTop;
      return { x, y, side, cardW };
    }

    const gapX = 18;
    let side = prevSide;
    if (side === 'right' && cursorX + gapX + cardW > maxRight) {
      side = 'left';
    } else if (side === 'left' && cursorX - gapX - cardW < minLeft) {
      side = 'right';
    } else if (side === 'left' && cursorX + gapX + cardW <= maxRight - 28) {
      side = 'right';
    }

    const rawX = side === 'right' ? cursorX + gapX : cursorX - cardW - gapX;
    const x = Math.max(minLeft, Math.min(maxRight - cardW, rawX));
    const rawY = cursorY - cardH * 0.5;
    const y = Math.max(minTop, Math.min(maxBottom - cardH, rawY));

    return { x, y, side, cardW };
  }, []);

  const clearInspect = useCallback(() => {
    isPointerActiveRef.current = false;
    pendingPointerRef.current = null;
    if (pointerRafRef.current) {
      cancelAnimationFrame(pointerRafRef.current);
      pointerRafRef.current = 0;
    }
    lastHoverIndexRef.current = null;
    lastHoverPointRef.current = null;
    drawOverlayCrosshair(null);
    inspectorRef.current?.clear();
    if (liveBadgeRef.current) {
      liveBadgeRef.current.style.opacity = '1';
    }
    setIsInspecting(false);
  }, [drawOverlayCrosshair]);

  const inspectAtClientPoint = useCallback((clientX, clientY, { instant = false } = {}) => {
    const container = containerRef.current;
    const bounds = boundsRef.current;
    const currentVisibleCandles = visibleCandlesRef.current;
    if (!container || !bounds || currentVisibleCandles.length === 0) return;

    let rect = containerRectRef.current;
    if (!rect) {
      rect = container.getBoundingClientRect();
      containerRectRef.current = rect;
    }

    const rawX = clientX - rect.left;
    const rawY = clientY - rect.top;

    if (!instant && (rawX < 0 || rawX > rect.width || rawY < 0 || rawY > rect.height)) {
      clearInspect();
      return;
    }

    const { padding, chartW, plotInsetX = 16, plotW = chartW, getY, getX } = bounds;
    if (!instant && (rawX < padding.left || rawX > padding.left + chartW)) {
      clearInspect();
      return;
    }

    // Clamp touch edge coordinates smoothly so scrubbing near screen edges never drops out
    const pointerX = Math.max(padding.left, Math.min(padding.left + chartW, rawX));
    const pointerY = Math.max(padding.top, Math.min(rect.height - padding.bottom, rawY));

    const containerW = bounds.width || rect.width;
    const containerH = bounds.height || rect.height;
    const nextCardPos = computeFloatingCardTarget(pointerX, pointerY, containerW, containerH, panOffsetRef.current);

    const ratio = Math.max(0, Math.min(1, (pointerX - (padding.left + plotInsetX)) / Math.max(1, plotW)));
    const visibleIndex = Math.round(ratio * (currentVisibleCandles.length - 1));
    const candle = currentVisibleCandles[visibleIndex];
    if (!candle) return;

    const globalIndex = startIndexRef.current + visibleIndex;
    const hX = getX(visibleIndex);
    const hY = getY(candle.close);
    const yOpen = getY(candle.open);
    const yClose = getY(candle.close);
    const allCandles = candlesRef.current;
    const isHistorical = globalIndex < allCandles.length - 1;

    if (lastHoverIndexRef.current !== globalIndex) {
      lastHoverIndexRef.current = globalIndex;
      const point = { hX, hY, yOpen, yClose, isHistorical };
      lastHoverPointRef.current = point;
      drawOverlayCrosshair(point);

      if (liveBadgeRef.current && liveDataPosRef.current) {
        liveBadgeRef.current.style.opacity = Math.abs(hY - liveDataPosRef.current.y) < 22 ? '0' : '1';
      }
    }

    const prevCandle = globalIndex > 0
      ? allCandles[globalIndex - 1]
      : (visibleIndex > 0 ? currentVisibleCandles[visibleIndex - 1] : currentVisibleCandles[0]);
    const change = candle.close - (prevCandle ? prevCandle.close : candle.open);
    const changePercent = prevCandle && prevCandle.close > 0 ? (change / prevCandle.close) * 100 : 0;

    const ts = candle.timestamp || candle.time * 1000;
    const dateObj = new Date(ts);
    let timeStr = '';
    if (range === '1D') {
      timeStr = dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    } else if (range === '1W') {
      timeStr = dateObj.toLocaleDateString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
    } else if (range === '5Y' || range === '10Y') {
      timeStr = dateObj.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
    } else {
      timeStr = dateObj.toLocaleDateString([], { month: 'short', day: 'numeric', year: '2-digit' });
    }

    const rawVol = candle.volume && candle.volume > 0 ? candle.volume : 148500;
    const volumeFormatted = rawVol >= 1e6
      ? `${(rawVol / 1e6).toFixed(2)}M`
      : rawVol >= 1e3
      ? `${(rawVol / 1e3).toFixed(1)}K`
      : `${rawVol}`;

    lastInspectMetaRef.current = { timeStr, isHistorical };

    if (tickerTimeRef.current) {
      tickerTimeRef.current.textContent = timeStr;
    }
    if (tickerTagRef.current) {
      tickerTagRef.current.textContent = isHistorical
        ? (chartType === 'candle' ? 'HISTORICAL PATTERN' : 'HISTORICAL TICK')
        : (chartType === 'candle' ? 'INSPECTED BAR' : 'INSPECTED TICK');
    }

    setIsInspecting((prev) => (prev ? prev : true));

    inspectorRef.current?.update(
      {
        index: globalIndex,
        visibleIndex,
        candle,
        prevClose: prevCandle ? prevCandle.close : null,
        hX,
        hY,
        change,
        changePercent,
        timeStr,
        volumeFormatted,
        containerW,
        containerH,
        cardW: nextCardPos.cardW,
        isHistorical
      },
      nextCardPos,
      instant
    );
  }, [range, chartType, computeFloatingCardTarget, clearInspect, drawOverlayCrosshair]);

  useLayoutEffect(() => {
    if (!isInspecting) return;
    if (tickerTimeRef.current && lastInspectMetaRef.current.timeStr) {
      tickerTimeRef.current.textContent = lastInspectMetaRef.current.timeStr;
    }
    if (tickerTagRef.current) {
      tickerTagRef.current.textContent = lastInspectMetaRef.current.isHistorical
        ? (chartType === 'candle' ? 'HISTORICAL PATTERN' : 'HISTORICAL TICK')
        : (chartType === 'candle' ? 'INSPECTED BAR' : 'INSPECTED TICK');
    }
  }, [isInspecting, chartType]);

  const schedulePointerInspect = useCallback((clientX, clientY, instant = false) => {
    isPointerActiveRef.current = true;
    pendingPointerRef.current = { clientX, clientY, instant };
    if (pointerRafRef.current) return;
    pointerRafRef.current = requestAnimationFrame(() => {
      pointerRafRef.current = 0;
      const pending = pendingPointerRef.current;
      if (!pending || !isPointerActiveRef.current) return;
      inspectAtClientPoint(pending.clientX, pending.clientY, { instant: pending.instant });
    });
  }, [inspectAtClientPoint]);

  const handleMouseEnter = () => {
    if (containerRef.current) {
      containerRectRef.current = containerRef.current.getBoundingClientRect();
    }
  };

  // Mouse Move for Dynamic Hover Crosshair, Drag Panning & Smooth Floating Details Card
  const handleMouseMove = (e) => {
    if (!containerRef.current || !boundsRef.current || visibleCandlesRef.current.length === 0) return;

    const clientX = e.clientX;
    const clientY = e.clientY;

    // Handle Active Drag-to-Pan (smoothly scrubs through old trade patterns)
    if (dragStartXRef.current !== null) {
      const deltaX = clientX - dragStartXRef.current;
      if (Math.abs(deltaX) > 3) {
        hasDraggedRef.current = true;
      }
      const chartW = boundsRef.current.chartW || 600;
      const visibleLen = visibleCandlesRef.current.length || 1;
      const pixelsPerBar = chartW / visibleLen;

      const barsDelta = Math.round(deltaX / pixelsPerBar);
      const newPan = Math.max(0, Math.min(maxPanRef.current, dragStartPanRef.current + barsDelta));
      if (newPan !== panOffsetRef.current) {
        setPanOffset(newPan);
      }
      return;
    }

    schedulePointerInspect(clientX, clientY, false);
  };

  const handleMouseLeave = () => {
    clearInspect();
  };

  // Native non-passive Mobile Touch Gestures: intent-disambiguated 1-finger crosshair scrubbing vs page scroll + 2-finger pan
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const flushPendingLiveQuote = () => {
      if (pendingLiveQuoteRef.current) {
        const queued = pendingLiveQuoteRef.current;
        pendingLiveQuoteRef.current = null;
        applyLiveQuoteUpdate(queued);
      }
    };

    const onTouchStart = (e) => {
      containerRectRef.current = container.getBoundingClientRect();
      if (e.touches.length === 2) {
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        touchStartRef.current = {
          mode: 'pinch-pan',
          startX: midX,
          startPan: panOffsetRef.current
        };
        isTouchInspectingRef.current = true;
        clearInspect();
        return;
      }

      if (e.touches.length === 1) {
        const t = e.touches[0];
        touchStartRef.current = {
          mode: 'pending',
          startX: t.clientX,
          startY: t.clientY,
          startTime: performance.now()
        };
        isTouchInspectingRef.current = true;
        schedulePointerInspect(t.clientX, t.clientY, true);
      }
    };

    const onTouchMove = (e) => {
      if (e.touches.length === 2 && boundsRef.current) {
        if (e.cancelable) e.preventDefault();
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        if (!touchStartRef.current || touchStartRef.current.mode !== 'pinch-pan') {
          touchStartRef.current = { mode: 'pinch-pan', startX: midX, startPan: panOffsetRef.current };
        }
        const deltaX = midX - touchStartRef.current.startX;
        const chartW = boundsRef.current.chartW || 320;
        const visibleLen = visibleCandlesRef.current.length || 1;
        const barsDelta = Math.round(deltaX / Math.max(1, chartW / visibleLen));
        const newPan = Math.max(0, Math.min(maxPanRef.current, touchStartRef.current.startPan + barsDelta));
        if (newPan !== panOffsetRef.current) {
          setPanOffset(newPan);
        }
        return;
      }

      if (e.touches.length === 1) {
        const st = touchStartRef.current;
        const t = e.touches[0];
        if (!st || st.mode === 'scroll') return;

        const absDx = Math.abs(t.clientX - st.startX);
        const absDy = Math.abs(t.clientY - st.startY);
        const elapsed = performance.now() - st.startTime;

        if (st.mode === 'pending' && absDx + absDy > 7) {
          if (absDy > absDx * 1.45 && elapsed < 140) {
            st.mode = 'scroll';
            isTouchInspectingRef.current = false;
            clearInspect();
            flushPendingLiveQuote();
            return;
          }
          st.mode = 'inspect';
        }

        if (st.mode === 'inspect' || absDx >= absDy || elapsed >= 140) {
          st.mode = 'inspect';
          if (e.cancelable) e.preventDefault();
        }

        schedulePointerInspect(t.clientX, t.clientY, true);
      }
    };

    const onTouchEnd = (e) => {
      if (e.touches && e.touches.length > 0) return;
      touchStartRef.current = null;
      isTouchInspectingRef.current = false;
      clearInspect();
      flushPendingLiveQuote();
    };

    container.addEventListener('touchstart', onTouchStart, { passive: true });
    container.addEventListener('touchmove', onTouchMove, { passive: false });
    container.addEventListener('touchend', onTouchEnd, { passive: true });
    container.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      container.removeEventListener('touchstart', onTouchStart);
      container.removeEventListener('touchmove', onTouchMove);
      container.removeEventListener('touchend', onTouchEnd);
      container.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [applyLiveQuoteUpdate, clearInspect, schedulePointerInspect]);

  const latestCandle = candles.length > 0 ? candles[candles.length - 1] : null;

  const subPaneData = useMemo(() => {
    if ((!indicators.rsi && !indicators.macd && !indicators.atr) || candles.length < 2) return null;
    const startIdx = Math.max(0, candles.length - visibleCandles.length - clampedPan);
    const len = visibleCandles.length || 1;
    const rsiSlice = indicators.rsi ? computeRSI(candles, 14).slice(startIdx, startIdx + len) : [];
    const macdSlice = indicators.macd ? computeMACD(candles, 12, 26, 9).slice(startIdx, startIdx + len) : [];
    const atrSlice = indicators.atr ? computeATR(candles, 14).slice(startIdx, startIdx + len) : [];
    return {
      rsi: rsiSlice,
      macd: macdSlice,
      atr: atrSlice,
      latestRsi: rsiSlice.length ? rsiSlice[rsiSlice.length - 1] : null,
      latestMacd: macdSlice.length ? macdSlice[macdSlice.length - 1] : null,
      latestAtr: atrSlice.length ? atrSlice[atrSlice.length - 1] : null
    };
  }, [indicators.rsi, indicators.macd, indicators.atr, candles, visibleCandles.length, clampedPan]);

  const handleExportPng = () => {
    if (!baseCanvasRef.current) return;
    const a = document.createElement('a');
    a.href = baseCanvasRef.current.toDataURL('image/png');
    a.download = `${symbol}_${range}_Chart.png`;
    a.click();
  };

  return (
    <div
      className="glass-card"
      style={
        isFullscreen
          ? {
              position: 'fixed',
              inset: '14px',
              zIndex: 9999,
              display: 'flex',
              flexDirection: 'column',
              minWidth: 0,
              boxSizing: 'border-box',
              overflow: 'hidden',
              boxShadow: '0 24px 80px rgba(0, 0, 0, 0.72)'
            }
          : {
              display: 'flex',
              flexDirection: 'column',
              minWidth: 0,
              maxWidth: '100%',
              width: '100%',
              boxSizing: 'border-box',
              overflow: 'hidden'
            }
      }
    >
      {/* Chart Control Bar (Fixed Single Line on Desktop, Responsive Wrap on Mobile) */}
      <div className="glass-card-header chart-header-row">
        <div className="chart-header-left">
          <span className="glass-card-title font-mono chart-title-text">
            <CountryFlag
              country={liveQuote?.country}
              countryCode={liveQuote?.countryCode}
              countryFlag={liveQuote?.countryFlag}
              symbol={symbol}
              size="md"
            />
            <span className="chart-title-symbol">{symbol} Interactive Chart</span>
          </span>
          {clampedPan === 0 ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.68rem',
                color: '#34d399',
                background: 'rgba(16, 185, 129, 0.12)',
                border: '1px solid rgba(16, 185, 129, 0.3)',
                padding: '0.12rem 0.45rem',
                borderRadius: '9999px',
                fontWeight: 700,
                letterSpacing: '0.04em',
                flexShrink: 0
              }}
            >
              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px #10b981' }} />
              LIVE
            </span>
          ) : (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '0.68rem',
                color: '#f59e0b',
                background: 'rgba(245, 158, 11, 0.15)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                padding: '0.12rem 0.45rem',
                borderRadius: '9999px',
                fontWeight: 800,
                letterSpacing: '0.04em',
                flexShrink: 0
              }}
            >
              <Clock size={11} />
              HISTORY (-{clampedPan} BARS)
            </span>
          )}
        </div>

        {/* Right Chart Actions: Timeframes, Type & Auto Predictor */}
        <div className="chart-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', minWidth: 0, flexWrap: 'wrap' }}>
          {/* Chart Type Toggle (Area | Candles | Hollow | Heikin-Ashi) */}
          <div className="chart-type-toggle" style={{ display: 'flex', background: 'var(--bg-input)', padding: '2px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', flexShrink: 0 }}>
            <button
              className={`btn-icon ${chartType === 'area' ? 'btn-primary' : ''}`}
              style={{ padding: '0.28rem 0.45rem', borderRadius: 'var(--radius-sm)' }}
              title="Area Line Chart"
              onClick={() => setChartType('area')}
            >
              <LineChartIcon size={14} />
            </button>
            <button
              className={`btn-icon ${chartType === 'candle' ? 'btn-primary' : ''}`}
              style={{ padding: '0.28rem 0.45rem', borderRadius: 'var(--radius-sm)' }}
              title="Candlestick Chart"
              onClick={() => setChartType('candle')}
            >
              <BarChart3 size={14} />
            </button>
            <button
              type="button"
              className={`btn-icon ${chartType === 'hollow' ? 'btn-primary' : ''}`}
              style={{ padding: '0.28rem 0.42rem', borderRadius: 'var(--radius-sm)', fontSize: '0.66rem', fontWeight: 800, fontFamily: 'var(--font-mono)' }}
              title="Hollow Candlesticks"
              onClick={() => setChartType('hollow')}
            >
              HC
            </button>
            <button
              type="button"
              className={`btn-icon ${chartType === 'heikin_ashi' ? 'btn-primary' : ''}`}
              style={{ padding: '0.28rem 0.42rem', borderRadius: 'var(--radius-sm)', fontSize: '0.66rem', fontWeight: 800, fontFamily: 'var(--font-mono)' }}
              title="Heikin-Ashi Smoothed Candles"
              onClick={() => setChartType('heikin_ashi')}
            >
              HA
            </button>
          </div>

          {/* Intraday Bar Interval Picker */}
          <select
            aria-label="Bar Interval"
            title="Select Candle Bar Interval (1m, 5m, 15m, 1h, 1D, 1W)"
            value={barInterval}
            onChange={(e) => setBarInterval(e.target.value)}
            className="input-field font-mono"
            style={{ height: '28px', padding: '0 0.45rem', fontSize: '0.7rem', fontWeight: 700, width: 'auto', minWidth: '66px', cursor: 'pointer', flexShrink: 0 }}
          >
            <option value="">Auto</option>
            <option value="1m">1m</option>
            <option value="5m">5m</option>
            <option value="15m">15m</option>
            <option value="1h">1h</option>
            <option value="1d">1D</option>
            <option value="1wk">1W</option>
          </select>

          {/* Timeframe Selectors */}
          <div className="chart-timeframe-bar" style={{ display: 'inline-flex', gap: '0.2rem', background: 'var(--bg-input)', padding: '2px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)', overflowX: 'auto', scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch', minWidth: 0, flexShrink: 0, width: 'fit-content' }}>
            {['1D', '1W', '1M', '1Y', '5Y', '10Y'].map((t) => (
              <button
                key={t}
                className={`chart-tf-btn${range === t && !barInterval ? ' is-active' : ''}`}
                onClick={() => { setBarInterval(''); setRange(t); }}
                style={{
                  background: range === t ? undefined : 'transparent',
                  color: range === t ? undefined : 'var(--text-secondary)',
                  border: 'none',
                  padding: '0.28rem 0.55rem',
                  borderRadius: 'var(--radius-sm)',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  flexShrink: 0
                }}
              >
                {t}
              </button>
            ))}
          </div>

          {/* Auto Predictor & Profit Lock Action */}
          <button
            className="btn chart-ai-predictor-btn"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.28rem 0.55rem',
              fontSize: '0.72rem',
              fontWeight: 700,
              background: lockedAsset && lockedAsset.symbol === symbol
                ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                : 'linear-gradient(135deg, rgba(6, 182, 212, 0.25) 0%, rgba(99, 102, 241, 0.25) 100%)',
              border: lockedAsset && lockedAsset.symbol === symbol
                ? '1px solid rgba(16, 185, 129, 0.6)'
                : '1px solid rgba(6, 182, 212, 0.5)',
              color: lockedAsset && lockedAsset.symbol === symbol ? '#ffffff' : 'var(--accent-cyan)',
              borderRadius: 'var(--radius-md)',
              boxShadow: lockedAsset && lockedAsset.symbol === symbol ? '0 0 12px rgba(16, 185, 129, 0.35)' : 'none',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
            onClick={onOpenAutoPredictor}
            title="Scan 309 Global Assets & Match Your Target Return Blueprint"
          >
            {lockedAsset && lockedAsset.symbol === symbol ? <BookmarkCheck size={12} /> : <Crosshair size={12} />}
            <span>{lockedAsset && lockedAsset.symbol === symbol ? 'Plan Active' : 'AI Predictor'}</span>
          </button>
        </div>
      </div>

      {/* Permanent Fixed Institutional Ticker Bar (Zero Layout Shift, Fixed 34px Height, Fluid Swipe on Mobile) */}
      <div
        className="chart-permanent-ticker-bar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: '34px',
          minHeight: '34px',
          maxHeight: '34px',
          overflowX: 'auto',
          overflowY: 'hidden',
          scrollbarWidth: 'none',
          WebkitOverflowScrolling: 'touch',
          background: isInspecting ? 'rgba(6, 182, 212, 0.08)' : 'var(--bg-secondary)',
          borderBottom: '1px solid var(--border-subtle)',
          fontSize: '0.72rem',
          fontFamily: 'var(--font-mono)',
          gap: '0.5rem',
          boxSizing: 'border-box',
          flexWrap: 'nowrap',
          minWidth: 0,
          width: '100%',
          maxWidth: '100%'
        }}
      >
        {/* Status Tag & Time */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0, whiteSpace: 'nowrap' }}>
          <span
            ref={tickerTagRef}
            style={{
              padding: '0.12rem 0.45rem',
              borderRadius: '4px',
              fontSize: '0.66rem',
              fontWeight: 800,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              background: isInspecting
                ? 'rgba(6, 182, 212, 0.18)'
                : (clampedPan > 0 ? 'rgba(245, 158, 11, 0.18)' : 'rgba(16, 185, 129, 0.14)'),
              color: isInspecting
                ? 'var(--accent-cyan)'
                : (clampedPan > 0 ? '#f59e0b' : 'var(--bull-green)'),
              border: `1px solid ${
                isInspecting
                  ? 'rgba(6, 182, 212, 0.35)'
                  : (clampedPan > 0 ? 'rgba(245, 158, 11, 0.4)' : 'rgba(16, 185, 129, 0.3)')
              }`
            }}
          >
            {isInspecting
              ? (chartType === 'candle' ? 'INSPECTED BAR' : 'INSPECTED TICK')
              : calendarDateState.mode === 'past'
              ? `PAST DATE (${calendarDateState.daysDiff}D)`
              : calendarDateState.mode === 'future'
              ? `FUTURE PROJECTION (+${calendarDateState.daysDiff}D)`
              : (clampedPan > 0
                  ? `HISTORY (-${clampedPan} BARS)`
                  : (chartType === 'candle' ? 'LATEST CANDLE' : 'LIVE TICK'))}
          </span>
          <ModernDatePicker
            value={calendarDateState.dateStr}
            min="2015-01-01"
            max="2036-12-31"
            showQuickJumps
            onChange={(dateStr) => {
              const snap = computeDateMarketSnapshot(symbol, liveQuoteRef.current, dateStr, candles);
              window.dispatchEvent(
                new CustomEvent('auratrade_calendar_date_changed', {
                  detail: {
                    source: 'StockChart',
                    symbol,
                    dateStr,
                    snapshot: snap
                  }
                })
              );
            }}
            renderTrigger={({ toggle, triggerRef, isOpen }) => (
              <button
                ref={triggerRef}
                type="button"
                title="Open Modern Past & Future Market Calendar"
                onClick={toggle}
                style={{
                  color: calendarDateState.mode === 'future' ? 'var(--accent-cyan)' : calendarDateState.mode === 'past' ? 'var(--warning-amber)' : 'var(--text-secondary)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.28rem',
                  cursor: 'pointer',
                  padding: '0.14rem 0.42rem',
                  borderRadius: '5px',
                  background: isOpen ? 'rgba(56, 189, 248, 0.14)' : calendarDateState.mode !== 'live' ? 'rgba(6, 182, 212, 0.1)' : 'var(--bg-card)',
                  border: isOpen ? '1px solid rgba(56, 189, 248, 0.55)' : '1px solid var(--border-subtle)',
                  fontWeight: 600,
                  fontSize: '0.72rem',
                  fontFamily: 'var(--font-mono)',
                  transition: 'all 0.16s ease'
                }}
              >
                <Clock size={11} />
                <span ref={tickerTimeRef}>
                  {visibleCandles.length > 0
                    ? (range === '5Y' || range === '10Y' || calendarDateState.mode !== 'live'
                        ? new Date(visibleCandles[visibleCandles.length - 1].timestamp || visibleCandles[visibleCandles.length - 1].time * 1000).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
                        : (range === '1D'
                            ? new Date(visibleCandles[visibleCandles.length - 1].timestamp || visibleCandles[visibleCandles.length - 1].time * 1000).toLocaleTimeString()
                            : new Date(visibleCandles[visibleCandles.length - 1].timestamp || visibleCandles[visibleCandles.length - 1].time * 1000).toLocaleDateString([], { month: 'short', day: 'numeric', year: '2-digit' })))
                    : '--:--:--'}
                </span>
                <span style={{ fontSize: '0.6rem', opacity: 0.75, transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s ease', display: 'inline-block' }}>▾</span>
              </button>
            )}
          />
        </div>

        {/* Right Hint Pill (Details now float directly inside the interactive chart on hover) */}
        <div
          className="chart-ticker-hint-cluster"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            flexShrink: 0,
            whiteSpace: 'nowrap',
            color: 'var(--text-muted)',
            fontSize: '0.69rem',
            fontWeight: 600
          }}
        >
          {isInspecting ? (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: 'var(--accent-cyan)',
                fontWeight: 700
              }}
            >
              <Crosshair size={12} />
              <span>Floating Inspector Active</span>
            </span>
          ) : (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Crosshair size={11} style={{ color: 'var(--accent-cyan)', opacity: 0.85 }} />
              <span>{range} • Hover or touch &amp; slide chart</span>
            </span>
          )}
        </div>
      </div>

      {/* Sticky Active AI Strategy Plan & Live Target Guard HUD */}
      {lockedAsset && lockedAsset.symbol === symbol && (() => {
        const planCurr = lockedAsset.currencySymbol || '$';
        const curLive = Number(liveQuote?.price || lockedAsset.entryPrice || lockedAsset.currentPrice || 0);
        const targetP = Number(lockedAsset.targetPrice || 0);
        const stopP = Number(lockedAsset.stopLossPrice || 0);
        const span = Math.max(0.0001, targetP - stopP);
        const progressPct = Math.max(0, Math.min(100, ((curLive - stopP) / span) * 100));
        const distToTargetPct = curLive > 0 ? (((targetP - curLive) / curLive) * 100).toFixed(1) : lockedAsset.profitGainPercent;
        const guardStatus = curLive >= targetP ? 'TARGET REACHED' : curLive <= stopP ? 'FLOOR TRIGGERED' : 'GUARD ACTIVE';

        return (
          <div
            style={{
              background: 'var(--bg-hero-grad)',
              borderBottom: '1px solid var(--status-active-border)',
              padding: '0.55rem 1rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.42rem',
              fontSize: '0.78rem'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.55rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 800, color: 'var(--bull-green)' }}>
                  <BookmarkCheck size={14} /> AI STRATEGY GUARD • {guardStatus}
                </span>
                {lockedAsset.expectationMatchScore && (
                  <span style={{ background: 'rgba(16, 185, 129, 0.2)', color: 'var(--bull-green)', padding: '0.1rem 0.45rem', borderRadius: '4px', fontWeight: 800, fontSize: '0.7rem' }}>
                    {lockedAsset.expectationMatchScore}% Fit
                  </span>
                )}
                <span style={{ color: 'var(--text-secondary)' }}>
                  Goal Target: <strong style={{ color: 'var(--bull-green)' }} className="font-mono">{planCurr}{targetP.toFixed(2)} (+{lockedAsset.profitGainPercent}%)</strong>
                </span>
                <span style={{ color: 'var(--text-secondary)' }}>
                  Risk Floor: <strong style={{ color: '#f43f5e' }} className="font-mono">{planCurr}{stopP.toFixed(2)} (-{lockedAsset.maxLossPercent}%)</strong>
                </span>
                <span style={{ background: 'rgba(6, 182, 212, 0.2)', color: 'var(--accent-cyan)', padding: '0.1rem 0.45rem', borderRadius: '4px', fontWeight: 700, fontSize: '0.72rem' }}>
                  R:R {lockedAsset.rewardRiskRatio}:1 • {lockedAsset.winProbability}% Win
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                {onOpenAlertModal && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '0.22rem 0.55rem', fontSize: '0.7rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', borderRadius: '5px' }}
                    onClick={() => onOpenAlertModal(symbol)}
                    title="Create Price Alert for Target or Floor"
                  >
                    <Bell size={11} /> Set Alert
                  </button>
                )}
                {onOpenAutoPredictor && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ padding: '0.22rem 0.55rem', fontSize: '0.7rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px', borderRadius: '5px' }}
                    onClick={onOpenAutoPredictor}
                    title="Adjust Return Goal, Risk Limit, or Horizon"
                  >
                    <Crosshair size={11} /> Edit Goal
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{
                    padding: '0.22rem 0.65rem',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    border: 'none',
                    borderRadius: '5px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                  onClick={() => onOpenTradeModal && onOpenTradeModal(symbol)}
                >
                  <Zap size={12} fill="#fff" /> Trade with Plan
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '0.22rem 0.5rem', fontSize: '0.7rem', color: 'var(--text-muted)', borderRadius: '5px' }}
                  onClick={onUnlockAsset}
                  title="Clear Active Strategy Plan"
                >
                  Clear Plan
                </button>
              </div>
            </div>

            {/* Live Risk Floor -> Current Price -> Goal Target Corridor Meter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              <span className="font-mono" style={{ color: 'var(--text-bear)', fontWeight: 700 }}>
                Floor {planCurr}{stopP.toFixed(2)}
              </span>
              <div style={{ flex: 1, height: '6px', borderRadius: '999px', background: 'var(--bg-track)', overflow: 'hidden', position: 'relative' }}>
                <div
                  style={{
                    width: `${progressPct.toFixed(1)}%`,
                    height: '100%',
                    background: progressPct < 25 ? '#f43f5e' : 'linear-gradient(90deg, #38bdf8 0%, #10b981 100%)',
                    borderRadius: '999px',
                    transition: 'width 0.35s ease'
                  }}
                />
              </div>
              <span className="font-mono" style={{ color: 'var(--text-bull)', fontWeight: 700 }}>
                Target {planCurr}{targetP.toFixed(2)} ({Number(distToTargetPct) >= 0 ? `+${distToTargetPct}% to goal` : 'Achieved'})
              </span>
            </div>
          </div>
        );
      })()}

      {/* Canvas Chart Area with Non-Obstructive Floating Overlays */}
      <div
        ref={containerRef}
        className="chart-canvas-container"
        style={{
          position: 'relative',
          width: '100%',
          height: isFullscreen ? 'calc(100vh - 230px)' : '380px',
          minHeight: isFullscreen ? '380px' : '380px',
          maxHeight: isFullscreen ? 'none' : '380px',
          userSelect: 'none',
          overflow: 'hidden',
          cursor: drawTool ? 'cell' : isDragging ? 'grabbing' : 'crosshair'
        }}
        onMouseDown={handleMouseDown}
        onMouseUp={handleMouseUp}
        onMouseEnter={handleMouseEnter}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        onDoubleClick={() => {
          setZoomLevel(1.0);
          setPanOffset(0);
        }}
      >
        {/* Dual Stacked Canvases: Base (Permanent Graphic) + Overlay (Zero-latency Crosshairs) */}
        <canvas
          ref={baseCanvasRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            display: 'block'
          }}
        />
        <canvas
          ref={overlayCanvasRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            display: 'block',
            pointerEvents: 'none',
            zIndex: 5
          }}
        />

        {/* Non-intrusive Glass Loading Overlay (Only if first load has no cached candles) */}
        {loading && candles.length === 0 && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              background: theme === 'light' ? 'rgba(255, 255, 255, 0.85)' : 'rgba(11, 19, 34, 0.75)',
              backdropFilter: 'blur(3px)',
              zIndex: 30
            }}
          >
            <RefreshCw size={24} className="spin" style={{ color: 'var(--accent-cyan)' }} />
          </div>
        )}

        {/* Subtle Background Revalidation Pill */}
        {loading && candles.length > 0 && (
          <div
            style={{
              position: 'absolute',
              top: '12px',
              right: '76px',
              zIndex: 25,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '0.68rem',
              color: 'var(--accent-cyan)',
              background: theme === 'light' ? 'rgba(255, 255, 255, 0.95)' : 'rgba(11, 19, 34, 0.85)',
              padding: '2px 7px',
              borderRadius: '4px',
              border: '1px solid rgba(6, 182, 212, 0.3)'
            }}
          >
            <RefreshCw size={11} className="spin" /> Updating...
          </div>
        )}

        {/* Floating Historical Pattern Indicator & Snap-To-Live Quick Button */}
        {clampedPan > 0 && (
          <div
            className="chart-floating-history-banner"
            style={{
              position: 'absolute',
              top: '10px',
              left: '16px',
              zIndex: 22,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '4px 10px',
              borderRadius: '6px',
              background: theme === 'light' ? 'rgba(255, 255, 255, 0.96)' : 'rgba(15, 23, 42, 0.92)',
              border: theme === 'light' ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid rgba(245, 158, 11, 0.5)',
              boxShadow: theme === 'light' ? '0 4px 14px rgba(0, 0, 0, 0.1)' : '0 4px 14px rgba(0, 0, 0, 0.5)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.72rem',
              color: theme === 'light' ? '#b45309' : '#fcd34d',
              backdropFilter: 'blur(8px)'
            }}
          >
            <span style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}>
              <Clock size={12} style={{ color: '#f59e0b' }} />
              HISTORICAL PATTERN: -{clampedPan} bars
            </span>
            <span style={{ color: '#64748b' }}>•</span>
            <button
              onClick={() => setPanOffset(0)}
              style={{
                background: 'var(--bull-green-bg)',
                border: '1px solid var(--status-active-border)',
                color: 'var(--text-bull)',
                borderRadius: '4px',
                padding: '2px 8px',
                fontSize: '0.68rem',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                transition: 'all 0.15s ease'
              }}
              title="Return to real-time live trading candle"
            >
              <span style={{ width: '5px', height: '5px', borderRadius: '50%', background: '#10b981' }} />
              RETURN TO LIVE
            </button>
          </div>
        )}

        {/* Permanent Floating LIVE Price Badge & Radar Beacon on Right Y-Axis */}
        {liveDataPos && (
          <div
            ref={liveBadgeRef}
            className={`chart-floating-live-badge ${liveDataPos.isBullish ? 'bull' : 'bear'}`}
            style={{
              top: `${liveDataPos.y}px`,
              transition: 'opacity 0.15s ease'
            }}
            title={liveDataPos.isHistorical ? `Current Live Market Price: ${chartCurr}${liveDataPos.price.toFixed(2)} (Click Return to Live)` : `Live Market Price: ${chartCurr}${liveDataPos.price.toFixed(2)}`}
          >
            <span className="chart-floating-live-beacon" />
            <span>LIVE {chartCurr}{liveDataPos.price.toFixed(2)}</span>
          </div>
        )}

        <ChartInspectorOverlay
          ref={inspectorRef}
          chartCurr={chartCurr}
          chartType={chartType}
          range={range}
          clampedPan={clampedPan}
          firstOpen={candles.length > 0 ? candles[0].open : null}
          latestClose={latestCandle ? latestCandle.close : null}
        />
      </div>

      {/* Technical Indicators, Benchmark Comparison, Zoom, Scale & Drawing Studio */}
      <div className="chart-studio-toolbar">
        {/* Row 1: Technical Indicators + Benchmark Overlay */}
        <div className="chart-toolbar-row chart-toolbar-row--indicators">
          <span className="chart-toolbar-label">Indicators</span>
          <div className="chart-indicators-chips">
            {[
              { key: 'ema20', label: 'EMA 20', color: theme === 'light' ? '#0891b2' : '#06b6d4' },
              { key: 'ema50', label: 'EMA 50', color: theme === 'light' ? '#d97706' : '#f59e0b' },
              { key: 'bb', label: 'BB (20)', color: theme === 'light' ? '#5c48ee' : '#8475ff' },
              { key: 'vwap', label: 'VWAP', color: theme === 'light' ? '#b45309' : '#eab308' },
              { key: 'supertrend', label: 'Supertrend', color: theme === 'light' ? '#059669' : '#1fd896' },
              { key: 'volume', label: 'VOL', color: theme === 'light' ? '#059669' : '#1fd896' },
              { key: 'rsi', label: 'RSI (14)', color: theme === 'light' ? '#0284c7' : '#5ee9cf' },
              { key: 'macd', label: 'MACD', color: theme === 'light' ? '#7c3aed' : '#c084fc' },
              { key: 'atr', label: 'ATR (14)', color: theme === 'light' ? '#ea580c' : '#fb923c' }
            ].map((ind) => {
              const on = Boolean(indicators[ind.key]);
              return (
                <button
                  key={ind.key}
                  type="button"
                  aria-pressed={on}
                  className={`chart-tool-pill${on ? ' is-active' : ''}`}
                  onClick={() => setIndicators((prev) => ({ ...prev, [ind.key]: !prev[ind.key] }))}
                  style={on ? {
                    borderColor: ind.color,
                    background: `${ind.color}1e`,
                    color: ind.color
                  } : undefined}
                >
                  {ind.label}
                </button>
              );
            })}
          </div>

          <select
            aria-label="Compare benchmark overlay"
            className="chart-benchmark-select"
            value={compareSymbol}
            onChange={(e) => setCompareSymbol(e.target.value)}
            style={compareSymbol ? { color: theme === 'light' ? '#5c48ee' : '#c084fc', borderColor: 'rgba(var(--accent-rgb), 0.45)' } : undefined}
          >
            <option value="">Benchmark...</option>
            <option value="SPY">vs S&amp;P 500 (SPY)</option>
            <option value="^NSEI">vs NIFTY 50</option>
            <option value="QQQ">vs Nasdaq (QQQ)</option>
            <option value="GOLD">vs Gold Spot</option>
          </select>
        </div>

        {/* Row 2: Zoom Capsule, Scale, Chart Drawings & PNG/Expand */}
        <div className="chart-toolbar-row chart-toolbar-row--secondary">
          <div className="chart-toolbar-group chart-toolbar-group--zoom">
            <div className="chart-zoom-capsule">
              <button
                type="button"
                className="chart-tool-pill chart-tool-pill--icon"
                aria-label="Zoom out chart"
                title="Zoom out"
                onClick={() => setZoomLevel((z) => Math.max(1.0, Number((z - 0.5).toFixed(1))))}
              >
                <ZoomOut size={12} />
              </button>
              <span className="chart-zoom-readout font-mono">
                {zoomLevel.toFixed(1)}x
              </span>
              <button
                type="button"
                className="chart-tool-pill chart-tool-pill--icon"
                aria-label="Zoom in chart"
                title="Zoom in"
                onClick={() => setZoomLevel((z) => Math.min(5.0, Number((z + 0.5).toFixed(1))))}
              >
                <ZoomIn size={12} />
              </button>
              {(zoomLevel > 1.0 || clampedPan > 0) && (
                <button
                  type="button"
                  className="chart-tool-pill chart-tool-pill--icon"
                  aria-label="Reset chart zoom and pan"
                  title="Reset zoom"
                  onClick={() => { setZoomLevel(1.0); setPanOffset(0); }}
                >
                  <RotateCcw size={12} />
                </button>
              )}
            </div>

            <button
              type="button"
              className={`chart-tool-pill${isLogScale ? ' is-active' : ''}`}
              aria-pressed={isLogScale}
              style={isLogScale ? {
                borderColor: 'var(--accent-cyan)',
                background: 'rgba(var(--accent2-rgb), 0.14)',
                color: 'var(--accent-cyan)'
              } : undefined}
              onClick={() => setIsLogScale((v) => !v)}
              title="Toggle Logarithmic Y-Axis Scale"
            >
              LOG
            </button>

            <span className="chart-toolbar-divider" aria-hidden="true" />
          </div>

          <div className={`chart-toolbar-group chart-toolbar-group--draw${drawings.length > 0 ? ' has-actions' : ''}`}>
            <button
              type="button"
              className={`chart-tool-pill${drawTool === 'trendline' ? ' is-active' : ''}`}
              aria-pressed={drawTool === 'trendline'}
              style={drawTool === 'trendline' ? {
                borderColor: 'var(--warning-amber)',
                background: 'var(--warning-amber-bg)',
                color: 'var(--warning-amber)'
              } : undefined}
              onClick={() => {
                setDrawTool((d) => (d === 'trendline' ? null : 'trendline'));
                setPendingTrendPoint(null);
              }}
              title={drawTool === 'trendline' ? 'Click two points on the chart to draw trendline' : 'Draw 2-point trendline (saved per symbol)'}
            >
              <Pencil size={11} />
              <span>{drawTool === 'trendline' && pendingTrendPoint ? 'Point 2...' : drawTool === 'trendline' ? 'Point 1...' : 'Trendline'}</span>
            </button>
            <button
              type="button"
              className={`chart-tool-pill${drawTool === 'hline' ? ' is-active' : ''}`}
              aria-pressed={drawTool === 'hline'}
              style={drawTool === 'hline' ? {
                borderColor: 'var(--accent2-strong)',
                background: 'rgba(var(--accent2-rgb), 0.14)',
                color: 'var(--text-cyan)'
              } : undefined}
              onClick={() => {
                setDrawTool((d) => (d === 'hline' ? null : 'hline'));
                setPendingTrendPoint(null);
              }}
              title={drawTool === 'hline' ? 'Click a price level on the chart' : 'Place horizontal Support / Resistance level'}
            >
              {drawTool === 'hline' ? 'Click Level...' : 'H-Line'}
            </button>
            <button
              type="button"
              className={`chart-tool-pill${drawTool === 'fib' ? ' is-active' : ''}`}
              aria-pressed={drawTool === 'fib'}
              style={drawTool === 'fib' ? {
                borderColor: 'var(--accent-primary)',
                background: 'rgba(var(--accent-rgb), 0.14)',
                color: 'var(--text-indigo)'
              } : undefined}
              onClick={() => {
                setDrawTool((d) => (d === 'fib' ? null : 'fib'));
                setPendingTrendPoint(null);
              }}
              title="Draw 2-point Fibonacci Retracement (0% - 100%)"
            >
              {drawTool === 'fib' && pendingTrendPoint ? 'Fib End...' : drawTool === 'fib' ? 'Fib Start...' : 'Fib'}
            </button>
            <button
              type="button"
              className={`chart-tool-pill${drawTool === 'measure' ? ' is-active' : ''}`}
              aria-pressed={drawTool === 'measure'}
              style={drawTool === 'measure' ? {
                borderColor: 'var(--accent-cyan)',
                background: 'rgba(6, 182, 212, 0.16)',
                color: 'var(--accent-cyan)'
              } : undefined}
              onClick={() => {
                setDrawTool((d) => (d === 'measure' ? null : 'measure'));
                setPendingTrendPoint(null);
              }}
              title="Click 2 points to measure price delta, % move, and bar count"
            >
              {drawTool === 'measure' && pendingTrendPoint ? 'End Pt...' : drawTool === 'measure' ? 'Start Pt...' : 'Measure'}
            </button>
            <button
              type="button"
              className={`chart-tool-pill${drawTool === 'rr' ? ' is-active' : ''}`}
              aria-pressed={drawTool === 'rr'}
              style={drawTool === 'rr' ? {
                borderColor: 'var(--bull-green)',
                background: 'var(--bull-green-bg)',
                color: 'var(--bull-green)'
              } : undefined}
              onClick={() => {
                setDrawTool((d) => (d === 'rr' ? null : 'rr'));
                setPendingTrendPoint(null);
              }}
              title="Click Entry then Target to plot Long/Short Risk-Reward (R:R) box"
            >
              {drawTool === 'rr' && pendingTrendPoint ? 'Target...' : drawTool === 'rr' ? 'Entry...' : 'R:R Box'}
            </button>
            {drawings.length > 0 && (
              <>
                {drawingsCloudSynced && (
                  <span style={{ fontSize: '0.62rem', color: 'var(--bull-green)', fontWeight: 700, padding: '0 0.2rem' }} title="Drawings synced to your cloud account">
                    ☁ Synced
                  </span>
                )}
                <button
                  type="button"
                  className="chart-tool-pill"
                  onClick={() => setDrawings((prev) => prev.slice(0, -1))}
                  title="Undo last saved chart drawing"
                >
                  Undo
                </button>
                <button
                  type="button"
                  className="chart-tool-pill"
                  style={{ color: 'var(--bear-red)', borderColor: 'rgba(244, 63, 94, 0.3)' }}
                  onClick={() => setDrawings([])}
                  title="Clear all saved chart drawings"
                >
                  Clear ({drawings.length})
                </button>
              </>
            )}
          </div>

          <div className="chart-toolbar-group chart-toolbar-group--right">
            <button
              type="button"
              className="chart-tool-pill"
              onClick={handleExportPng}
              title="Download chart PNG snapshot"
            >
              <Download size={11} />
              <span>PNG</span>
            </button>
            <button
              type="button"
              className="chart-tool-pill chart-tool-pill--icon"
              onClick={() => setIsFullscreen((f) => !f)}
              title={isFullscreen ? 'Exit fullscreen chart (Esc)' : 'Expand chart to fullscreen'}
              aria-label={isFullscreen ? 'Exit fullscreen chart' : 'Fullscreen chart'}
            >
              {isFullscreen ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible RSI / MACD Quantitative Sub-Pane */}
      {subPaneData && (
        <div className="chart-oscillator-pane">
          <div className="chart-oscillator-header font-mono">
            <div className="chart-oscillator-readouts">
              {indicators.rsi && (
                <span style={{ color: theme === 'light' ? '#0284c7' : '#5ee9cf', fontWeight: 700 }}>
                  RSI (14): {subPaneData.latestRsi !== null ? subPaneData.latestRsi.toFixed(1) : '--'}
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500, marginLeft: '0.35rem' }}>
                    {subPaneData.latestRsi >= 70 ? '(Overbought)' : subPaneData.latestRsi <= 30 ? '(Oversold)' : '(Neutral)'}
                  </span>
                </span>
              )}
              {indicators.macd && subPaneData.latestMacd && (
                <span style={{ color: theme === 'light' ? '#7c3aed' : '#c084fc', fontWeight: 700 }}>
                  MACD (12,26,9): {subPaneData.latestMacd.macd.toFixed(2)} | Sig: {subPaneData.latestMacd.signal.toFixed(2)}
                </span>
              )}
              {indicators.atr && subPaneData.latestAtr !== null && (
                <span style={{ color: theme === 'light' ? '#ea580c' : '#fb923c', fontWeight: 700 }}>
                  ATR (14): {chartCurr}{subPaneData.latestAtr.toFixed(2)}
                </span>
              )}
            </div>
            <span className="chart-oscillator-tag">Oscillator Sub-Pane</span>
          </div>

          <svg viewBox="0 0 600 68" style={{ width: '100%', height: '70px', display: 'block' }} preserveAspectRatio="none">
            {indicators.rsi && subPaneData.rsi.length >= 2 && (
              <>
                <line x1="0" y1="20" x2="600" y2="20" stroke={theme === 'light' ? 'rgba(220, 38, 38, 0.28)' : 'rgba(244, 63, 94, 0.35)'} strokeDasharray="3 3" strokeWidth="1" />
                <line x1="0" y1="48" x2="600" y2="48" stroke={theme === 'light' ? 'rgba(5, 150, 105, 0.28)' : 'rgba(16, 185, 129, 0.35)'} strokeDasharray="3 3" strokeWidth="1" />
                <path
                  d={subPaneData.rsi
                    .map((val, i) => {
                      const x = (i / Math.max(1, subPaneData.rsi.length - 1)) * 600;
                      const y = 64 - (Math.max(0, Math.min(100, val)) / 100) * 60;
                      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke={theme === 'light' ? '#0284c7' : '#5ee9cf'}
                  strokeWidth="1.75"
                />
              </>
            )}
            {indicators.macd && subPaneData.macd.length >= 2 && (() => {
              const vals = subPaneData.macd.flatMap((m) => [m.macd, m.signal, m.hist]);
              const maxAbs = Math.max(0.0001, ...vals.map((v) => Math.abs(v)));
              const bw = Math.max(1.5, 580 / subPaneData.macd.length);
              return (
                <>
                  {subPaneData.macd.map((m, i) => {
                    const x = (i / Math.max(1, subPaneData.macd.length - 1)) * 600;
                    const h = Math.min(30, (Math.abs(m.hist) / maxAbs) * 28);
                    const y = m.hist >= 0 ? 34 - h : 34;
                    return (
                      <rect
                        key={i}
                        x={x - bw / 2}
                        y={y}
                        width={bw * 0.75}
                        height={Math.max(1, h)}
                        fill={m.hist >= 0 ? 'rgba(16, 185, 129, 0.45)' : 'rgba(244, 63, 94, 0.45)'}
                      />
                    );
                  })}
                  <path
                    d={subPaneData.macd
                      .map((m, i) => {
                        const x = (i / Math.max(1, subPaneData.macd.length - 1)) * 600;
                        const y = 34 - (m.macd / maxAbs) * 26;
                        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                      })
                      .join(' ')}
                    fill="none"
                    stroke="#c084fc"
                    strokeWidth="1.4"
                  />
                  <path
                    d={subPaneData.macd
                      .map((m, i) => {
                        const x = (i / Math.max(1, subPaneData.macd.length - 1)) * 600;
                        const y = 34 - (m.signal / maxAbs) * 26;
                        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                      })
                      .join(' ')}
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="1.2"
                  />
                </>
              );
            })()}
            {indicators.atr && subPaneData.atr.length >= 2 && (() => {
              const minAtr = Math.min(...subPaneData.atr);
              const maxAtr = Math.max(...subPaneData.atr);
              const spanAtr = Math.max(0.0001, maxAtr - minAtr);
              return (
                <path
                  d={subPaneData.atr
                    .map((val, i) => {
                      const x = (i / Math.max(1, subPaneData.atr.length - 1)) * 600;
                      const y = 62 - ((val - minAtr) / spanAtr) * 54;
                      return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                    })
                    .join(' ')}
                  fill="none"
                  stroke="#f97316"
                  strokeWidth="1.6"
                />
              );
            })()}
          </svg>
        </div>
      )}

      {/* Interactive Timeline Pattern Scrubber & History Range Controller */}
      <div className="chart-timeline-scrubber chart-timeline-scrubber--aligned">
        <div className="chart-scrubber-controls-row">
          <button
            type="button"
            className="chart-tool-pill"
            disabled={clampedPan >= maxPan}
            onClick={() => setPanOffset((prev) => Math.min(maxPan, prev + (range === '5Y' || range === '10Y' ? 25 : 10)))}
            title={range === '5Y' || range === '10Y' ? "Shift 25 bars (~6 months) back in time" : "Shift 10 bars back in time to inspect earlier patterns"}
          >
            <ChevronLeft size={13} />
            <span>{range === '5Y' || range === '10Y' ? 'Older 25' : 'Older 10'}</span>
          </button>

          <button
            type="button"
            className="chart-tool-pill"
            disabled={clampedPan <= 0}
            onClick={() => setPanOffset((prev) => Math.max(0, prev - (range === '5Y' || range === '10Y' ? 25 : 10)))}
            title={range === '5Y' || range === '10Y' ? "Shift 25 bars forward toward live" : "Shift 10 bars forward toward live"}
          >
            <span>{range === '5Y' || range === '10Y' ? 'Newer 25' : 'Newer 10'}</span>
            <ChevronRight size={13} />
          </button>

          <span className="chart-bars-counter font-mono">
            {visibleCandles.length}/{candles.length} bars
          </span>
        </div>

        <div className="chart-scrubber-slider-row">
          <span className="chart-scrubber-edge">◀ Past</span>
          <input
            type="range"
            min={0}
            max={Math.max(1, maxPan)}
            value={maxPan > 0 ? maxPan - clampedPan : 1}
            disabled={maxPan === 0}
            onChange={(e) => setPanOffset(maxPan - Number(e.target.value))}
            className="chart-scrubber-slider"
            style={{
              width: '100%',
              minWidth: '40px',
              accentColor: 'var(--accent-primary)',
              cursor: maxPan > 0 ? 'pointer' : 'default',
              height: '5px'
            }}
            title="Drag slider or move mouse over chart to scrub through historical patterns"
          />
          <span
            className="chart-scrubber-edge"
            style={{
              color: clampedPan === 0 ? 'var(--bull-green)' : 'var(--text-secondary)',
              fontWeight: clampedPan === 0 ? 800 : 600
            }}
          >
            Live ▶
          </span>
        </div>

        <div className="chart-scrubber-status-wrap">
          {clampedPan > 0 || zoomLevel > 1.0 ? (
            <button
              type="button"
              className="chart-snap-live-btn"
              onClick={() => {
                setPanOffset(0);
                setZoomLevel(1.0);
              }}
              title="Reset zoom and snap view back to real-time live trading candle"
            >
              <span className="chart-snap-dot" />
              <span>SNAP TO LIVE {clampedPan > 0 ? `(-${clampedPan})` : `${zoomLevel.toFixed(1)}x`}</span>
            </button>
          ) : (
            <span className="chart-live-edge-badge">
              <span className="chart-live-dot" />
              <span>Live Edge</span>
            </span>
          )}
        </div>
      </div>

      {/* Multi-Year 5Y & 10Y Past Track & Pattern Analysis Engine */}
      {(range === '5Y' || range === '10Y') && multiYearPatternData && (
        <MultiYearPatternAnalysisCard
          patternData={multiYearPatternData}
          activeRange={range}
          onSelectRange={setRange}
          symbol={symbol}
        />
      )}

      {/* Quick Launch Strip for Multi-Year Pattern Analysis when on 1D/1W/1M/1Y */}
      {range !== '5Y' && range !== '10Y' && (
        <div className="chart-multiyear-teaser-strip chart-multiyear-teaser-strip--aligned">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: 'var(--text-secondary)', minWidth: 0, flex: '1 1 auto' }}>
            <Sparkles size={13} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Analyze <strong style={{ color: 'var(--text-primary)' }}>{symbol}</strong> multi-year past track:
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexShrink: 0 }}>
            <button
              type="button"
              className="chart-track-pill chart-track-pill--5y"
              onClick={() => setRange('5Y')}
            >
              5Y Track
            </button>
            <button
              type="button"
              className="chart-track-pill chart-track-pill--10y"
              onClick={() => setRange('10Y')}
            >
              10Y Track
            </button>
          </div>
        </div>
      )}
    </div>
  );
});

export default StockChart;
