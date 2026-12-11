import React from 'react';
import { Info, FlaskConical } from 'lucide-react';

/**
 * Inline educational/regulatory disclaimer shown alongside predictions, AI outputs, and strategy blueprints.
 */
export function ComplianceNotice({ compact = false, text }) {
  const copy =
    text ||
    'Educational model output only — not investment advice, a solicitation, or a SEBI/SEC registered recommendation. Past performance does not guarantee future results.';

  return (
    <div
      className="compliance-inline-notice"
      role="note"
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: '0.45rem',
        padding: compact ? '0.45rem 0.65rem' : '0.6rem 0.85rem',
        borderRadius: 'var(--radius-sm)',
        background: 'var(--bg-subtle)',
        border: '1px solid var(--border-subtle)',
        color: 'var(--text-muted)',
        fontSize: compact ? '0.66rem' : '0.72rem',
        lineHeight: 1.45
      }}
    >
      <Info size={13} style={{ flexShrink: 0, marginTop: '2px', color: 'var(--text-secondary)' }} aria-hidden="true" />
      <span>{copy}</span>
    </div>
  );
}

/**
 * Persistent paper-trading disclosure ribbon for trade, deposit, withdrawal, and portfolio views.
 */
export function PaperTradingRibbon({ compact = false }) {
  return (
    <div
      className="paper-trading-ribbon"
      role="status"
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '0.45rem',
        padding: compact ? '0.32rem 0.65rem' : '0.45rem 0.85rem',
        borderRadius: 'var(--radius-sm)',
        background: 'rgba(245, 158, 11, 0.11)',
        border: '1px solid rgba(245, 158, 11, 0.34)',
        color: 'var(--text-amber)',
        fontSize: compact ? '0.68rem' : '0.73rem',
        fontWeight: 700,
        letterSpacing: '0.02em',
        textAlign: 'center'
      }}
    >
      <FlaskConical size={13} style={{ flexShrink: 0 }} aria-hidden="true" />
      <span>SIMULATED PAPER TRADING — Virtual funds only. No real money or live brokerage orders are placed.</span>
    </div>
  );
}
