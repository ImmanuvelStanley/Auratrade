import React, { useMemo, useState, useEffect } from 'react';
import {
  ArrowUpRight,
  Globe,
  Activity,
  Sparkles,
  Award
} from 'lucide-react';
import { formatAllTimePercent } from '../utils/stockRecordEngine';

const QUICK_TICKERS = [
  { symbol: 'NVDA', label: 'NVDA', currency: 'USD' },
  { symbol: 'AAPL', label: 'AAPL', currency: 'USD' },
  { symbol: 'RELIANCE', label: 'RELIANCE', currency: 'INR' },
  { symbol: 'GOLD', label: 'GOLD', currency: 'USD' }
];

function getCurrencySymbolSafe(currency, symbol = '') {
  const symUpper = String(symbol || '').toUpperCase();
  if (symUpper === 'VIX' || symUpper === 'INDIA VIX' || symUpper === 'DXY') return '';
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
    default: return '$';
  }
}

function formatPriceSafe(value, currency = 'USD', symbol = '') {
  const num = Number(value);
  if (!Number.isFinite(num)) return '$0.00';
  const cs = getCurrencySymbolSafe(currency, symbol);
  const abs = Math.abs(num);
  const formatted = abs >= 1000
    ? abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : abs.toFixed(2);
  return num < 0 ? `-${cs}${formatted}` : `${cs}${formatted}`;
}

function formatSignedPct(pct) {
  const num = Number(pct);
  if (!Number.isFinite(num)) return '+0.00%';
  return `${num >= 0 ? '+' : '-'}${Math.abs(num).toFixed(2)}%`;
}

export const MarketOpeningHero = React.memo(function MarketOpeningHero({
  liveOverview,
  overview,
  quotes,
  rawCompanies = [],
  totalAssetsCount = 309,
  onSelectSymbol,
  onOpenDeepRecord
}) {
  const [spotlightTab, setSpotlightTab] = useState('ai'); // 'ai' | 'mover' | 'legacy'
  const [tabPaused, setTabPaused] = useState(false);

  useEffect(() => {
    if (tabPaused) return undefined;
    const cycle = setInterval(() => {
      setSpotlightTab((prev) => (prev === 'ai' ? 'mover' : prev === 'mover' ? 'legacy' : 'ai'));
    }, 6500);
    return () => clearInterval(cycle);
  }, [tabPaused]);

  const companyLookup = useMemo(() => {
    const map = new Map();
    (rawCompanies || []).forEach((c) => {
      if (c?.symbol) map.set(c.symbol.toUpperCase().trim(), c);
    });
    return map;
  }, [rawCompanies]);

  const totalCount = liveOverview?.totalCount || overview?.totalCount || totalAssetsCount || 309;
  const totalCapFormatted = liveOverview?.totalMarketCapFormatted || overview?.totalMarketCapFormatted || '$181.20T';
  const bullishRatio = liveOverview?.bullishRatio ?? overview?.bullishRatio ?? 98;
  const advancingCount = liveOverview?.advancingCount ?? Math.round(totalCount * 0.68);
  const decliningCount = liveOverview?.decliningCount ?? Math.max(0, totalCount - advancingCount);
  const breadthTotal = Math.max(1, advancingCount + decliningCount);
  const advancingPct = Math.max(12, Math.min(94, Math.round((advancingCount / breadthTotal) * 100)));

  const aiPick = liveOverview?.topConviction || {
    symbol: 'NVDA',
    name: 'NVIDIA Corporation',
    forecastGain: 14.2,
    ratingScore: 98
  };
  const topMover = liveOverview?.topGainer || {
    symbol: 'SONY',
    name: 'Sony Group Corporation',
    changePercent: 3.45,
    price: 21.8,
    currency: 'USD'
  };
  const allTimeHero = liveOverview?.allTimeBestGainer || {
    symbol: 'MSFT',
    name: 'Microsoft Corporation',
    ipoYear: 1986,
    allTimeReturnPercent: 708343,
    allTimeMultiple: 7084,
    currency: 'USD'
  };

  const quickTickersLive = useMemo(() => {
    return QUICK_TICKERS.map((entry) => {
      const base = companyLookup.get(entry.symbol);
      const q = quotes?.[entry.symbol];
      const pct = q?.changePercent !== undefined
        ? Number(q.changePercent)
        : base?.changePercent !== undefined
          ? Number(base.changePercent)
          : 0;
      return {
        symbol: entry.symbol,
        label: entry.label,
        pct: Number.isFinite(pct) ? pct : 0
      };
    });
  }, [companyLookup, quotes]);

  const activeSpotlight = useMemo(() => {
    if (spotlightTab === 'mover') {
      const sym = topMover.symbol || 'NVDA';
      const base = companyLookup.get(sym);
      const q = quotes?.[sym];
      const livePrice = q?.price ?? base?.price ?? topMover.price ?? 0;
      const currency = q?.currency || base?.currency || topMover.currency || 'USD';
      const pct = q?.changePercent ?? base?.changePercent ?? topMover.changePercent ?? 0;
      return {
        modeLabel: '24H MOMENTUM LEADER',
        symbol: sym,
        name: topMover.name || base?.name || sym,
        priceText: formatPriceSafe(livePrice, currency, sym),
        badgeText: `${formatSignedPct(pct)} LIVE`,
        isPositive: Number(pct) >= 0,
        subtitle: 'Top real-time session mover across global exchanges',
        item: base || topMover,
        curveBias: 1.18
      };
    }
    if (spotlightTab === 'legacy') {
      const sym = allTimeHero.symbol || 'MSFT';
      const base = companyLookup.get(sym);
      const q = quotes?.[sym];
      const livePrice = q?.price ?? base?.price ?? allTimeHero.currentPrice ?? 495.91;
      const currency = q?.currency || base?.currency || allTimeHero.currency || 'USD';
      return {
        modeLabel: `ALL-TIME LEADER · SINCE ${allTimeHero.ipoYear || 1986}`,
        symbol: sym,
        name: allTimeHero.name || base?.name || 'Microsoft Corporation',
        priceText: formatPriceSafe(livePrice, currency, sym),
        badgeText: `${Math.round(allTimeHero.allTimeMultiple || 7084).toLocaleString()}x RETURN`,
        isPositive: true,
        subtitle: `Cumulative compounding gain of ${formatAllTimePercent(allTimeHero.allTimeReturnPercent || 708343)}`,
        item: base || allTimeHero,
        curveBias: 1.32
      };
    }

    const sym = aiPick.symbol || 'NVDA';
    const base = companyLookup.get(sym);
    const q = quotes?.[sym];
    const livePrice = q?.price ?? base?.price ?? 142.50;
    const currency = q?.currency || base?.currency || 'USD';
    return {
      modeLabel: '30D AI CONVICTION PICK',
      symbol: sym,
      name: aiPick.name || base?.name || sym,
      priceText: formatPriceSafe(livePrice, currency, sym),
      badgeText: `+${Math.abs(Number(aiPick.forecastGain ?? 14.2)).toFixed(1)}% 30D`,
      isPositive: true,
      subtitle: `Quant conviction ${aiPick.ratingScore || 98}/100 with trend confirmation`,
      item: base || aiPick,
      curveBias: 1.0
    };
  }, [spotlightTab, topMover, allTimeHero, aiPick, companyLookup, quotes]);

  const pulsePaths = useMemo(() => {
    const amp = 15 + (advancingPct / 100) * 14 * activeSpotlight.curveBias;
    const endY = activeSpotlight.isPositive
      ? Math.max(12, Math.round(42 - amp * 0.95))
      : Math.min(72, Math.round(52 + amp * 0.55));
    const mainD = `M 4 68 C 52 65, 86 50, 128 52 C 172 54, 206 32, 248 35 C 284 38, 312 ${Math.max(15, endY + 10)}, 354 ${endY}`;
    const areaD = `${mainD} L 354 88 L 4 88 Z`;
    return { mainD, areaD, endX: 354, endY };
  }, [advancingPct, activeSpotlight.curveBias, activeSpotlight.isPositive]);

  const handleSelectSpotlightDossier = () => {
    const sym = activeSpotlight.symbol;
    if (onOpenDeepRecord) onOpenDeepRecord(sym, activeSpotlight.item);
    else if (onSelectSymbol) onSelectSymbol(sym);
  };

  return (
    <section className="opening-bento-stage" aria-label="AuraTrade Live Market Opening Overview">
      <div className="opening-bento-grid-bg" aria-hidden="true" />
      <div className="opening-ambient-sheen" aria-hidden="true" />
      <div className="opening-aurora-glow opening-aurora-glow--emerald" aria-hidden="true" />
      <div className="opening-aurora-glow opening-aurora-glow--cyan" aria-hidden="true" />
      <svg className="opening-hero-wave" viewBox="0 0 700 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="auraHeroWaveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#bd8d36" />
            <stop offset="45%" stopColor="#37dda0" />
            <stop offset="75%" stopColor="#efc66d" />
            <stop offset="100%" stopColor="#1fb9a0" />
          </linearGradient>
        </defs>
        {Array.from({ length: 18 }, (_, i) => (
          <path
            key={i}
            d={`M0 ${172 + i * 1.4} C120 ${214 - i * 2.2} 175 ${54 + i * 3.1} 300 ${116 + i * 2.9} S430 ${206 - i * 2.5} 520 ${142 + i * 1.1} S635 ${38 + i * 3.5} 700 ${102 + i * 2.7}`}
            fill="none"
            stroke="url(#auraHeroWaveGrad)"
            strokeWidth="0.75"
            opacity={0.22 + i * 0.025}
          />
        ))}
      </svg>

      <div className="opening-bento-main">
        {/* LEFT CHAMBER: Minimalist Editorial Command Canvas */}
        <div className="opening-command-deck">
          <div className="opening-eyebrow">
            <span className="opening-sonar-wrap">
              <span className="opening-sonar-ring" />
              <span className="opening-sonar-dot" />
            </span>
            <span className="opening-eyebrow-text">LIVE EXCHANGE MATRIX · {totalCount}+ ASSETS</span>
            <span className="opening-eyebrow-live-pill">LIVE</span>
          </div>

          <h1 className="opening-hero-headline">
            Global Capital, <br />
            <span className="opening-headline-accent">decoded</span> cleanly in real time.
          </h1>

          <p className="opening-hero-subcopy">
            Institutional streaming quotes, multi-exchange indices, bullion ticks, and 30-day quantitative upside models in one calm workspace.
          </p>

          <div className="opening-cta-row">
            <button
              type="button"
              id="opening-workstation-cta"
              className="opening-cta-primary"
              onClick={() => onSelectSymbol && onSelectSymbol(activeSpotlight.symbol)}
            >
              <span>Open {activeSpotlight.symbol} Workstation</span>
              <ArrowUpRight size={15} strokeWidth={2.4} className="opening-cta-arrow" />
            </button>
          </div>

          {/* Balanced 4-Column Live Quick-Focus Strip */}
          <div className="opening-quick-dock" aria-label="Quick focus live assets">
            <div className="opening-quick-head">
              <span className="opening-quick-label">LIVE FOCUS</span>
              <span className="opening-quick-hint">Click any asset to stream in workstation</span>
            </div>
            <div className="opening-quick-links">
              {quickTickersLive.map((item) => {
                const pos = item.pct >= 0;
                return (
                  <button
                    key={item.symbol}
                    type="button"
                    className={`opening-quick-link ${pos ? 'is-bull' : 'is-bear'}`}
                    onClick={() => onSelectSymbol && onSelectSymbol(item.symbol)}
                    title={`Open live Workstation chart for ${item.symbol}`}
                  >
                    <span className="opening-quick-sym-row">
                      <span className={`opening-quick-dot ${pos ? 'is-bull' : 'is-bear'}`} aria-hidden="true" />
                      <span className="opening-quick-sym">{item.label}</span>
                    </span>
                    <span className={`opening-quick-delta ${pos ? 'is-bull' : 'is-bear'}`}>
                      {formatSignedPct(item.pct)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT CHAMBER: Unified Frosted Observatory Stage */}
        <div
          className="opening-observatory-stage"
          onMouseEnter={() => setTabPaused(true)}
          onMouseLeave={() => setTabPaused(false)}
        >
          <div className="opening-obs-header">
            <span className="opening-obs-mode-badge">
              <span className="opening-mode-dot" aria-hidden="true" />
              <span>{activeSpotlight.modeLabel}</span>
            </span>

            <div className="opening-obs-tabs" role="tablist" aria-label="Spotlight asset mode">
              {[
                { id: 'ai', label: 'AI Pick' },
                { id: 'mover', label: '24H Mover' },
                { id: 'legacy', label: 'All-Time' }
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={spotlightTab === t.id}
                  className={`opening-obs-tab${spotlightTab === t.id ? ' active' : ''}`}
                  onClick={() => {
                    setSpotlightTab(t.id);
                    setTabPaused(true);
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Unified Spotlight Readout + Animated Live Curve */}
          <div
            key={spotlightTab}
            className="opening-obs-hero-readout motion-spotlight"
            role="button"
            tabIndex={0}
            onClick={handleSelectSpotlightDossier}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleSelectSpotlightDossier();
              }
            }}
            title={`Inspect full dossier for ${activeSpotlight.symbol}`}
          >
            <div className="opening-obs-spot-top">
              <div className="opening-obs-spot-id">
                <div className="opening-obs-symbol-row">
                  <span className="opening-obs-symbol">{activeSpotlight.symbol}</span>
                  <span className={`opening-obs-badge ${activeSpotlight.isPositive ? 'is-bull' : 'is-bear'}`}>
                    <span className="opening-badge-pulse" />
                    {activeSpotlight.badgeText}
                  </span>
                </div>
                <span className="opening-obs-company">{activeSpotlight.name}</span>
              </div>

              <div className="opening-obs-price-col">
                <span className="opening-obs-price font-mono tabular-nums">{activeSpotlight.priceText}</span>
                <span className="opening-obs-inspect">
                  <span>Inspect Record</span>
                  <ArrowUpRight size={13} className="opening-inspect-arrow" />
                </span>
              </div>
            </div>

            <p className="opening-obs-desc">{activeSpotlight.subtitle}</p>

            {/* Integrated Animated Momentum Curve with Subtle Reference Grid */}
            <div className="opening-obs-wave-box" aria-hidden="true">
              <svg viewBox="0 0 360 88" className="opening-pulse-svg" preserveAspectRatio="none">
                <defs>
                  <linearGradient id="obsCleanFill" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor={activeSpotlight.isPositive ? '#0ecb81' : '#f6465d'} stopOpacity="0.26" />
                    <stop offset="100%" stopColor={activeSpotlight.isPositive ? '#0ecb81' : '#f6465d'} stopOpacity="0" />
                  </linearGradient>
                  <linearGradient id="obsCleanStroke" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#64748b" stopOpacity="0.35" />
                    <stop offset="45%" stopColor={activeSpotlight.isPositive ? '#0ecb81' : '#f6465d'} />
                    <stop offset="100%" stopColor={activeSpotlight.isPositive ? '#34d399' : '#fb7185'} />
                  </linearGradient>
                </defs>
                <line x1="0" y1="22" x2="360" y2="22" className="opening-wave-gridline" />
                <line x1="0" y1="48" x2="360" y2="48" className="opening-wave-gridline" />
                <line x1="0" y1="74" x2="360" y2="74" className="opening-wave-gridline" />
                <path d={pulsePaths.areaD} fill="url(#obsCleanFill)" className="opening-wave-area-reveal" />
                <path
                  d={pulsePaths.mainD}
                  fill="none"
                  stroke="url(#obsCleanStroke)"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  className="opening-wave-stroke-draw"
                  style={{
                    filter: activeSpotlight.isPositive
                      ? 'drop-shadow(0 2px 8px rgba(14, 203, 129, 0.45))'
                      : 'drop-shadow(0 2px 8px rgba(246, 70, 93, 0.45))'
                  }}
                />
                <circle cx={pulsePaths.endX} cy={pulsePaths.endY} r="9" fill={activeSpotlight.isPositive ? 'rgba(14, 203, 129, 0.22)' : 'rgba(246, 70, 93, 0.22)'} className="opening-wave-halo-outer" />
                <circle cx={pulsePaths.endX} cy={pulsePaths.endY} r="5" fill={activeSpotlight.isPositive ? 'rgba(14, 203, 129, 0.45)' : 'rgba(246, 70, 93, 0.45)'} className="opening-wave-halo" />
                <circle cx={pulsePaths.endX} cy={pulsePaths.endY} r="3.2" fill={activeSpotlight.isPositive ? '#10b981' : '#f43f5e'} />
              </svg>
            </div>
          </div>

          {/* Slim Framed Session Breadth Bar */}
          <div className="opening-breadth-meter">
            <div className="opening-breadth-labels">
              <span className="opening-breadth-title">
                <Activity size={12} className="opening-breadth-icon" />
                <span>Session Breadth</span>
              </span>
              <span className="font-mono tabular-nums">
                <strong className="is-bull">{advancingCount}↑ Advancing</strong>
                <span className="opening-sep-dot"> · </span>
                <strong className="is-bear">{decliningCount}↓ Declining</strong>
              </span>
            </div>
            <div className="opening-breadth-track">
              <div className="opening-breadth-fill" style={{ width: `${advancingPct}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* BOTTOM CLEAN HAIRLINE TELEMETRY RAIL - 4 Refined Glass KPI Slots */}
      <div className="opening-telemetry-dock">
        <div className="opening-telemetry-cell">
          <div className="opening-tel-header">
            <Globe size={13} className="opening-tel-icon" />
            <div className="opening-tel-label">Global Market Cap</div>
          </div>
          <div className="opening-tel-value font-mono tabular-nums">{totalCapFormatted}</div>
          <div className="opening-tel-sub">Across {totalCount}+ Premier Assets</div>
        </div>

        <div className="opening-telemetry-cell">
          <div className="opening-tel-header">
            <Activity size={13} className="opening-tel-icon" />
            <div className="opening-tel-label">Buy Consensus</div>
          </div>
          <div className="opening-tel-value font-mono tabular-nums is-bull">{bullishRatio}%</div>
          <div className="opening-tel-sub">{advancingCount} Advancing · {decliningCount} Declining</div>
        </div>

        <button
          type="button"
          className="opening-telemetry-cell is-clickable"
          onClick={() => {
            const sym = aiPick.symbol || 'NVDA';
            const item = companyLookup.get(sym) || aiPick;
            if (onOpenDeepRecord) onOpenDeepRecord(sym, item);
            else if (onSelectSymbol) onSelectSymbol(sym);
          }}
          title="Open Top AI Conviction Pick complete record"
        >
          <div className="opening-tel-header">
            <Sparkles size={13} className="opening-tel-icon" />
            <div className="opening-tel-label">30D AI Conviction</div>
            <ArrowUpRight size={13} className="opening-tel-arrow" />
          </div>
          <div className="opening-tel-value font-mono tabular-nums">
            <span>{aiPick.symbol || 'NVDA'}</span>
            <span className="opening-tel-inline-delta is-bull">+{Math.abs(Number(aiPick.forecastGain ?? 14.2)).toFixed(1)}%</span>
          </div>
          <div className="opening-tel-sub">{aiPick.name || 'NVIDIA Corporation'}</div>
        </button>

        <button
          type="button"
          className="opening-telemetry-cell is-clickable"
          onClick={() => {
            const sym = allTimeHero.symbol || 'MSFT';
            const item = companyLookup.get(sym) || allTimeHero;
            if (onOpenDeepRecord) onOpenDeepRecord(sym, item);
            else if (onSelectSymbol) onSelectSymbol(sym);
          }}
          title="Open All-Time Best Equity Legend record"
        >
          <div className="opening-tel-header">
            <Award size={13} className="opening-tel-icon" />
            <div className="opening-tel-label">All-Time Legend · {allTimeHero.ipoYear || 1986}</div>
            <ArrowUpRight size={13} className="opening-tel-arrow" />
          </div>
          <div className="opening-tel-value font-mono tabular-nums">
            <span>{allTimeHero.symbol || 'MSFT'}</span>
            <span className="opening-tel-inline-delta is-bull">{formatAllTimePercent(allTimeHero.allTimeReturnPercent || 708343)}</span>
          </div>
          <div className="opening-tel-sub">
            {Math.round(allTimeHero.allTimeMultiple || 7084).toLocaleString()}x Till Now · {allTimeHero.name || 'Microsoft Corporation'}
          </div>
        </button>
      </div>
    </section>
  );
});
