import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Clock,
  Calendar,
  Keyboard,
  ShieldCheck,
  Server
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { CountryFlag } from './CountryFlag';

function formatHolidayDate(iso) {
  if (!iso) return '—';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
}

const STATUS_BADGE_MAP = {
  OPEN: 'is-open',
  'PRE-MARKET': 'is-ext',
  'AFTER-HOURS': 'is-ext',
  HOLIDAY: 'is-hol',
  CLOSED: 'is-closed'
};

const QUICK_HELP_SHORTCUTS = [
  { keys: '/  or  Ctrl + K', desc: 'Search any US, NSE, Global, Bullion, or Crypto ticker instantly' },
  { keys: '?', desc: 'Open the interactive keyboard shortcuts modal' },
  { keys: 'Esc', desc: 'Dismiss any active modal, dropdown, or search drawer' },
  { keys: 'Alt + 1 – 5', desc: 'Jump directly between Screener, Workstation, NSE, Global & Bullion' }
];

export function SystemStatusView({ onBack, onNavigateDoc }) {
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pingMs, setPingMs] = useState(null);
  const [error, setError] = useState('');
  const abortRef = useRef(null);

  const loadStatus = useCallback(async (isRefresh = false) => {
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    const t0 = performance.now();
    try {
      const res = await fetch('/api/health/status', { signal: controller.signal });
      const json = await res.json();
      if (controller.signal.aborted) return;
      setPingMs(Math.max(1, Math.round(performance.now() - t0)));
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Unable to load system status.');
      }
      setStatusData(json);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      setError(err.message || 'Status API unreachable.');
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    loadStatus(false);
    const id = setInterval(() => loadStatus(true), 60000);
    return () => {
      clearInterval(id);
      if (abortRef.current) abortRef.current.abort();
    };
  }, [loadStatus]);

  const isChecking = loading && !statusData;
  const isOperational = isChecking || statusData?.overallStatus === 'OPERATIONAL';

  return (
    <div className="status-page-shell">
      <div className="status-page-container">
        {/* Top Nav */}
        <div className="status-page-nav">
          <BrandLogo onClick={onBack} title="Return to AuraTrade Workstation" />
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
            <button
              type="button"
              className="btn btn-secondary status-nav-btn"
              onClick={() => loadStatus(true)}
              disabled={refreshing}
            >
              <RefreshCw size={13} className={refreshing ? 'spin' : ''} />
              <span>{refreshing ? 'Checking…' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              className="btn btn-primary status-nav-btn"
              onClick={onBack}
            >
              <ArrowLeft size={14} />
              <span>Back to Workstation</span>
            </button>
          </div>
        </div>

        {/* Overall Health Banner */}
        <div className={`glass-card status-banner-card ${isOperational ? 'is-ok' : 'is-warn'}`}>
          <div className="status-banner-left">
            <span className={`status-banner-icon ${isOperational ? 'is-ok' : 'is-warn'}`}>
              {isChecking ? <Activity size={22} /> : isOperational ? <CheckCircle2 size={22} /> : <AlertTriangle size={22} />}
            </span>
            <div>
              <h1 className="status-banner-title">
                {loading && !statusData
                  ? 'Checking AuraTrade Platform Health…'
                  : isOperational
                    ? 'All Core Systems Operational'
                    : 'Partial Service Degradation Detected'}
              </h1>
              <p className="status-banner-sub">
                Live telemetry across market data feeds, global exchange sessions, order evaluator, and API gateway.
              </p>
            </div>
          </div>

          <div className="status-banner-meta font-mono">
            <div>
              <span className="status-meta-k">API Ping</span>
              <strong>{pingMs !== null ? `${pingMs} ms` : '—'}</strong>
            </div>
            <div>
              <span className="status-meta-k">Runtime</span>
              <strong style={{ textTransform: 'uppercase' }}>{statusData?.runtime || '—'}</strong>
            </div>
            <div>
              <span className="status-meta-k">Checked</span>
              <strong>
                {statusData?.timestamp
                  ? new Date(statusData.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                  : '—'}
              </strong>
            </div>
          </div>
        </div>

        {error && (
          <div className="glass-card" style={{ padding: '1rem 1.25rem', color: 'var(--bear-red)', borderColor: 'rgba(244, 63, 94, 0.4)' }}>
            {error}
          </div>
        )}

        {/* Section 1: Live Global Exchange Market Hours */}
        <div className="glass-card status-section-card">
          <div className="status-section-head">
            <div className="status-section-title">
              <Clock size={16} style={{ color: '#efc66d' }} />
              <h2>Global Exchange Sessions</h2>
            </div>
            <span className="status-section-note font-mono">Timezone &amp; Holiday-Aware Live Clocks</span>
          </div>

          <div className="status-exchanges-grid">
            {(statusData?.exchanges || []).map((ex) => (
              <div key={ex.id} className="status-exchange-tile">
                <div className="status-exchange-top">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                    <CountryFlag countryCode={ex.country} size="sm" />
                    <strong className="status-exchange-name">{ex.name}</strong>
                  </div>
                  <span className={`status-ex-pill font-mono ${STATUS_BADGE_MAP[ex.status] || 'is-closed'}`}>
                    {ex.status}
                  </span>
                </div>
                <div className="status-exchange-time font-mono">{ex.localTime}</div>
                <div className="status-exchange-sub">
                  <span>{ex.detail}</span>
                  <span>·</span>
                  <span>{ex.hoursLabel}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Section 2: Core Services Health */}
        <div className="glass-card status-section-card">
          <div className="status-section-head">
            <div className="status-section-title">
              <Server size={16} style={{ color: 'var(--accent-cyan)' }} />
              <h2>Platform Services &amp; Data Feeds</h2>
            </div>
            <span className="status-section-note font-mono">Read-Only Health Probe</span>
          </div>

          <div className="status-services-grid">
            {(statusData?.services || []).map((svc) => (
              <div key={svc.id} className="status-service-row">
                <div>
                  <div className="status-service-name">{svc.name}</div>
                  <div className="status-service-detail">{svc.detail}</div>
                </div>
                <span className={`status-svc-pill font-mono ${svc.status === 'OPERATIONAL' ? 'is-ok' : 'is-warn'}`}>
                  <span className="status-svc-dot" />
                  {svc.status}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Section 3: Upcoming Exchange Holidays + Help / Keyboard Reference */}
        <div className="status-two-col">
          <div className="glass-card status-section-card">
            <div className="status-section-head">
              <div className="status-section-title">
                <Calendar size={16} style={{ color: '#34d399' }} />
                <h2>Upcoming Exchange Holidays</h2>
              </div>
              <span className="status-section-note font-mono">US &amp; India (2026–2027)</span>
            </div>
            <div className="status-holidays-list">
              {(statusData?.upcomingHolidays || []).slice(0, 7).map((h) => (
                <div key={`${h.country}_${h.date}`} className="status-holiday-row">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                    <CountryFlag countryCode={h.country} size="sm" />
                    <div>
                      <div className="status-holiday-name">{h.name}</div>
                      <div className="status-holiday-ex">{h.exchange}</div>
                    </div>
                  </div>
                  <span className="status-holiday-date font-mono">{formatHolidayDate(h.date)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card status-section-card">
            <div className="status-section-head">
              <div className="status-section-title">
                <Keyboard size={16} style={{ color: '#efc66d' }} />
                <h2>Quick Help &amp; Support</h2>
              </div>
              <span className="status-section-note font-mono">Workstation Reference</span>
            </div>
            <div className="status-help-body">
              <div className="status-shortcuts-list">
                {QUICK_HELP_SHORTCUTS.map((s) => (
                  <div key={s.keys} className="status-shortcut-row">
                    <kbd className="status-kbd font-mono">{s.keys}</kbd>
                    <span>{s.desc}</span>
                  </div>
                ))}
              </div>

              <div className="status-support-box">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800, fontSize: '0.84rem', color: 'var(--text-primary)' }}>
                  <ShieldCheck size={15} style={{ color: 'var(--bull-green)' }} />
                  <span>Platform Support &amp; Disclosures</span>
                </div>
                <p style={{ margin: '0.35rem 0 0.65rem', fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  AuraTrade is an educational paper-trading and market intelligence workstation. Quotes use live exchange feeds when available with transparent fallback labeling.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {[
                    { key: 'privacy', label: 'Privacy Policy' },
                    { key: 'terms', label: 'Terms of Service' },
                    { key: 'disclaimer', label: 'Risk Disclaimer' }
                  ].map((doc) => (
                    <a
                      key={doc.key}
                      href={`/${doc.key}`}
                      className="btn btn-secondary status-link-chip"
                      onClick={(e) => {
                        if (onNavigateDoc) {
                          e.preventDefault();
                          onNavigateDoc(doc.key);
                        }
                      }}
                    >
                      {doc.label}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SystemStatusView;
