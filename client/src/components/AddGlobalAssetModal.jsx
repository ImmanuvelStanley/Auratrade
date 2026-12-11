import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Globe,
  Search,
  Plus,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowUpRight,
  BarChart2
} from 'lucide-react';

const EXAMPLE_GLOBAL_TICKERS = [
  { symbol: 'SNOW', label: 'SNOW (US)' },
  { symbol: 'HAL.NS', label: 'HAL.NS (India)' },
  { symbol: 'RR.L', label: 'RR.L (UK)' },
  { symbol: 'RHM.DE', label: 'RHM.DE (Germany)' },
  { symbol: '7974.T', label: '7974.T (Japan)' },
  { symbol: 'BTC-USD', label: 'BTC-USD (Crypto)' }
];

export function AddGlobalAssetModal({
  isOpen,
  onClose,
  onAssetAdded,
  onOpenDeepRecord,
  onOpenChart
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [addingSym, setAddingSym] = useState('');
  const [addedAsset, setAddedAsset] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setAddedAsset(null);
    const t = setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener('keydown', onKey);
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const q = query.trim();
    if (q.length < 1) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/stocks/global-lookup?q=${encodeURIComponent(q)}`);
        const json = await res.json();
        if (!cancelled) {
          setResults(json.success && Array.isArray(json.data) ? json.data : []);
        }
      } catch (_) {
        if (!cancelled) setResults([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const handleAddSymbol = async (rawSymbol) => {
    const sym = String(rawSymbol || '').toUpperCase().trim();
    if (!sym) return;
    setAddingSym(sym);
    setErrorMsg('');
    setAddedAsset(null);
    try {
      const res = await fetch('/api/stocks/catalog/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: sym })
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.company) {
        throw new Error(json.error || `Could not find "${sym}" on global exchanges.`);
      }
      setAddedAsset({
        ...json.company,
        alreadyExists: Boolean(json.alreadyExists),
        totalCatalogCount: json.totalCatalogCount
      });
      setResults((prev) =>
        prev.map((item) =>
          item.symbol.toUpperCase() === json.company.symbol.toUpperCase()
            ? { ...item, inCatalog: true }
            : item
        )
      );
      if (onAssetAdded) onAssetAdded(json.company, Boolean(json.alreadyExists));
    } catch (err) {
      setErrorMsg(err.message || 'Unable to ingest symbol from global exchanges.');
    } finally {
      setAddingSym('');
    }
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    const exact = results.find((r) => r.symbol.toUpperCase() === trimmed.toUpperCase());
    if (exact && exact.inCatalog) {
      if (onOpenDeepRecord) onOpenDeepRecord(exact.symbol);
      onClose();
      return;
    }
    handleAddSymbol(exact ? exact.symbol : trimmed);
  };

  return createPortal(
    <div className="aga-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Add Global Company or Asset">
      <div className="aga-modal glass-card" onClick={(e) => e.stopPropagation()}>
        <div className="aga-header">
          <div className="aga-title-wrap">
            <div className="aga-icon">
              <Globe size={18} />
            </div>
            <div>
              <h2 className="aga-title">Add Any Global Company or Asset</h2>
              <p className="aga-sub">
                Ingest any publicly traded stock, ETF, or crypto worldwide — unlocks full live charts, DCF valuation, options chain &amp; paper trading.
              </p>
            </div>
          </div>
          <button type="button" className="tp-icon-ghost" onClick={onClose} aria-label="Close modal">
            <X size={16} />
          </button>
        </div>

        <form className="aga-search-row" onSubmit={handleFormSubmit}>
          <div className="aga-search-wrap">
            <Search size={15} className="aga-search-ico" />
            <input
              ref={inputRef}
              type="text"
              className="aga-search-input"
              placeholder="Type company name or global ticker (e.g. Ferrari, TCS.NS, 7203.T, SHOP)..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {query && (
              <button type="button" className="aga-clear-btn" onClick={() => setQuery('')} aria-label="Clear search">
                <X size={13} />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="btn btn-primary aga-submit-btn"
            disabled={!query.trim() || Boolean(addingSym)}
          >
            {addingSym ? <Loader2 size={14} className="spin" /> : <Plus size={14} />}
            <span>{addingSym ? 'Adding...' : 'Add Ticker'}</span>
          </button>
        </form>

        <div className="aga-examples">
          <span className="aga-ex-label">EXCHANGES:</span>
          {EXAMPLE_GLOBAL_TICKERS.map((ex) => (
            <button
              key={ex.symbol}
              type="button"
              className="aga-ex-chip font-mono"
              onClick={() => setQuery(ex.symbol)}
            >
              {ex.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div className="aga-banner is-err">
            <AlertCircle size={15} />
            <span>{errorMsg}</span>
          </div>
        )}

        {addedAsset && (
          <div className="aga-banner is-ok">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
              <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800 }}>
                  {addedAsset.alreadyExists ? 'Ready in Catalog:' : 'Added to AuraTrade Catalog:'}{' '}
                  <span className="font-mono">{addedAsset.symbol}</span> — {addedAsset.name}
                </div>
                <div style={{ fontSize: '0.71rem', opacity: 0.9 }}>
                  {addedAsset.exchange} · {addedAsset.sector} · Live Price: {addedAsset.currency} {Number(addedAsset.price || 0).toLocaleString()}
                  {addedAsset.totalCatalogCount ? ` · Catalog: ${addedAsset.totalCatalogCount} assets` : ''}
                </div>
              </div>
            </div>
            <div style={{ display: 'inline-flex', gap: '0.4rem', flexShrink: 0 }}>
              {onOpenDeepRecord && (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ height: '30px', padding: '0 0.68rem', fontSize: '0.72rem' }}
                  onClick={() => { onOpenDeepRecord(addedAsset.symbol); onClose(); }}
                >
                  Full Record <ArrowUpRight size={12} />
                </button>
              )}
              {onOpenChart && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ height: '30px', padding: '0 0.65rem', fontSize: '0.72rem' }}
                  onClick={() => { onOpenChart(addedAsset.symbol); onClose(); }}
                >
                  <BarChart2 size={12} /> Chart
                </button>
              )}
            </div>
          </div>
        )}

        <div className="aga-results">
          {searching ? (
            <div className="aga-empty">
              <Loader2 size={16} className="spin" />
              <span>Searching global exchanges...</span>
            </div>
          ) : query.trim().length === 0 ? (
            <div className="aga-empty">
              <span>Search by company name or exchange ticker (US, NSE <code>.NS</code>, LSE <code>.L</code>, XETRA <code>.DE</code>, TSE <code>.T</code>, TSX <code>.TO</code>, HKEX <code>.HK</code>).</span>
            </div>
          ) : results.length === 0 ? (
            <div className="aga-empty">
              <span>No suggestions returned. Click <strong>Add Ticker</strong> above to look up <strong className="font-mono">{query.toUpperCase()}</strong> directly on Yahoo Finance.</span>
            </div>
          ) : (
            results.map((item) => (
              <div key={item.symbol} className="aga-row">
                <div className="aga-row-main">
                  <span className="aga-flag">{item.countryFlag || '🌐'}</span>
                  <div style={{ minWidth: 0 }}>
                    <div className="aga-row-top">
                      <span className="aga-sym font-mono">{item.symbol}</span>
                      <span className="aga-name">{item.name}</span>
                    </div>
                    <div className="aga-row-meta">
                      <span>{item.exchange}</span>
                      <span>·</span>
                      <span>{item.sector}</span>
                      <span>·</span>
                      <span>{item.country}</span>
                    </div>
                  </div>
                </div>
                <div className="aga-row-actions">
                  {item.inCatalog ? (
                    <button
                      type="button"
                      className="btn btn-secondary aga-row-btn"
                      onClick={() => {
                        if (onOpenDeepRecord) onOpenDeepRecord(item.symbol);
                        onClose();
                      }}
                    >
                      <span>In Catalog · Open</span>
                      <ArrowUpRight size={12} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary aga-row-btn"
                      disabled={addingSym === item.symbol}
                      onClick={() => handleAddSymbol(item.symbol)}
                    >
                      {addingSym === item.symbol ? <Loader2 size={12} className="spin" /> : <Plus size={12} />}
                      <span>{addingSym === item.symbol ? 'Adding...' : 'Add Live'}</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

export default AddGlobalAssetModal;
