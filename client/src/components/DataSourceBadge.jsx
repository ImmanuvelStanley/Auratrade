import React from 'react';
import { Radio, Clock, FlaskConical } from 'lucide-react';

/**
 * Compact quote provenance pill showing real source, delay status, and timestamp.
 */
export function DataSourceBadge({ quote, compact = false }) {
  if (!quote) return null;

  const rawSource = String(quote.source || 'MarketEngine');
  const isSimulated = Boolean(quote.isSimulated || rawSource === 'MarketEngine');
  const isDelayed = Boolean(quote.isDelayed || rawSource.includes('Delayed') || rawSource.includes('Yahoo'));
  const delayMin = Number(quote.delayMinutes) || (isDelayed && !isSimulated ? 15 : 0);

  let label = 'Live';
  let tone = 'live';
  let Icon = Radio;

  const cleanVendor = rawSource
    .replace('-Live', '')
    .replace('-Delayed', '')
    .replace('-WS', ' WS')
    .replace('YahooFinance', 'Yahoo')
    .replace('MarketEngine', 'Simulator');

  if (isSimulated) {
    label = compact ? 'Simulated' : 'Simulated · Demo Feed';
    tone = 'sim';
    Icon = FlaskConical;
  } else if (isDelayed) {
    label = compact
      ? `Delayed${delayMin ? ` ${delayMin}m` : ''}`
      : `Delayed${delayMin ? ` ${delayMin}m` : ''} · ${cleanVendor}`;
    tone = 'delayed';
    Icon = Clock;
  } else {
    label = compact ? `Live · ${cleanVendor}` : `Live · ${cleanVendor}`;
    tone = 'live';
    Icon = Radio;
  }

  let timeStr = '';
  const ts = quote.asOf || quote.regularMarketTime || quote.timestamp;
  if (ts && !compact) {
    try {
      const d = new Date(ts);
      if (!Number.isNaN(d.getTime())) {
        timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      }
    } catch {}
  }

  const palette =
    tone === 'live'
      ? { bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(16, 185, 129, 0.34)', color: 'var(--text-bull)' }
      : tone === 'delayed'
        ? { bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.34)', color: 'var(--text-amber)' }
        : { bg: 'var(--bg-subtle)', border: 'var(--border-subtle)', color: 'var(--text-muted)' };

  return (
    <span
      className="data-source-badge font-mono"
      data-feed-tone={tone}
      title={`Source: ${rawSource}${timeStr ? ` • As of ${timeStr}` : ''}`}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.32rem',
        padding: compact ? '0.14rem 0.48rem' : '0.2rem 0.6rem',
        borderRadius: '9999px',
        fontSize: compact ? '0.64rem' : '0.68rem',
        fontWeight: 700,
        background: palette.bg,
        border: `1px solid ${palette.border}`,
        color: palette.color,
        whiteSpace: 'nowrap',
        lineHeight: 1.2
      }}
    >
      <Icon size={compact ? 10 : 11} aria-hidden="true" />
      <span>{label}</span>
      {timeStr && <span style={{ opacity: 0.85 }}>· {timeStr}</span>}
    </span>
  );
}
