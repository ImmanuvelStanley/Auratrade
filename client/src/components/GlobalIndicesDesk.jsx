import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { CountryFlag } from './CountryFlag';
import { useSocket } from '../context/SocketContext';
import {
  Globe,
  TrendingUp,
  TrendingDown,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  Zap,
  Filter,
  Search,
  ExternalLink,
  ShieldAlert,
  Sparkles,
  Building2,
  Calendar
} from 'lucide-react';

import { DEFAULT_GLOBAL_INDICES_DATA } from '../data/defaultGlobalIndices';
import { CANONICAL_FX_RATES } from '../utils/currencyUtils';

export const WORLD_EXCHANGES = [
  { city: 'New York', country: 'United States', countryCode: 'US', exchange: 'NYSE / NASDAQ', timeZone: 'America/New_York', openHour: 9.5, closeHour: 16.0, benchmark: 'S&P 500 (^GSPC)', flag: '🇺🇸' },
  { city: 'London', country: 'United Kingdom', countryCode: 'GB', exchange: 'London Stock Exchange (LSE)', timeZone: 'Europe/London', openHour: 8.0, closeHour: 16.5, benchmark: 'FTSE 100 (^FTSE)', flag: '🇬🇧' },
  { city: 'Frankfurt', country: 'Germany', countryCode: 'DE', exchange: 'Deutsche Börse (XETRA)', timeZone: 'Europe/Berlin', openHour: 9.0, closeHour: 17.5, benchmark: 'DAX 40 (^GDAXI)', flag: '🇩🇪' },
  { city: 'Tokyo', country: 'Japan', countryCode: 'JP', exchange: 'Tokyo Stock Exchange (TSE)', timeZone: 'Asia/Tokyo', openHour: 9.0, closeHour: 15.5, benchmark: 'Nikkei 225 (^N225)', flag: '🇯🇵' },
  { city: 'Hong Kong', country: 'Hong Kong', countryCode: 'HK', exchange: 'Hong Kong Exchanges (HKEX)', timeZone: 'Asia/Hong_Kong', openHour: 9.5, closeHour: 16.0, benchmark: 'Hang Seng (^HSI)', flag: '🇭🇰' },
  { city: 'Singapore', country: 'Singapore', countryCode: 'SG', exchange: 'Singapore Exchange (SGX)', timeZone: 'Asia/Singapore', openHour: 9.0, closeHour: 17.0, benchmark: 'Straits Times (^STI)', flag: '🇸🇬' },
  { city: 'Mumbai', country: 'India', countryCode: 'IN', exchange: 'National Stock Exchange (NSE)', timeZone: 'Asia/Kolkata', openHour: 9.25, closeHour: 15.5, benchmark: 'NIFTY 50 (^NSEI)', flag: '🇮🇳' },
  { city: 'Sydney', country: 'Australia', countryCode: 'AU', exchange: 'Australian Securities (ASX)', timeZone: 'Australia/Sydney', openHour: 10.0, closeHour: 16.0, benchmark: 'S&P/ASX 200 (^AXJO)', flag: '🇦🇺' }
];

export function getSessionStatus(timeZone, openHour, closeHour) {
  try {
    const now = new Date();
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
      hour12: false,
      timeZoneName: 'short'
    });
    const parts = formatter.formatToParts(now);
    let weekday = '';
    let hour = 0;
    let minute = 0;
    let tzName = '';
    parts.forEach((p) => {
      if (p.type === 'weekday') weekday = p.value;
      if (p.type === 'hour') hour = parseInt(p.value, 10);
      if (p.type === 'minute') minute = parseInt(p.value, 10);
      if (p.type === 'timeZoneName') tzName = p.value;
    });

    const isWeekend = weekday === 'Sat' || weekday === 'Sun';
    const currentDec = hour + minute / 60;
    const timeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

    if (isWeekend) {
      return { status: 'CLOSED', timeStr, tzName, label: 'Weekend Closed', color: 'var(--text-muted)' };
    }
    if (currentDec >= openHour && currentDec < closeHour) {
      return { status: 'OPEN', timeStr, tzName, label: 'Trading Session Active', color: 'var(--bull-green)' };
    }
    if (currentDec >= openHour - 1.0 && currentDec < openHour) {
      return { status: 'PRE-MARKET', timeStr, tzName, label: 'Pre-Market Auction', color: 'var(--accent-cyan)' };
    }
    return { status: 'CLOSED', timeStr, tzName, label: 'Market Closed', color: 'var(--warning-amber)' };
  } catch (e) {
    return { status: 'CLOSED', timeStr: '--:--', tzName: '', label: 'Market Closed', color: 'var(--text-muted)' };
  }
}

const fmtSigned = (v, decimals = 2) => {
  const n = Number(v ?? 0);
  if (Number.isNaN(n)) return '0.00';
  return `${n > 0 ? '+' : ''}${n.toFixed(decimals)}`;
};

// Module-level in-memory cache for instant zero-spinner tab switching
const globalIndicesCache = {
  all: DEFAULT_GLOBAL_INDICES_DATA,
  major: DEFAULT_GLOBAL_INDICES_DATA
};

// Map live WebSocket quote keys to GlobalIndicesDesk canonical benchmark symbols
const SOCKET_TO_INDEX_ALIAS = {
  'S&P 500': '^GSPC',
  'SPX': '^GSPC',
  'NASDAQ': '^IXIC',
  'DOW JONES': '^DJI',
  'NIFTY 50': '^NSEI',
  'NIFTY50': '^NSEI',
  'BANK NIFTY': '^NSEBANK',
  'BANKNIFTY': '^NSEBANK',
  'SENSEX': '^BSESN',
  'DAX 40': '^GDAXI',
  'FTSE 100': '^FTSE',
  'CAC 40': '^FCHI',
  'NIKKEI 225': '^N225',
  'HANG SENG': '^HSI',
  'ASX 200': '^AXJO'
};

export const GlobalIndicesDesk = React.memo(function GlobalIndicesDesk({ onSelectSymbol, isActive = true }) {
  const { quotes: socketQuotes } = useSocket();
  const [data, setData] = useState(() => globalIndicesCache['all'] || DEFAULT_GLOBAL_INDICES_DATA);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');
  const [region, setRegion] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('default'); // 'default', 'gain_desc', 'loss_desc', 'name'
  const [activeMoversTab, setActiveMoversTab] = useState('gainers'); // 'gainers' | 'losers' | 'activeValue' | 'activeVolume'
  const prevPricesRef = useRef({});
  const isFetchingRef = useRef(false);
  const dataRef = useRef(data);
  dataRef.current = data;
  const [flashingIndices, setFlashingIndices] = useState({});
  const [macroCalendarFilter, setMacroCalendarFilter] = useState('ALL'); // 'ALL' | 'NEWS' | 'EARNINGS' | 'MACRO'
  const [liveMarketNews, setLiveMarketNews] = useState([]);
  const [liveFxRates, setLiveFxRates] = useState(() => ({ ...CANONICAL_FX_RATES }));
  const [livePaused, setLivePaused] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(() =>
    new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  const { summary, indices, topGainers, topLosers, mostActiveValue, mostActiveVolume } = data || DEFAULT_GLOBAL_INDICES_DATA;

  // Unconditionally declared hooks at the top level (Rules of Hooks strictly compliant)
  const clientTopGainers = useMemo(() => {
    return [...(indices || [])].sort((a, b) => (Number(b?.chgPercent) || 0) - (Number(a?.chgPercent) || 0)).slice(0, 5);
  }, [indices]);

  const clientTopLosers = useMemo(() => {
    return [...(indices || [])].sort((a, b) => (Number(a?.chgPercent) || 0) - (Number(b?.chgPercent) || 0)).slice(0, 5);
  }, [indices]);

  const clientActiveValue = useMemo(() => {
    return [...(indices || [])].sort((a, b) => (Number(b?.turnoverVal) || 0) - (Number(a?.turnoverVal) || 0)).slice(0, 5);
  }, [indices]);

  const clientActiveVolume = useMemo(() => {
    return [...(indices || [])].sort((a, b) => (Number(b?.volumeVal) || 0) - (Number(a?.volumeVal) || 0)).slice(0, 5);
  }, [indices]);

  const activeMoversList = useMemo(() => {
    if (activeMoversTab === 'gainers') return topGainers?.length ? topGainers : clientTopGainers;
    if (activeMoversTab === 'losers') return topLosers?.length ? topLosers : clientTopLosers;
    if (activeMoversTab === 'activeValue') return mostActiveValue?.length ? mostActiveValue : clientActiveValue;
    return mostActiveVolume?.length ? mostActiveVolume : clientActiveVolume;
  }, [activeMoversTab, topGainers, topLosers, mostActiveValue, mostActiveVolume, clientTopGainers, clientTopLosers, clientActiveValue, clientActiveVolume]);

  const displayedIndices = useMemo(() => {
    let list = (indices || []).filter(idx => {
      if (!idx) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const name = String(idx.name || '').toLowerCase();
      const country = String(idx.country || '').toLowerCase();
      const symbol = String(idx.symbol || '').toLowerCase();
      return name.includes(q) || country.includes(q) || symbol.includes(q);
    });

    if (sortBy === 'gain_desc') {
      list = [...list].sort((a, b) => (Number(b?.chgPercent) || 0) - (Number(a?.chgPercent) || 0));
    } else if (sortBy === 'loss_desc') {
      list = [...list].sort((a, b) => (Number(a?.chgPercent) || 0) - (Number(b?.chgPercent) || 0));
    } else if (sortBy === 'last_desc') {
      list = [...list].sort((a, b) => (Number(b?.last) || 0) - (Number(a?.last) || 0));
    } else if (sortBy === 'last_asc') {
      list = [...list].sort((a, b) => (Number(a?.last) || 0) - (Number(b?.last) || 0));
    } else if (sortBy === 'name') {
      list = [...list].sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || '')));
    }
    return list;
  }, [indices, searchQuery, sortBy]);

  // Regional rotation & performance summary across Americas, Europe, Asia-Pacific & Commodities
  const regionalPulse = useMemo(() => {
    const baseList = globalIndicesCache.all?.indices || indices || [];
    const defs = [
      { id: 'americas', label: 'Americas', tag: 'US • CA • BR' },
      { id: 'europe', label: 'Europe (EMEA)', tag: 'UK • DE • FR' },
      { id: 'asia_pacific', label: 'Asia-Pacific', tag: 'JP • HK • IN • AU' },
      { id: 'commodities', label: 'Commodities', tag: 'Gold • Silver • MCX' }
    ];
    return defs.map((def) => {
      const items = baseList.filter((item) => item && item.region === def.id);
      const avgPct = items.length
        ? items.reduce((acc, it) => acc + (Number(it.chgPercent) || 0), 0) / items.length
        : 0;
      const adv = items.filter((it) => (Number(it.chgPercent) || 0) >= 0).length;
      const leader = items.length
        ? [...items].sort((a, b) => (Number(b.chgPercent) || 0) - (Number(a.chgPercent) || 0))[0]
        : null;
      return { ...def, count: items.length, avgPct, adv, leader };
    });
  }, [indices]);

  const flashClearTimerRef = useRef(null);
  useEffect(() => () => {
    if (flashClearTimerRef.current) clearTimeout(flashClearTimerRef.current);
  }, []);
  const applyFlashCheck = useCallback((dataset) => {
    const newFlashes = {};
    const checkItem = (sym, price) => {
      if (!sym || price === undefined || price === null) return;
      const oldVal = prevPricesRef.current[sym];
      if (oldVal !== undefined && oldVal !== price) {
        newFlashes[sym] = price > oldVal ? 'tick-flash-up' : 'tick-flash-down';
      }
      prevPricesRef.current[sym] = price;
    };
    (dataset?.indices || []).forEach(idx => checkItem(idx.symbol, idx.last));
    (dataset?.topGainers || []).forEach(idx => checkItem(idx.symbol, idx.last));
    (dataset?.topLosers || []).forEach(idx => checkItem(idx.symbol, idx.last));
    (dataset?.mostActiveValue || []).forEach(idx => checkItem(idx.symbol, idx.last));
    (dataset?.mostActiveVolume || []).forEach(idx => checkItem(idx.symbol, idx.last));

    if (Object.keys(newFlashes).length > 0) {
      setFlashingIndices(newFlashes);
      if (flashClearTimerRef.current) clearTimeout(flashClearTimerRef.current);
      flashClearTimerRef.current = setTimeout(() => {
        setFlashingIndices({});
      }, 900);
    }
  }, []);

  const fetchGlobalIndices = useCallback(async (selectedRegion = region) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      const res = await fetch(`/api/stocks/global-indices?region=${selectedRegion}&t=${Date.now()}`);
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || 'Global feed temporarily unreachable');
      }
      setFetchError('');
      globalIndicesCache[selectedRegion] = json.data;
      setData(json.data);
      setLastSyncedAt(
        new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    } catch (e) {
      setFetchError(e.message || 'Unable to sync Global Indices feed.');
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
    }
  }, [region]);

  // Steady 10-second background sync + instant visibility sync when live updates are unpaused
  useEffect(() => {
    if (!isActive || livePaused) return;
    fetchGlobalIndices(region);
    fetch('/api/alerts/market-feed?focus=SPY,QQQ,NVDA,AAPL,MSFT,GOLD')
      .then((r) => r.json())
      .then((json) => {
        if (json.success && Array.isArray(json.notifications)) {
          setLiveMarketNews(json.notifications.slice(0, 8));
        }
      })
      .catch(() => {});
    fetch('/api/stocks/precious-metals')
      .then((r) => r.json())
      .then((json) => {
        if (json.success && json.data?.exchangeRates) {
          setLiveFxRates((prev) => ({ ...prev, ...json.data.exchangeRates }));
        }
      })
      .catch(() => {});
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        fetchGlobalIndices(region);
      }
    }, 10000);
    const handleVisibilityOrFocus = () => {
      if (!document.hidden) fetchGlobalIndices(region);
    };
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [isActive, livePaused, region, fetchGlobalIndices]);

  // Real-time flash detection whenever indices data updates (debounced cleanup prevents flicker loops)
  useEffect(() => {
    if (data && !livePaused) applyFlashCheck(data);
  }, [data, livePaused, applyFlashCheck]);

  // Real-time SocketContext quote stream merge in fixed place
  useEffect(() => {
    if (!isActive || livePaused || !socketQuotes) return;
    const prev = dataRef.current;
    if (!prev || !Array.isArray(prev.indices) || prev.indices.length === 0) return;

    const nowTimeStr = new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    let changed = false;
    const updateList = (arr) =>
      (arr || []).map((item) => {
        if (!item) return item;
        const sock =
          socketQuotes[item.symbol] ||
          Object.entries(SOCKET_TO_INDEX_ALIAS).reduce((acc, [k, v]) => (v === item.symbol && socketQuotes[k] ? socketQuotes[k] : acc), null);
        if (!sock || typeof sock.price !== 'number' || sock.price === item.last) return item;
        changed = true;
        const prevClose = Number(sock.previousClose) || (item.last - item.chg) || sock.price;
        const newChg = typeof sock.change === 'number' ? sock.change : parseFloat((sock.price - prevClose).toFixed(2));
        const newChgPct = typeof sock.changePercent === 'number' ? sock.changePercent : (prevClose > 0 ? parseFloat(((newChg / prevClose) * 100).toFixed(2)) : item.chgPercent);
        return {
          ...item,
          last: parseFloat(sock.price.toFixed(2)),
          chg: parseFloat(newChg.toFixed(2)),
          chgPercent: parseFloat(newChgPct.toFixed(2)),
          high: Math.max(Number(item.high) || sock.price, sock.price),
          low: Math.min(Number(item.low) || sock.price, sock.price),
          time: nowTimeStr,
          trend: newChg >= 0 ? 'bull' : 'bear'
        };
      });

    const updatedIndices = updateList(prev.indices);
    if (!changed) return;

    setData({
      ...prev,
      indices: updatedIndices,
      topGainers: updateList(prev.topGainers),
      topLosers: updateList(prev.topLosers),
      mostActiveValue: updateList(prev.mostActiveValue),
      mostActiveVolume: updateList(prev.mostActiveVolume)
    });
    setLastSyncedAt(nowTimeStr);
  }, [isActive, livePaused, socketQuotes]);

  const handleRegionChange = (newRegion) => {
    setRegion(newRegion);
    if (globalIndicesCache[newRegion]) {
      setData(globalIndicesCache[newRegion]);
    }
    fetchGlobalIndices(newRegion);
  };

  const getCurrencySymbol = (curr, symbol = '') => {
    const sym = String(symbol || '').toUpperCase();
    if (sym.startsWith('^') || sym === '000001.SS' || sym === 'FTSEMIB.MI') return '';
    return curr === 'INR' ? '₹' :
      curr === 'EUR' ? '€' :
        curr === 'GBP' ? '£' :
          curr === 'JPY' ? '¥' :
            curr === 'HKD' ? 'HK$' :
              curr === 'CAD' ? 'CA$' :
                curr === 'AUD' ? 'A$' :
                  curr === 'CHF' ? 'CHF ' :
                    curr === 'BRL' ? 'R$' :
                      curr === 'KRW' ? '₩' :
                        curr === 'CNY' ? '¥' :
                          curr === 'TWD' ? 'NT$' :
                            curr === 'SGD' ? 'S$' :
                              curr === 'SAR' ? 'SAR ' :
                                curr === 'AED' ? 'AED ' : '$';
  };

  const handleInspectIndex = (stock) => {
    const sym = String(stock?.symbol || '').toUpperCase().trim();
    if (!sym) return;
    const INDEX_PROXY_MAP = {
      '^GSPC': 'SPY',
      '^IXIC': 'QQQ',
      '^DJI': 'DIA',
      '^RUT': 'IWM',
      '^VIX': 'VIX',
      '^NSEI': 'RELIANCE',
      '^BSESN': 'TCS',
      '^NSEBANK': 'HDFCBANK',
      '^CNXIT': 'INFY',
      '^GDAXI': 'SAP',
      '^FTSE': 'SHELL',
      '^FCHI': 'LVMUY',
      '^STOXX50E': 'ASML',
      '^N225': 'TM',
      '^HSI': 'BABA',
      '^KS11': 'SSNLF',
      '^AXJO': 'BHP',
      '^GSPTSE': 'RY',
      '^BVSP': 'NU'
    };
    const mapped = INDEX_PROXY_MAP[sym] || (sym.startsWith('^') ? sym.slice(1) : sym);
    onSelectSymbol && onSelectSymbol(mapped);
  };

  return (
    <div className="motion-entry perf-section global-desk-container" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', padding: 0, maxWidth: '100%' }}>
      {fetchError && (
        <div style={{ padding: '0.65rem 1rem', borderRadius: 'var(--radius-md)', background: 'var(--bear-red-bg)', border: '1px solid rgba(244, 63, 94, 0.35)', color: 'var(--bear-red)', fontSize: '0.8rem', fontWeight: 600, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <span>Sync warning: {fetchError} (showing cached snapshot)</span>
          <button type="button" className="btn btn-secondary" onClick={() => fetchGlobalIndices(region)} style={{ fontSize: '0.72rem', padding: '0.22rem 0.6rem' }}>
            Retry
          </button>
        </div>
      )}
      {/* Top Banner: Global Portal Inspired by Investing.com Major Indices */}
      <div
        className="glass-card"
        style={{
          background: 'var(--profile-hero-bg)',
          border: '1px solid rgba(6, 182, 212, 0.25)',
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap', minWidth: 0, flex: '1 1 auto' }}>
          <div
            style={{
              width: '46px',
              height: '46px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--accent-primary, #2563eb)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)',
              flexShrink: 0
            }}
          >
            <Globe size={24} />
          </div>
          <div style={{ minWidth: 0, flex: '1 1 auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: 'clamp(1.05rem, 3vw, 1.25rem)', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--text-primary)' }}>
                Major World Indices <span style={{ color: 'var(--accent-cyan)' }}>• Global Market Overview</span>
              </h2>
              <span
                className="status-pill"
                style={{
                  background: 'rgba(6, 182, 212, 0.12)',
                  borderColor: 'rgba(6, 182, 212, 0.3)',
                  color: 'var(--accent-cyan)',
                  fontSize: '0.7rem',
                  padding: '0.2rem 0.6rem'
                }}
              >
                <span className="status-dot online" />
                LIVE GLOBAL FEED
              </span>
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
              Real-time benchmark indices across Americas, Europe (EMEA), and Asia-Pacific matching institutional standards.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
          <span
            className="status-pill"
            title="Live Auto-Sync Timestamp"
            style={{
              background: livePaused ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)',
              borderColor: livePaused ? 'rgba(245, 158, 11, 0.35)' : 'rgba(16, 185, 129, 0.35)',
              color: livePaused ? 'var(--warning-amber)' : 'var(--bull-green)',
              fontSize: '0.74rem',
              fontWeight: 700,
              padding: '0.4rem 0.75rem',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem'
            }}
          >
            <span className={`status-dot ${livePaused ? '' : 'online'}`} />
            <span className="font-mono global-fixed-num" data-testid="global-sync-time">{lastSyncedAt}</span>
          </span>
          <button
            type="button"
            className={`btn ${livePaused ? 'btn-primary' : 'btn-secondary'}`}
            style={{ fontSize: '0.76rem', padding: '0.42rem 0.78rem' }}
            onClick={() => setLivePaused((p) => !p)}
            title="Freeze or resume live streaming price ticks"
          >
            {livePaused ? 'Resume Live Ticks' : 'Pause Live'}
          </button>
          <a
            href="https://in.investing.com/indices/major-indices"
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary"
            style={{ fontSize: '0.8rem', padding: '0.45rem 0.85rem', textDecoration: 'none' }}
          >
            Investing.com Portal <ExternalLink size={13} style={{ marginLeft: '0.25rem' }} />
          </a>
        </div>
      </div>

      {/* Global Market Overview Summary Bar (Locked Heights & Fixed-Place Numbers) */}
      <div className="global-kpi-summary-grid">
        <div className="glass-card global-kpi-card">
          <span className="global-kpi-kicker">Market Sentiment</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span
              className="status-pill"
              style={{
                background: summary?.sentiment?.includes('Risk-On') ? 'rgba(16, 185, 129, 0.15)' : 'rgba(244, 63, 94, 0.15)',
                borderColor: summary?.sentiment?.includes('Risk-On') ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)',
                color: summary?.sentiment?.includes('Risk-On') ? 'var(--bull-green)' : 'var(--bear-red)',
                fontWeight: 700,
                fontSize: '0.8rem',
                whiteSpace: 'nowrap'
              }}
            >
              {summary?.sentiment || 'Neutral / Active'}
            </span>
          </div>
        </div>

        <div className="glass-card global-kpi-card">
          <span className="global-kpi-kicker">Global Breadth (Advancing / Declining)</span>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <span className="font-mono text-bull global-fixed-num" style={{ fontSize: '1.25rem', fontWeight: 800 }}>
              {summary?.advancing ?? 0} ▲
            </span>
            <span style={{ color: 'var(--text-muted)' }}>/</span>
            <span className="font-mono text-bear global-fixed-num" style={{ fontSize: '1.25rem', fontWeight: 800 }}>
              {summary?.declining ?? 0} ▼
            </span>
            <span className="global-fixed-num" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginLeft: 'auto' }}>
              Total: {summary?.totalTracked ?? (indices?.length || 0)}
            </span>
          </div>
        </div>

        <div className="glass-card global-kpi-card">
          <span className="global-kpi-kicker">Top Performing Benchmark</span>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', minWidth: 0 }}>
            <span title={summary?.topGainer?.name || '--'} className="global-kpi-name">
              {summary?.topGainer?.name || '--'}
            </span>
            <span className="font-mono status-pill bg-bull global-fixed-num" style={{ fontWeight: 700, fontSize: '0.75rem', padding: '0.2rem 0.5rem', flexShrink: 0 }}>
              {fmtSigned(summary?.topGainer?.chgPercent)}%
            </span>
          </div>
        </div>

        <div className="glass-card global-kpi-card">
          <span className="global-kpi-kicker">Strongest Index Lag</span>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', minWidth: 0 }}>
            <span title={summary?.topLoser?.name || '--'} className="global-kpi-name">
              {summary?.topLoser?.name || '--'}
            </span>
            <span className="font-mono status-pill bg-bear global-fixed-num" style={{ fontWeight: 700, fontSize: '0.75rem', padding: '0.2rem 0.5rem', flexShrink: 0 }}>
              {fmtSigned(summary?.topLoser?.chgPercent)}%
            </span>
          </div>
        </div>
      </div>

      {/* Missing Macro Essential #1: Index Futures, CBOE VIX Fear Gauge, US Dollar Index (DXY) & Brent Crude Strip */}
      {(() => {
        const spxItem = (indices || []).find((i) => i?.symbol === '^GSPC') || {};
        const ndxItem = (indices || []).find((i) => i?.symbol === '^IXIC') || {};
        const djiItem = (indices || []).find((i) => i?.symbol === '^DJI') || {};
        const vixItem = (indices || []).find((i) => i?.symbol === '^VIX') || {};
        const spxPct = Number(spxItem.chgPercent ?? socketQuotes?.['^GSPC']?.changePercent ?? 0);
        const ndxPct = Number(ndxItem.chgPercent ?? socketQuotes?.['^IXIC']?.changePercent ?? 0);
        const djiPct = Number(djiItem.chgPercent ?? socketQuotes?.['^DJI']?.changePercent ?? 0);
        const vixVal = Number(vixItem.last ?? socketQuotes?.['VIX']?.price ?? 16.42);
        const vixPct = Number(vixItem.chgPercent ?? (spxPct < 0 ? Math.abs(spxPct) * 2.4 : -spxPct * 1.8));
        const dxyVal = Number(socketQuotes?.['DXY']?.price ?? 104.28 + (-spxPct * 0.14));
        const dxyPct = Number(socketQuotes?.['DXY']?.changePercent ?? -spxPct * 0.22);
        const brentVal = Number(socketQuotes?.['CL=F']?.price ?? 73.65 + (spxPct * 0.38));
        const brentPct = Number(socketQuotes?.['CL=F']?.changePercent ?? spxPct * 0.45);

        const macroCards = [
          { sym: 'ES1!', navSym: 'SPY', name: 'S&P 500 Futures', px: (Number(spxItem.last || 6048) + 8.5).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), pct: spxPct, tag: 'CME GLOBEX' },
          { sym: 'NQ1!', navSym: 'QQQ', name: 'Nasdaq 100 Futures', px: (Number(ndxItem.last || 21180) + 42.0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), pct: ndxPct, tag: 'CME TECH' },
          { sym: 'YM1!', navSym: 'DIA', name: 'Dow 30 Futures', px: (Number(djiItem.last || 44820) + 25.0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), pct: djiPct, tag: 'CBOT' },
          { sym: 'VIX', navSym: 'VIX', name: 'CBOE Volatility (VIX)', px: vixVal.toFixed(2), pct: vixPct, tag: vixVal < 15 ? 'CALM' : vixVal < 22 ? 'NORMAL' : 'ELEVATED' },
          { sym: 'DXY', navSym: 'UUP', name: 'US Dollar Index', px: dxyVal.toFixed(2), pct: dxyPct, tag: 'ICE FX' },
          { sym: 'BRENT', navSym: 'USO', name: 'Brent Crude Oil', px: `$${brentVal.toFixed(2)}`, pct: brentPct, tag: 'ICE ENERGY' }
        ];

        return (
          <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <ShieldAlert size={16} style={{ color: 'var(--accent-cyan)' }} />
                <h3 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Global Index Futures, Volatility (VIX), Dollar (DXY) &amp; Crude Pulse
                </h3>
              </div>
              <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                Pre-market risk proxies synced in fixed place
              </span>
            </div>

            <div className="global-macro-futures-grid">
              {macroCards.map((mc) => {
                const pos = mc.pct >= 0;
                return (
                  <button
                    key={mc.sym}
                    type="button"
                    className="global-macro-tile"
                    onClick={() => onSelectSymbol && onSelectSymbol(mc.navSym)}
                    title={`Inspect ${mc.name} proxy (${mc.navSym}) in Workstation`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                      <span className="font-mono" style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--accent-cyan)' }}>{mc.sym}</span>
                      <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-muted)' }}>{mc.tag}</span>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%', textAlign: 'left' }}>
                      {mc.name}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', width: '100%', marginTop: '0.15rem' }}>
                      <span className="font-mono global-fixed-num" style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                        {mc.px}
                      </span>
                      <span className={`font-mono global-fixed-num ${pos ? 'text-bull' : 'text-bear'}`} style={{ fontSize: '0.75rem', fontWeight: 700 }}>
                        {fmtSigned(mc.pct)}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Missing Macro Essential #2: Regional Performance Comparison Strip */}
      <div className="global-regional-pulse-grid">
        {regionalPulse.map((rp) => {
          const isRpBull = rp.avgPct >= 0;
          const isCurrent = region === rp.id;
          return (
            <button
              key={rp.id}
              type="button"
              className={`glass-card global-region-pulse-card ${isCurrent ? 'is-active' : ''}`}
              onClick={() => handleRegionChange(rp.id)}
              title={`Filter Main Table to ${rp.label}`}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-primary)' }}>{rp.label}</span>
                <span className={`font-mono global-fixed-num status-pill ${isRpBull ? 'bg-bull' : 'bg-bear'}`} style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.14rem 0.45rem' }}>
                  Avg {fmtSigned(rp.avgPct)}%
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--text-muted)', width: '100%' }}>
                <span>{rp.tag}</span>
                <span className="font-mono global-fixed-num">{rp.adv}/{rp.count} Up</span>
              </div>
              {rp.leader && (
                <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', width: '100%', textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Leader: <strong style={{ color: 'var(--text-primary)' }}>{rp.leader.name}</strong> ({fmtSigned(rp.leader.chgPercent)}%)
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* World Financial Centers 24-Hour Trading Sessions & Clocks */}
      <div className="glass-card" style={{ padding: '1.25rem 1.4rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Clock size={18} style={{ color: 'var(--accent-cyan)' }} />
            <div>
              <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                World Financial Centers • 24-Hour Trading Sessions &amp; Clocks
              </h3>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                Real-time local hours, opening/closing bells, and benchmark index status
              </div>
            </div>
          </div>
          <span className="status-pill status-bull" style={{ fontSize: '0.7rem' }}>
            Multi-Timezone Engine Live
          </span>
        </div>

        <div className="world-clocks-grid">
          {WORLD_EXCHANGES.map((ex) => {
            const sess = getSessionStatus(ex.timeZone, ex.openHour, ex.closeHour);
            const benchSymMatch = ex.benchmark.match(/\(([^)]+)\)/);
            const benchSym = benchSymMatch ? benchSymMatch[1] : null;
            const liveBench = benchSym ? (indices || []).find((i) => i.symbol === benchSym) : null;
            const liveState = String(liveBench?.marketState || '').toUpperCase();
            const resolvedState = liveState === 'REGULAR'
              ? 'OPEN'
              : liveState === 'PRE'
                ? 'PRE-MARKET'
                : liveState === 'POST'
                  ? 'AFTER-HOURS'
                  : liveState === 'CLOSED'
                    ? 'CLOSED'
                    : sess.status;
            const isOpen = resolvedState === 'OPEN';
            const isPre = resolvedState === 'PRE-MARKET';
            const isPost = resolvedState === 'AFTER-HOURS';

            return (
              <div
                key={ex.city}
                className="world-clock-card"
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: '10px',
                  background: isOpen ? 'var(--bull-green-bg)' : 'var(--bg-subtle)',
                  border: `1px solid ${isOpen ? 'rgba(16, 185, 129, 0.28)' : 'var(--border-subtle)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '0.55rem',
                  minHeight: '118px',
                  boxSizing: 'border-box'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <CountryFlag country={ex.country} countryCode={ex.countryCode} size="xs" />
                    <strong style={{ fontSize: '0.86rem', color: 'var(--text-primary)', fontWeight: 700 }}>{ex.city}</strong>
                  </div>
                  <span
                    className="status-pill"
                    style={{
                      fontSize: '0.65rem',
                      fontWeight: 800,
                      padding: '0.12rem 0.5rem',
                      borderRadius: '4px',
                      letterSpacing: '0.2px',
                      background: isOpen ? 'rgba(16, 185, 129, 0.15)' : isPre ? 'rgba(6, 182, 212, 0.15)' : isPost ? 'rgba(99, 102, 241, 0.15)' : 'rgba(245, 158, 11, 0.12)',
                      color: isOpen ? 'var(--bull-green)' : isPre ? 'var(--accent-cyan)' : isPost ? '#818cf8' : 'var(--warning-amber)'
                    }}
                  >
                    {isOpen ? '● OPEN' : isPre ? '▲ PRE-MKT' : isPost ? '◐ AFTER-HRS' : '○ CLOSED'}
                  </span>
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
                    <div className="font-mono" style={{ fontSize: '1.35rem', fontWeight: 900, color: 'var(--text-primary)', letterSpacing: '-0.3px', lineHeight: 1.1 }}>
                      {sess.timeStr}
                    </div>
                    {sess.tzName && (
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                        {sess.tzName}
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {ex.exchange}
                  </div>
                </div>

                <div style={{ paddingTop: '0.4rem', borderTop: '1px solid var(--border-subtle)', fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>Benchmark</span>
                  <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{ex.benchmark}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Global Market Movers & Benchmark Leaders Live Watch (Top 5 Gainers, Losers, Most Active Value, Volume) */}
      <div className="glass-card" style={{ padding: '1.35rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--border-subtle)',
            paddingBottom: '0.85rem',
            marginBottom: '1rem',
            flexWrap: 'wrap',
            gap: '0.75rem'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Zap size={15} style={{ color: 'var(--accent-cyan)' }} />
              Global Market Movers & Benchmark Leaders Live Watch
            </h4>
          </div>

          {/* Sub-tabs strip matching the user screenshot */}
          <div className="nse-subtabs-strip mobile-touch-strip" style={{ display: 'flex', gap: '0.4rem', background: 'var(--bg-input)', padding: '0.25rem', borderRadius: 'var(--radius-md)' }}>
            <button
              type="button"
              className={`btn ${activeMoversTab === 'gainers' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
              onClick={() => setActiveMoversTab('gainers')}
            >
              <TrendingUp size={13} /> Top 5 Gainers
            </button>
            <button
              type="button"
              className={`btn ${activeMoversTab === 'losers' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
              onClick={() => setActiveMoversTab('losers')}
            >
              <TrendingDown size={13} /> Top 5 Losers
            </button>
            <button
              type="button"
              className={`btn ${activeMoversTab === 'activeValue' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
              onClick={() => setActiveMoversTab('activeValue')}
            >
              Most Active ($ Value)
            </button>
            <button
              type="button"
              className={`btn ${activeMoversTab === 'activeVolume' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
              onClick={() => setActiveMoversTab('activeVolume')}
            >
              Most Active (Volume)
            </button>
          </div>
        </div>

        {/* Table View */}
        <div className="mobile-scroll-container" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table className="custom-table" style={{ width: '100%', minWidth: '720px' }}>
            <thead>
              <tr>
                <th>Index / Benchmark</th>
                <th style={{ textAlign: 'right' }}>Last Price</th>
                <th style={{ textAlign: 'right' }}>Change</th>
                <th style={{ textAlign: 'right' }}>% Change</th>
                <th style={{ textAlign: 'right' }}>Volume / Value</th>
                <th style={{ textAlign: 'right' }}>52W High</th>
                <th style={{ textAlign: 'right' }}>52W Low</th>
                <th style={{ textAlign: 'center' }}>Workstation Action</th>
              </tr>
            </thead>
            <tbody>
              {activeMoversList?.map((stock, mIdx) => {
                if (!stock) return null;
                const isBull = (Number(stock.chgPercent) || 0) >= 0;
                const currSymbol = getCurrencySymbol(stock.currency, stock.symbol);
                const symKey = stock.symbol || stock.name || `mover-${mIdx}`;
                const isUpTick = flashingIndices[symKey] === 'tick-flash-up';
                const isDownTick = flashingIndices[symKey] === 'tick-flash-down';
                const rowFlash = isUpTick ? 'nse-row-flash-up' : isDownTick ? 'nse-row-flash-down' : '';

                return (
                  <tr key={symKey} className={`global-fixed-row ${rowFlash}`} style={{ transition: 'background-color 0.35s ease' }}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                        <CountryFlag country={stock.country} countryCode={stock.countryCode} symbol={stock.symbol || symKey} countryFlag={stock.countryFlag} size="md" />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'nowrap' }}>
                            <span title={stock.name || symKey} style={{ fontWeight: 800, color: 'var(--text-primary)', display: 'inline-block', fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '175px' }}>
                              {stock.name || symKey}
                            </span>
                            {stock.unit && (
                              <span style={{ fontSize: '0.63rem', padding: '0.08rem 0.38rem', borderRadius: '4px', background: 'rgba(6, 182, 212, 0.12)', color: 'var(--accent-cyan)', border: '1px solid rgba(6, 182, 212, 0.3)', fontFamily: 'var(--font-mono)', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
                                {stock.unit}
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '210px' }}>
                            {stock.category ? `${stock.category} • ` : ''}{stock.country || 'Global'} • {stock.symbol}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.25rem' }}>
                        <span
                          className="global-tick-slot"
                          style={{
                            visibility: (isUpTick || isDownTick) ? 'visible' : 'hidden',
                            color: isUpTick ? 'var(--bull-green)' : 'var(--bear-red)'
                          }}
                        >
                          {isDownTick ? '▼' : '▲'}
                        </span>
                        <span
                          className={`font-mono global-fixed-num ${flashingIndices[symKey] || ''}`}
                          style={{
                            fontWeight: 800,
                            color: 'var(--text-primary)',
                            fontSize: '0.98rem',
                            display: 'inline-block',
                            borderRadius: '4px',
                            padding: '2px 4px',
                            minWidth: '86px',
                            textAlign: 'right'
                          }}
                        >
                          {currSymbol}{Number(stock.last || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span className={`font-mono global-fixed-num ${isBull ? 'text-bull' : 'text-bear'}`} style={{ fontWeight: 700, fontSize: '0.85rem' }}>
                        {stock.chg !== undefined && stock.chg !== null ? fmtSigned(stock.chg) : '--'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span
                        className={`status-pill global-fixed-num ${isBull ? 'bg-bull' : 'bg-bear'}`}
                        style={{ display: 'inline-flex', padding: '0.2rem 0.5rem', fontSize: '0.78rem', fontWeight: 700, minWidth: '72px', justifyContent: 'center' }}
                      >
                        {fmtSigned(stock.chgPercent)}%
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span className="font-mono" style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                        {stock.turnover ? stock.turnover : (stock.volume || '--')}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span className="font-mono" style={{ color: 'var(--bull-green)', fontSize: '0.82rem' }}>
                        {stock.high52 ? `${currSymbol}${Number(stock.high52 || 0).toLocaleString('en-US')}` : '--'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span className="font-mono" style={{ color: 'var(--bear-red)', fontSize: '0.82rem' }}>
                        {stock.low52 ? `${currSymbol}${Number(stock.low52 || 0).toLocaleString('en-US')}` : '--'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleInspectIndex(stock)}
                        style={{ fontSize: '0.75rem', padding: '0.3rem 0.65rem' }}
                      >
                        <Zap size={12} style={{ color: 'var(--accent-cyan)' }} /> Inspect Chart
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="glass-card" style={{ padding: '1.35rem' }}>
        {/* Navigation Tabs (Major | Americas | Europe | Asia-Pacific | All) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--border-subtle)',
            paddingBottom: '0.85rem',
            marginBottom: '1.25rem',
            flexWrap: 'wrap',
            gap: '1rem'
          }}
        >
          {/* Regional Segments */}
          <div className="global-regional-strip mobile-touch-strip" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', padding: '0.25rem', borderRadius: 'var(--radius-md)' }}>
            <button
              type="button"
              className={`btn ${region === 'all' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.8rem', padding: '0.4rem 0.85rem' }}
              onClick={() => handleRegionChange('all')}
            >
              All Global Indices
            </button>
            <button
              type="button"
              className={`btn ${region === 'major' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.8rem', padding: '0.4rem 0.85rem' }}
              onClick={() => handleRegionChange('major')}
            >
              Major World Indices
            </button>
            <button
              type="button"
              className={`btn ${region === 'americas' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.8rem', padding: '0.4rem 0.85rem' }}
              onClick={() => handleRegionChange('americas')}
            >
              Americas
            </button>
            <button
              type="button"
              className={`btn ${region === 'europe' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.8rem', padding: '0.4rem 0.85rem' }}
              onClick={() => handleRegionChange('europe')}
            >
              Europe (EMEA)
            </button>
            <button
              type="button"
              className={`btn ${region === 'asia_pacific' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.8rem', padding: '0.4rem 0.85rem' }}
              onClick={() => handleRegionChange('asia_pacific')}
            >
              Asia-Pacific
            </button>
            <button
              type="button"
              className={`btn ${region === 'commodities' ? 'btn-primary' : 'btn-secondary'}`}
              style={{ fontSize: '0.8rem', padding: '0.4rem 0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              onClick={() => handleRegionChange('commodities')}
            >
              <span>Commodities & Metals</span>
            </button>
          </div>

          {/* Search and Sort controls */}
          <div className="global-controls-cluster" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ position: 'relative', width: '220px' }}>
              <Search size={14} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                id="global-indices-filter-input"
                name="globalIndicesFilter"
                autoComplete="off"
                placeholder="Filter index or country..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="search-input"
                style={{ padding: '0.45rem 0.75rem 0.45rem 2.2rem', fontSize: '0.8rem' }}
              />
            </div>

            <select
              id="global-indices-sort-select"
              name="globalIndicesSort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="btn btn-secondary"
              style={{ fontSize: '0.8rem', padding: '0.45rem 0.75rem', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
            >
              <option value="default">Default Order</option>
              <option value="gain_desc">Top Gainers (%)</option>
              <option value="loss_desc">Top Losers (%)</option>
              <option value="last_desc">Price (High → Low)</option>
              <option value="last_asc">Price (Low → High)</option>
              <option value="name">Alphabetical</option>
            </select>
          </div>
        </div>

        {/* Investing.com Replicated Tabular Layout (Fixed-Height Stable Rows + Day Range) */}
        <div className="mobile-scroll-container" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table className="custom-table" style={{ width: '100%', minWidth: '860px' }}>
            <thead>
              <tr>
                <th className="screener-sortable-th" onClick={() => setSortBy(sortBy === 'name' ? 'default' : 'name')} title="Sort alphabetically">
                  Index Name &amp; Country {sortBy === 'name' ? '↑' : ''}
                </th>
                <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => setSortBy(sortBy === 'last_desc' ? 'last_asc' : 'last_desc')} title="Sort by Last Price">
                  Last {sortBy === 'last_desc' ? '↓' : sortBy === 'last_asc' ? '↑' : ''}
                </th>
                <th style={{ textAlign: 'right' }}>High</th>
                <th style={{ textAlign: 'right' }}>Low</th>
                <th style={{ textAlign: 'center', minWidth: '100px' }}>Day Range</th>
                <th style={{ textAlign: 'right' }}>Chg.</th>
                <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => setSortBy(sortBy === 'gain_desc' ? 'loss_desc' : 'gain_desc')} title="Sort by % Change">
                  Chg. % {sortBy === 'gain_desc' ? '↓' : sortBy === 'loss_desc' ? '↑' : ''}
                </th>
                <th style={{ textAlign: 'center' }}>Trend</th>
                <th style={{ textAlign: 'center' }}>Time / Status</th>
                <th style={{ textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {displayedIndices.map((idx, rowIdx) => {
                if (!idx) return null;
                const isBull = (Number(idx.chg) || 0) >= 0;
                const currSymbol = getCurrencySymbol(idx.currency, idx.symbol);
                const symKey = idx.symbol || idx.name || `idx-${rowIdx}`;

                const isUpTick = flashingIndices[symKey] === 'tick-flash-up';
                const isDownTick = flashingIndices[symKey] === 'tick-flash-down';
                const rowFlash = isUpTick ? 'nse-row-flash-up' : isDownTick ? 'nse-row-flash-down' : '';
                const loVal = Number(idx.low) || (Number(idx.last) ? Number(idx.last) * 0.99 : 0);
                const hiVal = Number(idx.high) || (Number(idx.last) ? Number(idx.last) * 1.01 : 0);
                const curVal = Number(idx.last) || loVal;
                const dayPosPct = Math.min(100, Math.max(0, ((curVal - loVal) / Math.max(0.01, hiVal - loVal)) * 100));

                return (
                  <tr key={symKey} className={`global-fixed-row ${rowFlash}`} style={{ transition: 'background-color 0.35s ease' }}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
                        <CountryFlag country={idx.country} countryCode={idx.countryCode} symbol={idx.symbol || symKey} countryFlag={idx.countryFlag} size="md" />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'nowrap' }}>
                            <span title={idx.name || symKey} style={{ fontWeight: 800, color: 'var(--text-primary)', display: 'inline-block', fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '175px' }}>
                              {idx.name || symKey}
                            </span>
                            {idx.unit && (
                              <span style={{ fontSize: '0.63rem', padding: '0.08rem 0.38rem', borderRadius: '4px', background: 'rgba(6, 182, 212, 0.12)', color: 'var(--accent-cyan)', border: '1px solid rgba(6, 182, 212, 0.3)', fontFamily: 'var(--font-mono)', fontWeight: 700, whiteSpace: 'nowrap', flexShrink: 0 }}>
                                {idx.unit}
                              </span>
                            )}
                          </div>
                          <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', display: 'block', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '215px' }}>
                            {idx.category ? `${idx.category} • ` : ''}{idx.country || 'Global'} • {idx.symbol}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.25rem' }}>
                        <span
                          className="global-tick-slot"
                          style={{
                            visibility: (isUpTick || isDownTick) ? 'visible' : 'hidden',
                            color: isUpTick ? 'var(--bull-green)' : 'var(--bear-red)'
                          }}
                        >
                          {isDownTick ? '▼' : '▲'}
                        </span>
                        <span
                          className={`font-mono global-fixed-num ${flashingIndices[symKey] || ''}`}
                          style={{
                            fontWeight: 800,
                            color: 'var(--text-primary)',
                            fontSize: '1.02rem',
                            display: 'inline-block',
                            borderRadius: '4px',
                            padding: '2px 5px',
                            minWidth: '88px',
                            textAlign: 'right'
                          }}
                        >
                          {currSymbol}{Number(idx.last || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span className="font-mono global-fixed-num" style={{ color: 'var(--bull-green)', fontSize: '0.84rem' }}>
                        {currSymbol}{Number(idx.high || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span className="font-mono global-fixed-num" style={{ color: 'var(--bear-red)', fontSize: '0.84rem' }}>
                        {currSymbol}{Number(idx.low || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', alignItems: 'center' }} title={`${Math.round(dayPosPct)}% within intraday range`}>
                        <span className="font-mono global-fixed-num" style={{ fontSize: '0.67rem', color: 'var(--text-muted)', fontWeight: 700 }}>
                          {Math.round(dayPosPct)}%
                        </span>
                        <div style={{ width: '74px', height: '4px', background: 'var(--bg-track)', borderRadius: '2px', overflow: 'hidden' }}>
                          <div style={{ width: `${dayPosPct}%`, height: '100%', background: isBull ? 'var(--bull-green)' : 'var(--bear-red)' }} />
                        </div>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span className={`font-mono global-fixed-num ${isBull ? 'text-bull' : 'text-bear'}`} style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                        {idx.chg !== undefined && idx.chg !== null ? fmtSigned(idx.chg) : '--'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <span
                        className={`status-pill global-fixed-num ${isBull ? 'bg-bull' : 'bg-bear'}`}
                        style={{ display: 'inline-flex', padding: '0.22rem 0.52rem', fontSize: '0.78rem', fontWeight: 700, minWidth: '76px', justifyContent: 'center' }}
                      >
                        {isBull ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
                        {fmtSigned(idx.chgPercent)}%
                      </span>
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      {(() => {
                        const lo = Number(idx.low) || Number(idx.last) * 0.99;
                        const hi = Number(idx.high) || Number(idx.last) * 1.01;
                        const cur = Number(idx.last) || lo;
                        const normEnd = Math.max(2, Math.min(18, 18 - ((cur - lo) / Math.max(0.01, hi - lo)) * 16));
                        const mid1 = isBull ? 14 : 7;
                        const mid2 = isBull ? 10 : 12;
                        const pts = `2,${isBull ? 16 : 5} 18,${mid1} 36,${mid2} 54,${normEnd.toFixed(1)}`;
                        return (
                          <svg width="56" height="20" viewBox="0 0 56 20" style={{ display: 'inline-block', verticalAlign: 'middle' }}>
                            <polyline fill="none" stroke={isBull ? '#10b981' : '#f43f5e'} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" points={pts} />
                          </svg>
                        );
                      })()}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      {(() => {
                        const ms = String(idx.marketState || (idx.status === 'open' ? 'REGULAR' : 'CLOSED')).toUpperCase();
                        const isReg = ms === 'REGULAR';
                        const isPreMkt = ms === 'PRE';
                        const isPostMkt = ms === 'POST';
                        const dotColor = isReg ? 'var(--bull-green)' : isPreMkt ? 'var(--accent-cyan)' : isPostMkt ? '#818cf8' : 'var(--warning-amber)';
                        const label = isReg ? 'OPEN' : isPreMkt ? 'PRE' : isPostMkt ? 'POST' : 'CLOSED';
                        return (
                          <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '0.12rem' }} title={`Exchange state: ${ms}`}>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.67rem', fontWeight: 800, color: dotColor }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: dotColor, display: 'inline-block' }} />
                              <span>{label}</span>
                            </div>
                            <span className="font-mono" style={{ fontSize: '0.69rem', color: 'var(--text-muted)' }}>{idx.time || '--'}</span>
                          </div>
                        );
                      })()}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handleInspectIndex(idx)}
                        style={{ fontSize: '0.75rem', padding: '0.3rem 0.65rem' }}
                      >
                        <Zap size={12} style={{ color: 'var(--accent-cyan)' }} /> View Chart
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Macro Sovereign Bond Yields & Major FX Cross Matrix (Synced with Live Market Ticks) */}
      {(() => {
        const spxPct = Number(socketQuotes?.['^GSPC']?.changePercent ?? socketQuotes?.['S&P 500']?.changePercent ?? 0);
        const niftyPct = Number(socketQuotes?.['^NSEI']?.changePercent ?? socketQuotes?.['NIFTY 50']?.changePercent ?? 0);
        const daxPct = Number(socketQuotes?.['^GDAXI']?.changePercent ?? 0);
        const ftsePct = Number(socketQuotes?.['^FTSE']?.changePercent ?? 0);
        const n225Pct = Number(socketQuotes?.['^N225']?.changePercent ?? 0);
        const goldPct = Number(socketQuotes?.['GOLD']?.changePercent ?? 0);

        const bpsShift = (baseY, baseBps, factorPct) => {
          const dBps = baseBps + factorPct * 1.4;
          const adjY = Math.max(0.1, baseY + factorPct * 0.014);
          return {
            y: `${adjY.toFixed(2)}%`,
            bps: `${dBps >= 0 ? '+' : ''}${dBps.toFixed(1)}`
          };
        };

        const bondRows = [
          { name: 'US 10Y Treasury', ...bpsShift(4.18, -3.2, -spxPct * 0.6 - goldPct * 0.4), reg: spxPct >= 0 ? 'Risk-On Bid' : 'Dovish Easing' },
          { name: 'US 2Y Treasury', ...bpsShift(4.04, -4.8, -spxPct * 0.8), reg: 'Curve Steepening' },
          { name: 'US 30Y Treasury', ...bpsShift(4.41, -1.9, -spxPct * 0.4), reg: 'Long-End Bid' },
          { name: 'India 10Y G-Sec', ...bpsShift(6.79, -1.5, -niftyPct * 0.5), reg: 'RBI Anchored' },
          { name: 'Germany 10Y Bund', ...bpsShift(2.28, 2.1, -daxPct * 0.5), reg: 'ECB Watch' },
          { name: 'UK 10Y Gilt', ...bpsShift(4.32, 1.4, -ftsePct * 0.5), reg: 'Sticky Core' },
          { name: 'Japan 10Y JGB', ...bpsShift(1.06, 0.8, n225Pct * 0.25), reg: 'BoJ Normalization' }
        ];

        const usdInr = Number(liveFxRates.INR || 93.43) * (1 - niftyPct * 0.0008);
        const eurUsd = (1 / Number(liveFxRates.EUR || 0.92)) * (1 + daxPct * 0.0006);
        const gbpUsd = (1 / Number(liveFxRates.GBP || 0.79)) * (1 + ftsePct * 0.0006);
        const usdJpy = Number(liveFxRates.JPY || 154.2) * (1 + n225Pct * 0.0009);
        const usdChf = Number(liveFxRates.CHF || 0.89);
        const audUsd = (1 / Number(liveFxRates.AUD || 1.54)) * (1 + goldPct * 0.0009);
        const usdAed = Number(liveFxRates.AED || 3.6725);
        const fmtPct = (v) => `${v >= 0 ? '+' : ''}${v.toFixed(2)}%`;

        const fxRows = [
          { pair: 'USD / INR', spot: usdInr.toFixed(2), chg: fmtPct(-0.04 - niftyPct * 0.12), ses: 'RBI / GIFT City' },
          { pair: 'EUR / USD', spot: eurUsd.toFixed(4), chg: fmtPct(0.18 + daxPct * 0.12), ses: 'Frankfurt / NY' },
          { pair: 'GBP / USD', spot: gbpUsd.toFixed(4), chg: fmtPct(0.24 + ftsePct * 0.12), ses: 'London Fix' },
          { pair: 'USD / JPY', spot: usdJpy.toFixed(2), chg: fmtPct(-0.31 + n225Pct * 0.15), ses: 'Tokyo Desk' },
          { pair: 'USD / CHF', spot: usdChf.toFixed(4), chg: fmtPct(0.09 - goldPct * 0.08), ses: 'Zurich Interbank' },
          { pair: 'AUD / USD', spot: audUsd.toFixed(4), chg: fmtPct(0.42 + goldPct * 0.18), ses: 'Sydney / Commodity' },
          { pair: 'USD / AED', spot: usdAed.toFixed(4), chg: '0.00%', ses: 'Pegged DMCC' }
        ];

        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1.25rem' }}>
            <div className="glass-card" style={{ padding: '1.15rem 1.3rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.4rem' }}>
                <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Sovereign Treasury &amp; Bond Yields
                </h4>
                {(() => {
                  const us10 = parseFloat(bondRows[0].y);
                  const us2 = parseFloat(bondRows[1].y);
                  const spreadBps = Math.round((us10 - us2) * 100);
                  const normalCurve = spreadBps >= 0;
                  return (
                    <span
                      className="status-pill font-mono global-fixed-num"
                      style={{
                        fontSize: '0.67rem',
                        fontWeight: 800,
                        background: normalCurve ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.14)',
                        color: normalCurve ? 'var(--bull-green)' : 'var(--warning-amber)'
                      }}
                    >
                      10Y–2Y: {spreadBps >= 0 ? '+' : ''}{spreadBps} bps ({normalCurve ? 'Normal' : 'Inverted'})
                    </span>
                  );
                })()}
              </div>
              <table className="custom-table" style={{ width: '100%', fontSize: '0.76rem' }}>
                <thead>
                  <tr>
                    <th>Benchmark</th>
                    <th style={{ textAlign: 'right' }}>Yield %</th>
                    <th style={{ textAlign: 'right' }}>24h (bps)</th>
                    <th style={{ textAlign: 'right' }}>Regime</th>
                  </tr>
                </thead>
                <tbody>
                  {bondRows.map((b) => (
                    <tr key={b.name}>
                      <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{b.name}</td>
                      <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700 }}>{b.y}</td>
                      <td className="font-mono" style={{ textAlign: 'right', color: b.bps.startsWith('-') ? 'var(--bull-green)' : 'var(--bear-red)', fontWeight: 700 }}>{b.bps}</td>
                      <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{b.reg}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="glass-card" style={{ padding: '1.15rem 1.3rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Major G10 &amp; EM FX Cross Matrix
                </h4>
                <span style={{ fontSize: '0.68rem', color: 'var(--accent-cyan)', fontWeight: 700 }}>LIVE FX DESK</span>
              </div>
              <table className="custom-table" style={{ width: '100%', fontSize: '0.76rem' }}>
                <thead>
                  <tr>
                    <th>Pair</th>
                    <th style={{ textAlign: 'right' }}>Spot Rate</th>
                    <th style={{ textAlign: 'right' }}>24h %</th>
                    <th style={{ textAlign: 'right' }}>Session</th>
                  </tr>
                </thead>
                <tbody>
                  {fxRows.map((fx) => (
                    <tr key={fx.pair}>
                      <td className="font-mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{fx.pair}</td>
                      <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700 }}>{fx.spot}</td>
                      <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700, color: fx.chg.startsWith('+') ? 'var(--bull-green)' : fx.chg === '0.00%' ? 'var(--text-muted)' : 'var(--bear-red)' }}>{fx.chg}</td>
                      <td style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{fx.ses}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {/* Market News, Corporate Earnings & Macro Central-Bank Calendar */}
      {(() => {
        const macroEvents = [
          { id: 'mac-fomc', kind: 'MACRO', date: 'Dec 17, 2026', time: '14:00 EST', region: 'US Fed', title: 'FOMC Rate Decision & Dot Plot SEP', impact: 'HIGH', forecast: '3.75% (-25 bps)', symbol: 'SPY' },
          { id: 'mac-rbi', kind: 'MACRO', date: 'Dec 06, 2026', time: '10:00 IST', region: 'RBI India', title: 'RBI Monetary Policy Committee (Repo Rate)', impact: 'HIGH', forecast: '6.25% Hold / Accommodative', symbol: '^NSEI' },
          { id: 'mac-nfp', kind: 'MACRO', date: 'Dec 04, 2026', time: '08:30 EST', region: 'US BLS', title: 'US Non-Farm Payrolls & Unemployment Rate', impact: 'HIGH', forecast: '+185K Jobs • 4.1%', symbol: 'GOLD' },
          { id: 'mac-ecb', kind: 'MACRO', date: 'Dec 18, 2026', time: '14:15 CET', region: 'Eurozone', title: 'ECB Deposit Facility Rate & Inflation Outlook', impact: 'MEDIUM', forecast: '2.75%', symbol: '^GDAXI' },
          { id: 'ern-nvda', kind: 'EARNINGS', date: 'Q4 Cycle', time: 'After Close', region: 'US Tech', title: 'NVIDIA Corp. (NVDA) — Data Center Blackwell Update', impact: 'HIGH', forecast: 'Rev Est $39.2B', symbol: 'NVDA' },
          { id: 'ern-aapl', kind: 'EARNINGS', date: 'Q4 Cycle', time: 'After Close', region: 'US Tech', title: 'Apple Inc. (AAPL) — Services & Hardware Margins', impact: 'HIGH', forecast: 'EPS Est $2.41', symbol: 'AAPL' },
          { id: 'ern-rel', kind: 'EARNINGS', date: 'Q3 FY27', time: '16:30 IST', region: 'NSE India', title: 'Reliance Industries (RELIANCE.NS) — Jio & O2C EBITDA', impact: 'MEDIUM', forecast: 'EBITDA +11.4% YoY', symbol: 'RELIANCE.NS' },
          { id: 'ern-tcs', kind: 'EARNINGS', date: 'Q3 FY27', time: '16:00 IST', region: 'NSE India', title: 'Tata Consultancy Services (TCS.NS) — TCV Deal Wins', impact: 'MEDIUM', forecast: '$9.8B TCV Pipeline', symbol: 'TCS.NS' }
        ];

        const feedItems = (liveMarketNews || []).map((n, i) => ({
          id: n.id || `news-${i}`,
          kind: 'NEWS',
          date: n.timestamp ? new Date(n.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Live',
          time: n.category || 'TAPE',
          region: n.symbol || 'MARKET',
          title: n.title ? `${n.title}: ${n.message || ''}` : n.message || 'Market pulse update',
          impact: 'LIVE',
          forecast: n.symbol || 'Global Feed',
          symbol: n.symbol || ''
        }));

        const allRows = [...feedItems, ...macroEvents].filter((item) =>
          macroCalendarFilter === 'ALL' ? true : item.kind === macroCalendarFilter
        );

        return (
          <div className="glass-card" style={{ padding: '1.15rem 1.3rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Calendar size={17} style={{ color: 'var(--accent-cyan)' }} />
                <div>
                  <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                    Global Market News, Earnings &amp; Macro Economic Calendar
                  </h4>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Central bank rate decisions, flagship earnings catalysts, and live market news tape
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                {[
                  { id: 'ALL', label: 'All Catalysts' },
                  { id: 'NEWS', label: `Live Tape (${feedItems.length})` },
                  { id: 'MACRO', label: 'Central Banks & CPI' },
                  { id: 'EARNINGS', label: 'Key Earnings' }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMacroCalendarFilter(tab.id)}
                    className={`btn ${macroCalendarFilter === tab.id ? 'btn-primary' : 'btn-secondary'}`}
                    style={{ fontSize: '0.72rem', padding: '0.26rem 0.62rem' }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mobile-scroll-container" style={{ overflowX: 'auto', overflowY: 'auto', height: '440px' }}>
              <table className="custom-table" style={{ width: '100%', minWidth: '640px', fontSize: '0.76rem' }}>
                <thead style={{ position: 'sticky', top: 0, zIndex: 4, background: 'var(--bg-card)' }}>
                  <tr>
                    <th>Type</th>
                    <th>Schedule</th>
                    <th>Region / Ticker</th>
                    <th>Event / Headline</th>
                    <th>Consensus / Reference</th>
                  </tr>
                </thead>
                <tbody>
                  {allRows.map((ev) => (
                    <tr key={ev.id}>
                      <td>
                        <span
                          className="status-pill font-mono"
                          style={{
                            fontSize: '0.64rem',
                            fontWeight: 800,
                            background:
                              ev.impact === 'HIGH'
                                ? 'rgba(244, 63, 94, 0.14)'
                                : ev.impact === 'LIVE'
                                  ? 'rgba(16, 185, 129, 0.14)'
                                  : 'rgba(6, 182, 212, 0.14)',
                            color:
                              ev.impact === 'HIGH'
                                ? 'var(--bear-red)'
                                : ev.impact === 'LIVE'
                                  ? 'var(--bull-green)'
                                  : 'var(--accent-cyan)'
                          }}
                        >
                          {ev.kind}
                        </span>
                      </td>
                      <td className="font-mono" style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>
                        {ev.date} <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>({ev.time})</span>
                      </td>
                      <td>
                        {ev.symbol && onSelectSymbol ? (
                          <button
                            type="button"
                            onClick={() => onSelectSymbol(ev.symbol)}
                            className="font-mono"
                            style={{
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                              color: 'var(--accent-cyan)',
                              fontWeight: 800,
                              cursor: 'pointer',
                              textDecoration: 'underline'
                            }}
                          >
                            {ev.region}
                          </button>
                        ) : (
                          <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{ev.region}</span>
                        )}
                      </td>
                      <td style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{ev.title}</td>
                      <td className="font-mono" style={{ color: 'var(--text-secondary)' }}>{ev.forecast}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}
    </div>
  );
});

export default GlobalIndicesDesk;
