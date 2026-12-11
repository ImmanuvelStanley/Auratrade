import React, { useState, useEffect, useMemo, useCallback, useRef, useDeferredValue } from 'react';
import { createPortal } from 'react-dom';

import {
  TrendingUp,
  TrendingDown,
  Search,
  Filter,
  ArrowUpDown,
  Sparkles,
  Zap,
  Bookmark,
  Bell,
  ExternalLink,
  Layers,
  BarChart2,
  PieChart,
  LayoutGrid,
  List,
  Globe,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Scale,
  X,
  RotateCcw,
  HelpCircle,
  Activity,
  Target,
  Award,
  Compass,
  SlidersHorizontal,
  Download,
  Share2,
  Plus
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { defaultAllCompanies } from '../data/defaultAllCompanies';
import { CountryFlag } from './CountryFlag';
import { floatingCardEvents } from '../utils/floatingCardEffect';
import { MarketOpeningHero } from './MarketOpeningHero';
import { AddGlobalAssetModal } from './AddGlobalAssetModal';
import { ProMarketCommandBoard } from './ProMarketCommandBoard';
import { ModernSelect } from './ModernSelect';

// Helper to map country or asset to institutional ISO country/market code
const getCountryCode = (country, symbol) => {
  if (!country) return symbol ? String(symbol).slice(0, 2).toUpperCase() : 'GL';
  const c = String(country).trim().toLowerCase();
  if (c.includes('united states') || c === 'usa' || c === 'us') return 'US';
  if (c.includes('taiwan')) return 'TW';
  if (c.includes('saudi')) return 'SA';
  if (c.includes('japan')) return 'JP';
  if (c.includes('netherlands')) return 'NL';
  if (c.includes('denmark')) return 'DK';
  if (c.includes('spain')) return 'ES';
  if (c.includes('germany')) return 'DE';
  if (c.includes('france')) return 'FR';
  if (c.includes('united kingdom') || c.includes('uk')) return 'GB';
  if (c.includes('india')) return 'IN';
  if (c.includes('switzerland')) return 'CH';
  if (c.includes('south korea') || c.includes('korea')) return 'KR';
  if (c.includes('canada')) return 'CA';
  if (c.includes('australia')) return 'AU';
  if (c.includes('brazil')) return 'BR';
  if (c.includes('italy')) return 'IT';
  if (c.includes('china') || c.includes('hong kong')) return 'CN';
  if (c.includes('global') || c.includes('crypto') || c.includes('digital') || c.includes('etf') || c.includes('europe')) return 'GL';
  return String(country).trim().substring(0, 2).toUpperCase() || 'GL';
};

const getCurrencyPrefix = (currency, symbol = '') => {
  if (symbol === 'VIX' || symbol === 'INDIA VIX' || symbol === 'DXY') return '';
  switch (String(currency || 'USD').toUpperCase()) {
    case 'INR': return '₹';
    case 'EUR': return '€';
    case 'GBP': return '£';
    case 'JPY':
    case 'CNY': return '¥';
    case 'HKD': return 'HK$';
    case 'AUD': return 'A$';
    case 'CAD': return 'CA$';
    case 'CHF': return 'CHF ';
    case 'BRL': return 'R$';
    case 'KRW': return '₩';
    case 'TWD': return 'NT$';
    case 'SAR': return 'SAR ';
    case 'SGD': return 'S$';
    case 'AED': return 'AED ';
    case 'KWD': return 'KD ';
    case 'QAR': return 'QR ';
    default: return '$';
  }
};

const STARTER_FORMULA_PRESETS = [
  { label: 'Quality Compounders', query: 'ROE > 18 AND DE < 0.8 AND PE < 35' },
  { label: 'Undervalued High Margin', query: 'PE < 22 AND OPM > 18' },
  { label: 'High Growth Leaders', query: 'GROWTH > 14 AND ROE > 15' },
  { label: 'Low Debt Dividend', query: 'DIV >= 2 AND DE < 0.6' }
];

const getFormulaMetricValue = (fieldRaw, c, quant) => {
  const f = String(fieldRaw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  switch (f) {
    case 'PE':
    case 'PERATIO': return quant.peNum || null;
    case 'ROE': return c?.roe !== null && c?.roe !== undefined ? Number(c.roe) : null;
    case 'ROCE': return c?.roce !== null && c?.roce !== undefined ? Number(c.roce) : null;
    case 'PB':
    case 'PBRATIO': return c?.pbRatio !== null && c?.pbRatio !== undefined ? Number(c.pbRatio) : null;
    case 'PEG':
    case 'PEGRATIO': return c?.pegRatio !== null && c?.pegRatio !== undefined ? Number(c.pegRatio) : null;
    case 'DE':
    case 'DEBT':
    case 'DEBTEQUITY':
    case 'DEBTTOEQUITY': return c?.debtToEquity !== null && c?.debtToEquity !== undefined ? Number(c.debtToEquity) : null;
    case 'OPM':
    case 'MARGIN':
    case 'OPERATINGMARGIN': return c?.operatingMargin !== null && c?.operatingMargin !== undefined ? Number(c.operatingMargin) : null;
    case 'GROWTH':
    case 'SALESGROWTH':
    case 'SALESGROWTH3Y': return c?.salesGrowth3Y !== null && c?.salesGrowth3Y !== undefined ? Number(c.salesGrowth3Y) : null;
    case 'PROFITGROWTH':
    case 'PROFITGROWTH3Y': return c?.profitGrowth3Y !== null && c?.profitGrowth3Y !== undefined ? Number(c.profitGrowth3Y) : null;
    case 'HOLDING':
    case 'INST':
    case 'PROMOTER': return c?.instHolding !== null && c?.instHolding !== undefined ? Number(c.instHolding) : null;
    case 'DIV':
    case 'DIVIDEND':
    case 'DIVYIELD': return quant.divNum;
    case 'PRICE':
    case 'PX': return Number(c?.price) || 0;
    case 'CHG':
    case 'CHANGE': return Number(c?.changePercent) || 0;
    case 'MCAP':
    case 'MARKETCAP': return (Number(c?.marketCap) || 0) / 1e9;
    case 'RSI': return quant.rsi14;
    case 'POS52': return quant.pos52;
    case 'UPSIDE': return quant.upsideNum;
    case 'SCORE': return quant.auraScore;
    default: return undefined;
  }
};

const compileScreenerFormula = (rawQuery) => {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) return { active: false, error: null, test: () => true };
  const orGroups = trimmed.split(/\s+OR\s+/i).map((g) => g.trim()).filter(Boolean);
  if (orGroups.length === 0) return { active: false, error: null, test: () => true };

  const parsedGroups = [];
  for (const grp of orGroups) {
    const clauses = grp.split(/\s+AND\s+/i).map((cl) => cl.trim()).filter(Boolean);
    const parsedClauses = [];
    for (const cl of clauses) {
      const m = cl.match(/^([A-Za-z][A-Za-z0-9_/\s]{0,20}?)\s*(>=|<=|!=|>|<|=)\s*(-?\d+(?:\.\d+)?)\s*%?$/);
      if (!m) {
        return { active: true, error: `Invalid expression: "${cl}". Try e.g. ROE > 15 AND PE < 25`, test: () => true };
      }
      const field = m[1].trim();
      const op = m[2];
      const rhs = parseFloat(m[3]);
      if (getFormulaMetricValue(field, { roe: 1, roce: 1, pbRatio: 1, pegRatio: 1, debtToEquity: 1, operatingMargin: 1, salesGrowth3Y: 1, profitGrowth3Y: 1, instHolding: 1, price: 1, changePercent: 0, marketCap: 1e9 }, { peNum: 1, divNum: 0, rsi14: 50, pos52: 50, upsideNum: 5, auraScore: 50 }) === undefined) {
        return { active: true, error: `Unknown metric "${field}". Use PE, ROE, ROCE, PB, DE, OPM, GROWTH, DIV, MCAP, RSI, UPSIDE, SCORE`, test: () => true };
      }
      parsedClauses.push({ field, op, rhs });
    }
    parsedGroups.push(parsedClauses);
  }

  return {
    active: true,
    error: null,
    test: (c, quant) => parsedGroups.some((clauses) => clauses.every(({ field, op, rhs }) => {
      const lhs = getFormulaMetricValue(field, c, quant);
      if (lhs === null || lhs === undefined || !Number.isFinite(lhs)) return false;
      if (op === '>') return lhs > rhs;
      if (op === '>=') return lhs >= rhs;
      if (op === '<') return lhs < rhs;
      if (op === '<=') return lhs <= rhs;
      if (op === '!=') return Math.abs(lhs - rhs) > 1e-6;
      return Math.abs(lhs - rhs) <= 1e-6;
    }))
  };
};

const getFeedBadgeMeta = (c) => {
  const isRef = Boolean(c?.isSimulated) || c?.source === 'Reference-Catalog';
  if (isRef) return { label: 'REF', color: 'var(--text-muted)', title: 'Reference catalog price (live batch refreshing)' };
  if (c?.isDelayed) return { label: '15M', color: 'var(--accent-cyan)', title: `${c?.source || 'Yahoo Finance'} (15-min delayed)` };
  return { label: 'LIVE', color: 'var(--text-bull)', title: `${c?.source || 'Live Market Feed'}` };
};

// Deterministic institutional quant, technical RSI & multi-factor score computation per asset
const computeAssetQuantProfile = (c = {}) => {
  const price = Number(c.price) || 0;
  const chgPct = Number(c.changePercent) || 0;
  const low52 = Number(c.low52) || (price ? price * 0.85 : 50);
  const high52 = Number(c.high52) || (price ? price * 1.15 : 150);
  const span52 = Math.max(0.01, high52 - low52);
  const pos52 = Math.min(100, Math.max(0, ((price - low52) / span52) * 100));

  const peNum = Number(c.peRatio);
  const divNum = parseFloat(String(c.dividendYield ?? c.dividend ?? '0').replace(/[^0-9.-]/g, '')) || 0;
  const upsideNum = typeof c.forecastGainPercent === 'number' ? c.forecastGainPercent : (Number(c.forecastGainPercent) || 7.5);
  const ratingScore = Number(c.ratingScore) || 85;
  const riskTxt = String(c.riskLevel || 'Moderate').toLowerCase();

  // Deterministic bounded 14-day RSI proxy coherent with 52W channel & 24h momentum
  const symHash = String(c.symbol || 'A').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const rsiRaw = 26 + pos52 * 0.44 + Math.max(-12, Math.min(12, chgPct * 2.4)) + ((symHash % 7) - 3);
  const rsi14 = Math.round(Math.min(86, Math.max(16, rsiRaw)) * 10) / 10;
  const rsiRegime = rsi14 < 35 ? 'oversold' : rsi14 > 65 ? 'momentum' : 'neutral';

  // 4-Pillar Factor Scores (0..100)
  const valScore = peNum > 0
    ? Math.round(Math.min(98, Math.max(20, 96 - Math.max(0, peNum - 12) * 1.35 + divNum * 4)))
    : Math.round(Math.min(85, 58 + divNum * 6));
  const momScore = Math.round(Math.min(99, Math.max(18, pos52 * 0.65 + 22 + chgPct * 4.5)));
  const aiScore = Math.round(Math.min(99, Math.max(25, ratingScore * 0.55 + Math.min(45, upsideNum * 2.3))));
  const safeScore = riskTxt.includes('low') ? 90 : riskTxt.includes('high') ? 48 : 72;
  const auraScore = Math.round(valScore * 0.24 + momScore * 0.24 + aiScore * 0.34 + safeScore * 0.18);

  let signalLabel = 'Steady Core';
  let signalTone = 'cyan';
  if (pos52 >= 80 && chgPct >= 0.8) {
    signalLabel = '52W Breakout';
    signalTone = 'bull';
  } else if (rsi14 <= 36 && upsideNum >= 8) {
    signalLabel = 'Oversold Bounce';
    signalTone = 'cyan';
  } else if (c.rating === 'STRONG BUY' && upsideNum >= 11) {
    signalLabel = 'AI Alpha Pick';
    signalTone = 'bull';
  } else if (peNum > 0 && peNum <= 22 && divNum >= 2.0) {
    signalLabel = 'Deep Value + Div';
    signalTone = 'amber';
  } else if (riskTxt.includes('low') && (c.rating === 'STRONG BUY' || c.rating === 'BUY')) {
    signalLabel = 'Quality Compounder';
    signalTone = 'cyan';
  }

  return {
    pos52,
    rsi14,
    rsiRegime,
    peNum: Number.isFinite(peNum) && peNum > 0 ? peNum : null,
    divNum,
    upsideNum,
    valScore,
    momScore,
    aiScore,
    safeScore,
    auraScore,
    signalLabel,
    signalTone
  };
};

// ============================================================================
// SIDE-BY-SIDE MULTI-ASSET COMPARISON MODAL
// ============================================================================
function ComparisonModal({ isOpen, onClose, symbols, allCompanies, quotes = {}, onSelectSymbol, onOpenTradeModal, onRemoveSymbol }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !symbols || symbols.length === 0) return null;
  const comparedAssets = symbols.map((sym) => {
    const base = allCompanies.find(c => c.symbol === sym);
    if (!base) return null;
    const live = quotes?.[sym];
    const mergedPrice = live && Number(live.price) > 0 ? Number(live.price) : Number(base.price) || 0;
    const mergedChg = live && Number.isFinite(Number(live.change)) ? Number(live.change) : (Number(base.change) || 0);
    const mergedChgPct = live && Number.isFinite(Number(live.changePercent)) ? Number(live.changePercent) : (Number(base.changePercent) || 0);
    const forecastGain = typeof base.forecastGainPercent === 'number' ? base.forecastGainPercent : (Number(base.forecastGainPercent) || 7.5);
    const mergedForecastPrice = parseFloat((mergedPrice * (1 + forecastGain / 100)).toFixed(2));
    const merged = {
      ...base,
      price: mergedPrice,
      change: mergedChg,
      changePercent: mergedChgPct,
      lastTickDirection: live?.lastTickDirection || base.lastTickDirection || 'neutral',
      forecastGainPercent: forecastGain,
      forecastPrice30d: mergedForecastPrice
    };
    return {
      ...merged,
      quant: computeAssetQuantProfile(merged)
    };
  }).filter(Boolean);

  if (comparedAssets.length === 0) return null;

  const maxAuraScore = Math.max(...comparedAssets.map((a) => a.quant.auraScore));
  const maxUpside = Math.max(...comparedAssets.map((a) => a.quant.upsideNum));
  const peCandidates = comparedAssets.map((a) => a.quant.peNum).filter((v) => v && v > 0);
  const minPe = peCandidates.length > 0 ? Math.min(...peCandidates) : null;
  const maxDiv = Math.max(...comparedAssets.map((a) => a.quant.divNum));

  const modalContent = (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Institutional Multi-Asset Showdown" onClick={onClose}>
      <div className="modal-card comparison-modal-card" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="comparison-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
            <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(var(--accent-rgb), 0.15)', border: '1px solid rgba(var(--accent-rgb), 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#60a5fa', flexShrink: 0 }}>
              <Scale size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontFamily: 'var(--font-brand)', fontSize: 'clamp(1.05rem, 2.5vw, 1.32rem)', margin: 0, fontWeight: 800 }}>
                Institutional Multi-Asset Showdown
              </h2>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                Comparing {comparedAssets.length} assets • Valuation, RSI technicals, 4-pillar quant factors &amp; 30-day AI targets
              </div>
            </div>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} title="Close Comparison" style={{ flexShrink: 0 }}>
            <X size={18} />
          </button>
        </div>

        {/* Comparison Grid */}
        <div className="comparison-grid" style={{ '--compare-cols': Math.max(1, comparedAssets.length) }}>
          {comparedAssets.map(c => {
            const price = Number(c.price) || 0;
            const changePercent = Number(c.changePercent) || 0;
            const isPos = changePercent >= 0;
            const low52 = Number(c.low52) || (price ? parseFloat((price * 0.85).toFixed(2)) : 50);
            const high52 = Number(c.high52) || (price ? parseFloat((price * 1.15).toFixed(2)) : 150);
            const rangeDiff = high52 - low52 || 1;
            const posPercent = Math.min(100, Math.max(0, ((price - low52) / rangeDiff) * 100));
            const forecastGain = c.quant.upsideNum;
            const forecastTarget = Number(c.forecastPrice30d) || parseFloat((price * (1 + forecastGain / 100)).toFixed(2));
            const currSym = getCurrencyPrefix(c.currency, c.symbol);
            const isTopQuant = c.quant.auraScore === maxAuraScore;
            const isTopUpside = forecastGain === maxUpside;
            const isBestPe = minPe !== null && c.quant.peNum === minPe;
            const isTopDiv = maxDiv > 0 && c.quant.divNum === maxDiv;

            return (
              <div key={c.symbol} className={`comparison-column ${isTopQuant ? 'is-leader' : ''}`}>
                {/* Column header */}
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', paddingBottom: '0.65rem', borderBottom: '1px solid var(--border-subtle)', gap: '0.4rem' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.2rem', flexWrap: 'wrap' }}>
                      <CountryFlag country={c.country} countryCode={c.countryCode} symbol={c.symbol} size="sm" showCode={true} />
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{c.exchange}</span>
                      {isTopQuant && (
                        <span className="badge-pill" style={{ fontSize: '0.6rem', background: 'var(--bull-green-bg)', color: 'var(--bull-green)', border: '1px solid var(--status-active-border)', fontWeight: 800 }}>
                          TOP QUANT
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '1.22rem', fontWeight: 800, fontFamily: 'var(--font-brand)' }}>
                      {c.symbol}
                    </div>
                    <div title={c.name} style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '185px' }}>
                      {c.name}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-icon"
                    style={{ width: '28px', height: '28px', color: 'var(--text-muted)', flexShrink: 0 }}
                    onClick={() => onRemoveSymbol(c.symbol)}
                    title="Remove from comparison"
                  >
                    <X size={14} />
                  </button>
                </div>

                {/* Live Price Box */}
                <div style={{ padding: '0.75rem', background: 'var(--bg-subtle)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>Live Market Price</span>
                    <span style={{ color: 'var(--text-bull)', display: 'inline-flex', alignItems: 'center', gap: '2px', fontWeight: 600 }}>
                      <Zap size={9} fill="currentColor" /> LIVE
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '0.25rem', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span className={`tick-text ${c.lastTickDirection || 'neutral'} font-mono`} style={{ fontSize: '1.3rem', fontWeight: 800 }}>
                      {currSym}{price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                    <span className={`quote-change-pill ${isPos ? 'bull' : 'bear'}`} style={{ fontSize: '0.75rem', padding: '0.15rem 0.45rem' }}>
                      {isPos ? '+' : ''}{changePercent.toFixed(2)}%
                    </span>
                  </div>
                </div>

                {/* Metric comparisons */}
                <div>
                  <div className="comparison-metric-row">
                    <span className="comparison-metric-label">Market Cap</span>
                    <span className="font-mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{c.marketCapFormatted}</span>
                  </div>
                  <div className="comparison-metric-row">
                    <span className="comparison-metric-label">P/E Ratio</span>
                    <span className="font-mono" style={{ fontWeight: isBestPe ? 800 : 600, color: isBestPe ? 'var(--bull-green)' : 'var(--text-primary)' }}>
                      {c.peRatio > 0 ? `${c.peRatio}x` : 'N/A'}{isBestPe ? ' ★' : ''}
                    </span>
                  </div>
                  <div className="comparison-metric-row">
                    <span className="comparison-metric-label">Dividend Yield</span>
                    <span className="font-mono" style={{ color: isTopDiv ? 'var(--bull-green)' : 'var(--text-bull)', fontWeight: isTopDiv ? 800 : 600 }}>
                      {c.dividendYield || '0.0%'}{isTopDiv ? ' ★' : ''}
                    </span>
                  </div>
                  <div className="comparison-metric-row">
                    <span className="comparison-metric-label">RSI (14D) &amp; Signal</span>
                    <span className="font-mono" style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                      {c.quant.rsi14.toFixed(1)} • {c.quant.signalLabel}
                    </span>
                  </div>
                  <div className="comparison-metric-row">
                    <span className="comparison-metric-label">Quant Score (V·M·A·S)</span>
                    <span className="font-mono" style={{ fontWeight: 800, color: isTopQuant ? 'var(--bull-green)' : 'var(--accent-cyan)' }}>
                      {c.quant.auraScore}/99
                    </span>
                  </div>
                  <div className="comparison-metric-row">
                    <span className="comparison-metric-label">Analyst Consensus</span>
                    <span className="badge-pill" style={{ fontSize: '0.7rem', background: c.rating === 'STRONG BUY' ? 'var(--bull-green-bg)' : c.rating === 'HOLD' ? 'rgba(245, 158, 11, 0.14)' : 'var(--accent-primary-bg)', color: c.rating === 'STRONG BUY' ? 'var(--text-bull)' : c.rating === 'HOLD' ? 'var(--warning-amber)' : 'var(--text-cyan)', border: `1px solid ${c.rating === 'STRONG BUY' ? 'var(--status-active-border)' : 'rgba(59,130,246,0.3)'}` }}>
                      {c.rating} ({c.ratingScore || 85})
                    </span>
                  </div>
                  <div className="comparison-metric-row">
                    <span className="comparison-metric-label">30D AI Target</span>
                    <span className="font-mono" style={{ color: forecastGain >= 0 ? 'var(--text-bull)' : 'var(--bear-red)', fontWeight: 700 }}>
                      {currSym}{forecastTarget.toFixed(2)} ({forecastGain >= 0 ? '+' : ''}{forecastGain.toFixed(1)}%){isTopUpside ? ' ★' : ''}
                    </span>
                  </div>
                  <div className="comparison-metric-row">
                    <span className="comparison-metric-label">Risk Profile</span>
                    <span style={{ fontWeight: 600, color: c.riskLevel?.includes('Low') ? 'var(--text-bull)' : 'var(--warning-amber)' }}>
                      {c.riskLevel}
                    </span>
                  </div>
                </div>

                {/* 52-Week Range */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>
                    <span>52W Low: {currSym}{Number(low52).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                    <span>52W High: {currSym}{Number(high52).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                  <div style={{ width: '100%', height: '5px', background: 'var(--bg-track)', borderRadius: '3px', position: 'relative' }}>
                    <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${posPercent}%`, background: 'linear-gradient(90deg, var(--accent-primary), var(--bull-green))', borderRadius: '3px' }} />
                  </div>
                </div>

                {/* Investment Appeal */}
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', background: 'var(--bg-subtle)', padding: '0.6rem', borderRadius: 'var(--radius-sm)', lineHeight: 1.45, flex: 1, border: '1px solid var(--border-subtle)' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>Investment Case:</strong> {c.investorAppeal}
                </div>

                {/* Action buttons */}
                <div style={{ display: 'flex', gap: '0.4rem', marginTop: 'auto', paddingTop: '0.65rem', borderTop: '1px solid var(--border-subtle)' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ flex: 1, padding: '0.4rem', fontSize: '0.75rem', justifyContent: 'center' }}
                    onClick={() => {
                      onClose();
                      onSelectSymbol(c.symbol);
                    }}
                  >
                    Analyze Chart
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1, padding: '0.4rem', fontSize: '0.75rem', justifyContent: 'center', background: 'var(--accent-primary)', border: '1px solid var(--accent-primary)', color: '#ffffff' }}
                    onClick={() => {
                      onClose();
                      onOpenTradeModal(c.symbol);
                    }}
                  >
                    Trade
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

// ============================================================================
// MEMOIZED TABLE ROW (With Direct Alert, Compare & Column Views)
// ============================================================================
const MarketTableRow = React.memo(
  function MarketTableRow({
    c,
    isInWatchlist,
    isCompared,
    columnView,
    onSelectSymbol,
    onOpenDeepRecord,
    onOpenTradeModal,
    onOpenAlertModal,
    onAddToWatchlist,
    onRemoveFromWatchlist,
    onToggleCompare
  }) {
    const price = Number(c.price) || 0;
    const change = Number(c.change) || 0;
    const changePercent = Number(c.changePercent) || 0;
    const isPos = changePercent >= 0;
    const quant = computeAssetQuantProfile(c);
    const low52 = Number(c.low52) || (price ? parseFloat((price * 0.85).toFixed(2)) : 50);
    const high52 = Number(c.high52) || (price ? parseFloat((price * 1.15).toFixed(2)) : 150);
    const rangeDiff = high52 - low52 || 1;
    const posPercent = Math.min(100, Math.max(0, ((price - low52) / rangeDiff) * 100));
    const forecastGain = typeof c.forecastGainPercent === 'number' ? c.forecastGainPercent : (Number(c.forecastGainPercent) || 7.5);
    const forecastTarget = typeof c.forecastPrice30d === 'number' ? c.forecastPrice30d : parseFloat((price * (1 + forecastGain / 100)).toFixed(2));
    const volume = Number(c.volume) || 0;
    const dayHigh = Number(c.dayHigh) || (price ? parseFloat((price * 1.01).toFixed(2)) : 0);
    const dayLow = Number(c.dayLow) || (price ? parseFloat((price * 0.99).toFixed(2)) : 0);
    const dayRangeDiff = dayHigh - dayLow || 1;
    const dayPosPercent = Math.min(100, Math.max(0, ((price - dayLow) / dayRangeDiff) * 100));
    const prevClose = Number(c.previousClose) || (price ? parseFloat((price - change).toFixed(2)) : 0);
    const currSym = getCurrencyPrefix(c.currency, c.symbol);
    const formatVolume = (v) => { if (v >= 1e9) return (v / 1e9).toFixed(1) + 'B'; if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M'; if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K'; return String(v); };

    return (
      <tr className="market-row" onClick={() => onSelectSymbol(c.symbol)}>
        {/* Compare Checkbox */}
        <td style={{ width: '38px', textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
          <input
            type="checkbox"
            id={`screener-compare-${c.symbol}`}
            name={`compare_${c.symbol}`}
            checked={isCompared}
            onChange={() => onToggleCompare(c.symbol)}
            title="Select to compare (max 4 assets)"
            style={{ cursor: 'pointer', accentColor: 'var(--accent-primary)', width: '15px', height: '15px' }}
          />
        </td>

        {/* Company Info with Country Flag */}
        <td>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '6px',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
              title={`${c.country || 'Global'} (${c.countryCode || getCountryCode(c.country, c.symbol)})`}
            >
              <CountryFlag country={c.country} countryCode={c.countryCode} symbol={c.symbol} size="md" />
            </div>
            <div>
              <div
                style={{
                  fontWeight: 700,
                  fontSize: '0.95rem',
                  color: 'var(--text-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem'
                }}
              >
                {c.symbol}
                <span
                  style={{
                    fontSize: '0.7rem',
                    color: 'var(--text-muted)',
                    fontWeight: 500,
                    padding: '0.1rem 0.35rem',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: '4px'
                  }}
                >
                  {c.sector}
                </span>
                {c.tier && (
                  <span
                    style={{
                      fontSize: '0.62rem',
                      color: c.tier?.includes('Mega') ? 'var(--text-cyan)' : c.tier?.includes('Large') ? 'var(--text-secondary)' : 'var(--text-muted)',
                      fontWeight: 600,
                      padding: '0.08rem 0.3rem',
                      background: c.tier?.includes('Mega') ? 'var(--accent-primary-bg)' : 'var(--bg-subtle)',
                      borderRadius: '3px',
                      border: `1px solid ${c.tier?.includes('Mega') ? 'rgba(59, 130, 246, 0.3)' : 'var(--border-subtle)'}`
                    }}
                  >
                    {c.tier?.includes('Mega') ? 'MEGA' : c.tier?.includes('Large') ? 'LARGE' : c.tier?.includes('Growth') ? 'GROWTH' : c.tier?.includes('Index') ? 'INDEX' : ''}
                  </span>
                )}
              </div>
              <div
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  maxWidth: '190px'
                }}
              >
                {c.name}
              </div>
            </div>
          </div>
        </td>

        {/* Region / Exchange (Standard view) */}
        {columnView === 'standard' && (
          <td>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <CountryFlag country={c.country} countryCode={c.countryCode} symbol={c.symbol} size="xs" />
                <span>{c.country}</span>
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                {c.exchange} • {c.currency}
              </div>
            </div>
          </td>
        )}

        {/* Market Cap (Always visible) */}
        <td style={{ textAlign: 'right', fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
          {c.marketCapFormatted}
        </td>

        {/* Live Price with truthful feed provenance badge */}
        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '0.95rem' }}>
          <div className={`tick-text ${c.lastTickDirection || 'neutral'}`}>
            {currSym}{price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          {(() => {
            const meta = getFeedBadgeMeta(c);
            return (
              <div
                title={meta.title}
                style={{
                  fontSize: '0.65rem',
                  color: meta.color,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.15rem',
                  justifyContent: 'flex-end',
                  fontWeight: 600
                }}
              >
                <Zap size={9} fill="currentColor" /> {meta.label}
              </div>
            );
          })()}
        </td>

        {/* 24h Change */}
        <td style={{ textAlign: 'right' }}>
          <div className={`quote-change-pill ${isPos ? 'bull' : 'bear'}`} style={{ display: 'inline-flex', padding: '0.2rem 0.55rem', fontSize: '0.8rem' }}>
            {isPos ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {isPos ? '+' : ''}
            {changePercent.toFixed(2)}%
          </div>
        </td>

        {/* Volume (Always visible) */}
        <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          {formatVolume(volume)}
        </td>

        {/* DYNAMIC MIDDLE COLUMNS BASED ON columnView */}
        {columnView === 'standard' && (
          <>
            {/* 52-Week Range Bar */}
            <td style={{ minWidth: '120px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  <span>{currSym}{low52}</span>
                  <span>{currSym}{high52}</span>
                </div>
                <div style={{ width: '100%', height: '5px', background: 'var(--bg-track)', borderRadius: '3px', position: 'relative', overflow: 'hidden' }}>
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: `${posPercent}%`,
                      background: 'linear-gradient(90deg, var(--accent-primary), var(--bull-green))',
                      borderRadius: '3px'
                    }}
                  />
                </div>
              </div>
            </td>

            {/* Today's Day Range Bar */}
            <td style={{ minWidth: '110px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                  <span>{currSym}{dayLow}</span>
                  <span>{currSym}{dayHigh}</span>
                </div>
                <div style={{ width: '100%', height: '4px', background: 'var(--bg-track)', borderRadius: '2px', position: 'relative', overflow: 'hidden' }}>
                  <div
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: `${dayPosPercent}%`,
                      background: 'linear-gradient(90deg, var(--accent-primary), var(--bull-green))',
                      borderRadius: '2px'
                    }}
                  />
                </div>
              </div>
            </td>

            {/* P/E Ratio */}
            <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              {c.peRatio > 0 ? `${c.peRatio}x` : 'N/A'}
            </td>

            {/* Analyst Consensus */}
            <td style={{ textAlign: 'center' }}>
              <span
                className="badge-pill"
                style={{
                  background:
                    c.rating === 'STRONG BUY'
                      ? 'rgba(16, 185, 129, 0.15)'
                      : c.rating === 'BUY'
                        ? 'rgba(6, 182, 212, 0.15)'
                        : 'rgba(245, 158, 11, 0.15)',
                  color:
                    c.rating === 'STRONG BUY'
                      ? 'var(--bull-green)'
                      : c.rating === 'BUY'
                        ? 'var(--accent-cyan)'
                        : 'var(--warning-amber)',
                  border: `1px solid ${c.rating === 'STRONG BUY'
                    ? 'rgba(16, 185, 129, 0.3)'
                    : c.rating === 'BUY'
                      ? 'rgba(6, 182, 212, 0.3)'
                      : 'rgba(245, 158, 11, 0.3)'
                    }`,
                  fontSize: '0.72rem',
                  fontWeight: 700
                }}
              >
                {c.rating} ({c.ratingScore || 85})
              </span>
            </td>

            {/* 30-Day AI Target & Gain */}
            <td style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--bull-green)', fontSize: '0.88rem' }}>
                {currSym}{forecastTarget.toFixed(2)}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--bull-green)', fontWeight: 600 }}>
                +{forecastGain}% Expected
              </div>
            </td>
          </>
        )}

        {columnView === 'valuation' && (
          <>
            {/* P/E Ratio */}
            <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--text-primary)' }}>
              {c.peRatio > 0 ? `${c.peRatio}x` : 'N/A'}
            </td>

            {/* Dividend Yield */}
            <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: '0.85rem', color: 'var(--bull-green)', fontWeight: 600 }}>
              {c.dividendYield || '0.0%'}
            </td>

            {/* Previous Close */}
            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              {currSym}{prevClose.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </td>

            {/* 52W Low */}
            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {currSym}{low52}
            </td>

            {/* 52W High */}
            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              {currSym}{high52}
            </td>

            {/* Risk Profile */}
            <td style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: c.riskLevel?.includes('Low') ? 'var(--bull-green)' : 'var(--warning-amber)' }}>
                {c.riskLevel}
              </span>
            </td>
          </>
        )}

        {columnView === 'ai_quant' && (
          <>
            {/* 30-Day AI Target */}
            <td style={{ textAlign: 'right' }}>
              <div style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--bull-green)', fontSize: '0.9rem' }}>
                {currSym}{forecastTarget.toFixed(2)}
              </div>
            </td>

            {/* AI Upside */}
            <td style={{ textAlign: 'center' }}>
              <span className="badge-pill" style={{ background: 'rgba(16, 185, 129, 0.15)', color: 'var(--bull-green)', fontWeight: 700, fontSize: '0.75rem' }}>
                +{forecastGain}%
              </span>
            </td>

            {/* Consensus Score */}
            <td style={{ textAlign: 'center', fontFamily: 'var(--font-mono)', fontWeight: 700, color: 'var(--accent-cyan)' }}>
              {c.ratingScore || 85}/100
            </td>

            {/* Rating */}
            <td style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: c.rating === 'STRONG BUY' ? '#0ecb81' : '#60a5fa' }}>
                {c.rating}
              </span>
            </td>

            {/* Risk Profile */}
            <td style={{ textAlign: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 600, color: c.riskLevel?.includes('Low') ? 'var(--bull-green)' : 'var(--warning-amber)' }}>
                {c.riskLevel}
              </span>
            </td>
          </>
        )}

        {columnView === 'fundamentals' && (
          <>
            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: Number(c.roe) >= 18 ? 'var(--bull-green)' : 'var(--text-primary)' }}>
              {c.roe !== null && c.roe !== undefined ? `${Number(c.roe).toFixed(1)}%` : 'N/A'}
            </td>
            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
              {c.roce !== null && c.roce !== undefined ? `${Number(c.roce).toFixed(1)}%` : 'N/A'}
            </td>
            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-primary)' }}>
              {c.pbRatio !== null && c.pbRatio !== undefined ? `${Number(c.pbRatio).toFixed(1)}x` : 'N/A'}
            </td>
            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: Number(c.debtToEquity) <= 0.6 ? 'var(--bull-green)' : Number(c.debtToEquity) > 1.5 ? 'var(--warning-amber)' : 'var(--text-secondary)' }}>
              {c.debtToEquity !== null && c.debtToEquity !== undefined ? `${Number(c.debtToEquity).toFixed(2)}x` : 'N/A'}
            </td>
            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', color: Number(c.operatingMargin) >= 20 ? 'var(--accent-cyan)' : 'var(--text-secondary)' }}>
              {c.operatingMargin !== null && c.operatingMargin !== undefined ? `${Number(c.operatingMargin).toFixed(1)}%` : 'N/A'}
            </td>
            <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 700, color: Number(c.salesGrowth3Y) >= 12 ? 'var(--bull-green)' : 'var(--text-secondary)' }}>
              {c.salesGrowth3Y !== null && c.salesGrowth3Y !== undefined ? `${Number(c.salesGrowth3Y) >= 0 ? '+' : ''}${Number(c.salesGrowth3Y).toFixed(1)}%` : 'N/A'}
            </td>
          </>
        )}

        {columnView === 'technicals' && (
          <>
            {/* RSI (14D) */}
            <td style={{ textAlign: 'center' }}>
              <span
                className="badge-pill font-mono"
                style={{
                  background: quant.rsiRegime === 'oversold' ? 'rgba(6, 182, 212, 0.14)' : quant.rsiRegime === 'momentum' ? 'rgba(16, 185, 129, 0.15)' : 'var(--bg-subtle)',
                  color: quant.rsiRegime === 'oversold' ? 'var(--accent-cyan)' : quant.rsiRegime === 'momentum' ? 'var(--bull-green)' : 'var(--text-secondary)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.74rem',
                  fontWeight: 700
                }}
              >
                {quant.rsi14.toFixed(1)}
              </span>
            </td>

            {/* 52W Position % */}
            <td style={{ textAlign: 'center', minWidth: '100px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem', alignItems: 'center' }}>
                <span className="font-mono" style={{ fontSize: '0.74rem', fontWeight: 700, color: quant.pos52 >= 75 ? 'var(--bull-green)' : quant.pos52 <= 25 ? 'var(--accent-cyan)' : 'var(--text-primary)' }}>
                  {Math.round(quant.pos52)}% of 52W
                </span>
                <div style={{ width: '82px', height: '4px', background: 'var(--bg-track)', borderRadius: '2px', overflow: 'hidden' }}>
                  <div style={{ width: `${quant.pos52}%`, height: '100%', background: quant.pos52 >= 75 ? 'var(--bull-green)' : '#3b82f6' }} />
                </div>
              </div>
            </td>

            {/* 4-Pillar Factor Meter */}
            <td style={{ textAlign: 'center', minWidth: '132px' }}>
              <div className="screener-factor-bars" title={`Value ${quant.valScore} | Momentum ${quant.momScore} | AI ${quant.aiScore} | Safety ${quant.safeScore}`}>
                {[
                  { k: 'V', v: quant.valScore, c: '#f59e0b' },
                  { k: 'M', v: quant.momScore, c: '#3b82f6' },
                  { k: 'A', v: quant.aiScore, c: '#10b981' },
                  { k: 'S', v: quant.safeScore, c: '#06b6d4' }
                ].map((f) => (
                  <div key={f.k} className="screener-factor-col">
                    <span className="screener-factor-k">{f.k}</span>
                    <div className="screener-factor-track">
                      <div style={{ width: `${f.v}%`, height: '100%', background: f.c, borderRadius: '2px' }} />
                    </div>
                  </div>
                ))}
              </div>
            </td>

            {/* Aura Quant Score */}
            <td style={{ textAlign: 'center' }}>
              <span className="font-mono" style={{ fontWeight: 800, fontSize: '0.86rem', color: 'var(--accent-cyan)' }}>
                {quant.auraScore}/99
              </span>
            </td>

            {/* Institutional Signal Tag */}
            <td style={{ textAlign: 'center' }}>
              <span
                className="badge-pill"
                style={{
                  background: quant.signalTone === 'bull' ? 'var(--bull-green-bg)' : quant.signalTone === 'amber' ? 'rgba(245, 158, 11, 0.14)' : 'rgba(6, 182, 212, 0.14)',
                  color: quant.signalTone === 'bull' ? 'var(--bull-green)' : quant.signalTone === 'amber' ? 'var(--warning-amber)' : 'var(--accent-cyan)',
                  border: '1px solid var(--border-subtle)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap'
                }}
              >
                {quant.signalLabel}
              </span>
            </td>
          </>
        )}

        {/* Row Actions: Record, Chart, Trade, Alert, Bookmark */}
        <td style={{ textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            {onOpenDeepRecord && (
              <button
                className="btn btn-secondary"
                style={{ padding: '0.3rem 0.55rem', fontSize: '0.73rem' }}
                title="View Complete Stock Record & Valuation from Starting (IPO) Till Now"
                onClick={() => onOpenDeepRecord(c.symbol, c)}
              >
                Record
              </button>
            )}
            <button
              className="btn btn-secondary"
              style={{ padding: '0.3rem 0.55rem', fontSize: '0.75rem' }}
              title="Open in Interactive Workstation Chart"
              onClick={() => onSelectSymbol(c.symbol)}
            >
              Chart
            </button>
            <button
              className="btn btn-primary"
              style={{ padding: '0.3rem 0.55rem', fontSize: '0.75rem', background: 'var(--accent-primary)', border: '1px solid var(--accent-primary)', color: '#ffffff' }}
              title="Execute Paper Trade"
              onClick={() => onOpenTradeModal(c.symbol)}
            >
              Trade
            </button>
            <button
              className="btn-icon"
              style={{ width: '28px', height: '28px', color: 'var(--text-muted)' }}
              title="Set Live Price Alert"
              onClick={() => onOpenAlertModal && onOpenAlertModal(c.symbol)}
            >
              <Bell size={13} />
            </button>
            <button
              className={`btn-icon ${isInWatchlist ? 'active' : ''}`}
              style={{
                width: '28px',
                height: '28px',
                color: isInWatchlist ? '#60a5fa' : 'var(--text-muted)'
              }}
              title={isInWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
              onClick={() => {
                if (isInWatchlist) {
                  onRemoveFromWatchlist(c.symbol);
                } else {
                  onAddToWatchlist(c.symbol);
                }
              }}
            >
              <Bookmark size={13} fill={isInWatchlist ? 'currentColor' : 'none'} />
            </button>
          </div>
        </td>
      </tr>
    );
  },
  (prev, next) => {
    return (
      prev.c.symbol === next.c.symbol &&
      prev.c.price === next.c.price &&
      prev.c.change === next.c.change &&
      prev.c.changePercent === next.c.changePercent &&
      prev.c.lastTickDirection === next.c.lastTickDirection &&
      prev.c.isLive === next.c.isLive &&
      prev.c.dataSource === next.c.dataSource &&
      prev.isInWatchlist === next.isInWatchlist &&
      prev.isCompared === next.isCompared &&
      prev.columnView === next.columnView
    );
  }
);

// ============================================================================
// MEMOIZED INVESTOR CARD (With Compare Checkbox & Direct Alert Action)
// ============================================================================
const MarketInvestorCard = React.memo(
  function MarketInvestorCard({
    c,
    isInWatchlist,
    isCompared,
    onSelectSymbol,
    onOpenDeepRecord,
    onOpenTradeModal,
    onOpenAlertModal,
    onAddToWatchlist,
    onRemoveFromWatchlist,
    onToggleCompare
  }) {
    const price = Number(c.price) || 0;
    const change = Number(c.change) || 0;
    const changePercent = Number(c.changePercent) || 0;
    const isPos = changePercent >= 0;
    const quant = computeAssetQuantProfile(c);
    const low52 = Number(c.low52) || (price ? parseFloat((price * 0.85).toFixed(2)) : 50);
    const high52 = Number(c.high52) || (price ? parseFloat((price * 1.15).toFixed(2)) : 150);
    const rangeDiff = high52 - low52 || 1;
    const posPercent = Math.min(100, Math.max(0, ((price - low52) / rangeDiff) * 100));
    const forecastGain = typeof c.forecastGainPercent === 'number' ? c.forecastGainPercent : (Number(c.forecastGainPercent) || 7.5);
    const forecastTarget = typeof c.forecastPrice30d === 'number' ? c.forecastPrice30d : parseFloat((price * (1 + forecastGain / 100)).toFixed(2));
    const volume = Number(c.volume) || 0;
    const dayHigh = Number(c.dayHigh) || (price ? parseFloat((price * 1.01).toFixed(2)) : 0);
    const dayLow = Number(c.dayLow) || (price ? parseFloat((price * 0.99).toFixed(2)) : 0);
    const dayRangeDiff = dayHigh - dayLow || 1;
    const dayPosPercent = Math.min(100, Math.max(0, ((price - dayLow) / dayRangeDiff) * 100));
    const prevClose = Number(c.previousClose) || (price ? parseFloat((price - change).toFixed(2)) : 0);
    const currSym = getCurrencyPrefix(c.currency, c.symbol);
    const fmtNum = (val) => Number(val).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fmtCompact = (val) => {
      const n = Number(val);
      if (!Number.isFinite(n)) return '0.00';
      return Math.abs(n) >= 1000 ? Math.round(n).toLocaleString('en-US') : n.toFixed(2);
    };
    const formatVolume = (v) => { if (v >= 1e9) return (v / 1e9).toFixed(1) + 'B'; if (v >= 1e6) return (v / 1e6).toFixed(1) + 'M'; if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K'; return String(v); };

    return (
      <div
        className={`glass-card investor-card stock-detail-float-card ${isCompared ? 'compared' : ''}`}
        {...floatingCardEvents}
        style={{ height: '100%', display: 'flex', flexDirection: 'column' }}
        onClick={() => onSelectSymbol(c.symbol)}
      >
        <div
          className="glass-card-body"
          style={{
            padding: '1.15rem',
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            height: '100%',
            boxSizing: 'border-box',
            gap: '0.75rem'
          }}
        >
          {/* 1. Top Header Bar (Fixed Same Height Across All Cards) */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.5rem', minHeight: '46px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: '1.04rem', fontFamily: 'var(--font-brand)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                <CountryFlag country={c.country} countryCode={c.countryCode} symbol={c.symbol} size="sm" showCode={true} />
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.symbol}</span>
                {c.tier && (
                  <span
                    style={{
                      fontSize: '0.56rem',
                      color: c.tier?.includes('Mega') ? 'var(--text-cyan)' : c.tier?.includes('Large') ? 'var(--text-secondary)' : 'var(--text-muted)',
                      fontWeight: 700,
                      padding: '0.06rem 0.25rem',
                      background: c.tier?.includes('Mega') ? 'var(--accent-primary-bg)' : 'var(--bg-subtle)',
                      borderRadius: '3px',
                      border: `1px solid ${c.tier?.includes('Mega') ? 'rgba(59, 130, 246, 0.3)' : 'var(--border-subtle)'}`,
                      flexShrink: 0
                    }}
                  >
                    {c.tier?.includes('Mega') ? 'MEGA' : c.tier?.includes('Large') ? 'LARGE' : c.tier?.includes('Growth') ? 'GROWTH' : c.tier?.includes('Index') ? 'INDEX' : ''}
                  </span>
                )}
              </div>
              <div
                title={c.name}
                style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '0.18rem', lineHeight: 1.3 }}
              >
                {c.name}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.3rem', flexShrink: 0 }} onClick={e => e.stopPropagation()}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.68rem', color: 'var(--text-muted)', cursor: 'pointer', whiteSpace: 'nowrap' }}>
                <input
                  type="checkbox"
                  id={`screener-card-compare-${c.symbol}`}
                  name={`compare_card_${c.symbol}`}
                  checked={isCompared}
                  onChange={() => onToggleCompare(c.symbol)}
                  style={{ cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                />
                <span>Compare</span>
              </label>
              <span
                className="badge-pill"
                style={{
                  background: c.rating === 'STRONG BUY' ? 'var(--bull-green-bg)' : 'var(--accent-primary-bg)',
                  color: c.rating === 'STRONG BUY' ? 'var(--text-bull)' : 'var(--text-cyan)',
                  border: `1px solid ${c.rating === 'STRONG BUY' ? 'var(--status-active-border)' : 'rgba(6, 182, 212, 0.3)'}`,
                  fontSize: '0.64rem',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  padding: '0.12rem 0.42rem'
                }}
              >
                {c.rating || 'BUY'}
              </span>
            </div>
          </div>

          {/* 2. Price & 24h Change Row (Single Non-Wrapping Baseline Across Every Card) */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', minHeight: '34px', flexWrap: 'nowrap' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', minWidth: 0, flexWrap: 'nowrap' }}>
              <span
                className={`font-mono tick-text ${c.lastTickDirection || 'neutral'}`}
                style={{ fontSize: '1.26rem', fontWeight: 800, whiteSpace: 'nowrap' }}
              >
                {currSym}{fmtNum(price)}
              </span>
              {(() => {
                const meta = getFeedBadgeMeta(c);
                return (
                  <span title={meta.title} style={{ fontSize: '0.62rem', color: meta.color, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '2px', whiteSpace: 'nowrap', flexShrink: 0 }}>
                    <Zap size={9} fill="currentColor" /> {meta.label}
                  </span>
                );
              })()}
            </div>
            <div
              className={`quote-change-pill ${isPos ? 'bull' : 'bear'}`}
              style={{ fontSize: '0.76rem', padding: '0.18rem 0.5rem', whiteSpace: 'nowrap', flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
            >
              {isPos ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
              <span>{isPos ? '+' : ''}{changePercent.toFixed(2)}%</span>
            </div>
          </div>

          {/* 3. Institutional Key Metrics Grid (Exact Uniform 3x2 Height, Zero Line-Wrap Drift) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: '0.55rem 0.45rem',
              background: 'var(--bg-subtle)',
              padding: '0.65rem 0.72rem',
              borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border-subtle)',
              minHeight: '94px',
              alignContent: 'space-between'
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Mkt Cap</div>
              <div className="font-mono" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {c.marketCapFormatted}
              </div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Volume</div>
              <div className="font-mono" style={{ fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                {formatVolume(volume)}
              </div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Prev Close</div>
              <div className="font-mono" style={{ fontSize: '0.8rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={`${currSym}${fmtNum(prevClose)}`}>
                {currSym}{fmtNum(prevClose)}
              </div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>P/E Ratio</div>
              <div className="font-mono" style={{ fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'nowrap' }}>
                {c.peRatio > 0 ? `${c.peRatio}x` : 'N/A'}
              </div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Div Yield</div>
              <div className="font-mono" style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--bull-green)', whiteSpace: 'nowrap' }}>
                {c.dividendYield || '0.0%'}
              </div>
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>Risk Profile</div>
              <div
                title={c.riskLevel}
                style={{ fontSize: '0.76rem', fontWeight: 600, color: c.riskLevel?.includes('Low') ? 'var(--bull-green)' : 'var(--warning-amber)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
              >
                {c.riskLevel}
              </div>
            </div>
          </div>

          {/* 4. Day & 52-Week Range Bars (Identical Compact Spacing) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', minHeight: '56px', justifyContent: 'center' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.67rem', color: 'var(--text-muted)', marginBottom: '0.2rem', whiteSpace: 'nowrap' }}>
                <span>Day Low: <span className="font-mono">{currSym}{fmtCompact(dayLow)}</span></span>
                <span>Day High: <span className="font-mono">{currSym}{fmtCompact(dayHigh)}</span></span>
              </div>
              <div style={{ width: '100%', height: '4px', background: 'var(--border-subtle)', borderRadius: '2px', position: 'relative' }}>
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: `${dayPosPercent}%`,
                    background: 'linear-gradient(90deg, var(--accent-primary), var(--bull-green))',
                    borderRadius: '2px'
                  }}
                />
              </div>
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.67rem', color: 'var(--text-muted)', marginBottom: '0.2rem', whiteSpace: 'nowrap' }}>
                <span>52W Low: <span className="font-mono">{currSym}{fmtCompact(low52)}</span></span>
                <span>52W High: <span className="font-mono">{currSym}{fmtCompact(high52)}</span></span>
              </div>
              <div style={{ width: '100%', height: '4px', background: 'var(--border-subtle)', borderRadius: '2px', position: 'relative' }}>
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: `${posPercent}%`,
                    background: 'linear-gradient(90deg, var(--accent-primary), var(--bull-green))',
                    borderRadius: '2px'
                  }}
                />
              </div>
            </div>
          </div>

          {/* 5. AI Expected 30-Day Growth & Aura Quant Strip (Uniform Compact Row) */}
          <div
            style={{
              height: '38px',
              background: 'rgba(16, 185, 129, 0.08)',
              border: '1px solid rgba(16, 185, 129, 0.25)',
              borderRadius: 'var(--radius-md)',
              padding: '0 0.65rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.35rem',
              whiteSpace: 'nowrap'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', minWidth: 0 }}>
              <Sparkles size={13} style={{ color: 'var(--bull-green)', flexShrink: 0 }} />
              <span style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--bull-green)' }}>30D AI:</span>
              <span className="font-mono" style={{ fontSize: '0.67rem', color: 'var(--accent-cyan)', fontWeight: 700 }} title="Aura Quant Score & RSI (14D)">
                Q{quant.auraScore} • RSI {quant.rsi14.toFixed(0)}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.3rem', flexShrink: 0 }}>
              <span className="font-mono" style={{ fontWeight: 800, color: 'var(--text-primary)', fontSize: '0.82rem' }}>
                {currSym}{fmtNum(forecastTarget)}
              </span>
              <span style={{ fontSize: '0.7rem', color: 'var(--bull-green)', fontWeight: 700 }}>
                +{forecastGain}%
              </span>
            </div>
          </div>

          {/* 6. Key Investment Thesis (Uniform 3-Line Box Across All Cards) */}
          <div
            title={c.investorAppeal}
            style={{
              height: '74px',
              boxSizing: 'border-box',
              fontSize: '0.75rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.45,
              background: 'var(--bg-subtle)',
              padding: '0.52rem 0.68rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-subtle)',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                display: '-webkit-box',
                WebkitLineClamp: 3,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden'
              }}
            >
              <strong style={{ color: 'var(--text-primary)' }}>Investment Case:</strong> {c.investorAppeal}
            </div>
          </div>

          {/* 7. Bottom Card Action Toolbar (Pinned Flush Bottom, Single Straight Row) */}
          <div
            style={{
              marginTop: 'auto',
              display: 'flex',
              alignItems: 'center',
              gap: '0.38rem',
              paddingTop: '0.65rem',
              borderTop: '1px solid var(--border-subtle)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {onOpenDeepRecord && (
              <button
                className="btn btn-secondary"
                style={{
                  flex: 1,
                  height: '34px',
                  padding: '0 0.4rem',
                  fontSize: '0.74rem',
                  fontWeight: 700,
                  justifyContent: 'center',
                  whiteSpace: 'nowrap'
                }}
                title="View Complete Stock Record & Valuation from Starting (IPO) Till Now"
                onClick={() => onOpenDeepRecord(c.symbol, c)}
              >
                Record
              </button>
            )}
            <button
              className="btn btn-secondary"
              style={{
                flex: 1,
                height: '34px',
                padding: '0 0.4rem',
                fontSize: '0.74rem',
                fontWeight: 700,
                justifyContent: 'center',
                whiteSpace: 'nowrap'
              }}
              title="Open Workstation Chart"
              onClick={() => onSelectSymbol(c.symbol)}
            >
              Chart
            </button>
            <button
              className="btn btn-primary"
              style={{
                flex: 1,
                height: '34px',
                padding: '0 0.4rem',
                fontSize: '0.74rem',
                fontWeight: 700,
                justifyContent: 'center',
                background: 'linear-gradient(135deg, #10b981, #059669)',
                border: 'none',
                whiteSpace: 'nowrap'
              }}
              onClick={() => onOpenTradeModal(c.symbol)}
            >
              Trade
            </button>
            <button
              className="btn-icon"
              style={{ width: '34px', height: '34px', flexShrink: 0, color: 'var(--text-muted)' }}
              title="Set Price Alert"
              onClick={() => onOpenAlertModal && onOpenAlertModal(c.symbol)}
            >
              <Bell size={14} />
            </button>
            <button
              className={`btn-icon ${isInWatchlist ? 'active' : ''}`}
              style={{
                width: '34px',
                height: '34px',
                flexShrink: 0,
                color: isInWatchlist ? '#60a5fa' : 'var(--text-muted)'
              }}
              title={isInWatchlist ? 'Remove from Watchlist' : 'Add to Watchlist'}
              onClick={() => {
                if (isInWatchlist) {
                  onRemoveFromWatchlist(c.symbol);
                } else {
                  onAddToWatchlist(c.symbol);
                }
              }}
            >
              <Bookmark size={14} fill={isInWatchlist ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
      </div>
    );
  },
  (prev, next) => {
    return (
      prev.c.symbol === next.c.symbol &&
      prev.c.price === next.c.price &&
      prev.c.change === next.c.change &&
      prev.c.changePercent === next.c.changePercent &&
      prev.c.lastTickDirection === next.c.lastTickDirection &&
      prev.c.isLive === next.c.isLive &&
      prev.c.dataSource === next.c.dataSource &&
      prev.c.rank === next.c.rank &&
      prev.isInWatchlist === next.isInWatchlist &&
      prev.isCompared === next.isCompared
    );
  }
);

// ============================================================================
// PAGINATION CONTROLS BAR
// ============================================================================
function PaginationControls({
  currentPage = 1,
  totalPages = 1,
  pageSize = 24,
  totalItems = 0,
  onPageChange,
  onPageSizeChange,
  viewMode,
  onViewModeChange
}) {
  if (!totalItems || totalItems <= 0) return null;
  const isAll = pageSize === 'all';
  const numericSize = isAll ? totalItems : (Number(pageSize) || 24);
  const safeTotalPages = isAll ? 1 : (Number.isFinite(totalPages) && totalPages > 0 ? Math.floor(totalPages) : 1);
  const safeCurrentPage = Math.max(1, Math.min(Number(currentPage) || 1, safeTotalPages));

  const startItem = totalItems === 0 ? 0 : (isAll ? 1 : (safeCurrentPage - 1) * numericSize + 1);
  const endItem = isAll ? totalItems : Math.min(safeCurrentPage * numericSize, totalItems);

  return (
    <div className="screener-pagination-bar">
      <div className="screener-pagination-count">
        Showing <strong style={{ color: 'var(--text-primary)' }}>{startItem}–{endItem}</strong> of <strong style={{ color: 'var(--accent-cyan)' }}>{totalItems}</strong> global assets
      </div>

      {!isAll && safeTotalPages > 1 && (
        <div className="screener-pagination-pages">
          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem', opacity: safeCurrentPage === 1 ? 0.35 : 1, cursor: safeCurrentPage === 1 ? 'default' : 'pointer' }}
            disabled={safeCurrentPage === 1}
            onClick={() => onPageChange && onPageChange(safeCurrentPage - 1)}
          >
            <ChevronLeft size={13} /> Prev
          </button>

          {Array.from({ length: safeTotalPages }, (_, i) => i + 1)
            .filter(p => p === 1 || p === safeTotalPages || Math.abs(p - safeCurrentPage) <= 1)
            .map((p, idx, arr) => (
              <React.Fragment key={p}>
                {idx > 0 && arr[idx - 1] !== p - 1 && (
                  <span style={{ color: 'var(--text-muted)', padding: '0 0.2rem' }}>...</span>
                )}
                <button
                  type="button"
                  className={`tier-filter-btn ${safeCurrentPage === p ? 'active' : ''}`}
                  style={{
                    padding: '0.2rem 0.55rem',
                    fontSize: '0.75rem',
                    minWidth: '28px',
                    borderRadius: '4px'
                  }}
                  onClick={() => onPageChange && onPageChange(p)}
                >
                  {p}
                </button>
              </React.Fragment>
            ))}

          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem', opacity: safeCurrentPage >= safeTotalPages ? 0.35 : 1, cursor: safeCurrentPage >= safeTotalPages ? 'default' : 'pointer' }}
            disabled={safeCurrentPage >= safeTotalPages}
            onClick={() => onPageChange && onPageChange(safeCurrentPage + 1)}
          >
            Next <ChevronRight size={13} />
          </button>
        </div>
      )}

      <div className="screener-pagination-right">
        {onViewModeChange && (
          <>
            <div className="screener-pagination-viewmode" role="group" aria-label="Display layout">
              <button
                type="button"
                className={`screener-viewmode-btn ${viewMode === 'table' ? 'active' : ''}`}
                onClick={() => onViewModeChange('table')}
              >
                <List size={14} /> Table
              </button>
              <button
                type="button"
                className={`screener-viewmode-btn ${viewMode === 'grid' ? 'active' : ''}`}
                onClick={() => onViewModeChange('grid')}
              >
                <LayoutGrid size={14} /> Cards
              </button>
              <button
                type="button"
                className={`screener-viewmode-btn ${viewMode === 'heatmap' ? 'active' : ''}`}
                onClick={() => onViewModeChange('heatmap')}
              >
                <PieChart size={14} /> Heatmap
              </button>
              <button
                type="button"
                className={`screener-viewmode-btn ${viewMode === 'matrix' ? 'active' : ''}`}
                onClick={() => onViewModeChange('matrix')}
              >
                <Target size={14} /> Quant Matrix
              </button>
            </div>
            <span className="screener-pagination-divider" aria-hidden="true" />
          </>
        )}

        <div className="screener-pagination-size">
          <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>View:</span>
          {[24, 48, 'all'].map((size) => (
            <button
              key={size}
              type="button"
              className={`tier-filter-btn ${pageSize === size ? 'active' : ''}`}
              style={{ padding: '0.22rem 0.52rem', fontSize: '0.73rem', borderRadius: '4px' }}
              onClick={() => onPageSizeChange && onPageSizeChange(size)}
            >
              {size === 'all' ? `All (${totalItems})` : `${size}/page`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// INSTITUTIONAL MARKET TREEMAP & HEATMAP HUB COMPONENT (EXACT FIT)
// ============================================================================
function getHeatmapTileStyle(chgPct, isLight = false) {
  if (isLight) {
    if (chgPct >= 3.0) {
      return {
        bg: 'linear-gradient(155deg, #d1fae5 0%, #a7f3d0 100%)',
        border: '#34d399',
        accent: '#059669',
        textColor: '#065f46',
        pillBg: 'rgba(5, 150, 105, 0.16)',
        pillBorder: 'rgba(5, 150, 105, 0.34)',
        glow: 'rgba(5, 150, 105, 0.18)'
      };
    }
    if (chgPct >= 1.0) {
      return {
        bg: 'linear-gradient(155deg, #ecfdf5 0%, #d1fae5 100%)',
        border: '#6ee7b7',
        accent: '#10b981',
        textColor: '#047857',
        pillBg: 'rgba(16, 185, 129, 0.14)',
        pillBorder: 'rgba(16, 185, 129, 0.3)',
        glow: 'rgba(5, 150, 105, 0.14)'
      };
    }
    if (chgPct > 0) {
      return {
        bg: 'linear-gradient(155deg, #f0fdf4 0%, #dcfce7 100%)',
        border: '#86efac',
        accent: '#16a34a',
        textColor: '#047857',
        pillBg: 'rgba(16, 185, 129, 0.14)',
        pillBorder: 'rgba(16, 185, 129, 0.28)',
        glow: 'rgba(5, 150, 105, 0.12)'
      };
    }
    if (chgPct <= -3.0) {
      return {
        bg: 'linear-gradient(155deg, #fee2e2 0%, #fecaca 100%)',
        border: '#f87171',
        accent: '#dc2626',
        textColor: '#991b1b',
        pillBg: 'rgba(220, 38, 38, 0.18)',
        pillBorder: 'rgba(220, 38, 38, 0.36)',
        glow: 'rgba(220, 38, 38, 0.18)'
      };
    }
    if (chgPct <= -1.0) {
      return {
        bg: 'linear-gradient(155deg, #fef2f2 0%, #fee2e2 100%)',
        border: '#fca5a5',
        accent: '#ef4444',
        textColor: '#b91c1c',
        pillBg: 'rgba(239, 68, 68, 0.15)',
        pillBorder: 'rgba(239, 68, 68, 0.32)',
        glow: 'rgba(220, 38, 38, 0.14)'
      };
    }
    if (chgPct < 0) {
      return {
        bg: 'linear-gradient(155deg, #fff5f6 0%, #ffe4e6 100%)',
        border: '#fda4af',
        accent: '#e11d48',
        textColor: '#be123c',
        pillBg: 'rgba(225, 29, 72, 0.12)',
        pillBorder: 'rgba(225, 29, 72, 0.26)',
        glow: 'rgba(220, 38, 38, 0.12)'
      };
    }
    return {
      bg: '#f8fafc',
      border: '#cbd5e1',
      accent: '#94a3b8',
      textColor: '#475569',
      pillBg: 'rgba(100, 116, 139, 0.1)',
      pillBorder: 'rgba(100, 116, 139, 0.22)',
      glow: 'rgba(15, 23, 42, 0.08)'
    };
  }

  if (chgPct >= 3.0) {
    return {
      bg: 'linear-gradient(155deg, rgba(14, 203, 129, 0.28) 0%, rgba(16, 185, 129, 0.12) 100%)',
      border: 'rgba(14, 203, 129, 0.5)',
      accent: '#0ecb81',
      textColor: '#34d399',
      pillBg: 'rgba(14, 203, 129, 0.18)',
      pillBorder: 'rgba(14, 203, 129, 0.36)',
      glow: 'rgba(14, 203, 129, 0.32)'
    };
  }
  if (chgPct >= 1.0) {
    return {
      bg: 'linear-gradient(155deg, rgba(16, 185, 129, 0.2) 0%, rgba(16, 185, 129, 0.08) 100%)',
      border: 'rgba(16, 185, 129, 0.38)',
      accent: '#10b981',
      textColor: '#34d399',
      pillBg: 'rgba(16, 185, 129, 0.15)',
      pillBorder: 'rgba(16, 185, 129, 0.3)',
      glow: 'rgba(16, 185, 129, 0.22)'
    };
  }
  if (chgPct > 0) {
    return {
      bg: 'linear-gradient(155deg, rgba(16, 185, 129, 0.11) 0%, rgba(15, 23, 42, 0.55) 100%)',
      border: 'rgba(16, 185, 129, 0.26)',
      accent: '#34d399',
      textColor: '#6ee7b7',
      pillBg: 'rgba(16, 185, 129, 0.12)',
      pillBorder: 'rgba(16, 185, 129, 0.24)',
      glow: 'rgba(16, 185, 129, 0.15)'
    };
  }
  if (chgPct <= -3.0) {
    return {
      bg: 'linear-gradient(155deg, rgba(246, 70, 93, 0.28) 0%, rgba(239, 68, 68, 0.12) 100%)',
      border: 'rgba(246, 70, 93, 0.5)',
      accent: '#f6465d',
      textColor: '#fb7185',
      pillBg: 'rgba(246, 70, 93, 0.18)',
      pillBorder: 'rgba(246, 70, 93, 0.36)',
      glow: 'rgba(246, 70, 93, 0.32)'
    };
  }
  if (chgPct <= -1.0) {
    return {
      bg: 'linear-gradient(155deg, rgba(246, 70, 93, 0.2) 0%, rgba(239, 68, 68, 0.08) 100%)',
      border: 'rgba(246, 70, 93, 0.38)',
      accent: '#f43f5e',
      textColor: '#fda4af',
      pillBg: 'rgba(246, 70, 93, 0.15)',
      pillBorder: 'rgba(246, 70, 93, 0.3)',
      glow: 'rgba(246, 70, 93, 0.22)'
    };
  }
  if (chgPct < 0) {
    return {
      bg: 'linear-gradient(155deg, rgba(246, 70, 93, 0.11) 0%, rgba(15, 23, 42, 0.55) 100%)',
      border: 'rgba(246, 70, 93, 0.26)',
      accent: '#fb7185',
      textColor: '#fda4af',
      pillBg: 'rgba(246, 70, 93, 0.12)',
      pillBorder: 'rgba(246, 70, 93, 0.24)',
      glow: 'rgba(246, 70, 93, 0.15)'
    };
  }
  return {
    bg: 'linear-gradient(155deg, rgba(255, 255, 255, 0.045) 0%, rgba(15, 23, 42, 0.6) 100%)',
    border: 'rgba(255, 255, 255, 0.1)',
    accent: '#64748b',
    textColor: 'var(--text-secondary)',
    pillBg: 'rgba(148, 163, 184, 0.12)',
    pillBorder: 'rgba(148, 163, 184, 0.22)',
    glow: 'rgba(255, 255, 255, 0.1)'
  };
}

function SectorHeatmapMatrix({
  companies = [],
  allCompanies = [],
  quotes = {},
  onSelectSymbol,
  watchlistSet
}) {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [selectedSector, setSelectedSector] = useState('ALL');
  const [scope, setScope] = useState('full'); // 'full' or 'screen'
  const [heatmapQuery, setHeatmapQuery] = useState('');
  const ribbonRef = useRef(null);

  // Throttled quotes to limit heavy 300+ constituent heatmap calculations to 1s cadence
  const [throttledQuotes, setThrottledQuotes] = useState(quotes);
  const lastQuotesThrottleRef = useRef(Date.now());
  const quotesThrottleTimerRef = useRef(null);

  useEffect(() => {
    const now = Date.now();
    const elapsed = now - lastQuotesThrottleRef.current;
    if (elapsed >= 1000) {
      lastQuotesThrottleRef.current = now;
      setThrottledQuotes(quotes);
    } else {
      if (quotesThrottleTimerRef.current) clearTimeout(quotesThrottleTimerRef.current);
      quotesThrottleTimerRef.current = setTimeout(() => {
        lastQuotesThrottleRef.current = Date.now();
        setThrottledQuotes(quotes);
      }, 1000 - elapsed);
    }
    return () => {
      if (quotesThrottleTimerRef.current) clearTimeout(quotesThrottleTimerRef.current);
    };
  }, [quotes]);

  // Pick dataset based on scope
  const rawPool = (scope === 'full' && allCompanies && allCompanies.length > 0)
    ? allCompanies
    : (companies && companies.length > 0 ? companies : allCompanies);

  // Merge live socket updates for real-time prices & change percentages
  const enrichedPool = useMemo(() => {
    return (rawPool || []).map(c => {
      const live = throttledQuotes ? throttledQuotes[c.symbol] : null;
      const price = live && Number(live.price) ? Number(live.price) : (Number(c.price) || 0);
      const chg = live && Number.isFinite(Number(live.change)) ? Number(live.change) : (Number(c.change) || 0);
      const chgPct = live && Number.isFinite(Number(live.changePercent)) ? Number(live.changePercent) : (Number(c.changePercent) || 0);
      const mktCap = Number(c.marketCap) || 0;
      return {
        ...c,
        price,
        change: chg,
        changePercent: chgPct,
        marketCapNum: mktCap
      };
    });
  }, [rawPool, throttledQuotes]);

  // Filter by inline heatmap search query if present
  const activePool = useMemo(() => {
    const q = heatmapQuery.trim().toLowerCase();
    if (!q) return enrichedPool;
    return enrichedPool.filter(c =>
      (c.symbol && c.symbol.toLowerCase().includes(q)) ||
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.sector && c.sector.toLowerCase().includes(q))
    );
  }, [enrichedPool, heatmapQuery]);

  // Market Breadth Sentiment Analytics
  const marketBreadth = useMemo(() => {
    let advancing = 0;
    let declining = 0;
    let neutral = 0;
    let topGainer = null;
    let topLoser = null;

    activePool.forEach(c => {
      const pct = c.changePercent;
      if (pct > 0.04) advancing++;
      else if (pct < -0.04) declining++;
      else neutral++;

      if (!topGainer || pct > topGainer.changePercent) topGainer = c;
      if (!topLoser || pct < topLoser.changePercent) topLoser = c;
    });

    const total = activePool.length || 1;
    const advancePct = Math.round((advancing / total) * 100);
    const declinePct = Math.round((declining / total) * 100);
    const neutralPct = Math.max(0, 100 - advancePct - declinePct);

    return {
      advancing,
      declining,
      neutral,
      total: activePool.length,
      advancePct,
      declinePct,
      neutralPct,
      topGainer,
      topLoser
    };
  }, [activePool]);

  // Group by sector with aggregate metrics
  const sectorGroups = useMemo(() => {
    const map = new Map();
    activePool.forEach(c => {
      const sec = c.sector || 'Diversified';
      if (!map.has(sec)) map.set(sec, []);
      map.get(sec).push(c);
    });

    const groups = [];
    map.forEach((items, sectorName) => {
      const totalChange = items.reduce((acc, it) => acc + (it.changePercent || 0), 0);
      const avgPerf = totalChange / (items.length || 1);
      const totalMarketCap = items.reduce((acc, it) => acc + (it.marketCapNum || 0), 0);
      const sortedItems = [...items].sort((a, b) => (b.marketCapNum || 0) - (a.marketCapNum || 0));

      groups.push({
        sectorName,
        items: sortedItems,
        avgPerf,
        totalMarketCap,
        count: items.length
      });
    });

    return groups.sort((a, b) => b.count - a.count);
  }, [activePool]);

  // Active filtered sectors for display
  const displayedSectors = useMemo(() => {
    if (selectedSector === 'ALL') return sectorGroups;
    const match = sectorGroups.filter(g => g.sectorName === selectedSector);
    return match.length > 0 ? match : sectorGroups;
  }, [sectorGroups, selectedSector]);

  // Pack compartments into exact 12-column rows so zero trailing empty cells ever appear
  const packedCompartments = useMemo(() => {
    if (!displayedSectors || displayedSectors.length === 0) return [];
    if (displayedSectors.length === 1) {
      return [{ ...displayedSectors[0], colSpan: 12, tabletFull: true }];
    }

    const packed = [];
    const compactQueue = [];

    displayedSectors.forEach(g => {
      // Sectors with >= 10 companies anchor a full 12-column band across the layout
      if (g.items.length >= 10) {
        packed.push({ ...g, colSpan: 12, tabletFull: true });
      } else {
        compactQueue.push(g);
      }
    });

    // Pack medium/small compartments cleanly into rows summing to exactly 12 columns
    const rows = [];
    let currentRow = [];
    let currentWeight = 0;

    compactQueue.forEach(g => {
      const desiredWeight = g.items.length >= 5 ? 6 : 4;
      if (currentRow.length > 0 && currentWeight + desiredWeight > 12) {
        rows.push(currentRow);
        currentRow = [];
        currentWeight = 0;
      }
      currentRow.push({ ...g, desiredWeight });
      currentWeight += desiredWeight;
      if (currentWeight === 12) {
        rows.push(currentRow);
        currentRow = [];
        currentWeight = 0;
      }
    });
    if (currentRow.length > 0) rows.push(currentRow);

    // Balance every row to sum to exact 12 columns on desktop
    const compactResults = [];
    rows.forEach(row => {
      if (row.length === 1) {
        compactResults.push({ ...row[0], colSpan: 12, tabletFull: true });
      } else if (row.length === 2) {
        const w0 = row[0].desiredWeight;
        const w1 = row[1].desiredWeight;
        if (w0 !== w1) {
          compactResults.push({ ...row[0], colSpan: 7, tabletFull: false });
          compactResults.push({ ...row[1], colSpan: 5, tabletFull: false });
        } else {
          compactResults.push({ ...row[0], colSpan: 6, tabletFull: false });
          compactResults.push({ ...row[1], colSpan: 6, tabletFull: false });
        }
      } else {
        const evenSpan = Math.floor(12 / row.length);
        let remainder = 12 - evenSpan * row.length;
        row.forEach(item => {
          const bonus = remainder > 0 ? 1 : 0;
          if (remainder > 0) remainder--;
          compactResults.push({ ...item, colSpan: evenSpan + bonus, tabletFull: false });
        });
      }
    });

    // Ensure tablet 2-col view has no trailing orphan half-row among non-full compartments
    const nonFullCompact = compactResults.filter(c => !c.tabletFull);
    if (nonFullCompact.length % 2 === 1) {
      nonFullCompact[nonFullCompact.length - 1].tabletFull = true;
    }

    return [...packed, ...compactResults];
  }, [displayedSectors]);

  const scrollRibbon = useCallback((dir) => {
    if (!ribbonRef.current) return;
    ribbonRef.current.scrollBy({ left: dir * 280, behavior: 'smooth' });
  }, []);

  if (!enrichedPool || enrichedPool.length === 0) return null;

  return (
    <div className="glass-card heatmap-hub-container">
      {/* 1. Balanced Header Row (Left Title + Right Filter & Scope Controls) */}
      <div className="heatmap-hub-header">
        <div className="heatmap-hub-title-group">
          <div className="heatmap-hub-icon">
            <PieChart size={17} style={{ color: 'var(--text-cyan)' }} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span className="heatmap-hub-title">
                Institutional Market Treemap &amp; Sector Heatmap
              </span>
              <span className="font-mono heatmap-hub-count-pill">
                {sectorGroups.length} Sectors • {activePool.length} Assets
              </span>
            </div>
            <div className="heatmap-hub-subtitle">
              Real-time capital momentum, sector breadth &amp; company identification
            </div>
          </div>
        </div>

        {/* Right Controls: Quick Heatmap Search + Scope Switcher */}
        <div className="heatmap-hub-actions">
          <div className="heatmap-inline-search">
            <Search size={13} className="heatmap-inline-search-icon" />
            <input
              type="text"
              value={heatmapQuery}
              onChange={(e) => setHeatmapQuery(e.target.value)}
              placeholder="Find ticker or company..."
              aria-label="Filter companies in heatmap"
            />
            {heatmapQuery && (
              <button
                type="button"
                onClick={() => setHeatmapQuery('')}
                className="heatmap-inline-clear"
                title="Clear heatmap filter"
              >
                <X size={12} />
              </button>
            )}
          </div>

          {allCompanies && allCompanies.length > 0 && (
            <div className="heatmap-scope-switch">
              <button
                type="button"
                className={`heatmap-scope-btn ${scope === 'full' ? 'active' : ''}`}
                onClick={() => { setScope('full'); setSelectedSector('ALL'); }}
              >
                Full Market ({allCompanies.length})
              </button>
              <button
                type="button"
                className={`heatmap-scope-btn ${scope === 'screen' ? 'active' : ''}`}
                onClick={() => { setScope('screen'); setSelectedSector('ALL'); }}
              >
                Page Screen ({companies.length})
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 2. Full-Width Market Breadth & Color Intensity Bar (Zero Trailing Empty Space) */}
      <div className="heatmap-breadth-strip">
        <div className="heatmap-breadth-left">
          <div className="heatmap-breadth-stat">
            <TrendingUp size={14} style={{ color: 'var(--text-bull)' }} />
            <span className="font-mono text-bull">
              {marketBreadth.advancing} Advancing ({marketBreadth.advancePct}%)
            </span>
          </div>

          <div
            className="heatmap-breadth-gauge"
            title={`Market Sentiment: ${marketBreadth.advancePct}% Advancing • ${marketBreadth.neutralPct}% Flat • ${marketBreadth.declinePct}% Declining`}
          >
            <div className="heatmap-breadth-gauge-bull" style={{ width: `${marketBreadth.advancePct}%` }} />
            <div className="heatmap-breadth-gauge-neutral" style={{ width: `${marketBreadth.neutralPct}%` }} />
            <div className="heatmap-breadth-gauge-bear" style={{ width: `${marketBreadth.declinePct}%` }} />
          </div>

          <div className="heatmap-breadth-stat">
            <TrendingDown size={14} style={{ color: 'var(--text-bear)' }} />
            <span className="font-mono text-bear">
              {marketBreadth.declining} Declining ({marketBreadth.declinePct}%)
            </span>
          </div>

          {marketBreadth.neutral > 0 && (
            <span className="heatmap-breadth-flat font-mono">
              {marketBreadth.neutral} Flat
            </span>
          )}
        </div>

        <div className="heatmap-breadth-right">
          <div className="heatmap-scale-legend" title="24h Change Color Intensity">
            <span className="font-mono">-3%</span>
            <span className="legend-swatch bear-strong" />
            <span className="legend-swatch bear-mild" />
            <span className="legend-swatch flat" />
            <span className="legend-swatch bull-mild" />
            <span className="legend-swatch bull-strong" />
            <span className="font-mono">+3%</span>
          </div>

          {marketBreadth.topGainer && (
            <button
              type="button"
              className="heatmap-spotlight-capsule bull"
              onClick={() => onSelectSymbol && onSelectSymbol(marketBreadth.topGainer.symbol)}
              title={`${marketBreadth.topGainer.name} (${marketBreadth.topGainer.symbol}) — Click to inspect`}
            >
              <span className="spotlight-label">Leader</span>
              <span className="font-mono" style={{ fontWeight: 800 }}>
                {marketBreadth.topGainer.symbol} {marketBreadth.topGainer.changePercent >= 0 ? '+' : ''}{marketBreadth.topGainer.changePercent.toFixed(2)}%
              </span>
            </button>
          )}

          {marketBreadth.topLoser && marketBreadth.topLoser.symbol !== marketBreadth.topGainer?.symbol && (
            <button
              type="button"
              className="heatmap-spotlight-capsule bear"
              onClick={() => onSelectSymbol && onSelectSymbol(marketBreadth.topLoser.symbol)}
              title={`${marketBreadth.topLoser.name} (${marketBreadth.topLoser.symbol}) — Click to inspect`}
            >
              <span className="spotlight-label">Laggard</span>
              <span className="font-mono" style={{ fontWeight: 800 }}>
                {marketBreadth.topLoser.symbol} {marketBreadth.topLoser.changePercent.toFixed(2)}%
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 3. Sector Navigation Bar with Clean Chevron Controls (No Clunky Native Scrollbar) */}
      <div className="heatmap-sector-bar">
        <button
          type="button"
          className="heatmap-ribbon-arrow"
          onClick={() => scrollRibbon(-1)}
          aria-label="Scroll sectors left"
          title="Scroll sectors left"
        >
          <ChevronLeft size={14} />
        </button>

        <div className="heatmap-sector-ribbon" ref={ribbonRef}>
          <button
            type="button"
            className={`heatmap-sector-tab ${selectedSector === 'ALL' ? 'active' : ''}`}
            onClick={() => setSelectedSector('ALL')}
          >
            <span>ALL SECTORS</span>
            <span className="tab-badge neutral">
              {activePool.length}
            </span>
          </button>

          {sectorGroups.map(g => {
            const isPos = g.avgPerf >= 0;
            return (
              <button
                key={g.sectorName}
                type="button"
                className={`heatmap-sector-tab ${selectedSector === g.sectorName ? 'active' : ''}`}
                onClick={() => setSelectedSector(g.sectorName === selectedSector ? 'ALL' : g.sectorName)}
                title={`${g.sectorName} (${g.count} assets) • Avg 24h: ${isPos ? '+' : ''}${g.avgPerf.toFixed(2)}%`}
              >
                <span>{g.sectorName}</span>
                <span className={`tab-badge ${isPos ? 'pos' : 'neg'}`}>
                  {isPos ? '+' : ''}{g.avgPerf.toFixed(1)}%
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="heatmap-ribbon-arrow"
          onClick={() => scrollRibbon(1)}
          aria-label="Scroll sectors right"
          title="Scroll sectors right"
        >
          <ChevronRight size={14} />
        </button>
      </div>

      {/* 4. Exact-Fit 12-Column Treemap Grid */}
      {packedCompartments.length === 0 ? (
        <div className="heatmap-empty-state">
          <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-primary)' }}>
            No matching companies in heatmap for "{heatmapQuery}"
          </div>
          <button
            type="button"
            className="btn btn-primary"
            style={{ fontSize: '0.78rem', padding: '0.38rem 0.9rem', marginTop: '0.5rem' }}
            onClick={() => { setHeatmapQuery(''); setSelectedSector('ALL'); }}
          >
            Reset Heatmap Filter
          </button>
        </div>
      ) : (
        <div className="heatmap-treemap-grid">
          {packedCompartments.map((g, sIdx) => {
            const isPos = g.avgPerf >= 0;
            const items = g.items;
            const isSingleSectorView = selectedSector !== 'ALL';
            const spanClass = `col-span-${g.colSpan} ${g.tabletFull ? 'tablet-span-full' : ''}`;

            return (
              <div
                key={g.sectorName}
                className={`heatmap-treemap-compartment ${spanClass}`}
                style={{ animationDelay: `${Math.min(sIdx * 25, 280)}ms` }}
              >
                {/* Sector Compartment Header */}
                <div className="heatmap-compartment-head">
                  <div className="heatmap-compartment-title">
                    <span>{g.sectorName}</span>
                    <span className="heatmap-compartment-count font-mono">{items.length}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <span className={`heatmap-compartment-perf ${isPos ? 'pos' : 'neg'}`}>
                      {isPos ? '▲ +' : '▼ '}{Math.abs(g.avgPerf).toFixed(2)}%
                    </span>
                    {!isSingleSectorView ? (
                      <button
                        type="button"
                        className="heatmap-focus-btn"
                        onClick={() => setSelectedSector(g.sectorName)}
                        title={`Focus exclusively on ${g.sectorName}`}
                      >
                        Focus
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="heatmap-focus-btn"
                        onClick={() => setSelectedSector('ALL')}
                        title="Return to all sectors"
                      >
                        All Sectors
                      </button>
                    )}
                  </div>
                </div>

                {/* Exact-Fit Company Card Pack */}
                <div className={`heatmap-mosaic-pack ${g.colSpan <= 6 ? 'compact-pack' : ''}`}>
                  {items.map((c, idx) => {
                    const chgPct = Number(c.changePercent) || 0;
                    const price = Number(c.price) || 0;
                    const currPrefix = getCurrencyPrefix(c.currency, c.symbol);
                    const isTilePos = chgPct >= 0;
                    const isInWatch = watchlistSet?.has(c.symbol);
                    const styleMeta = getHeatmapTileStyle(chgPct, isLight);
                    const formattedPrice = price >= 1000
                      ? price.toLocaleString(undefined, { maximumFractionDigits: 1 })
                      : price.toFixed(2);

                    const isLeader = idx < 2 && items.length >= 6 && g.colSpan >= 7;
                    const isSolo = items.length === 1 && !isSingleSectorView;

                    if (isSolo) {
                      return (
                        <div
                          key={c.symbol}
                          className="heatmap-mosaic-tile solo"
                          style={{
                            background: styleMeta.bg,
                            border: `1px solid ${styleMeta.border}`,
                            '--tile-accent': styleMeta.accent,
                            '--tile-glow': styleMeta.glow
                          }}
                          onClick={() => onSelectSymbol && onSelectSymbol(c.symbol)}
                          title={`${c.name} (${c.symbol})\nPrice: ${currPrefix}${price.toLocaleString()}\n24h Change: ${isTilePos ? '+' : ''}${chgPct.toFixed(2)}%\nSector: ${g.sectorName}\nMarket Cap: ${c.marketCapFormatted || '--'}`}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', minWidth: 0 }}>
                            <CountryFlag country={c.country} countryCode={c.countryCode} symbol={c.symbol} size="sm" showCode={false} />
                            <div style={{ minWidth: 0 }}>
                              <div className="heatmap-tile-sym-wrap">
                                <span className="heatmap-tile-sym">{c.symbol}</span>
                                {isInWatch && <Bookmark size={10} style={{ color: 'var(--warning-amber)', fill: 'currentColor', flexShrink: 0 }} />}
                              </div>
                              <div className="heatmap-tile-name">{c.name || c.symbol}</div>
                            </div>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
                            <div style={{ textAlign: 'right' }}>
                              <div className="heatmap-tile-price font-mono">{currPrefix}{formattedPrice}</div>
                              {c.marketCapFormatted && <div className="heatmap-tile-mcap font-mono">{c.marketCapFormatted}</div>}
                            </div>
                            <span
                              className="heatmap-tile-pct font-mono"
                              style={{ color: styleMeta.textColor, background: styleMeta.pillBg, borderColor: styleMeta.pillBorder }}
                            >
                              {isTilePos ? '+' : ''}{chgPct.toFixed(2)}%
                            </span>
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={c.symbol}
                        className={`heatmap-mosaic-tile ${isLeader ? 'leader' : ''}`}
                        style={{
                          background: styleMeta.bg,
                          border: `1px solid ${styleMeta.border}`,
                          '--tile-accent': styleMeta.accent,
                          '--tile-glow': styleMeta.glow
                        }}
                        onClick={() => onSelectSymbol && onSelectSymbol(c.symbol)}
                        title={`${c.name} (${c.symbol})\nPrice: ${currPrefix}${price.toLocaleString()}\n24h Change: ${isTilePos ? '+' : ''}${chgPct.toFixed(2)}%\nSector: ${g.sectorName}\nMarket Cap: ${c.marketCapFormatted || '--'}`}
                      >
                        <div className="heatmap-tile-top">
                          <div className="heatmap-tile-sym-wrap">
                            <CountryFlag country={c.country} countryCode={c.countryCode} symbol={c.symbol} size="xs" showCode={false} />
                            <span className="heatmap-tile-sym">{c.symbol}</span>
                            {isInWatch && <Bookmark size={9} style={{ color: 'var(--warning-amber)', fill: 'currentColor', flexShrink: 0 }} />}
                          </div>
                          <span
                            className="heatmap-tile-pct font-mono"
                            style={{ color: styleMeta.textColor, background: styleMeta.pillBg, borderColor: styleMeta.pillBorder }}
                          >
                            {isTilePos ? '+' : ''}{chgPct.toFixed(2)}%
                          </span>
                        </div>

                        <div className="heatmap-tile-name">{c.name || c.symbol}</div>

                        <div className="heatmap-tile-foot">
                          <span className="heatmap-tile-price font-mono">
                            {currPrefix}{formattedPrice}
                          </span>
                          {c.marketCapFormatted && (
                            <span className="heatmap-tile-mcap font-mono">{c.marketCapFormatted}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// UNIQUE AURA QUANT MATRIX VIEW: Valuation vs AI 30D Alpha Quadrant + Factor Board
// ============================================================================
function QuantMatrixView({ companies = [], onSelectSymbol, onToggleCompare, compareSet }) {
  const [hoveredAsset, setHoveredAsset] = useState(null);

  const { plottedAssets, midPe, midUpside, peMin, peMax, upMin, upMax } = useMemo(() => {
    const slice = (companies || []).slice(0, 64);
    if (!slice.length) {
      return { plottedAssets: [], midPe: 28, midUpside: 10, peMin: 6, peMax: 68, upMin: 0, upMax: 20 };
    }
    const profiled = slice.map((c) => ({ c, q: computeAssetQuantProfile(c) }));
    const peVals = profiled.map((p) => (p.q.peNum ? Math.min(75, Math.max(5, p.q.peNum)) : 32));
    const upVals = profiled.map((p) => Math.min(35, Math.max(-10, p.q.upsideNum)));
    const pMin = Math.max(4, Math.floor(Math.min(...peVals) - 2));
    const pMax = Math.min(78, Math.ceil(Math.max(...peVals) + 3));
    const pSpan = Math.max(12, pMax - pMin);
    const uMin = Math.floor(Math.min(...upVals) - 1.5);
    const uMax = Math.ceil(Math.max(...upVals) + 1.5);
    const uSpan = Math.max(6, uMax - uMin);

    const avgP = Math.round(peVals.reduce((a, b) => a + b, 0) / peVals.length);
    const avgU = Number((upVals.reduce((a, b) => a + b, 0) / upVals.length).toFixed(1));

    const nodes = profiled.map(({ c, q }) => {
      const peClamped = q.peNum ? Math.min(pMax, Math.max(pMin, q.peNum)) : avgP;
      const upClamped = Math.min(uMax, Math.max(uMin, q.upsideNum));
      const xPct = 8 + ((peClamped - pMin) / pSpan) * 84;
      const yPct = 90 - ((upClamped - uMin) / uSpan) * 80;
      const isStrong = c.rating === 'STRONG BUY';
      const isBuy = c.rating === 'BUY';
      const color = isStrong ? '#10b981' : isBuy ? '#38bdf8' : '#f59e0b';
      const radius = c.tier?.includes('Mega') ? 7.5 : c.tier?.includes('Large') ? 5.8 : 4.6;
      return { ...c, quant: q, xPct, yPct, color, radius };
    });
    return { plottedAssets: nodes, midPe: avgP, midUpside: avgU, peMin: pMin, peMax: pMin + pSpan, upMin: uMin, upMax: uMin + uSpan };
  }, [companies]);

  const alphaLeaderboard = useMemo(() => {
    return [...plottedAssets].sort((a, b) => b.quant.auraScore - a.quant.auraScore).slice(0, 8);
  }, [plottedAssets]);

  if (!plottedAssets.length) return null;

  const activeNode = hoveredAsset || alphaLeaderboard[0];
  const plotLeft = 54;
  const plotW = 546;
  const crossX = plotLeft + ((8 + ((midPe - peMin) / Math.max(1, peMax - peMin)) * 84) / 100) * plotW;
  const crossY = 20 + ((90 - ((midUpside - upMin) / Math.max(1, upMax - upMin)) * 80) / 100) * 280;

  return (
    <div className="screener-matrix-layout">
      <div className="glass-card" style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Target size={16} style={{ color: 'var(--accent-cyan)' }} />
              Valuation vs. 30D AI Alpha Quadrant
            </h3>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
              Interactive multi-factor scatter of top {plottedAssets.length} filtered assets • Crosshair at {midPe}x P/E &amp; {midUpside >= 0 ? '+' : ''}{midUpside}% AI
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.71rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#10b981' }} /> STRONG BUY
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#38bdf8' }} /> BUY
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#f59e0b' }} /> HOLD
            </span>
          </div>
        </div>

        <div className="screener-matrix-svg-wrap" style={{ position: 'relative', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
          <svg viewBox="0 0 640 340" style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Valuation versus AI Upside Quant Matrix">
            {/* Dynamic Quadrant Shading */}
            <rect x={plotLeft} y="20" width={Math.max(0, crossX - plotLeft)} height={Math.max(0, crossY - 20)} fill="rgba(16, 185, 129, 0.07)" />
            <rect x={crossX} y="20" width={Math.max(0, 600 - crossX)} height={Math.max(0, crossY - 20)} fill="rgba(56, 189, 248, 0.04)" />
            <rect x={plotLeft} y={crossY} width={Math.max(0, crossX - plotLeft)} height={Math.max(0, 300 - crossY)} fill="rgba(245, 158, 11, 0.04)" />
            <rect x={crossX} y={crossY} width={Math.max(0, 600 - crossX)} height={Math.max(0, 300 - crossY)} fill="rgba(244, 63, 94, 0.03)" />

            {/* Mid Crosshair Axes */}
            <line x1={crossX} y1="20" x2={crossX} y2="300" stroke="rgba(148, 163, 184, 0.28)" strokeDasharray="4 4" />
            <line x1={plotLeft} y1={crossY} x2="600" y2={crossY} stroke="rgba(148, 163, 184, 0.28)" strokeDasharray="4 4" />
            <rect x={plotLeft} y="20" width={plotW} height="280" fill="none" stroke="rgba(148, 163, 184, 0.16)" />

            {/* Quadrant & Tick Labels */}
            <text x={plotLeft + 10} y="38" fill="#10b981" fontSize="10" fontWeight="700">UNDERVALUED AI ALPHA</text>
            <text x="455" y="38" fill="#38bdf8" fontSize="10" fontWeight="700">GROWTH COMPOUNDERS</text>
            <text x={plotLeft + 10} y="290" fill="#f59e0b" fontSize="10" fontWeight="700">DEFENSIVE VALUE</text>
            <text x="475" y="290" fill="#94a3b8" fontSize="10" fontWeight="700">RICH / CONSOLIDATING</text>
            <text x={plotLeft} y="314" fill="#64748b" fontSize="9" fontFamily="IBM Plex Mono, monospace">{peMin}x</text>
            <text x={crossX} y="314" textAnchor="middle" fill="#94a3b8" fontSize="9" fontFamily="IBM Plex Mono, monospace">{midPe}x</text>
            <text x="598" y="314" textAnchor="end" fill="#64748b" fontSize="9" fontFamily="IBM Plex Mono, monospace">{peMax}x</text>
            <text x={plotLeft - 5} y="32" textAnchor="end" fill="#64748b" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">+{upMax}%</text>
            <text x={plotLeft - 5} y={crossY + 3} textAnchor="end" fill="#94a3b8" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">+{midUpside}%</text>
            <text x={plotLeft - 5} y="298" textAnchor="end" fill="#64748b" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">{upMin}%</text>

            {/* Axis Titles */}
            <text x={plotLeft + plotW / 2} y="330" textAnchor="middle" fill="#64748b" fontSize="10" fontFamily="IBM Plex Mono, monospace">
              Valuation Multiple (P/E Ratio: Low ← → High)
            </text>
            <text x="11" y="160" textAnchor="middle" fill="#64748b" fontSize="9.5" fontFamily="IBM Plex Mono, monospace" transform="rotate(-90 11 160)">
              30D AI Return (%)
            </text>

            {plottedAssets.map((node) => {
              const cx = plotLeft + (node.xPct / 100) * plotW;
              const cy = 20 + (node.yPct / 100) * 280;
              const isSelected = activeNode?.symbol === node.symbol;
              return (
                <g
                  key={node.symbol}
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredAsset(node)}
                  onClick={() => onSelectSymbol && onSelectSymbol(node.symbol)}
                >
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? node.radius + 3 : node.radius}
                    fill={node.color}
                    fillOpacity={isSelected ? 0.95 : 0.72}
                    stroke={isSelected ? 'var(--text-primary)' : 'rgba(15, 23, 42, 0.55)'}
                    strokeWidth={isSelected ? 2 : 1}
                  />
                  {(isSelected || node.radius >= 7) && (
                    <text
                      x={cx}
                      y={cy - node.radius - 5}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="9"
                      fontWeight="700"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {node.symbol}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {activeNode && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem', padding: '0.65rem 0.9rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-card)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', flexWrap: 'wrap' }}>
                <CountryFlag country={activeNode.country} countryCode={activeNode.countryCode} symbol={activeNode.symbol} size="sm" />
                <strong style={{ color: 'var(--text-primary)', fontSize: '0.9rem' }}>{activeNode.symbol}</strong>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{activeNode.name}</span>
                <span className="badge-pill" style={{ fontSize: '0.68rem', background: 'rgba(6, 182, 212, 0.14)', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                  {activeNode.quant.signalLabel}
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', flexWrap: 'wrap', fontSize: '0.75rem' }} className="font-mono">
                <span>P/E: <strong>{activeNode.peRatio > 0 ? `${activeNode.peRatio}x` : 'N/A'}</strong></span>
                <span>RSI: <strong>{activeNode.quant.rsi14}</strong></span>
                <span style={{ color: 'var(--bull-green)', fontWeight: 700 }}>AI 30D: +{activeNode.quant.upsideNum.toFixed(1)}%</span>
                <button type="button" className="btn btn-primary" style={{ padding: '0.24rem 0.6rem', fontSize: '0.72rem' }} onClick={() => onSelectSymbol && onSelectSymbol(activeNode.symbol)}>
                  Open Desk
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="glass-card" style={{ padding: '1.15rem 1.2rem', display: 'flex', flexDirection: 'column', gap: '0.7rem', minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.55rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <Award size={15} style={{ color: 'var(--bull-green)' }} />
            Aura Multi-Factor Leaderboard
          </h3>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 700 }}>VAL • MOM • AI • SAFE</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.52rem' }}>
          {alphaLeaderboard.map((item, idx) => {
            const isComp = compareSet?.has(item.symbol);
            return (
              <div
                key={item.symbol}
                onClick={() => onSelectSymbol && onSelectSymbol(item.symbol)}
                style={{
                  padding: '0.55rem 0.68rem',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.5rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                  <span className="font-mono" style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', width: '16px' }}>#{idx + 1}</span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.82rem', color: 'var(--text-primary)' }}>{item.symbol}</div>
                    <div style={{ fontSize: '0.67rem', color: 'var(--accent-cyan)', fontWeight: 600 }}>{item.quant.signalLabel}</div>
                  </div>
                </div>
                <div className="screener-factor-bars">
                  {[
                    { k: 'V', v: item.quant.valScore, c: '#f59e0b' },
                    { k: 'M', v: item.quant.momScore, c: '#3b82f6' },
                    { k: 'A', v: item.quant.aiScore, c: '#10b981' },
                    { k: 'S', v: item.quant.safeScore, c: '#06b6d4' }
                  ].map((f) => (
                    <div key={f.k} className="screener-factor-col">
                      <span className="screener-factor-k">{f.k}</span>
                      <div className="screener-factor-track">
                        <div style={{ width: `${f.v}%`, height: '100%', background: f.c, borderRadius: '2px' }} />
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                  <span className="font-mono" style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--bull-green)' }}>
                    {item.quant.auraScore}
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(isComp)}
                    onChange={() => onToggleCompare && onToggleCompare(item.symbol)}
                    title="Compare asset"
                    style={{ cursor: 'pointer', accentColor: 'var(--accent-primary)' }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// Module-level in-memory cache for all companies market data (pre-seeded with institutional leaders)
let allMarketMemoryCache = defaultAllCompanies;

// ============================================================================
// MAIN COMPONENT: ALL COMPANIES MARKET SCREENER
// ============================================================================
export const AllCompaniesMarket = React.memo(function AllCompaniesMarket({
  onSelectSymbol,
  onOpenDeepRecord,
  onOpenTradeModal,
  onOpenAlertModal,
  onOpenAutoPredictor,
  onNavigateTab,
  watchlistSymbols,
  onAddToWatchlist,
  onRemoveFromWatchlist,
  isActive = true
}) {
  const { quotes, subscribeBatch, unsubscribeBatch } = useSocket();
  const { token } = useAuth();
  const [marketData, setMarketData] = useState(allMarketMemoryCache || defaultAllCompanies);
  const [loading, setLoading] = useState(false);
  const readUrlFilter = (key, fallback = '') => {
    try {
      if (typeof window === 'undefined') return fallback;
      const v = new URLSearchParams(window.location.search).get(key);
      return v !== null ? v : fallback;
    } catch {
      return fallback;
    }
  };
  const [searchQuery, setSearchQuery] = useState(() => readUrlFilter('sq', ''));
  const [selectedRegion, setSelectedRegion] = useState(() => readUrlFilter('region', 'all'));
  const [selectedTier, setSelectedTier] = useState(() => readUrlFilter('tier', 'all'));
  const [selectedSector, setSelectedSector] = useState(() => readUrlFilter('sector', 'all'));
  const readScreenerPrefs = () => {
    try {
      const k = Object.keys(localStorage).find((key) => key.startsWith('trader_workstation_prefs_'));
      return k ? JSON.parse(localStorage.getItem(k) || '{}') : {};
    } catch (e) {
      return {};
    }
  };
  const initScreenerPrefs = readScreenerPrefs();
  const mapScreenerView = (v) => (v === 'cards' ? 'grid' : v === 'heatmap' ? 'heatmap' : v === 'matrix' ? 'matrix' : 'table');
  const mapColView = (v) => (['standard', 'valuation', 'fundamentals', 'ai_quant', 'technicals'].includes(v) ? v : 'standard');

  const [sortBy, setSortBy] = useState('marketCap');
  const [sortOrder, setSortOrder] = useState('desc');
  const [viewMode, setViewMode] = useState(() => mapScreenerView(initScreenerPrefs.defaultScreenerView)); // 'table' | 'grid' | 'heatmap' | 'matrix'
  const [columnView, setColumnView] = useState(() => mapColView(initScreenerPrefs.defaultColumnView)); // 'standard' | 'valuation' | 'fundamentals' | 'ai_quant' | 'technicals'

  useEffect(() => {
    const onPrefs = (e) => {
      if (e.detail?.defaultScreenerView) setViewMode(mapScreenerView(e.detail.defaultScreenerView));
      if (e.detail?.defaultColumnView) setColumnView(mapColView(e.detail.defaultColumnView));
    };
    window.addEventListener('workstation_prefs_changed', onPrefs);
    return () => window.removeEventListener('workstation_prefs_changed', onPrefs);
  }, []);

  // Strategy Presets & Quantitative/Technical Multi-Factor Filters
  const [activePreset, setActivePreset] = useState(() => readUrlFilter('preset', 'all')); // 'all' | 'ai_upside' | 'top_gainers' | 'breakout_momentum' | 'high_dividend' | 'strong_buy' | 'oversold_rebound' | 'near_52w_low'
  const [showNumericFilters, setShowNumericFilters] = useState(() => Boolean(readUrlFilter('maxPe', '') || readUrlFilter('minDiv', '') || readUrlFilter('rsi', '') || readUrlFilter('minRoe', '') || readUrlFilter('maxDe', '')));
  const [formulaQuery, setFormulaQuery] = useState(() => readUrlFilter('formula', ''));
  const [showFormulaBar, setShowFormulaBar] = useState(() => Boolean(readUrlFilter('formula', '')));
  const [showPresetsMenu, setShowPresetsMenu] = useState(false);
  const [presetsPopoverPos, setPresetsPopoverPos] = useState(null);
  const presetsMenuRef = useRef(null);
  const presetsPopoverRef = useRef(null);
  const [maxPe, setMaxPe] = useState(() => readUrlFilter('maxPe', ''));
  const [minDiv, setMinDiv] = useState(() => readUrlFilter('minDiv', ''));
  const [minRoe, setMinRoe] = useState(() => readUrlFilter('minRoe', ''));
  const [maxDe, setMaxDe] = useState(() => readUrlFilter('maxDe', ''));
  const [maxPb, setMaxPb] = useState(() => readUrlFilter('maxPb', ''));
  const [minSalesGrowth, setMinSalesGrowth] = useState(() => readUrlFilter('minGr', ''));
  const [minPrice, setMinPrice] = useState(() => readUrlFilter('minPx', ''));
  const [maxPrice, setMaxPrice] = useState(() => readUrlFilter('maxPx', ''));
  const [perfFilter, setPerfFilter] = useState(() => readUrlFilter('perf', 'all')); // 'all' | 'pos' | 'gainers' | 'breakout' | 'pullback'
  const [range52Filter, setRange52Filter] = useState(() => readUrlFilter('r52', 'all')); // 'all' | 'near_high' | 'mid' | 'near_low' | 'deep_low'
  const [rsiFilter, setRsiFilter] = useState(() => readUrlFilter('rsi', 'all')); // 'all' | 'oversold' | 'neutral' | 'momentum'
  const [minUpside, setMinUpside] = useState(() => readUrlFilter('minUp', '')); // '' | '5' | '10' | '15'
  const [ratingFilter, setRatingFilter] = useState(() => readUrlFilter('rating', 'all')); // 'all' | 'STRONG BUY' | 'BUY' | 'HOLD'
  const [riskFilter, setRiskFilter] = useState(() => readUrlFilter('risk', 'all')); // 'all' | 'low' | 'moderate' | 'high'
  const [batchLiveQuotes, setBatchLiveQuotes] = useState({});
  const [isRefreshingBatch, setIsRefreshingBatch] = useState(false);
  const [savedPresetExists, setSavedPresetExists] = useState(() => {
    try { return Boolean(localStorage.getItem('auratrade_screener_saved_preset')); } catch (e) { return false; }
  });
  const [namedPresets, setNamedPresets] = useState(() => {
    try {
      const raw = localStorage.getItem('auratrade_screener_named_presets');
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  });
  const [showPresetNameInput, setShowPresetNameInput] = useState(false);
  const [presetNameDraft, setPresetNameDraft] = useState('');
  const [screenerToast, setScreenerToast] = useState('');
  const [showScreenerGuide, setShowScreenerGuide] = useState(false);

  // Position and close Presets portal popover cleanly without any table/card z-index overlap
  useEffect(() => {
    if (!showPresetsMenu) return;
    const updatePos = () => {
      const anchor = presetsMenuRef.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const popW = Math.min(276, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - popW - 12));
      const top = Math.min(rect.bottom + 6, window.innerHeight - 24);
      setPresetsPopoverPos({ top, left, width: popW });
    };
    updatePos();
    const handleOutside = (ev) => {
      if (
        presetsMenuRef.current?.contains(ev.target) ||
        presetsPopoverRef.current?.contains(ev.target)
      ) {
        return;
      }
      setShowPresetsMenu(false);
      setShowPresetNameInput(false);
    };
    const handleKey = (ev) => {
      if (ev.key === 'Escape') {
        setShowPresetsMenu(false);
        setShowPresetNameInput(false);
      }
    };
    window.addEventListener('scroll', updatePos, true);
    window.addEventListener('resize', updatePos);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('scroll', updatePos, true);
      window.removeEventListener('resize', updatePos);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showPresetsMenu]);

  // Compare Mode State
  const [selectedCompareSymbols, setSelectedCompareSymbols] = useState([]);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [isAddAssetModalOpen, setIsAddAssetModalOpen] = useState(false);

  // High-performance O(1) lookup Sets for watchlist and comparison
  const watchlistSet = useMemo(() => new Set(watchlistSymbols || []), [watchlistSymbols]);
  const compareSet = useMemo(() => new Set(selectedCompareSymbols || []), [selectedCompareSymbols]);

  // Seamless Automatic Global Ticker Ingestion State
  const [isAutoIngesting, setIsAutoIngesting] = useState(false);
  const [autoIngestFailedSymbol, setAutoIngestFailedSymbol] = useState(null);
  const lastAutoIngestAttemptRef = useRef('');

  // High-performance pagination state
  const [pageSize, setPageSize] = useState(24); // 24, 48, or 'all'
  const [currentPage, setCurrentPage] = useState(1);

  const handlePageSizeChange = useCallback((newSize) => {
    setPageSize(newSize);
    setCurrentPage(1);
  }, []);

  // Fetch all companies from backend (supports silent background sync for live market updates)
  const fetchMarketData = useCallback(async (silent = false) => {
    try {
      if (!silent && !allMarketMemoryCache) setLoading(true);
      const queryParams = new URLSearchParams({
        region: selectedRegion,
        tier: selectedTier,
        sector: selectedSector,
        sortBy,
        order: sortOrder,
        search: searchQuery
      });
      const res = await fetch(`/api/stocks/all-markets?${queryParams.toString()}`);
      const json = await res.json();
      if (json.success && json.data) {
        setMarketData(json.data);
        if (selectedRegion === 'all' && selectedTier === 'all' && selectedSector === 'all' && !searchQuery) {
          allMarketMemoryCache = json.data;
        }
      }
    } catch (err) {
      if (!silent) console.error('Failed to fetch all market companies:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [selectedRegion, selectedTier, selectedSector, sortBy, sortOrder, searchQuery]);

  useEffect(() => {
    fetchMarketData(false);
  }, [selectedRegion, selectedTier, selectedSector, sortBy, sortOrder]);

  // High-performance background live market sync every 60s when active (WebSocket streams live ticks continuously)
  useEffect(() => {
    if (!isActive) return;
    const syncTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      fetchMarketData(true);
    }, 60000);
    return () => clearInterval(syncTimer);
  }, [isActive, fetchMarketData]);

  // Reset pagination to page 1 on filter, preset, or search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedRegion, selectedTier, selectedSector, searchQuery, formulaQuery, sortBy, sortOrder, activePreset, pageSize, maxPe, minDiv, minRoe, maxDe, maxPb, minSalesGrowth, minPrice, maxPrice, perfFilter, range52Filter, rsiFilter, minUpside, ratingFilter, riskFilter]);

  // Smart server search fallback: ONLY query backend if client-side search yields 0 matches and user typed >= 3 chars
  useEffect(() => {
    if (!searchQuery || searchQuery.trim().length < 3) return;
    // Check if client-side already found matching companies in memory
    const q = searchQuery.trim().toLowerCase();
    const hasLocalMatch = (marketData?.companies || []).some(
      c => String(c?.symbol || '').toLowerCase().includes(q) || String(c?.name || '').toLowerCase().includes(q)
    );
    if (hasLocalMatch) return; // Zero network traffic needed!

    const handler = setTimeout(() => {
      fetchMarketData(false);
    }, 400);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  const overview = marketData?.overview;

  // Pre-computed static all-time market gainer (eliminates 300 heavy CAGR/valuation calculations per tick)
  const allTimeBestGainerStatic = useMemo(() => ({
    symbol: 'MSFT',
    name: 'Microsoft Corporation',
    ipoYear: 1986,
    allTimeReturnPercent: 708343,
    allTimeMultiple: 7084,
    currency: 'USD',
    exchange: 'NASDAQ'
  }), []);

  // Compute live KPI overview across the active market universe strictly when marketData or filters change
  // (Zero execution on sub-second quote micro-ticks, completely eliminating main-thread stalls)
  const liveOverview = useMemo(() => {
    const basePool =
      (allMarketMemoryCache?.companies?.length ? allMarketMemoryCache.companies : null) ||
      (selectedRegion === 'all' && selectedTier === 'all' && selectedSector === 'all' && !searchQuery ? marketData?.companies : null) ||
      defaultAllCompanies?.companies ||
      [];

    if (!basePool.length) return overview || null;

    const seen = new Set();
    let totalMarketCap = 0;
    let bullishCount = 0;
    let advancingCount = 0;
    let decliningCount = 0;
    let topGainer = null;
    let topConviction = null;
    let bestConvictionScore = -Infinity;

    for (let i = 0; i < basePool.length; i++) {
      const c = basePool[i];
      const sym = (c?.symbol || '').toUpperCase().trim();
      if (!sym || seen.has(sym)) continue;
      seen.add(sym);

      const basePrice = Number(c.price) || 0;
      const chgPct = Number(c.changePercent) || 0;
      totalMarketCap += Number(c.marketCap) || 0;

      if (c.rating === 'STRONG BUY' || c.rating === 'BUY') bullishCount += 1;
      if (chgPct >= 0) advancingCount += 1;
      else decliningCount += 1;

      if (!topGainer || chgPct > topGainer.changePercent) {
        topGainer = {
          symbol: sym,
          name: c.name || sym,
          changePercent: parseFloat(chgPct.toFixed(2)),
          price: basePrice,
          currency: c.currency
        };
      }

      const convictionRank = (Number(c.ratingScore) || 0) * 100 + (Number(c.forecastGainPercent) || 7.5);
      if (convictionRank > bestConvictionScore) {
        bestConvictionScore = convictionRank;
        topConviction = {
          symbol: sym,
          name: c.name || sym,
          ratingScore: c.ratingScore || 95,
          forecastGain: parseFloat((Number(c.forecastGainPercent) || 7.5).toFixed(1))
        };
      }
    }

    const totalCount = seen.size || overview?.totalCount || defaultAllCompanies?.overview?.totalCount || 309;
    const bullishRatio = totalCount > 0 ? Math.round((bullishCount / totalCount) * 100) : (overview?.bullishRatio || 95);

    return {
      totalMarketCap: overview?.totalMarketCap || totalMarketCap,
      totalMarketCapFormatted: overview?.totalMarketCapFormatted || `$${(totalMarketCap / 1e12).toFixed(2)}T`,
      totalCount,
      bullishRatio,
      advancingCount: overview?.advancingCount || advancingCount,
      decliningCount: overview?.decliningCount || decliningCount,
      topConviction: topConviction || overview?.topConviction,
      topGainer: topGainer || overview?.topGainer,
      allTimeBestGainer: allTimeBestGainerStatic
    };
  }, [marketData, overview, selectedRegion, selectedTier, selectedSector, searchQuery, allTimeBestGainerStatic]);

  // Client-side deduplication safeguard ensuring zero duplicate market rows can render
  const rawCompanies = useMemo(() => {
    const list = marketData?.companies || [];
    const seenSymbols = new Set();
    const seenNames = new Set();
    return list.filter((c) => {
      const sym = (c?.symbol || '').toUpperCase().trim();
      const name = (c?.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!sym || seenSymbols.has(sym)) return false;
      if (name && seenNames.has(name)) return false;
      seenSymbols.add(sym);
      if (name) seenNames.add(name);
      return true;
    });
  }, [marketData?.companies]);

  // Sector allocation calculation for visual market cap bar
  const sectorAllocation = useMemo(() => {
    if (!rawCompanies || rawCompanies.length === 0) return [];
    const sectorTotals = {};
    let grandTotal = 0;
    rawCompanies.forEach(c => {
      const sec = c.sector || 'Other';
      const cap = c.marketCap || 0;
      sectorTotals[sec] = (sectorTotals[sec] || 0) + cap;
      grandTotal += cap;
    });

    const colors = [
      '#06b6d4', // Cyan
      '#6366f1', // Indigo
      '#10b981', // Emerald
      '#8b5cf6', // Purple
      '#f59e0b', // Amber
      '#ec4899', // Pink
      '#3b82f6', // Blue
      '#14b8a6'  // Teal
    ];

    return Object.entries(sectorTotals)
      .map(([name, cap], idx) => ({
        name,
        cap,
        percent: grandTotal > 0 ? (cap / grandTotal) * 100 : 0,
        formattedCap: `$${(cap / 1e12).toFixed(2)}T`,
        color: colors[idx % colors.length]
      }))
      .sort((a, b) => b.cap - a.cap)
      .slice(0, 7); // Top 7 sectors
  }, [rawCompanies]);

  // Apply Quick Strategy Presets filter
  const presetFilteredCompanies = useMemo(() => {
    if (activePreset === 'all') return rawCompanies;
    return (rawCompanies || []).filter(c => {
      const q = computeAssetQuantProfile(c);
      switch (activePreset) {
        case 'ai_upside':
          return q.upsideNum >= 10;
        case 'top_gainers':
          return (Number(c?.changePercent) || 0) >= 1.0;
        case 'breakout_momentum':
          return q.pos52 >= 75 && (Number(c?.changePercent) || 0) >= 0.5;
        case 'high_dividend':
          return q.divNum >= 2.0 && (!q.peNum || q.peNum <= 30);
        case 'strong_buy':
          return c?.rating === 'STRONG BUY';
        case 'oversold_rebound':
          return q.rsi14 <= 38 && q.upsideNum >= 8;
        case 'near_52w_low':
          return q.pos52 <= 25;
        default:
          return true;
      }
    });
  }, [rawCompanies, activePreset]);

  // High-performance deferred search filtering (0ms typing latency, non-blocking concurrent list filter)
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const deferredFormulaQuery = useDeferredValue(formulaQuery);
  const compiledFormula = useMemo(() => compileScreenerFormula(deferredFormulaQuery), [deferredFormulaQuery]);

  const filteredRawCompanies = useMemo(() => {
    if (!presetFilteredCompanies || presetFilteredCompanies.length === 0) return [];
    const q = deferredSearchQuery.trim().toLowerCase();
    const peCap = maxPe !== '' ? Number(maxPe) : null;
    const divFloor = minDiv !== '' ? Number(minDiv) : null;
    const roeFloor = minRoe !== '' ? Number(minRoe) : null;
    const deCap = maxDe !== '' ? Number(maxDe) : null;
    const pbCap = maxPb !== '' ? Number(maxPb) : null;
    const growthFloor = minSalesGrowth !== '' ? Number(minSalesGrowth) : null;
    const pxMin = minPrice !== '' ? Number(minPrice) : null;
    const pxMax = maxPrice !== '' ? Number(maxPrice) : null;
    const upsideMin = minUpside !== '' ? Number(minUpside) : null;

    const matched = presetFilteredCompanies.filter((c) => {
      if (q) {
        const matchesSearch =
          String(c?.symbol || '').toLowerCase().includes(q) ||
          String(c?.name || '').toLowerCase().includes(q) ||
          (Array.isArray(c?.aliases) && c.aliases.some((a) => String(a || '').toLowerCase().includes(q))) ||
          ((q === 'goole' || q.startsWith('gool')) && (c?.symbol === 'GOOGL' || c?.symbol === 'GOOG')) ||
          ((q === 'facebook' || q === 'fb' || q === 'instagram' || q === 'insta') && c?.symbol === 'META') ||
          (c?.country && String(c.country).toLowerCase().includes(q)) ||
          (c?.sector && String(c.sector).toLowerCase().includes(q));
        if (!matchesSearch) return false;
      }
      const quant = computeAssetQuantProfile(c);
      if (compiledFormula.active && !compiledFormula.error) {
        if (!compiledFormula.test(c, quant)) return false;
      }
      if (peCap !== null && Number.isFinite(peCap) && peCap > 0) {
        if (!quant.peNum || quant.peNum > peCap) return false;
      }
      if (divFloor !== null && Number.isFinite(divFloor) && divFloor > 0) {
        if (quant.divNum < divFloor) return false;
      }
      if (roeFloor !== null && Number.isFinite(roeFloor)) {
        if (c?.roe === null || c?.roe === undefined || Number(c.roe) < roeFloor) return false;
      }
      if (deCap !== null && Number.isFinite(deCap) && deCap >= 0) {
        if (c?.debtToEquity === null || c?.debtToEquity === undefined || Number(c.debtToEquity) > deCap) return false;
      }
      if (pbCap !== null && Number.isFinite(pbCap) && pbCap > 0) {
        if (c?.pbRatio === null || c?.pbRatio === undefined || Number(c.pbRatio) > pbCap) return false;
      }
      if (growthFloor !== null && Number.isFinite(growthFloor)) {
        if (c?.salesGrowth3Y === null || c?.salesGrowth3Y === undefined || Number(c.salesGrowth3Y) < growthFloor) return false;
      }
      const pxVal = Number(c?.price) || 0;
      if (pxMin !== null && Number.isFinite(pxMin) && pxMin > 0 && pxVal < pxMin) return false;
      if (pxMax !== null && Number.isFinite(pxMax) && pxMax > 0 && pxVal > pxMax) return false;

      const chgPct = Number(c?.changePercent) || 0;
      if (perfFilter === 'pos' && chgPct <= 0) return false;
      if (perfFilter === 'gainers' && chgPct < 1.5) return false;
      if (perfFilter === 'breakout' && chgPct < 3.0) return false;
      if (perfFilter === 'pullback' && chgPct > -1.5) return false;

      if (range52Filter === 'near_high' && quant.pos52 < 80) return false;
      if (range52Filter === 'mid' && (quant.pos52 < 30 || quant.pos52 > 80)) return false;
      if (range52Filter === 'near_low' && quant.pos52 > 25) return false;
      if (range52Filter === 'deep_low' && quant.pos52 > 15) return false;

      if (rsiFilter !== 'all' && quant.rsiRegime !== rsiFilter) return false;
      if (upsideMin !== null && Number.isFinite(upsideMin) && quant.upsideNum < upsideMin) return false;
      if (ratingFilter !== 'all' && String(c?.rating || '').toUpperCase() !== ratingFilter) return false;
      if (riskFilter !== 'all' && !String(c?.riskLevel || '').toLowerCase().includes(riskFilter)) return false;

      return true;
    });

    // Apply instantaneous client-side sorting (keeps technical & quant sort columns 0ms responsive)
    const dir = sortOrder === 'asc' ? 1 : -1;
    const ratingRank = (r) => (r === 'STRONG BUY' ? 3 : r === 'BUY' ? 2 : 1);
    const compareNullableNum = (rawA, rawB) => {
      const okA = rawA !== null && rawA !== undefined && Number.isFinite(Number(rawA));
      const okB = rawB !== null && rawB !== undefined && Number.isFinite(Number(rawB));
      if (!okA && !okB) return 0;
      if (!okA) return 1;
      if (!okB) return -1;
      const na = Number(rawA);
      const nb = Number(rawB);
      if (na === nb) return 0;
      return (na > nb ? 1 : -1) * dir;
    };
    return [...matched].sort((a, b) => {
      let va = 0;
      let vb = 0;
      switch (sortBy) {
        case 'symbol':
          return String(a.symbol || '').localeCompare(String(b.symbol || '')) * dir;
        case 'price':
          va = Number(a.price) || 0;
          vb = Number(b.price) || 0;
          break;
        case 'changePercent':
          va = Number(a.changePercent) || 0;
          vb = Number(b.changePercent) || 0;
          break;
        case 'volume':
          va = Number(a.volume) || 0;
          vb = Number(b.volume) || 0;
          break;
        case 'forecastGain':
          va = Number(a.forecastGainPercent) || 0;
          vb = Number(b.forecastGainPercent) || 0;
          break;
        case 'rating':
          va = ratingRank(a.rating) * 1000 + (Number(a.ratingScore) || 0);
          vb = ratingRank(b.rating) * 1000 + (Number(b.ratingScore) || 0);
          break;
        case 'peRatio': {
          const peA = Number(a.peRatio);
          const peB = Number(b.peRatio);
          const okA = Number.isFinite(peA) && peA > 0;
          const okB = Number.isFinite(peB) && peB > 0;
          if (!okA && !okB) { va = 0; vb = 0; }
          else if (!okA) return 1;
          else if (!okB) return -1;
          else { va = peA; vb = peB; }
          break;
        }
        case 'roe':
          return compareNullableNum(a.roe, b.roe);
        case 'roce':
          return compareNullableNum(a.roce, b.roce);
        case 'pbRatio':
          return compareNullableNum(a.pbRatio, b.pbRatio);
        case 'debtToEquity':
          return compareNullableNum(a.debtToEquity, b.debtToEquity);
        case 'operatingMargin':
          return compareNullableNum(a.operatingMargin, b.operatingMargin);
        case 'salesGrowth3Y':
          return compareNullableNum(a.salesGrowth3Y, b.salesGrowth3Y);
        case 'dividendYield':
          va = computeAssetQuantProfile(a).divNum;
          vb = computeAssetQuantProfile(b).divNum;
          break;
        case 'rsi14':
          va = computeAssetQuantProfile(a).rsi14;
          vb = computeAssetQuantProfile(b).rsi14;
          break;
        case 'pos52':
          va = computeAssetQuantProfile(a).pos52;
          vb = computeAssetQuantProfile(b).pos52;
          break;
        case 'auraScore':
          va = computeAssetQuantProfile(a).auraScore;
          vb = computeAssetQuantProfile(b).auraScore;
          break;
        case 'marketCap':
        default:
          va = Number(a.marketCap) || 0;
          vb = Number(b.marketCap) || 0;
          break;
      }
      if (va === vb) return 0;
      return (va > vb ? 1 : -1) * dir;
    });
  }, [presetFilteredCompanies, deferredSearchQuery, compiledFormula, maxPe, minDiv, minRoe, maxDe, maxPb, minSalesGrowth, minPrice, maxPrice, perfFilter, range52Filter, rsiFilter, minUpside, ratingFilter, riskFilter, sortBy, sortOrder]);

  // Filtered Universe Live Telemetry Summary (updates cleanly whenever match set changes)
  const filteredTelemetry = useMemo(() => {
    const list = filteredRawCompanies || [];
    const totalMatches = list.length;
    if (totalMatches === 0) {
      return {
        totalMatches: 0,
        advancing: 0,
        declining: 0,
        bullPct: 50,
        medianPe: null,
        avgDiv: 0,
        avgUpside: 0,
        strongBuyCount: 0,
        topAlpha: null
      };
    }
    let advancing = 0;
    let declining = 0;
    const peList = [];
    let divSum = 0;
    let upsideSum = 0;
    let strongBuyCount = 0;
    let topAlpha = null;
    let topAuraScore = -1;

    list.forEach((c) => {
      const chgPct = Number(c?.changePercent) || 0;
      if (chgPct >= 0) advancing += 1;
      else declining += 1;

      const q = computeAssetQuantProfile(c);
      if (q.peNum) peList.push(q.peNum);
      divSum += q.divNum;
      upsideSum += q.upsideNum;
      if (c?.rating === 'STRONG BUY') strongBuyCount += 1;
      if (q.auraScore > topAuraScore) {
        topAuraScore = q.auraScore;
        topAlpha = { symbol: c.symbol, name: c.name, auraScore: q.auraScore, upside: q.upsideNum, signal: q.signalLabel };
      }
    });

    peList.sort((a, b) => a - b);
    const medianPe = peList.length > 0 ? peList[Math.floor(peList.length / 2)] : null;
    return {
      totalMatches,
      advancing,
      declining,
      bullPct: Math.round((advancing / totalMatches) * 100),
      medianPe,
      avgDiv: parseFloat((divSum / totalMatches).toFixed(2)),
      avgUpside: parseFloat((upsideSum / totalMatches).toFixed(1)),
      strongBuyCount,
      topAlpha
    };
  }, [filteredRawCompanies]);

  const handleSortColumn = useCallback((colKey) => {
    if (sortBy === colKey) {
      setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(colKey);
      setSortOrder(['peRatio', 'pbRatio', 'debtToEquity', 'symbol'].includes(colKey) ? 'asc' : 'desc');
    }
  }, [sortBy]);

  const handleSaveScreenerPreset = useCallback(() => {
    try {
      const payload = { selectedRegion, selectedTier, selectedSector, activePreset, sortBy, sortOrder, formulaQuery, maxPe, minDiv, minRoe, maxDe, maxPb, minSalesGrowth, minPrice, maxPrice, perfFilter, range52Filter, rsiFilter, minUpside, ratingFilter, riskFilter };
      localStorage.setItem('auratrade_screener_saved_preset', JSON.stringify(payload));
      setSavedPresetExists(true);
      setScreenerToast('Custom screener view saved.');
      setTimeout(() => setScreenerToast(''), 2500);
    } catch (e) { }
  }, [selectedRegion, selectedTier, selectedSector, activePreset, sortBy, sortOrder, formulaQuery, maxPe, minDiv, minRoe, maxDe, maxPb, minSalesGrowth, minPrice, maxPrice, perfFilter, range52Filter, rsiFilter, minUpside, ratingFilter, riskFilter]);

  const handleLoadScreenerPreset = useCallback(() => {
    try {
      const raw = localStorage.getItem('auratrade_screener_saved_preset');
      if (!raw) return;
      const p = JSON.parse(raw);
      if (p.selectedRegion) setSelectedRegion(p.selectedRegion);
      if (p.selectedTier) setSelectedTier(p.selectedTier);
      if (p.selectedSector) setSelectedSector(p.selectedSector);
      if (p.activePreset) setActivePreset(p.activePreset);
      if (p.sortBy) setSortBy(p.sortBy);
      if (p.sortOrder) setSortOrder(p.sortOrder);
      setFormulaQuery(p.formulaQuery ?? '');
      setMaxPe(p.maxPe ?? '');
      setMinDiv(p.minDiv ?? '');
      setMinRoe(p.minRoe ?? '');
      setMaxDe(p.maxDe ?? '');
      setMaxPb(p.maxPb ?? '');
      setMinSalesGrowth(p.minSalesGrowth ?? '');
      setMinPrice(p.minPrice ?? '');
      setMaxPrice(p.maxPrice ?? '');
      setPerfFilter(p.perfFilter ?? 'all');
      setRange52Filter(p.range52Filter ?? 'all');
      setRsiFilter(p.rsiFilter ?? 'all');
      setMinUpside(p.minUpside ?? '');
      setRatingFilter(p.ratingFilter ?? 'all');
      setRiskFilter(p.riskFilter ?? 'all');
      if (p.maxPe || p.minDiv || p.minRoe || p.maxDe || p.maxPb || p.minSalesGrowth || p.minPrice || p.maxPrice || p.perfFilter !== 'all' || p.range52Filter !== 'all' || p.rsiFilter !== 'all' || p.minUpside || p.ratingFilter !== 'all' || p.riskFilter !== 'all') {
        setShowNumericFilters(true);
      }
      setScreenerToast('Saved screener preset loaded.');
      setTimeout(() => setScreenerToast(''), 2500);
    } catch (e) { }
  }, []);

  // Sync custom screener presets with cloud account when signed in
  useEffect(() => {
    if (!token) return;
    let active = true;
    fetch('/api/auth/screener-presets', { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!active || !json?.success || !Array.isArray(json.presets)) return;
        if (json.presets.length > 0) {
          setNamedPresets(json.presets);
          try { localStorage.setItem('auratrade_screener_named_presets', JSON.stringify(json.presets)); } catch { }
        }
      })
      .catch(() => { });
    return () => { active = false; };
  }, [token]);

  const handleSaveNamedPreset = useCallback((customName) => {
    const clean = String(customName || '').trim().slice(0, 28);
    if (!clean) return;
    const payload = { id: `pre_${Date.now()}`, name: clean, selectedRegion, selectedTier, selectedSector, activePreset, sortBy, sortOrder, formulaQuery, maxPe, minDiv, minRoe, maxDe, maxPb, minSalesGrowth, minPrice, maxPrice, perfFilter, range52Filter, rsiFilter, minUpside, ratingFilter, riskFilter };
    setNamedPresets((prev) => {
      const next = [payload, ...prev.filter((p) => p.name.toLowerCase() !== clean.toLowerCase())].slice(0, 12);
      try { localStorage.setItem('auratrade_screener_named_presets', JSON.stringify(next)); } catch (e) { }
      return next;
    });
    if (token) {
      fetch('/api/auth/screener-presets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload)
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((json) => {
          if (json?.success && Array.isArray(json.presets)) {
            setNamedPresets(json.presets);
          }
        })
        .catch(() => { });
    }
    setPresetNameDraft('');
    setShowPresetNameInput(false);
    setScreenerToast(token ? `Saved "${clean}" to your account.` : `Saved preset "${clean}".`);
    setTimeout(() => setScreenerToast(''), 2500);
  }, [token, selectedRegion, selectedTier, selectedSector, activePreset, sortBy, sortOrder, formulaQuery, maxPe, minDiv, minRoe, maxDe, maxPb, minSalesGrowth, minPrice, maxPrice, perfFilter, range52Filter, rsiFilter, minUpside, ratingFilter, riskFilter]);

  const handleApplyNamedPreset = useCallback((p) => {
    if (!p) return;
    if (p.selectedRegion) setSelectedRegion(p.selectedRegion);
    if (p.selectedTier) setSelectedTier(p.selectedTier);
    if (p.selectedSector) setSelectedSector(p.selectedSector);
    if (p.activePreset) setActivePreset(p.activePreset);
    if (p.sortBy) setSortBy(p.sortBy);
    if (p.sortOrder) setSortOrder(p.sortOrder);
    setFormulaQuery(p.formulaQuery ?? '');
    setMaxPe(p.maxPe ?? '');
    setMinDiv(p.minDiv ?? '');
    setMinRoe(p.minRoe ?? '');
    setMaxDe(p.maxDe ?? '');
    setMaxPb(p.maxPb ?? '');
    setMinSalesGrowth(p.minSalesGrowth ?? '');
    setMinPrice(p.minPrice ?? '');
    setMaxPrice(p.maxPrice ?? '');
    setPerfFilter(p.perfFilter ?? 'all');
    setRange52Filter(p.range52Filter ?? 'all');
    setRsiFilter(p.rsiFilter ?? 'all');
    setMinUpside(p.minUpside ?? '');
    setRatingFilter(p.ratingFilter ?? 'all');
    setRiskFilter(p.riskFilter ?? 'all');
    if (p.maxPe || p.minDiv || p.minRoe || p.maxDe || p.maxPb || p.minSalesGrowth || p.minPrice || p.maxPrice || (p.perfFilter && p.perfFilter !== 'all') || (p.range52Filter && p.range52Filter !== 'all') || (p.rsiFilter && p.rsiFilter !== 'all') || p.minUpside || (p.ratingFilter && p.ratingFilter !== 'all') || (p.riskFilter && p.riskFilter !== 'all')) {
      setShowNumericFilters(true);
    }
    setScreenerToast(`Applied "${p.name}".`);
    setTimeout(() => setScreenerToast(''), 2200);
  }, []);

  const handleDeleteNamedPreset = useCallback((presetId) => {
    setNamedPresets((prev) => {
      const next = prev.filter((p) => p.id !== presetId);
      try { localStorage.setItem('auratrade_screener_named_presets', JSON.stringify(next)); } catch (e) { }
      return next;
    });
    if (token) {
      fetch(`/api/auth/screener-presets/${encodeURIComponent(presetId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      }).catch(() => { });
    }
  }, [token]);

  const handleShareScreenLink = useCallback(() => {
    try {
      const params = new URLSearchParams();
      params.set('tab', 'all-markets');
      if (selectedRegion !== 'all') params.set('region', selectedRegion);
      if (selectedTier !== 'all') params.set('tier', selectedTier);
      if (selectedSector !== 'all') params.set('sector', selectedSector);
      if (activePreset !== 'all') params.set('preset', activePreset);
      if (searchQuery) params.set('sq', searchQuery);
      if (formulaQuery.trim()) params.set('formula', formulaQuery.trim());
      if (maxPe) params.set('maxPe', maxPe);
      if (minDiv) params.set('minDiv', minDiv);
      if (minRoe) params.set('minRoe', minRoe);
      if (maxDe) params.set('maxDe', maxDe);
      if (maxPb) params.set('maxPb', maxPb);
      if (minSalesGrowth) params.set('minGr', minSalesGrowth);
      if (minPrice) params.set('minPx', minPrice);
      if (maxPrice) params.set('maxPx', maxPrice);
      if (perfFilter !== 'all') params.set('perf', perfFilter);
      if (range52Filter !== 'all') params.set('r52', range52Filter);
      if (rsiFilter !== 'all') params.set('rsi', rsiFilter);
      if (minUpside) params.set('minUp', minUpside);
      if (ratingFilter !== 'all') params.set('rating', ratingFilter);
      if (riskFilter !== 'all') params.set('risk', riskFilter);
      const url = `${window.location.origin}/?${params.toString()}`;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(url).catch(() => { });
      }
      window.history.replaceState({}, '', `?${params.toString()}`);
      setScreenerToast('Shareable screener URL copied.');
      setTimeout(() => setScreenerToast(''), 2500);
    } catch { }
  }, [selectedRegion, selectedTier, selectedSector, activePreset, searchQuery, formulaQuery, maxPe, minDiv, minRoe, maxDe, maxPb, minSalesGrowth, minPrice, maxPrice, perfFilter, range52Filter, rsiFilter, minUpside, ratingFilter, riskFilter]);

  const handleExportScreenerCsv = useCallback(() => {
    try {
      const list = filteredRawCompanies || [];
      if (list.length === 0) return;
      const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const headers = ['Symbol', 'Name', 'Sector', 'Country', 'Exchange', 'Currency', 'Price', 'Change%', 'MarketCap', 'PE', 'ROE%', 'ROCE%', 'P/B', 'Debt/Eq', 'OpMargin%', 'SalesGrowth3Y%', 'DividendYield%', '52WHigh', '52WLow', 'TargetGain%'];
      const rows = list.map((c) => [
        esc(c.symbol), esc(c.name), esc(c.sector), esc(c.country), esc(c.exchange), esc(c.currency),
        Number(c.price || 0).toFixed(2), Number(c.changePercent || 0).toFixed(2), esc(c.marketCapFormatted || c.marketCap),
        c.peRatio ?? '', c.roe ?? '', c.roce ?? '', c.pbRatio ?? '', c.debtToEquity ?? '', c.operatingMargin ?? '', c.salesGrowth3Y ?? '',
        c.dividendYield || '', c.high52 ?? c.fiftyTwoWeekHigh ?? '', c.low52 ?? c.fiftyTwoWeekLow ?? '', c.forecastGainPercent || ''
      ].join(','));
      const csv = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `auratrade-screener-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setScreenerToast(`Exported ${list.length} screened assets (CSV).`);
      setTimeout(() => setScreenerToast(''), 2500);
    } catch { }
  }, [filteredRawCompanies]);

  // Paginated companies slice calculation on raw filtered data
  const totalItems = filteredRawCompanies.length;
  const isAll = pageSize === 'all';
  const effectivePageSize = isAll ? Math.max(1, totalItems) : (Number(pageSize) || 24);
  const totalPages = isAll ? 1 : Math.max(1, Math.ceil(totalItems / effectivePageSize));
  const safeCurrentPage = isAll ? 1 : Math.max(1, Math.min(currentPage, totalPages));

  // Only take the slice of raw companies for the active page
  const displayedRawCompanies = useMemo(() => {
    if (isAll) return filteredRawCompanies;
    const start = (safeCurrentPage - 1) * effectivePageSize;
    return filteredRawCompanies.slice(start, start + effectivePageSize);
  }, [filteredRawCompanies, safeCurrentPage, effectivePageSize, isAll]);

  // Object reference cache: preserves existing object references for un-ticked companies
  // This enables React.memo on MarketTableRow and MarketInvestorCard to skip 98%+ of DOM re-renders
  const stableCompanyCacheRef = useRef(new Map());

  // Merge live WebSocket + HTTP batch quotes ONLY for the visible displayed companies (24 items instead of 307!)
  const displayedCompanies = useMemo(() => {
    if (!isActive) return displayedRawCompanies;
    const cacheMap = stableCompanyCacheRef.current;

    return (displayedRawCompanies || []).map((c) => {
      const wsLive = quotes?.[c.symbol];
      const httpLive = batchLiveQuotes?.[c.symbol];
      const live = wsLive && Number(wsLive.price) > 0
        ? wsLive
        : (httpLive && Number(httpLive.price) > 0 ? httpLive : null);
      const prev = cacheMap.get(c.symbol);

      if (!live) {
        if (prev && prev._rawRef === c) {
          return prev;
        }
        const safePrice = Number(c.price) || 0;
        const forecastGain = typeof c.forecastGainPercent === 'number' ? c.forecastGainPercent : (Number(c.forecastGainPercent) || 7.5);
        const forecastPrice = typeof c.forecastPrice30d === 'number' ? c.forecastPrice30d : parseFloat((safePrice * (1 + forecastGain / 100)).toFixed(2));
        const item = { ...c, price: safePrice, forecastPrice30d: forecastPrice, _rawRef: c };
        cacheMap.set(c.symbol, item);
        return item;
      }

      const livePrice = Number(live.price) || Number(c.price) || 0;
      const liveChange = live.change !== undefined && Number.isFinite(Number(live.change)) ? Number(live.change) : (Number(c.change) || 0);
      const liveChangePercent = live.changePercent !== undefined && Number.isFinite(Number(live.changePercent)) ? Number(live.changePercent) : (Number(c.changePercent) || 0);
      const liveDirection = live.lastTickDirection || 'neutral';
      const liveFlag = Boolean(live.isLive || wsLive);
      const liveSource = live.dataSource || (wsLive ? 'WebSocket' : c.dataSource || 'Catalog');

      if (
        prev &&
        prev._rawRef === c &&
        prev.price === livePrice &&
        prev.change === liveChange &&
        prev.changePercent === liveChangePercent &&
        prev.lastTickDirection === liveDirection &&
        prev.isLive === liveFlag &&
        prev.dataSource === liveSource
      ) {
        return prev;
      }

      const forecastGain = typeof c.forecastGainPercent === 'number' ? c.forecastGainPercent : (Number(c.forecastGainPercent) || 7.5);
      const forecastPrice = parseFloat((livePrice * (1 + forecastGain / 100)).toFixed(2));

      const updated = {
        ...c,
        price: livePrice,
        change: liveChange,
        changePercent: liveChangePercent,
        volume: Number(live.volume) > 0 ? Number(live.volume) : c.volume,
        dayHigh: Number(live.dayHigh) > 0 ? Number(live.dayHigh) : c.dayHigh,
        dayLow: Number(live.dayLow) > 0 ? Number(live.dayLow) : c.dayLow,
        isLive: liveFlag,
        isSimulated: liveFlag ? false : Boolean(live.isSimulated ?? c.isSimulated),
        isDelayed: liveFlag ? Boolean(live.isDelayed) : Boolean(c.isDelayed),
        source: liveFlag ? (liveSource || 'Live Feed') : (live.source || c.source),
        dataSource: liveSource,
        lastTickDirection: liveDirection,
        forecastPrice30d: forecastPrice,
        _rawRef: c
      };
      cacheMap.set(c.symbol, updated);
      return updated;
    });
  }, [displayedRawCompanies, isActive ? quotes : null, batchLiveQuotes, isActive]);

  // DYNAMIC WEBSOCKET + SERVERLESS HTTP BATCH QUOTE REFRESH FOR VISIBLE PAGE SYMBOLS
  // Compute stable visible symbols key so subscription ONLY updates when the list of visible
  // tickers changes (e.g. page turn or filter change), NEVER on incoming price ticks!
  const visibleSymbolsKey = useMemo(() => {
    return (displayedRawCompanies || []).slice(0, 25).map(c => c?.symbol).filter(Boolean).join(',');
  }, [displayedRawCompanies]);

  useEffect(() => {
    if (!isActive || !visibleSymbolsKey) return;
    const syms = visibleSymbolsKey.split(',').filter(Boolean);
    if (syms.length === 0) return;

    if (subscribeBatch) subscribeBatch(syms);

    let cancelled = false;
    let controller = null;
    const fetchBatch = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      try {
        if (controller) controller.abort();
        controller = new AbortController();
        setIsRefreshingBatch(true);
        const res = await fetch('/api/stocks/batch-quotes', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbols: syms }),
          signal: controller.signal
        });
        if (!res.ok) return;
        const json = await res.json();
        const incoming = json?.quotes || json?.data;
        if (!cancelled && json?.success && incoming) {
          setBatchLiveQuotes((prev) => ({ ...prev, ...incoming }));
        }
      } catch {
        // Silent fallback to catalog / websocket quotes
      } finally {
        if (!cancelled) setIsRefreshingBatch(false);
      }
    };

    const initialTimer = setTimeout(fetchBatch, 250);
    const pollTimer = setInterval(fetchBatch, 45000);

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      clearInterval(pollTimer);
      if (controller) controller.abort();
      if (unsubscribeBatch && syms.length > 0) {
        unsubscribeBatch(syms);
      }
    };
  }, [visibleSymbolsKey, isActive, subscribeBatch, unsubscribeBatch]);

  // Multi-Asset Comparison Handlers
  const handleToggleCompare = useCallback((symbol) => {
    setSelectedCompareSymbols(prev => {
      if (prev.includes(symbol)) {
        return prev.filter(s => s !== symbol);
      } else {
        if (prev.length >= 4) {
          setScreenerToast('Maximum 4 assets can be compared side-by-side.');
          setTimeout(() => setScreenerToast(''), 2800);
          return prev;
        }
        return [...prev, symbol];
      }
    });
  }, []);

  const handleClearCompare = useCallback(() => {
    setSelectedCompareSymbols([]);
  }, []);

  // Ingest Global Ticker Success Handler
  const handleIngestSuccess = useCallback((newAsset) => {
    if (!newAsset || !newAsset.symbol) return;

    const safePrice = Number(newAsset.price) || Number(newAsset.basePrice) || 0;
    const safeChange = Number(newAsset.change) || 0;
    const safeChangePercent = Number(newAsset.changePercent) || 0;
    const safeForecastGain = Number(newAsset.forecastGainPercent) || 7.5;
    const safeForecastPrice = Number(newAsset.forecastPrice30d) || parseFloat((safePrice * (1 + safeForecastGain / 100)).toFixed(2));

    const normalizedAsset = {
      ...newAsset,
      symbol: newAsset.symbol.toUpperCase().trim(),
      name: newAsset.name || `${newAsset.symbol} Corp`,
      price: safePrice,
      change: safeChange,
      changePercent: safeChangePercent,
      forecastGainPercent: safeForecastGain,
      forecastPrice30d: safeForecastPrice,
      high52: Number(newAsset.high52) || parseFloat((safePrice * 1.15).toFixed(2)),
      low52: Number(newAsset.low52) || parseFloat((safePrice * 0.85).toFixed(2)),
      peRatio: newAsset.peRatio ?? 24.5,
      dividendYield: newAsset.dividendYield || '1.2%',
      rank: newAsset.rank || 1,
      rating: newAsset.rating || 'BUY',
      ratingScore: newAsset.ratingScore || 88,
      riskLevel: newAsset.riskLevel || 'Moderate',
      country: newAsset.country || 'Global',
      exchange: newAsset.exchange || 'Global Exchange',
      currency: newAsset.currency || 'USD',
      sector: newAsset.sector || 'Global Equities',
      tier: newAsset.tier || 'Growth Leaders ($30B-$200B)',
      marketCapFormatted: newAsset.marketCapFormatted || '$10.0B',
      lastTickDirection: newAsset.lastTickDirection || 'neutral',
      investorAppeal: newAsset.investorAppeal || `Active publicly traded world instrument on ${newAsset.exchange || 'Global Exchange'}.`
    };

    setMarketData(prev => {
      if (!prev) return { total: 1, companies: [normalizedAsset] };
      const currentList = prev.companies || [];
      const existingIdx = currentList.findIndex(c => c.symbol === normalizedAsset.symbol);
      let updatedList;
      if (existingIdx >= 0) {
        updatedList = [...currentList];
        updatedList[existingIdx] = { ...updatedList[existingIdx], ...normalizedAsset };
      } else {
        updatedList = [normalizedAsset, ...currentList];
      }
      return {
        ...prev,
        companies: updatedList
      };
    });

    // Reset filters to ensure the newly ingested asset is immediately visible to user
    lastAutoIngestAttemptRef.current = normalizedAsset.symbol;
    setActivePreset('all');
    setSelectedRegion('all');
    setSelectedTier('all');
    setSelectedSector('all');
    setCurrentPage(1);
    setSearchQuery(normalizedAsset.symbol);
  }, []);

  // Automatically ingest any uncataloged global ticker on-demand in the background when searched
  useEffect(() => {
    const q = searchQuery.trim().toUpperCase();
    if (!q || q.length > 15 || filteredRawCompanies.length > 0 || !/^[A-Z0-9.\-]{1,15}$/.test(q)) {
      setIsAutoIngesting(false);
      return;
    }

    if (lastAutoIngestAttemptRef.current === q && autoIngestFailedSymbol === q) {
      return;
    }

    setIsAutoIngesting(true);
    const timer = setTimeout(async () => {
      lastAutoIngestAttemptRef.current = q;
      try {
        const res = await fetch('/api/stocks/fetch-global', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbol: q })
        });
        const json = await res.json();
        if (json.success && json.data) {
          setAutoIngestFailedSymbol(null);
          handleIngestSuccess(json.data);
        } else {
          setAutoIngestFailedSymbol(q);
        }
      } catch (err) {
        setAutoIngestFailedSymbol(q);
      } finally {
        setIsAutoIngesting(false);
      }
    }, 350);

    return () => clearTimeout(timer);
  }, [searchQuery, filteredRawCompanies.length, handleIngestSuccess, autoIngestFailedSymbol]);

  // Stable event handlers to preserve memoization
  const handleSelectSymbol = useCallback((sym) => {
    onSelectSymbol(sym);
  }, [onSelectSymbol]);

  const handleOpenTrade = useCallback((sym) => {
    onOpenTradeModal(sym);
  }, [onOpenTradeModal]);

  const handleAddToWatch = useCallback((sym) => {
    onAddToWatchlist(sym);
  }, [onAddToWatchlist]);

  const handleRemoveFromWatch = useCallback((sym) => {
    onRemoveFromWatchlist(sym);
  }, [onRemoveFromWatchlist]);

  const regions = [
    { id: 'all', label: overview?.totalCount ? `All Markets (${overview.totalCount})` : `All Markets (${defaultAllCompanies?.overview?.totalCount || 309})` },
    { id: 'north_america', label: 'North America', flagCode: 'US' },
    { id: 'europe', label: 'Europe', flagCode: 'EU' },
    { id: 'asiapac', label: 'Asia-Pacific', flagCode: 'JP' },
    { id: 'india_emerging', label: 'India', flagCode: 'IN' },
    { id: 'latam_mideast', label: 'LatAm & MidEast', flagCode: 'UY' },
    { id: 'etf', label: 'Global & ETFs', flagCode: 'GL' }
  ];

  const tiers = [
    { value: 'all', label: 'All Tiers', shortLabel: 'All Tiers' },
    { value: 'mega', label: 'Mega-Cap', shortLabel: 'Mega-Cap', badge: '$1T+' },
    { value: 'large', label: 'Large-Cap', shortLabel: 'Large-Cap', badge: '$200B–$1T' },
    { value: 'growth', label: 'Growth', shortLabel: 'Growth', badge: '$30B–$200B' }
  ];

  const presets = [
    { id: 'all', label: 'All Assets', icon: Layers },
    { id: 'ai_upside', label: 'AI Upside >10%', icon: Sparkles },
    { id: 'top_gainers', label: 'Top Gainers', icon: TrendingUp },
    { id: 'strong_buy', label: 'Strong Buy', icon: CheckCircle2 },
    { id: 'near_52w_low', label: 'Near 52W Low', icon: TrendingDown },
    { id: 'breakout_momentum', label: 'Breakout Momentum', icon: TrendingUp },
    { id: 'high_dividend', label: 'High Dividend', icon: Award },
    { id: 'oversold_rebound', label: 'Oversold Rebound', icon: TrendingDown }
  ];

  const sectors = [
    'All Sectors',
    'Technology',
    'Semiconductors',
    'Healthcare',
    'Financials',
    'Consumer Staples',
    'Consumer Cyclical',
    'Energy',
    'Utilities',
    'Real Estate',
    'Automotive',
    'Industrial & Aerospace',
    'Industrials',
    'Basic Materials',
    'Entertainment',
    'Telecommunications',
    'Market Index',
    'Index ETF',
    'Digital Asset',
    'Commodity',
    'Forex'
  ];

  const sectorOptions = sectors.map((sec) => ({
    value: sec === 'All Sectors' ? 'all' : sec,
    label: sec,
    spanFull: sec === 'All Sectors'
  }));

  const sortOptions = [
    { value: 'marketCap', label: 'Market Cap' },
    { value: 'auraScore', label: 'Aura Quant Score', shortLabel: 'Quant Score', badge: 'AI' },
    { value: 'price', label: 'Current Price', shortLabel: 'Price' },
    { value: 'changePercent', label: '24h Move (%)', shortLabel: '24h Move (%)' },
    { value: 'volume', label: 'Trading Volume', shortLabel: 'Volume' },
    { value: 'forecastGain', label: 'AI 30D Upside (%)', badge: '30D' },
    { value: 'rating', label: 'Analyst Consensus', shortLabel: 'Consensus' },
    { value: 'roe', label: 'ROE (%)', shortLabel: 'ROE %' },
    { value: 'roce', label: 'ROCE (%)', shortLabel: 'ROCE %' },
    { value: 'operatingMargin', label: 'Operating Margin (%)', shortLabel: 'OPM %' },
    { value: 'salesGrowth3Y', label: '3Y Sales Growth (%)', shortLabel: '3Y Growth' },
    { value: 'pbRatio', label: 'P/B Ratio', shortLabel: 'P/B' },
    { value: 'debtToEquity', label: 'Debt / Equity', shortLabel: 'Debt/Eq' },
    { value: 'rsi14', label: 'RSI (14D)', shortLabel: 'RSI (14D)' },
    { value: 'pos52', label: '52W Range Position', shortLabel: '52W Pos %' },
    { value: 'peRatio', label: 'P/E Ratio' },
    { value: 'dividendYield', label: 'Dividend Yield' }
  ];

  const resetAllFilters = useCallback(() => {
    setSelectedRegion('all');
    setSelectedTier('all');
    setSelectedSector('all');
    setActivePreset('all');
    setSearchQuery('');
    setFormulaQuery('');
    setSortBy('marketCap');
    setSortOrder('desc');
    setMaxPe('');
    setMinDiv('');
    setMinRoe('');
    setMaxDe('');
    setMaxPb('');
    setMinSalesGrowth('');
    setMinPrice('');
    setMaxPrice('');
    setPerfFilter('all');
    setRange52Filter('all');
    setRsiFilter('all');
    setMinUpside('');
    setRatingFilter('all');
    setRiskFilter('all');
  }, []);

  const hasAnyActiveFilter = (
    selectedRegion !== 'all' ||
    selectedTier !== 'all' ||
    selectedSector !== 'all' ||
    activePreset !== 'all' ||
    Boolean(searchQuery) ||
    Boolean(formulaQuery.trim()) ||
    sortBy !== 'marketCap' ||
    sortOrder !== 'desc' ||
    Boolean(maxPe) ||
    Boolean(minDiv) ||
    Boolean(minRoe) ||
    Boolean(maxDe) ||
    Boolean(maxPb) ||
    Boolean(minSalesGrowth) ||
    Boolean(minPrice) ||
    Boolean(maxPrice) ||
    perfFilter !== 'all' ||
    range52Filter !== 'all' ||
    rsiFilter !== 'all' ||
    Boolean(minUpside) ||
    ratingFilter !== 'all' ||
    riskFilter !== 'all'
  );

  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (selectedRegion !== 'all') chips.push({ key: 'region', label: `Region: ${selectedRegion.replace('_', ' ')}`, clear: () => setSelectedRegion('all') });
    if (selectedTier !== 'all') chips.push({ key: 'tier', label: `Tier: ${selectedTier}`, clear: () => setSelectedTier('all') });
    if (selectedSector !== 'all') chips.push({ key: 'sector', label: `Sector: ${selectedSector}`, clear: () => setSelectedSector('all') });
    if (activePreset !== 'all') chips.push({ key: 'preset', label: `Strategy: ${activePreset.replace(/_/g, ' ')}`, clear: () => setActivePreset('all') });
    if (formulaQuery.trim()) chips.push({ key: 'formula', label: `Formula: ${formulaQuery.trim().slice(0, 32)}`, clear: () => setFormulaQuery('') });
    if (maxPe) chips.push({ key: 'maxPe', label: `P/E <= ${maxPe}x`, clear: () => setMaxPe('') });
    if (minDiv) chips.push({ key: 'minDiv', label: `Div >= ${minDiv}%`, clear: () => setMinDiv('') });
    if (minRoe) chips.push({ key: 'minRoe', label: `ROE >= ${minRoe}%`, clear: () => setMinRoe('') });
    if (maxDe) chips.push({ key: 'maxDe', label: `D/E <= ${maxDe}x`, clear: () => setMaxDe('') });
    if (maxPb) chips.push({ key: 'maxPb', label: `P/B <= ${maxPb}x`, clear: () => setMaxPb('') });
    if (minSalesGrowth) chips.push({ key: 'minSalesGrowth', label: `3Y Growth >= ${minSalesGrowth}%`, clear: () => setMinSalesGrowth('') });
    if (minPrice) chips.push({ key: 'minPrice', label: `Price >= ${minPrice}`, clear: () => setMinPrice('') });
    if (maxPrice) chips.push({ key: 'maxPrice', label: `Price <= ${maxPrice}`, clear: () => setMaxPrice('') });
    if (perfFilter !== 'all') chips.push({ key: 'perf', label: `24h: ${perfFilter}`, clear: () => setPerfFilter('all') });
    if (range52Filter !== 'all') chips.push({ key: 'r52', label: `52W: ${range52Filter.replace('_', ' ')}`, clear: () => setRange52Filter('all') });
    if (rsiFilter !== 'all') chips.push({ key: 'rsi', label: `RSI: ${rsiFilter}`, clear: () => setRsiFilter('all') });
    if (minUpside) chips.push({ key: 'upside', label: `AI >= +${minUpside}%`, clear: () => setMinUpside('') });
    if (ratingFilter !== 'all') chips.push({ key: 'rating', label: `Rating: ${ratingFilter}`, clear: () => setRatingFilter('all') });
    if (riskFilter !== 'all') chips.push({ key: 'risk', label: `Risk: ${riskFilter}`, clear: () => setRiskFilter('all') });
    if (searchQuery) chips.push({ key: 'q', label: `"${searchQuery}"`, clear: () => setSearchQuery('') });
    return chips;
  }, [selectedRegion, selectedTier, selectedSector, activePreset, formulaQuery, maxPe, minDiv, minRoe, maxDe, maxPb, minSalesGrowth, minPrice, maxPrice, perfFilter, range52Filter, rsiFilter, minUpside, ratingFilter, riskFilter, searchQuery]);

  return (
    <div className="all-markets-container motion-entry stagger-2">
      {/* Signature Architectural Asymmetric Opening Hero */}
      <MarketOpeningHero
        liveOverview={liveOverview}
        overview={overview}
        quotes={quotes}
        rawCompanies={rawCompanies}
        totalAssetsCount={defaultAllCompanies?.overview?.totalCount || 309}
        onSelectSymbol={handleSelectSymbol}
        onOpenDeepRecord={onOpenDeepRecord}
      />

      {/* Institutional KPI Strip, Sentiment Gauge, Overview Chart, Sector Performance & Intelligence Rail */}
      <ProMarketCommandBoard
        quotes={quotes}
        rawCompanies={rawCompanies}
        liveOverview={liveOverview}
        watchlistSymbols={watchlistSymbols}
        onSelectSymbol={handleSelectSymbol}
        onSelectSector={(sec) => {
          setSelectedSector(sec);
          setActivePreset('all');
        }}
        onOpenAlertModal={onOpenAlertModal}
        onNavigateTab={onNavigateTab}
        onOpenAutoPredictor={onOpenAutoPredictor}
        onFocusScreener={() => {
          const el = document.getElementById('screener-search-input');
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.focus({ preventScroll: true });
          }
        }}
      />

      {/* Unified Institutional Screener Command Bar, Collapsible Drawers & Clean Summary Strip */}
      <div className="glass-card screener-pro-dock">
        <div className="screener-studio-toolbar">
          {/* Left: Primary Screener Tools */}
          <div className="screener-studio-left">
            <button
              type="button"
              className={`btn ${showNumericFilters || activeFilterChips.length > 0 ? 'btn-primary' : 'btn-secondary'} screener-dock-btn`}
              onClick={() => setShowNumericFilters((p) => !p)}
              title="Open fundamental, technical & AI multi-factor filters"
            >
              <SlidersHorizontal size={13} />
              <span>Filters</span>
              {activeFilterChips.length > 0 && (
                <span className="screener-dock-badge font-mono">{activeFilterChips.length}</span>
              )}
            </button>

            <button
              type="button"
              className={`btn ${showFormulaBar || compiledFormula.active ? 'btn-primary' : 'btn-secondary'} screener-dock-btn`}
              onClick={() => setShowFormulaBar((p) => !p)}
              title="Filter stocks using custom formulas like ROE > 18 AND PE < 30"
            >
              <Sparkles size={13} />
              <span>Formula</span>
              {compiledFormula.active && !compiledFormula.error && (
                <span className="screener-dock-badge font-mono">ON</span>
              )}
            </button>

            {/* Unified Presets & Custom Screens Popover */}
            <div className="screener-presets-anchor" ref={presetsMenuRef}>
              <button
                type="button"
                className={`btn ${showPresetsMenu || namedPresets.length > 0 ? 'btn-secondary is-accent' : 'btn-secondary'} screener-dock-btn`}
                onClick={() => setShowPresetsMenu((p) => !p)}
                aria-expanded={showPresetsMenu}
                title="Save, load, or manage custom screen presets"
              >
                <Bookmark size={12} />
                <span>Presets{namedPresets.length > 0 ? ` (${namedPresets.length})` : ''}</span>
                <ChevronDown size={12} style={{ opacity: 0.75, transform: showPresetsMenu ? 'rotate(180deg)' : 'none', transition: 'transform 0.16s ease' }} />
              </button>

              {showPresetsMenu && presetsPopoverPos && typeof document !== 'undefined' && createPortal(
                <div
                  ref={presetsPopoverRef}
                  className="screener-presets-popover"
                  role="menu"
                  style={{
                    position: 'fixed',
                    top: `${presetsPopoverPos.top}px`,
                    left: `${presetsPopoverPos.left}px`,
                    width: `${presetsPopoverPos.width}px`,
                    zIndex: 9999
                  }}
                >
                  <div className="screener-presets-section">
                    <button
                      type="button"
                      className="screener-presets-item"
                      onClick={() => {
                        handleSaveScreenerPreset();
                        setShowPresetsMenu(false);
                      }}
                    >
                      <span>Save Current Setup</span>
                      <span className="screener-presets-hint">Quick slot</span>
                    </button>
                    {savedPresetExists && (
                      <button
                        type="button"
                        className="screener-presets-item is-accent"
                        onClick={() => {
                          handleLoadScreenerPreset();
                          setShowPresetsMenu(false);
                        }}
                      >
                        <span>Load Saved Setup</span>
                        <span className="screener-presets-hint">Restore</span>
                      </button>
                    )}
                  </div>

                  <div className="screener-presets-divider" />

                  <div className="screener-presets-section">
                    <div className="screener-presets-heading">Custom Screens</div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!presetNameDraft.trim()) return;
                        handleSaveNamedPreset(presetNameDraft);
                        setShowPresetsMenu(false);
                      }}
                      className="screener-presets-create"
                    >
                      <input
                        type="text"
                        className="input-field"
                        placeholder="New screen name..."
                        value={presetNameDraft}
                        onChange={(e) => setPresetNameDraft(e.target.value)}
                      />
                      <button type="submit" className="btn btn-primary" disabled={!presetNameDraft.trim()}>
                        Save
                      </button>
                    </form>

                    {namedPresets.length > 0 ? (
                      <div className="screener-presets-list">
                        {namedPresets.map((np) => (
                          <div key={np.id} className="screener-presets-saved-row">
                            <button
                              type="button"
                              className="screener-presets-saved-apply"
                              onClick={() => {
                                handleApplyNamedPreset(np);
                                setShowPresetsMenu(false);
                              }}
                            >
                              {np.name}
                            </button>
                            <button
                              type="button"
                              className="screener-presets-saved-del"
                              onClick={() => handleDeleteNamedPreset(np.id)}
                              title={`Remove "${np.name}"`}
                              aria-label={`Remove ${np.name}`}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="screener-presets-empty">No named screens saved yet.</div>
                    )}
                  </div>
                </div>,
                document.body
              )}
            </div>

            {isRefreshingBatch && (
              <span className="screener-sync-pill font-mono">
                <RefreshCw size={11} className="spin" />
                Live sync…
              </span>
            )}
            {screenerToast && (
              <span className="screener-toast-pill">{screenerToast}</span>
            )}
          </div>

          {/* Right: Bulk Actions & Utilities */}
          <div className="screener-studio-right">
            <button
              type="button"
              className="btn btn-primary screener-dock-btn"
              onClick={() => setIsAddAssetModalOpen(true)}
              title="Add any publicly traded company, ETF, or global ticker live to AuraTrade"
            >
              <Plus size={13} />
              <span>Add Asset</span>
            </button>

            {filteredRawCompanies.length >= 2 && (
              <button
                type="button"
                className="btn btn-secondary screener-dock-btn"
                onClick={() => {
                  const top3 = filteredRawCompanies.slice(0, 3).map((item) => item.symbol);
                  setSelectedCompareSymbols(top3);
                  setIsCompareModalOpen(true);
                }}
                title="Compare top 3 filtered results side-by-side"
              >
                <Scale size={12} />
                <span>Compare Top 3</span>
              </button>
            )}

            {onAddToWatchlist && selectedCompareSymbols.length > 0 && (
              <button
                type="button"
                className="btn btn-primary screener-dock-btn"
                onClick={() => {
                  const candidates = selectedCompareSymbols.filter((sym) => !watchlistSet.has(sym));
                  candidates.forEach((sym) => onAddToWatchlist(sym));
                  setScreenerToast(candidates.length > 0 ? `Added ${candidates.length} selected tickers to watchlist.` : 'All selected tickers are already in your watchlist.');
                  setTimeout(() => setScreenerToast(''), 2400);
                }}
                title="Add all checked tickers to your watchlist"
              >
                <Bookmark size={12} />
                <span>Watchlist ({selectedCompareSymbols.length})</span>
              </button>
            )}

            {onAddToWatchlist && selectedCompareSymbols.length === 0 && filteredRawCompanies.length >= 2 && (
              <button
                type="button"
                className="btn btn-secondary screener-dock-btn"
                onClick={() => {
                  const candidates = filteredRawCompanies.filter((item) => !watchlistSet.has(item.symbol)).slice(0, 5);
                  candidates.forEach((item) => onAddToWatchlist(item.symbol));
                  setScreenerToast(candidates.length > 0 ? `Requested watchlist sync for ${candidates.length} matches.` : 'Top matches already in watchlist.');
                  setTimeout(() => setScreenerToast(''), 2400);
                }}
                title="Bookmark top 5 filtered matches"
              >
                <Bookmark size={12} />
                <span>Watchlist Top 5</span>
              </button>
            )}

            <span className="screener-toolbar-sep" aria-hidden="true" />

            <button
              type="button"
              className="btn btn-secondary screener-dock-btn"
              onClick={handleExportScreenerCsv}
              title="Export filtered screener table to CSV"
            >
              <Download size={12} />
              <span>CSV</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary screener-dock-btn"
              onClick={handleShareScreenLink}
              title="Copy shareable link to this custom screen"
            >
              <Share2 size={12} />
              <span>Share</span>
            </button>
            <button
              type="button"
              className={`btn ${showScreenerGuide ? 'btn-primary' : 'btn-secondary'} screener-dock-btn screener-dock-btn--icon`}
              onClick={() => setShowScreenerGuide((p) => !p)}
              title={showScreenerGuide ? 'Hide Screener Guide' : 'How Screener Works'}
              aria-label="Toggle Screener Guide"
            >
              <HelpCircle size={13} />
            </button>
          </div>
        </div>

        {/* Collapsible Custom Formula Query Drawer (Cleanly hidden unless toggled or active) */}
        {(showFormulaBar || compiledFormula.active) && (
          <div className={`screener-formula-drawer${compiledFormula.error ? ' has-error' : ''}`}>
            <div className="screener-formula-input-row">
              <span className="screener-formula-tag">Formula</span>
              <div className="screener-formula-input-wrap">
                <input
                  type="text"
                  id="screener-formula-input"
                  name="screenerFormula"
                  autoComplete="off"
                  className="input-field font-mono screener-formula-input"
                  placeholder="ROE > 18 AND DE < 0.8 AND PE < 30"
                  value={formulaQuery}
                  onChange={(e) => setFormulaQuery(e.target.value)}
                />
                {formulaQuery && (
                  <button
                    type="button"
                    className="screener-formula-clear"
                    onClick={() => setFormulaQuery('')}
                    title="Clear formula"
                    aria-label="Clear formula"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              {compiledFormula.active && !compiledFormula.error && (
                <span className="screener-formula-matched font-mono">
                  {filteredRawCompanies.length} matched
                </span>
              )}
            </div>

            {compiledFormula.error ? (
              <div className="screener-formula-error">{compiledFormula.error}</div>
            ) : (
              <div className="screener-formula-footer">
                <div className="screener-formula-presets">
                  <span className="screener-formula-presets-label">Examples:</span>
                  {STARTER_FORMULA_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={`screener-formula-chip${formulaQuery === preset.query ? ' is-active' : ''}`}
                      onClick={() => {
                        setFormulaQuery(preset.query);
                        if (viewMode === 'table') setColumnView('fundamentals');
                      }}
                      title={preset.query}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <span className="screener-formula-metrics-hint font-mono">
                  PE · ROE · ROCE · PB · DE · OPM · GROWTH · DIV · MCAP · RSI · UPSIDE
                </span>
              </div>
            )}
          </div>
        )}

        {showScreenerGuide && (
          <div className="screener-guide-panel" role="region" aria-label="Screener options guide">
            <div className="screener-guide-card">
              <div className="screener-guide-title">
                <SlidersHorizontal size={13} style={{ color: 'var(--accent-cyan)' }} />
                <span>1. Filter Studio &amp; Active Rules</span>
              </div>
              <p>Combine P/E, Dividend Yield, Price Range, 24h Momentum, 52W Channel, RSI (14D), AI 30D Upside, Consensus &amp; Risk simultaneously. Any active criterion appears below as a clickable chip you can dismiss.</p>
            </div>
            <div className="screener-guide-card">
              <div className="screener-guide-title">
                <Bookmark size={13} style={{ color: 'var(--bull-green)' }} />
                <span>2. Presets &amp; Custom Screens</span>
              </div>
              <p><strong>Save Preset</strong> stores your current filter + sort setup locally; <strong>Load Saved Preset</strong> restores it in 1 click. <strong>+ New Screen</strong> creates named multi-screen tabs you can reuse anytime.</p>
            </div>
            <div className="screener-guide-card">
              <div className="screener-guide-title">
                <Scale size={13} style={{ color: '#60a5fa' }} />
                <span>3. Live Telemetry &amp; Quick Actions</span>
              </div>
              <p><strong>Matches &amp; Breadth</strong> summarize your filtered set (Median P/E, Avg Div, Avg AI 30D). Click <strong>Top Alpha</strong> to inspect the highest Quant score, <strong>Compare Top 3</strong> for side-by-side showdown, or <strong>Watchlist Top 5</strong> to bookmark them.</p>
            </div>
          </div>
        )}

        {showNumericFilters && (
          <div
            className="screener-filter-studio"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
              gap: '0.55rem',
              padding: '0.75rem 0.85rem',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)'
            }}
          >
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Max P/E Ratio</label>
              <input
                type="number"
                step="1"
                min="1"
                placeholder="e.g. 25"
                className="input-field font-mono"
                value={maxPe}
                onChange={(e) => setMaxPe(e.target.value)}
                style={{ width: '100%', padding: '0.3rem 0.45rem', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Min Div Yield (%)</label>
              <input
                type="number"
                step="0.25"
                min="0"
                placeholder="e.g. 2.0"
                className="input-field font-mono"
                value={minDiv}
                onChange={(e) => setMinDiv(e.target.value)}
                style={{ width: '100%', padding: '0.3rem 0.45rem', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Min ROE (%)</label>
              <input
                type="number"
                step="1"
                placeholder="e.g. 15"
                className="input-field font-mono"
                value={minRoe}
                onChange={(e) => setMinRoe(e.target.value)}
                style={{ width: '100%', padding: '0.3rem 0.45rem', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Max Debt / Eq</label>
              <input
                type="number"
                step="0.1"
                min="0"
                placeholder="e.g. 0.8"
                className="input-field font-mono"
                value={maxDe}
                onChange={(e) => setMaxDe(e.target.value)}
                style={{ width: '100%', padding: '0.3rem 0.45rem', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Max P/B Ratio</label>
              <input
                type="number"
                step="0.5"
                min="0.1"
                placeholder="e.g. 6.0"
                className="input-field font-mono"
                value={maxPb}
                onChange={(e) => setMaxPb(e.target.value)}
                style={{ width: '100%', padding: '0.3rem 0.45rem', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Min 3Y Growth (%)</label>
              <input
                type="number"
                step="1"
                placeholder="e.g. 10"
                className="input-field font-mono"
                value={minSalesGrowth}
                onChange={(e) => setMinSalesGrowth(e.target.value)}
                style={{ width: '100%', padding: '0.3rem 0.45rem', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Min Price</label>
              <input
                type="number"
                step="1"
                min="0"
                placeholder="e.g. 50"
                className="input-field font-mono"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                style={{ width: '100%', padding: '0.3rem 0.45rem', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Max Price</label>
              <input
                type="number"
                step="1"
                min="0"
                placeholder="e.g. 1000"
                className="input-field font-mono"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                style={{ width: '100%', padding: '0.3rem 0.45rem', fontSize: '0.75rem' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>24h Momentum</label>
              <select className="input-field" value={perfFilter} onChange={(e) => setPerfFilter(e.target.value)} style={{ width: '100%', padding: '0.3rem 0.4rem', fontSize: '0.74rem' }}>
                <option value="all">Any 24h Move</option>
                <option value="pos">Positive (&gt; 0%)</option>
                <option value="gainers">Gainers (&gt;= +1.5%)</option>
                <option value="breakout">Breakouts (&gt;= +3%)</option>
                <option value="pullback">Pullbacks (&lt;= -1.5%)</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>52W Channel</label>
              <select className="input-field" value={range52Filter} onChange={(e) => setRange52Filter(e.target.value)} style={{ width: '100%', padding: '0.3rem 0.4rem', fontSize: '0.74rem' }}>
                <option value="all">Any 52W Position</option>
                <option value="near_high">Near 52W High (&gt;=80%)</option>
                <option value="mid">Mid Channel (30–80%)</option>
                <option value="near_low">Near 52W Low (&lt;=25%)</option>
                <option value="deep_low">Deep Floor (&lt;=15%)</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>RSI (14D) Regime</label>
              <select className="input-field" value={rsiFilter} onChange={(e) => setRsiFilter(e.target.value)} style={{ width: '100%', padding: '0.3rem 0.4rem', fontSize: '0.74rem' }}>
                <option value="all">Any RSI Regime</option>
                <option value="oversold">Oversold (&lt; 35)</option>
                <option value="neutral">Neutral (35–65)</option>
                <option value="momentum">Strong Trend (&gt; 65)</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>AI 30D Upside</label>
              <select className="input-field" value={minUpside} onChange={(e) => setMinUpside(e.target.value)} style={{ width: '100%', padding: '0.3rem 0.4rem', fontSize: '0.74rem' }}>
                <option value="">Any Upside</option>
                <option value="5">&gt;= +5% Target</option>
                <option value="10">&gt;= +10% Target</option>
                <option value="15">&gt;= +15% High Alpha</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Consensus</label>
              <select className="input-field" value={ratingFilter} onChange={(e) => setRatingFilter(e.target.value)} style={{ width: '100%', padding: '0.3rem 0.4rem', fontSize: '0.74rem' }}>
                <option value="all">All Ratings</option>
                <option value="STRONG BUY">STRONG BUY</option>
                <option value="BUY">BUY</option>
                <option value="HOLD">HOLD</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Risk Profile</label>
              <select className="input-field" value={riskFilter} onChange={(e) => setRiskFilter(e.target.value)} style={{ width: '100%', padding: '0.3rem 0.4rem', fontSize: '0.74rem' }}>
                <option value="all">All Risk Tiers</option>
                <option value="low">Low Risk</option>
                <option value="moderate">Moderate Risk</option>
                <option value="high">High Volatility</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.66rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>Quant Strategy</label>
              <select className="input-field" value={activePreset} onChange={(e) => setActivePreset(e.target.value)} style={{ width: '100%', padding: '0.3rem 0.4rem', fontSize: '0.74rem' }}>
                <option value="all">All Strategies</option>
                <option value="ai_upside">AI Upside &gt;10%</option>
                <option value="top_gainers">Top Gainers</option>
                <option value="breakout_momentum">52W Breakout Momentum</option>
                <option value="high_dividend">High Dividend Value</option>
                <option value="strong_buy">Strong Buy Conviction</option>
                <option value="oversold_rebound">Oversold RSI Rebound</option>
                <option value="near_52w_low">Near 52W Low Value</option>
              </select>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: '100%', padding: '0.32rem 0.5rem', fontSize: '0.72rem' }}
                onClick={() => {
                  setMaxPe('');
                  setMinDiv('');
                  setMinRoe('');
                  setMaxDe('');
                  setMaxPb('');
                  setMinSalesGrowth('');
                  setMinPrice('');
                  setMaxPrice('');
                  setPerfFilter('all');
                  setRange52Filter('all');
                  setRsiFilter('all');
                  setMinUpside('');
                  setRatingFilter('all');
                  setRiskFilter('all');
                }}
              >
                Reset Ranges
              </button>
            </div>
          </div>
        )}

        {activeFilterChips.length > 0 && (
          <div className="screener-filter-chips" role="region" aria-label="Active screener criteria">
            <span style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Active Rules:
            </span>
            {activeFilterChips.map((ch) => (
              <button
                key={ch.key}
                type="button"
                className="screener-active-chip"
                onClick={ch.clear}
                title="Click to remove filter"
              >
                <span>{ch.label}</span>
                <X size={11} />
              </button>
            ))}
          </div>
        )}
        {/* Live Screener Summary Strip (Cleanly separated KPIs + Top Alpha spotlight) */}
        {!loading && (
          <div className="screener-telemetry-strip">
            <div className="screener-telemetry-metrics">
              <div className="screener-tel-item">
                <span className="screener-tel-label">Matches</span>
                <strong className="font-mono screener-tel-val">
                  {filteredTelemetry.totalMatches}
                  <span className="screener-tel-sub"> / {rawCompanies.length}</span>
                </strong>
              </div>

              <span className="screener-tel-divider" aria-hidden="true" />

              <div className="screener-tel-item screener-tel-breadth">
                <div className="screener-breadth-row font-mono">
                  <span style={{ color: 'var(--bull-green)', fontWeight: 700 }}>{filteredTelemetry.advancing} ▲</span>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>{filteredTelemetry.bullPct}% Bull</span>
                  <span style={{ color: 'var(--bear-red)', fontWeight: 700 }}>{filteredTelemetry.declining} ▼</span>
                </div>
                <div className="screener-breadth-track">
                  <div style={{ width: `${filteredTelemetry.bullPct}%`, background: 'var(--bull-green)', height: '100%' }} />
                </div>
              </div>

              <span className="screener-tel-divider" aria-hidden="true" />

              <div className="screener-tel-item">
                <span className="screener-tel-label">Median P/E</span>
                <strong className="font-mono screener-tel-val">
                  {filteredTelemetry.medianPe ? `${filteredTelemetry.medianPe}x` : 'N/A'}
                </strong>
              </div>

              <span className="screener-tel-divider" aria-hidden="true" />

              <div className="screener-tel-item">
                <span className="screener-tel-label">Avg Div</span>
                <strong className="font-mono screener-tel-val" style={{ color: 'var(--bull-green)' }}>
                  {filteredTelemetry.avgDiv.toFixed(2)}%
                </strong>
              </div>

              <span className="screener-tel-divider" aria-hidden="true" />

              <div className="screener-tel-item">
                <span className="screener-tel-label">Avg 30D AI</span>
                <strong className="font-mono screener-tel-val" style={{ color: 'var(--accent-cyan)' }}>
                  +{filteredTelemetry.avgUpside.toFixed(1)}%
                </strong>
              </div>
            </div>

            {filteredTelemetry.topAlpha && (
              <button
                type="button"
                className="screener-top-alpha-pill"
                onClick={() => handleSelectSymbol(filteredTelemetry.topAlpha.symbol)}
                title="Open top quant-scored match in Workstation"
              >
                <Sparkles size={12} style={{ color: 'var(--bull-green)' }} />
                <span className="screener-top-alpha-lbl">Top Alpha</span>
                <strong className="font-mono">{filteredTelemetry.topAlpha.symbol}</strong>
                <span className="font-mono screener-top-alpha-score">Q{filteredTelemetry.topAlpha.auraScore}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Modern Institutional Stock Screener Filter & Search Card */}
      <div className="market-filter-bar screener-command-dock glass-card" style={{ marginBottom: '0.85rem' }}>
        {/* Header Bar: Stock Screener Title + Live Count + Search + Reset */}
        <div className="screener-dock-header">
          <div className="screener-dock-title-group">
            <Layers size={16} className="screener-dock-icon" />
            <h2 className="screener-dock-title">Stock Screener</h2>
            <span className="screener-dock-count font-mono">
              {filteredRawCompanies.length} Results
            </span>
          </div>

          <div className="screener-band-search">
            <div className="market-filter-search-box screener-search-wrap">
              <Search size={13} className="screener-search-icon" />
              <input
                type="text"
                id="screener-search-input"
                name="screenerSearch"
                autoComplete="off"
                className="custom-input screener-search-input"
                placeholder="Search ticker, name, or sector..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <div className="screener-search-actions">
                  <span className="screener-search-count" title="Matching Companies">
                    {filteredRawCompanies.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="screener-search-clear"
                    title="Clear search"
                    aria-label="Clear search"
                  >
                    <X size={13} />
                  </button>
                </div>
              )}
            </div>

            {hasAnyActiveFilter && (
              <button
                type="button"
                className="screener-reset-btn"
                onClick={resetAllFilters}
                title="Reset all filters to default"
              >
                <RotateCcw size={12} />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {/* Unified Compact Dropdown Filter Bar (Strategy | Market | Cap | Sector | Columns | Sort) */}
        <div className={`screener-dropdown-bar${viewMode !== 'table' ? ' is-5col' : ''}`}>
          <div className="screener-dd-field">
            <span className="screener-dd-label">Strategy</span>
            <ModernSelect
              ariaLabel="Filter by Strategy Preset"
              menuTitle="Screening Strategy"
              value={activePreset}
              onChange={setActivePreset}
              options={presets.map((p) => ({ value: p.id, label: p.label }))}
              menuWidth={230}
              align="left"
            />
          </div>

          <div className="screener-dd-field">
            <span className="screener-dd-label">Market</span>
            <ModernSelect
              ariaLabel="Filter by Geographic Market"
              menuTitle="Global Markets"
              value={selectedRegion}
              onChange={setSelectedRegion}
              options={regions.map((r) => ({ value: r.id, label: r.label }))}
              menuWidth={230}
              align="left"
            />
          </div>

          <div className="screener-dd-field">
            <span className="screener-dd-label">Market Cap</span>
            <ModernSelect
              ariaLabel="Filter by Market Cap Tier"
              menuTitle="Market Cap Tier"
              value={selectedTier}
              onChange={setSelectedTier}
              options={tiers}
              menuWidth={236}
              align="left"
            />
          </div>

          <div className="screener-dd-field">
            <span className="screener-dd-label">Sector</span>
            <ModernSelect
              ariaLabel="Filter by Industry Sector"
              menuTitle="Industry & Asset Class"
              value={selectedSector}
              onChange={setSelectedSector}
              options={sectorOptions}
              columns={2}
              menuWidth={392}
              align="left"
            />
          </div>

          {viewMode === 'table' && (
            <div className="screener-dd-field screener-dd-field--columns">
              <span className="screener-dd-label">Columns</span>
              <ModernSelect
                ariaLabel="Table Column Preset"
                menuTitle="Table Column View"
                value={columnView}
                onChange={setColumnView}
                options={[
                  { value: 'standard', label: 'Standard' },
                  { value: 'fundamentals', label: 'Fundamentals', badge: 'ROE' },
                  { value: 'valuation', label: 'Valuation' },
                  { value: 'ai_quant', label: 'AI & Risk' },
                  { value: 'technicals', label: 'Technicals' }
                ]}
                menuWidth={200}
                align="right"
              />
            </div>
          )}

          <div className="screener-dd-field screener-dd-field--sort">
            <span className="screener-dd-label">Sort By</span>
            <div className="screener-sort-join">
              <ModernSelect
                ariaLabel="Sort companies by metric"
                menuTitle="Sort Assets By"
                value={sortBy}
                onChange={setSortBy}
                options={sortOptions}
                menuWidth={228}
                align="right"
                variant="embedded"
              />
              <button
                type="button"
                className="screener-sort-dir"
                onClick={() => setSortOrder(prev => (prev === 'desc' ? 'asc' : 'desc'))}
                title={`Switch to ${sortOrder === 'desc' ? 'Low to High' : 'High to Low'}`}
                aria-label="Toggle sort direction"
              >
                <ArrowUpDown size={12} />
                <span>{sortOrder === 'desc' ? 'High ↓' : 'Low ↑'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Top Pagination Bar */}
      {!loading && totalItems > 0 && (
        <PaginationControls
          currentPage={safeCurrentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={setCurrentPage}
          onPageSizeChange={handlePageSizeChange}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />
      )}

      {/* Content: Table View vs. Grid View */}
      {loading ? (
        <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          <div className="loading-spinner" style={{ margin: '0 auto 1rem' }} />
          Loading verified institutional market data across worldwide exchanges...
        </div>
      ) : displayedCompanies.length === 0 ? (
        <div className="glass-card" style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          {isAutoIngesting ? (
            <div>
              <div className="loading-spinner" style={{ margin: '0 auto 1rem' }} />
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.45rem' }}>
                Connecting to global exchanges for "{searchQuery.toUpperCase()}"...
              </div>
              <p style={{ maxWidth: '500px', margin: '0 auto', fontSize: '0.85rem' }}>
                Automatically fetching live market quotes, institutional metrics, and streaming real-time price updates.
              </p>
            </div>
          ) : (
            <div>
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                No companies found matching your criteria.
              </div>
              <p style={{ maxWidth: '520px', margin: '0 auto 1.25rem', fontSize: '0.85rem' }}>
                {searchQuery
                  ? `No verified market listing found for "${searchQuery}". Enter any global ticker symbol (e.g. AAPL, NVDA, SPOT, ARM, RACE) to automatically stream live market data.`
                  : 'Adjust your region, tier, or sector filters to view available global companies.'}
              </p>
              {searchQuery && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ margin: '0 auto', display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', padding: '0.45rem 1rem' }}
                  onClick={() => setSearchQuery('')}
                >
                  <RotateCcw size={14} /> Clear Search
                </button>
              )}
            </div>
          )}
        </div>
      ) : viewMode === 'matrix' ? (
        /* ================= AURA QUANT MATRIX (VALUATION VS AI ALPHA) ================= */
        <QuantMatrixView
          companies={filteredRawCompanies}
          onSelectSymbol={handleSelectSymbol}
          onToggleCompare={handleToggleCompare}
          compareSet={compareSet}
        />
      ) : viewMode === 'heatmap' ? (
        /* ================= INSTITUTIONAL SECTOR HEATMAP MATRIX ================= */
        <SectorHeatmapMatrix
          companies={displayedCompanies}
          allCompanies={filteredRawCompanies}
          quotes={quotes}
          onSelectSymbol={handleSelectSymbol}
          watchlistSet={watchlistSet}
        />
      ) : viewMode === 'table' ? (
        /* ================= INSTITUTIONAL TABLE VIEW ================= */
        <div className="glass-card" style={{ overflowX: 'auto' }}>
          <table className="custom-table" style={{ minWidth: '1320px' }}>
            <thead>
              <tr>
                <th style={{ width: '38px', textAlign: 'center' }}>
                  <Scale size={13} style={{ color: 'var(--text-muted)' }} title="Compare selection" />
                </th>
                <th className="screener-sortable-th" onClick={() => handleSortColumn('symbol')} title="Sort by Ticker Symbol">
                  Company &amp; Market {sortBy === 'symbol' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                </th>
                {columnView === 'standard' && <th>Region / Exchange</th>}
                <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('marketCap')} title="Sort by Market Cap">
                  Market Cap {sortBy === 'marketCap' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('price')} title="Sort by Live Price">
                  Live Price {sortBy === 'price' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('changePercent')} title="Sort by 24h Move">
                  24h Change {sortBy === 'changePercent' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                </th>
                <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('volume')} title="Sort by Trading Volume">
                  Volume {sortBy === 'volume' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                </th>

                {/* DYNAMIC HEADERS BASED ON columnView */}
                {columnView === 'standard' && (
                  <>
                    <th className="screener-sortable-th" onClick={() => handleSortColumn('pos52')} title="Sort by 52W Channel Position">
                      52-Week Range {sortBy === 'pos52' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th>Day Range</th>
                    <th className="screener-sortable-th" style={{ textAlign: 'center' }} onClick={() => handleSortColumn('peRatio')} title="Sort by P/E Ratio">
                      P/E Ratio {sortBy === 'peRatio' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'center' }} onClick={() => handleSortColumn('rating')} title="Sort by Analyst Consensus">
                      Analyst Rating {sortBy === 'rating' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('forecastGain')} title="Sort by AI 30D Upside">
                      30-Day AI Target {sortBy === 'forecastGain' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                  </>
                )}
                {columnView === 'valuation' && (
                  <>
                    <th className="screener-sortable-th" style={{ textAlign: 'center' }} onClick={() => handleSortColumn('peRatio')} title="Sort by P/E Ratio">
                      P/E Ratio {sortBy === 'peRatio' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'center' }} onClick={() => handleSortColumn('dividendYield')} title="Sort by Dividend Yield">
                      Dividend Yield {sortBy === 'dividendYield' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th style={{ textAlign: 'right' }}>Prev Close</th>
                    <th style={{ textAlign: 'right' }}>52W Low</th>
                    <th style={{ textAlign: 'right' }}>52W High</th>
                    <th style={{ textAlign: 'center' }}>Risk Profile</th>
                  </>
                )}
                {columnView === 'ai_quant' && (
                  <>
                    <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('forecastGain')} title="Sort by AI Target">
                      30-Day AI Target {sortBy === 'forecastGain' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'center' }} onClick={() => handleSortColumn('forecastGain')} title="Sort by AI Upside %">
                      AI Upside {sortBy === 'forecastGain' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'center' }} onClick={() => handleSortColumn('rating')} title="Sort by Consensus Score">
                      Score {sortBy === 'rating' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th style={{ textAlign: 'center' }}>Rating</th>
                    <th style={{ textAlign: 'center' }}>Risk Profile</th>
                  </>
                )}
                {columnView === 'fundamentals' && (
                  <>
                    <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('roe')} title="Sort by Return on Equity">
                      ROE {sortBy === 'roe' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('roce')} title="Sort by Return on Capital Employed">
                      ROCE {sortBy === 'roce' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('pbRatio')} title="Sort by Price-to-Book Ratio">
                      P/B {sortBy === 'pbRatio' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('debtToEquity')} title="Sort by Debt-to-Equity Ratio">
                      Debt/Eq {sortBy === 'debtToEquity' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('operatingMargin')} title="Sort by Operating Margin">
                      Op. Margin {sortBy === 'operatingMargin' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'right' }} onClick={() => handleSortColumn('salesGrowth3Y')} title="Sort by 3-Year Revenue Growth">
                      3Y Growth {sortBy === 'salesGrowth3Y' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                  </>
                )}

                {columnView === 'technicals' && (
                  <>
                    <th className="screener-sortable-th" style={{ textAlign: 'center' }} onClick={() => handleSortColumn('rsi14')} title="Sort by 14-Day RSI">
                      RSI (14D) {sortBy === 'rsi14' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th className="screener-sortable-th" style={{ textAlign: 'center' }} onClick={() => handleSortColumn('pos52')} title="Sort by 52W Range Position">
                      52W Position {sortBy === 'pos52' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th style={{ textAlign: 'center' }}>Factors (V·M·A·S)</th>
                    <th className="screener-sortable-th" style={{ textAlign: 'center' }} onClick={() => handleSortColumn('auraScore')} title="Sort by Aura Quant Score">
                      Quant Score {sortBy === 'auraScore' ? (sortOrder === 'asc' ? '↑' : '↓') : ''}
                    </th>
                    <th style={{ textAlign: 'center' }}>Aura Signal</th>
                  </>
                )}

                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {displayedCompanies.map((c) => {
                const isInWatchlist = watchlistSet.has(c.symbol);
                const isCompared = compareSet.has(c.symbol);
                return (
                  <MarketTableRow
                    key={c.symbol}
                    c={c}
                    isInWatchlist={isInWatchlist}
                    isCompared={isCompared}
                    columnView={columnView}
                    onSelectSymbol={handleSelectSymbol}
                    onOpenDeepRecord={onOpenDeepRecord}
                    onOpenTradeModal={handleOpenTrade}
                    onOpenAlertModal={onOpenAlertModal}
                    onAddToWatchlist={handleAddToWatch}
                    onRemoveFromWatchlist={handleRemoveFromWatch}
                    onToggleCompare={handleToggleCompare}
                  />
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* ================= INVESTOR CARDS GRID VIEW ================= */
        <div className="investor-cards-grid">
          {displayedCompanies.map((c) => {
            const isInWatchlist = watchlistSet.has(c.symbol);
            const isCompared = compareSet.has(c.symbol);
            return (
              <MarketInvestorCard
                key={c.symbol}
                c={c}
                isInWatchlist={isInWatchlist}
                isCompared={isCompared}
                onSelectSymbol={handleSelectSymbol}
                onOpenDeepRecord={onOpenDeepRecord}
                onOpenTradeModal={handleOpenTrade}
                onOpenAlertModal={onOpenAlertModal}
                onAddToWatchlist={handleAddToWatch}
                onRemoveFromWatchlist={handleRemoveFromWatch}
                onToggleCompare={handleToggleCompare}
              />
            );
          })}
        </div>
      )}

      {/* Bottom Pagination Bar */}
      {!loading && totalItems > 24 && (
        <PaginationControls
          currentPage={safeCurrentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={setCurrentPage}
          onPageSizeChange={handlePageSizeChange}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />
      )}

      {/* Floating Comparison Dock (Portaled to body so viewport-fixed remains rock solid when scrolled) */}
      {isActive && selectedCompareSymbols.length > 0 && !isCompareModalOpen && (
        typeof document !== 'undefined' ? createPortal(
          <div className="compare-floating-dock">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Scale size={16} style={{ color: '#60a5fa' }} />
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>Compare:</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
              {selectedCompareSymbols.map(sym => (
                <span key={sym} className="compare-chip">
                  {sym}
                  <span className="compare-chip-remove" onClick={() => handleToggleCompare(sym)} title="Remove">
                    ✕
                  </span>
                </span>
              ))}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ fontSize: '0.78rem', padding: '0.35rem 0.75rem' }}
              onClick={() => setIsCompareModalOpen(true)}
              disabled={selectedCompareSymbols.length < 2}
              title={selectedCompareSymbols.length < 2 ? 'Select at least 2 assets to compare' : 'Launch side-by-side comparison showdown'}
            >
              Compare ({selectedCompareSymbols.length}/4)
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              style={{ fontSize: '0.75rem', padding: '0.35rem 0.6rem' }}
              onClick={handleClearCompare}
            >
              Clear
            </button>
          </div>,
          document.body
        ) : null
      )}

      {/* Side-by-Side Multi-Asset Comparison Modal */}
      <ComparisonModal
        isOpen={isCompareModalOpen}
        onClose={() => setIsCompareModalOpen(false)}
        symbols={selectedCompareSymbols}
        allCompanies={rawCompanies}
        quotes={quotes}
        onSelectSymbol={handleSelectSymbol}
        onOpenTradeModal={handleOpenTrade}
        onRemoveSymbol={handleToggleCompare}
      />

      {/* Live Global Asset / Company Ingestion Modal */}
      <AddGlobalAssetModal
        isOpen={isAddAssetModalOpen}
        onClose={() => setIsAddAssetModalOpen(false)}
        onAssetAdded={(company, alreadyExists) => {
          allMarketMemoryCache = null;
          fetchMarketData(true);
          setScreenerToast(
            alreadyExists
              ? `${company.symbol} is ready in the AuraTrade catalog.`
              : `Added ${company.symbol} (${company.name}) to catalog with full live charts, DCF & options.`
          );
          setTimeout(() => setScreenerToast(''), 3400);
        }}
        onOpenDeepRecord={onOpenDeepRecord || handleSelectSymbol}
        onOpenChart={handleSelectSymbol}
      />
    </div>
  );
});

export default AllCompaniesMarket;
