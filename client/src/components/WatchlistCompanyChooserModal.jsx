import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Search,
  Check,
  Plus,
  Globe,
  TrendingUp,
  TrendingDown,
  Layers,
  Filter,
  Zap,
  Bookmark
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { CountryFlag } from './CountryFlag';
import { getCurrencyPrefix } from '../utils/currencyUtils';
import { defaultAllCompanies } from '../data/defaultAllCompanies';

// Pre-seeded market catalog so Watchlist Chooser opens with 0ms populated assets
let cachedMarketCompanies = Array.isArray(defaultAllCompanies?.companies) && defaultAllCompanies.companies.length > 0
  ? defaultAllCompanies.companies
  : null;

const MARKET_REGIONS = [
  { id: 'all', label: 'All Markets', flag: 'ALL', count: '300+' },
  { id: 'north_america', label: 'North America', flag: '🇺🇸', count: '75' },
  { id: 'europe', label: 'Europe (UK / EU)', flag: '🇪🇺', count: '24' },
  { id: 'asiapac', label: 'Asia-Pacific', flag: '🇯🇵', count: '20' },
  { id: 'india_emerging', label: 'India Emerging', flag: '🇮🇳', count: '22' },
  { id: 'latam_mideast', label: 'LatAm & MidEast', flag: 'INTL', count: '8' },
  { id: 'etf', label: 'ETFs & Digital', flag: 'ETF', count: '12' }
];

const SECTORS = [
  'All Sectors',
  'Technology',
  'Semiconductors',
  'Financial Services',
  'Consumer Cyclical',
  'Healthcare',
  'Energy',
  'Communication Services',
  'Index ETF',
  'Consumer Defensive',
  'Industrials'
];

export function WatchlistCompanyChooserModal({
  isOpen,
  onClose,
  watchlistSymbols = [],
  onAddToWatchlist,
  onRemoveFromWatchlist,
  onSelectSymbol
}) {
  const { quotes } = useSocket();
  const [companies, setCompanies] = useState(cachedMarketCompanies || []);
  const [loading, setLoading] = useState(!cachedMarketCompanies);
  const [selectedRegion, setSelectedRegion] = useState('all');
  const [selectedSector, setSelectedSector] = useState('All Sectors');
  const [searchQuery, setSearchQuery] = useState('');

  // Close modal on Escape key press
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Fetch market catalog if not already cached
  useEffect(() => {
    if (!isOpen) return;
    if (cachedMarketCompanies && cachedMarketCompanies.length > 0) {
      setCompanies(cachedMarketCompanies);
      setLoading(false);
      return;
    }

    let isMounted = true;
    async function fetchAllMarkets() {
      setLoading(true);
      try {
        const res = await fetch('/api/stocks/all-markets');
        const json = await res.json();
        if (json.success && json.data && Array.isArray(json.data.companies)) {
          cachedMarketCompanies = json.data.companies;
          if (isMounted) setCompanies(json.data.companies);
        }
      } catch (err) {
        console.error('Failed to load market companies for watchlist chooser:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    fetchAllMarkets();

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  // Build dynamic sector list covering all loaded market sectors (including Precious Metals, Financials, Digital Asset)
  const sectorOptions = useMemo(() => {
    const set = new Set(SECTORS.filter((s) => s !== 'All Sectors'));
    (companies || []).forEach((c) => {
      if (c?.sector) set.add(c.sector);
    });
    return ['All Sectors', ...Array.from(set).sort((a, b) => a.localeCompare(b))];
  }, [companies]);

  // Filter companies based on client needs
  const filteredCompanies = useMemo(() => {
    let list = companies;

    if (selectedRegion !== 'all') {
      list = list.filter((c) => {
        const reg = String(c.region || '').toLowerCase();
        if (selectedRegion === 'india_emerging') return reg.includes('india');
        if (selectedRegion === 'etf') return reg === 'etf' || reg === 'global_commodities';
        if (selectedRegion === 'asiapac') return reg === 'asiapac' || reg === 'asia_pacific';
        return reg === selectedRegion;
      });
    }

    if (selectedSector !== 'All Sectors') {
      list = list.filter((c) => c.sector === selectedSector);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (c) =>
          c.symbol?.toLowerCase().includes(q) ||
          c.name?.toLowerCase().includes(q) ||
          c.country?.toLowerCase().includes(q) ||
          c.exchange?.toLowerCase().includes(q) ||
          c.sector?.toLowerCase().includes(q)
      );
    }

    return list;
  }, [companies, selectedRegion, selectedSector, searchQuery]);

  if (!isOpen) return null;

  const modalContent = (
    <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Watchlist Asset Chooser" onClick={onClose}>
      <div
        className="watchlist-chooser-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL HEADER */}
        <div className="watchlist-chooser-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                minWidth: '38px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.2), rgba(99, 102, 241, 0.2))',
                border: '1px solid rgba(6, 182, 212, 0.4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--accent-cyan)',
                flexShrink: 0
              }}
            >
              <Globe size={20} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                <h2
                  style={{
                    fontFamily: 'var(--font-brand)',
                    fontSize: 'clamp(1.05rem, 2.5vw, 1.28rem)',
                    fontWeight: 800,
                    margin: 0,
                    color: 'var(--text-primary)',
                    letterSpacing: '-0.02em',
                    lineHeight: 1.2
                  }}
                >
                  Watchlist
                </h2>
                <span
                  className="badge-pill"
                  style={{
                    background: 'rgba(16, 185, 129, 0.15)',
                    color: 'var(--bull-green)',
                    border: '1px solid rgba(16, 185, 129, 0.3)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    whiteSpace: 'nowrap'
                  }}
                >
                  {watchlistSymbols.length} Monitored
                </span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px', lineHeight: 1.3 }}>
                Choose companies across global markets &amp; regional exchanges to customize your live streaming desk
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            title="Close"
            style={{ width: '34px', height: '34px', minWidth: '34px', color: 'var(--text-secondary)', flexShrink: 0 }}
          >
            <X size={18} />
          </button>
        </div>

        {/* REGIONAL MARKET SELECTOR TABS */}
        <div className="watchlist-chooser-regions">
          <span
            style={{
              fontSize: '0.71rem',
              fontWeight: 700,
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
              whiteSpace: 'nowrap',
              flexShrink: 0
            }}
          >
            <Filter size={12} style={{ color: 'var(--accent-cyan)' }} />
            Market:
          </span>

          {MARKET_REGIONS.map((reg) => {
            const isActive = selectedRegion === reg.id;
            return (
              <button
                key={reg.id}
                type="button"
                onClick={() => setSelectedRegion(reg.id)}
                className={`watchlist-chooser-region-btn ${isActive ? 'active' : ''}`}
              >
                <span>{reg.label}</span>
              </button>
            );
          })}
        </div>

        {/* SEARCH & SECTOR FILTER CONTROL BAR */}
        <div className="watchlist-chooser-controls">
          <div className="watchlist-chooser-search">
            <Search size={15} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
            <input
              type="text"
              id="watchlist-chooser-search-input"
              name="chooserSearch"
              autoComplete="off"
              placeholder="Search ticker, company or country..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                background: 'transparent',
                border: 'none',
                outline: 'none',
                color: 'var(--text-primary)',
                fontSize: '0.84rem',
                width: '100%',
                minWidth: 0
              }}
            />
            {searchQuery && (
              <button
                type="button"
                className="btn-icon"
                onClick={() => setSearchQuery('')}
                style={{ width: '20px', height: '20px', padding: 0, flexShrink: 0 }}
                title="Clear Search"
              >
                <X size={12} />
              </button>
            )}
          </div>

          <div className="watchlist-chooser-meta-group">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flex: '1 1 auto' }}>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 600, whiteSpace: 'nowrap' }}>Sector:</span>
              <select
                id="watchlist-chooser-sector-select"
                name="chooserSector"
                className="custom-input"
                value={selectedSector}
                onChange={(e) => setSelectedSector(e.target.value)}
                style={{
                  padding: '0.35rem 1.75rem 0.35rem 0.6rem',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  borderRadius: '6px',
                  minWidth: '140px',
                  flex: '1 1 auto'
                }}
              >
                {sectorOptions.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>

            <div className="watchlist-chooser-count-pill">
              Showing <strong style={{ color: 'var(--text-primary)' }}>{filteredCompanies.length}</strong> of {companies.length} assets
            </div>
          </div>
        </div>

        {/* SCROLLABLE COMPANY CARDS GRID */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '0.95rem clamp(0.75rem, 2.2vw, 1.35rem)',
            boxSizing: 'border-box',
            width: '100%',
            minHeight: 0
          }}
        >
          {loading && companies.length === 0 ? (
            <div style={{ padding: '4rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              <div className="loading-spinner" style={{ margin: '0 auto 1rem', width: '28px', height: '28px' }} />
              Loading verified companies across global market exchanges...
            </div>
          ) : filteredCompanies.length === 0 ? (
            <div
              style={{
                padding: '3.5rem 1.5rem',
                textAlign: 'center',
                color: 'var(--text-muted)',
                background: 'var(--bg-input)',
                borderRadius: '12px',
                border: '1px dashed var(--border-subtle)'
              }}
            >
              <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                No companies found
              </div>
              <p style={{ fontSize: '0.82rem', margin: '0 auto 1rem', maxWidth: '400px' }}>
                No assets matched your search &ldquo;{searchQuery}&rdquo; in the selected market filter.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setSelectedRegion('all');
                  setSelectedSector('All Sectors');
                  setSearchQuery('');
                }}
                style={{ fontSize: '0.78rem', padding: '0.4rem 0.85rem' }}
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="watchlist-chooser-grid">
              {filteredCompanies.map((c) => {
                const inWatchlist = watchlistSymbols.includes(c.symbol);
                const live = quotes[c.symbol];
                const price = Number(live?.price ?? c.price) || 0;
                const changePercent = Number(live?.changePercent ?? c.changePercent) || 0;
                const isBull = changePercent >= 0;

                return (
                  <div
                    key={c.symbol}
                    className={`watchlist-chooser-item-card ${inWatchlist ? 'is-added' : ''}`}
                  >
                    {/* Top Row: Country Flag, Market Exchange & Market Cap */}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem', gap: '0.4rem', minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0, overflow: 'hidden' }}>
                          <CountryFlag country={c.country} countryCode={c.countryCode} symbol={c.symbol} countryFlag={c.countryFlag} size="md" />
                          <span
                            style={{
                              fontSize: '0.66rem',
                              fontFamily: 'var(--font-mono)',
                              padding: '0.12rem 0.42rem',
                              background: 'var(--bg-card)',
                              borderRadius: '4px',
                              color: 'var(--accent-cyan)',
                              border: '1px solid var(--border-subtle)',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                          >
                            {c.exchange || 'Global'} • {c.currency || 'USD'}
                          </span>
                        </div>

                        <span
                          style={{
                            fontSize: '0.68rem',
                            fontFamily: 'var(--font-mono)',
                            color: 'var(--text-muted)',
                            fontWeight: 600,
                            flexShrink: 0,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          {c.marketCapFormatted || ''}
                        </span>
                      </div>

                      {/* Symbol & Sector */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem', marginBottom: '0.2rem', minWidth: 0 }}>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: '1.05rem',
                            fontWeight: 800,
                            color: 'var(--text-primary)',
                            letterSpacing: '0.02em',
                            cursor: onSelectSymbol ? 'pointer' : 'default',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            minWidth: 0
                          }}
                          onClick={() => {
                            if (onSelectSymbol) {
                              onSelectSymbol(c.symbol);
                              if (onClose) onClose();
                            }
                          }}
                        >
                          {c.symbol}
                        </span>
                        <span
                          style={{
                            fontSize: '0.67rem',
                            padding: '0.12rem 0.42rem',
                            background: 'var(--bg-card)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: '4px',
                            color: 'var(--text-secondary)',
                            maxWidth: '132px',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            flexShrink: 0
                          }}
                          title={c.sector}
                        >
                          {c.sector}
                        </span>
                      </div>

                      <div
                        style={{
                          fontSize: '0.77rem',
                          color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          maxWidth: '100%',
                          marginBottom: '0.7rem'
                        }}
                        title={c.name}
                      >
                        {c.name}
                      </div>
                    </div>

                    {/* Bottom Row: Price & 1-Click Action Button */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.45rem',
                        paddingTop: '0.6rem',
                        borderTop: '1px solid var(--border-subtle)',
                        marginTop: 'auto',
                        minWidth: 0
                      }}
                    >
                      {/* Price & Change Pill */}
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem', minWidth: 0, overflow: 'hidden' }}>
                        <span className="font-mono" style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                          {getCurrencyPrefix(live?.currency || c.currency, c.symbol)}{price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                        <span
                          className={`quote-change-pill ${isBull ? 'bull' : 'bear'}`}
                          style={{ fontSize: '0.68rem', padding: '0.1rem 0.34rem', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', flexShrink: 0 }}
                        >
                          {isBull ? '+' : ''}
                          {changePercent.toFixed(2)}%
                        </span>
                      </div>

                      {/* Add/Remove Action Button */}
                      {inWatchlist ? (
                        <button
                          type="button"
                          className="watchlist-action-btn in-watchlist"
                          onClick={() => onRemoveFromWatchlist(c.symbol)}
                          style={{
                            padding: '0.34rem 0.62rem',
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            borderRadius: '6px',
                            background: 'rgba(16, 185, 129, 0.15)',
                            color: 'var(--bull-green)',
                            border: '1px solid rgba(16, 185, 129, 0.4)',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.28rem',
                            transition: 'all 0.15s ease',
                            flexShrink: 0,
                            whiteSpace: 'nowrap'
                          }}
                          title="Click to remove from your watchlist"
                        >
                          <Check size={12} />
                          <span>In Watchlist</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="watchlist-action-btn add"
                          onClick={() => onAddToWatchlist(c.symbol)}
                          style={{
                            padding: '0.34rem 0.68rem',
                            fontSize: '0.73rem',
                            fontWeight: 700,
                            borderRadius: '6px',
                            background: 'var(--accent-primary, #2563eb)',
                            color: '#fff',
                            border: 'none',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.28rem',
                            transition: 'all 0.15s ease',
                            boxShadow: '0 2px 8px rgba(6, 182, 212, 0.25)',
                            flexShrink: 0,
                            whiteSpace: 'nowrap'
                          }}
                          title="Add to personal watchlist"
                        >
                          <Plus size={13} />
                          <span>Add to Watchlist</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        <div className="watchlist-chooser-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            <Zap size={14} style={{ color: '#10b981', flexShrink: 0 }} fill="currentColor" />
            <span>
              <strong style={{ color: 'var(--text-primary)' }}>{watchlistSymbols.length}</strong> companies actively streaming in your Live Watchlist
            </span>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            onClick={onClose}
            style={{
              padding: '0.45rem 1.3rem',
              fontSize: '0.82rem',
              fontWeight: 700,
              background: 'var(--accent-primary, #2563eb)',
              border: '1px solid var(--border-subtle)',
              borderRadius: '8px'
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}

export default WatchlistCompanyChooserModal;
