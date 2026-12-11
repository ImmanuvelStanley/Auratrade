import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Newspaper,
  Calendar,
  Globe,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  ExternalLink,
  Search,
  Sparkles,
  Landmark,
  Coins,
  Clock,
  ArrowUpRight,
  ShoppingCart
} from 'lucide-react';
import { CountryFlag } from './CountryFlag';

function formatRelativeTime(isoStr) {
  if (!isoStr) return 'Just now';
  const diffMs = Date.now() - new Date(isoStr).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60000) return 'Just now';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function formatDateLabel(dateStr) {
  if (!dateStr) return 'TBA';
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

function formatCountdown(dateStr) {
  if (!dateStr) return '';
  const target = new Date(`${dateStr}T00:00:00Z`).getTime();
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const diffDays = Math.round((target - today.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Tomorrow';
  if (diffDays > 1) return `In ${diffDays}d`;
  return `${Math.abs(diffDays)}d ago`;
}

const REGION_FILTERS = ['All', 'US', 'India', 'Commodities', 'Crypto & FX'];
const SENTIMENT_FILTERS = ['All', 'Bullish', 'Bearish', 'Neutral'];

export function NewsCalendarDesk({
  onSelectSymbol,
  onOpenTradeModal,
  isActive = true
}) {
  const [subTab, setSubTab] = useState('news'); // 'news' | 'earnings' | 'macro' | 'corporate'
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Filters
  const [newsRegion, setNewsRegion] = useState('All');
  const [newsSentiment, setNewsSentiment] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [earningsRegion, setEarningsRegion] = useState('All');
  const [macroImpact, setMacroImpact] = useState('All');
  const [macroCountry, setMacroCountry] = useState('All');

  const fetchHub = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/stocks/news-calendar${forceRefresh ? '?refresh=1' : ''}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Could not load market news & calendar.');
      }
      setData(json);
    } catch (err) {
      setError(err.message || 'Unable to fetch market news & calendar.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (isActive && !data) {
      fetchHub(false);
    }
  }, [isActive, data, fetchHub]);

  const filteredNews = useMemo(() => {
    const items = Array.isArray(data?.news) ? data.news : [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (newsRegion !== 'All' && item.region !== newsRegion) return false;
      if (newsSentiment !== 'All' && item.sentiment !== newsSentiment) return false;
      if (q) {
        const hay = `${item.title} ${item.publisher} ${(item.tickers || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, newsRegion, newsSentiment, searchQuery]);

  const filteredEarnings = useMemo(() => {
    const items = Array.isArray(data?.earnings) ? data.earnings : [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (earningsRegion !== 'All' && item.region !== earningsRegion) return false;
      if (q) {
        const hay = `${item.symbol} ${item.company} ${item.quarter}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, earningsRegion, searchQuery]);

  const filteredMacro = useMemo(() => {
    const items = Array.isArray(data?.macroEvents) ? data.macroEvents : [];
    return items.filter((ev) => {
      if (macroImpact !== 'All' && ev.impact !== macroImpact) return false;
      if (macroCountry !== 'All' && ev.country !== macroCountry) return false;
      return true;
    });
  }, [data, macroImpact, macroCountry]);

  const dividends = useMemo(
    () => (Array.isArray(data?.corporateActions?.dividends) ? data.corporateActions.dividends : []),
    [data]
  );
  const ipos = useMemo(
    () => (Array.isArray(data?.corporateActions?.ipos) ? data.corporateActions.ipos : []),
    [data]
  );

  const highImpactCount = useMemo(
    () => (Array.isArray(data?.macroEvents) ? data.macroEvents.filter((m) => m.impact === 'HIGH').length : 0),
    [data]
  );

  const newsIsLive = Boolean(data?.provenance?.news?.isLive);
  const updatedTime = data?.updatedAt
    ? new Date(data.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : '—';

  return (
    <section className="news-hub-shell motion-entry" aria-label="Market News, Earnings and Economic Calendar Hub">
      {/* Executive Header Card */}
      <div className="glass-card news-hub-hero">
        <div className="news-hub-hero-top">
          <div className="news-hub-title-cluster">
            <span className="news-hub-emblem">
              <Newspaper size={20} />
            </span>
            <div>
              <div className="news-hub-title-row">
                <h1 className="news-hub-title">Market News &amp; Economic Calendar</h1>
                <span className={`news-hub-prov-pill font-mono ${newsIsLive ? 'is-live' : 'is-ref'}`}>
                  <span className="news-hub-prov-dot" />
                  {newsIsLive ? 'LIVE WIRE' : 'REFERENCE'}
                </span>
              </div>
              <p className="news-hub-subtitle">
                Live financial headlines, quarterly earnings, central bank macro releases, and dividend / IPO trackers.
              </p>
            </div>
          </div>

          <div className="news-hub-hero-actions">
            <span className="news-hub-sync-stamp font-mono">
              <Clock size={12} />
              Updated {updatedTime}
            </span>
            <button
              type="button"
              className="btn btn-secondary news-hub-refresh-btn"
              onClick={() => fetchHub(true)}
              disabled={loading || refreshing}
              title="Refresh live news, earnings & dividend feeds"
            >
              <RefreshCw size={13} className={refreshing ? 'spin' : ''} />
              <span>{refreshing ? 'Syncing…' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* 4-Column KPI Summary Strip */}
        <div className="news-hub-kpi-strip">
          <div className="news-hub-kpi-cell">
            <span className="news-hub-kpi-label">Live Headlines</span>
            <strong className="news-hub-kpi-val font-mono">{data?.news?.length ?? '—'}</strong>
            <span className="news-hub-kpi-sub">{data?.provenance?.news?.source || 'Global Wire'}</span>
          </div>
          <div className="news-hub-kpi-cell">
            <span className="news-hub-kpi-label">Earnings Tracked</span>
            <strong className="news-hub-kpi-val font-mono">{data?.earnings?.length ?? '—'}</strong>
            <span className="news-hub-kpi-sub">{data?.provenance?.earnings?.isLive ? 'Finnhub Live' : 'US & NSE Schedule'}</span>
          </div>
          <div className="news-hub-kpi-cell">
            <span className="news-hub-kpi-label">High-Impact Macro</span>
            <strong className="news-hub-kpi-val font-mono" style={{ color: '#fbbf24' }}>{highImpactCount || '—'}</strong>
            <span className="news-hub-kpi-sub">Fed · RBI · CPI · NFP · ECB</span>
          </div>
          <div className="news-hub-kpi-cell">
            <span className="news-hub-kpi-label">Dividend Payouts</span>
            <strong className="news-hub-kpi-val font-mono" style={{ color: 'var(--bull-green)' }}>{dividends.length || '—'}</strong>
            <span className="news-hub-kpi-sub">{data?.provenance?.corporateActions?.isLive ? 'Yahoo Finance Live' : 'Reference Yields'}</span>
          </div>
        </div>
      </div>

      {/* Sub-Tab Bar + Search */}
      <div className="glass-card news-hub-nav-bar">
        <div className="news-hub-tabs" role="tablist" aria-label="News and calendar sections">
          {[
            { id: 'news', label: 'Live News', icon: Newspaper, count: data?.news?.length },
            { id: 'earnings', label: 'Earnings Calendar', icon: Calendar, count: data?.earnings?.length },
            { id: 'macro', label: 'Macro Calendar', icon: Globe, count: data?.macroEvents?.length },
            { id: 'corporate', label: 'Dividends & IPOs', icon: Coins, count: dividends.length + ipos.length }
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`news-hub-tab-btn${active ? ' is-active' : ''}`}
                onClick={() => setSubTab(t.id)}
              >
                <Icon size={14} />
                <span>{t.label}</span>
                {typeof t.count === 'number' && (
                  <span className="news-hub-tab-count font-mono">{t.count}</span>
                )}
              </button>
            );
          })}
        </div>

        {(subTab === 'news' || subTab === 'earnings') && (
          <div className="news-hub-search-wrap">
            <Search size={13} className="news-hub-search-icon" />
            <input
              type="text"
              className="input-field news-hub-search-input"
              placeholder={subTab === 'news' ? 'Filter headlines or tickers…' : 'Search company or ticker…'}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        )}
      </div>

      {error && (
        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderColor: 'rgba(244, 63, 94, 0.4)', color: 'var(--bear-red)', fontSize: '0.84rem' }}>
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          <RefreshCw size={20} className="spin" style={{ marginBottom: '0.5rem' }} />
          <div style={{ fontSize: '0.86rem' }}>Loading live global news, earnings, macro &amp; dividend feeds…</div>
        </div>
      ) : (
        <>
          {/* TAB 1: LIVE MARKET NEWS */}
          {subTab === 'news' && (
            <div className="news-hub-section">
              <div className="news-hub-filter-bar">
                <div className="news-hub-chip-group">
                  <span className="news-hub-filter-lbl">Region</span>
                  {REGION_FILTERS.map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      className={`news-hub-filter-chip${newsRegion === reg ? ' is-active' : ''}`}
                      onClick={() => setNewsRegion(reg)}
                    >
                      {reg}
                    </button>
                  ))}
                </div>
                <div className="news-hub-chip-group">
                  <span className="news-hub-filter-lbl">Tone</span>
                  {SENTIMENT_FILTERS.map((sent) => (
                    <button
                      key={sent}
                      type="button"
                      className={`news-hub-filter-chip${newsSentiment === sent ? ' is-active' : ''}`}
                      onClick={() => setNewsSentiment(sent)}
                    >
                      {sent}
                    </button>
                  ))}
                </div>
              </div>

              {filteredNews.length === 0 ? (
                <div className="glass-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                  No headlines matched your active filters. Try clearing your search or selecting <strong>All</strong>.
                </div>
              ) : (
                <div className="news-hub-grid">
                  {filteredNews.map((item) => {
                    const sentClass =
                      item.sentiment === 'Bullish' ? 'is-bull' : item.sentiment === 'Bearish' ? 'is-bear' : 'is-neutral';
                    return (
                      <article key={item.id} className="glass-card news-article-card">
                        <div className="news-article-top">
                          <div className="news-article-tags">
                            <span className="news-region-tag">{item.region}</span>
                            <span className={`news-sentiment-tag ${sentClass}`}>
                              {item.sentiment === 'Bullish' && <TrendingUp size={11} />}
                              {item.sentiment === 'Bearish' && <TrendingDown size={11} />}
                              {item.sentiment}
                            </span>
                          </div>
                          <span className="news-article-time font-mono">{formatRelativeTime(item.publishedAt)}</span>
                        </div>

                        {/^https?:\/\//i.test(String(item.url || '').trim()) ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="news-article-headline"
                          >
                            <span>{item.title}</span>
                            <ExternalLink size={13} className="news-article-ext" />
                          </a>
                        ) : (
                          <div className="news-article-headline">
                            <span>{item.title}</span>
                          </div>
                        )}

                        {item.summary && (
                          <p className="news-article-summary">{item.summary}</p>
                        )}

                        <div className="news-article-foot">
                          <span className="news-article-publisher">{item.publisher}</span>
                          {Array.isArray(item.tickers) && item.tickers.length > 0 && (
                            <div className="news-article-tickers">
                              {item.tickers.map((sym) => (
                                <button
                                  key={sym}
                                  type="button"
                                  className="news-ticker-chip font-mono"
                                  onClick={() => onSelectSymbol?.(sym)}
                                  title={`Open ${sym} chart in Workstation`}
                                >
                                  <span>{sym}</span>
                                  <ArrowUpRight size={10} />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: EARNINGS CALENDAR */}
          {subTab === 'earnings' && (
            <div className="glass-card news-hub-table-card">
              <div className="news-hub-table-head">
                <div className="news-hub-chip-group">
                  <span className="news-hub-filter-lbl">Market</span>
                  {['All', 'US', 'India'].map((reg) => (
                    <button
                      key={reg}
                      type="button"
                      className={`news-hub-filter-chip${earningsRegion === reg ? ' is-active' : ''}`}
                      onClick={() => setEarningsRegion(reg)}
                    >
                      {reg}
                    </button>
                  ))}
                </div>
                <span className="news-hub-source-note font-mono">
                  Source: {data?.provenance?.earnings?.source || 'Earnings Schedule'}
                </span>
              </div>

              <div className="news-hub-table-scroll">
                <table className="news-hub-table">
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Asset</th>
                      <th>Session</th>
                      <th>EPS Est.</th>
                      <th>EPS Actual</th>
                      <th>Surprise</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredEarnings.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                          No earnings events match the selected market filter.
                        </td>
                      </tr>
                    ) : filteredEarnings.map((row) => {
                      const hasSurprise = typeof row.surprisePct === 'number';
                      const isBeat = hasSurprise && row.surprisePct >= 0;
                      return (
                        <tr key={`${row.symbol}_${row.date}`}>
                          <td>
                            <div className="font-mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                              {formatDateLabel(row.date)}
                            </div>
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                              {formatCountdown(row.date)}
                            </div>
                          </td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              <CountryFlag countryCode={row.region === 'India' ? 'IN' : 'US'} symbol={row.symbol} size="sm" />
                              <div>
                                <div className="font-mono" style={{ fontWeight: 800, color: 'var(--text-primary)' }}>{row.symbol}</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{row.company}</div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="news-session-pill">{row.session}</span>
                          </td>
                          <td className="font-mono">
                            {row.epsEstimate !== null ? `${row.currency}${Number(row.epsEstimate).toFixed(2)}` : '—'}
                          </td>
                          <td className="font-mono" style={{ fontWeight: 700 }}>
                            {row.epsActual !== null ? `${row.currency}${Number(row.epsActual).toFixed(2)}` : 'Pending'}
                          </td>
                          <td>
                            {hasSurprise ? (
                              <span className={`news-sentiment-tag font-mono ${isBeat ? 'is-bull' : 'is-bear'}`}>
                                {isBeat ? '+' : ''}{row.surprisePct}%
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>Upcoming</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: '0.35rem' }}>
                              <button
                                type="button"
                                className="btn btn-secondary news-row-btn"
                                onClick={() => onSelectSymbol?.(row.symbol)}
                              >
                                Chart
                              </button>
                              {onOpenTradeModal && (
                                <button
                                  type="button"
                                  className="btn btn-bull news-row-btn"
                                  onClick={() => onOpenTradeModal(row.symbol)}
                                >
                                  <ShoppingCart size={11} /> Trade
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: MACRO ECONOMIC CALENDAR */}
          {subTab === 'macro' && (
            <div className="news-hub-section">
              <div className="news-hub-filter-bar">
                <div className="news-hub-chip-group">
                  <span className="news-hub-filter-lbl">Impact</span>
                  {['All', 'HIGH', 'MEDIUM'].map((imp) => (
                    <button
                      key={imp}
                      type="button"
                      className={`news-hub-filter-chip${macroImpact === imp ? ' is-active' : ''}`}
                      onClick={() => setMacroImpact(imp)}
                    >
                      {imp === 'All' ? 'All Impact' : imp === 'HIGH' ? 'High Impact' : 'Medium'}
                    </button>
                  ))}
                </div>
                <div className="news-hub-chip-group">
                  <span className="news-hub-filter-lbl">Economy</span>
                  {[
                    { id: 'All', label: 'All' },
                    { id: 'US', label: 'US' },
                    { id: 'IN', label: 'India' },
                    { id: 'EU', label: 'Eurozone' },
                    { id: 'JP', label: 'Japan' }
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      className={`news-hub-filter-chip${macroCountry === c.id ? ' is-active' : ''}`}
                      onClick={() => setMacroCountry(c.id)}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
                <span className="news-hub-source-note font-mono">
                  {data?.provenance?.macro?.source || 'Reference Macro Schedule'}
                </span>
              </div>

              <div className="news-macro-list">
                {filteredMacro.length === 0 ? (
                  <div className="glass-card" style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                    No macro economic releases match the current impact and economy filters.
                  </div>
                ) : filteredMacro.map((ev) => (
                  <div key={ev.id} className="glass-card news-macro-card">
                    <div className="news-macro-left">
                      <div className="news-macro-head-row">
                        <CountryFlag countryCode={ev.country} size="sm" />
                        <span className="news-region-tag">{ev.countryName}</span>
                        <span className={`news-impact-pill ${ev.impact === 'HIGH' ? 'is-high' : 'is-med'}`}>
                          {ev.impact} IMPACT
                        </span>
                        <span className="news-macro-countdown font-mono">
                          {formatDateLabel(ev.date)} · {ev.timeUtc} ({formatCountdown(ev.date)})
                        </span>
                      </div>
                      <h3 className="news-macro-title">{ev.event}</h3>
                      <p className="news-macro-why">{ev.whyItMatters}</p>
                    </div>

                    <div className="news-macro-metrics">
                      <div className="news-macro-stat">
                        <span>Forecast</span>
                        <strong className="font-mono">{ev.forecast}</strong>
                      </div>
                      <div className="news-macro-stat">
                        <span>Previous</span>
                        <strong className="font-mono" style={{ color: 'var(--text-secondary)' }}>{ev.previous}</strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 4: DIVIDENDS & IPO WATCH */}
          {subTab === 'corporate' && (
            <div className="news-corporate-grid">
              <div className="glass-card news-hub-table-card">
                <div className="news-hub-table-head">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.92rem' }}>
                    <Coins size={15} style={{ color: '#efc66d' }} />
                    <span>Global &amp; NSE Dividend Payouts</span>
                  </div>
                  <span className="news-hub-source-note font-mono">
                    {data?.provenance?.corporateActions?.isLive ? 'Yahoo Finance Live' : 'Reference Schedule'}
                  </span>
                </div>
                <div className="news-hub-table-scroll">
                  <table className="news-hub-table">
                    <thead>
                      <tr>
                        <th>Asset</th>
                        <th>Ex-Date</th>
                        <th>Last Payout</th>
                        <th>Est. Yield</th>
                        <th style={{ textAlign: 'right' }}>Open</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dividends.map((d) => (
                        <tr key={`${d.symbol}_${d.exDate}`}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                              <CountryFlag countryCode={d.region === 'India' ? 'IN' : 'US'} symbol={d.symbol} size="sm" />
                              <div>
                                <div className="font-mono" style={{ fontWeight: 800 }}>{d.symbol}</div>
                                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>{d.company}</div>
                              </div>
                            </div>
                          </td>
                          <td className="font-mono">{formatDateLabel(d.exDate)}</td>
                          <td className="font-mono" style={{ fontWeight: 700, color: 'var(--bull-green)' }}>
                            {d.currency}{Number(d.amount || 0).toFixed(2)}
                          </td>
                          <td className="font-mono">
                            {d.annualYieldPct ? `${d.annualYieldPct}%` : '—'}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="btn btn-secondary news-row-btn"
                              onClick={() => onSelectSymbol?.(d.symbol)}
                            >
                              Chart
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="glass-card news-hub-table-card">
                <div className="news-hub-table-head">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.92rem' }}>
                    <Landmark size={15} style={{ color: 'var(--accent-cyan)' }} />
                    <span>Global &amp; India IPO Watchlist</span>
                  </div>
                  <span className="news-hub-source-note font-mono">Reference Pipeline</span>
                </div>
                <div className="news-ipo-list">
                  {ipos.map((ipo) => (
                    <div key={ipo.name} className="news-ipo-card">
                      <div>
                        <div className="news-ipo-name">{ipo.name}</div>
                        <div className="news-ipo-meta">
                          <span>{ipo.exchange}</span>
                          <span>·</span>
                          <span>{ipo.sector}</span>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <div className="font-mono" style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                          {ipo.estSize}
                        </div>
                        <span className="news-region-tag" style={{ marginTop: '0.2rem', display: 'inline-flex' }}>
                          <Sparkles size={10} style={{ marginRight: '3px' }} />
                          {ipo.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default NewsCalendarDesk;
