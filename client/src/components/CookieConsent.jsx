import React, { useState, useEffect } from 'react';
import { ShieldCheck } from 'lucide-react';

const STORAGE_KEY = 'auratrade_consent_v1';

/**
 * Lightweight privacy & cookie consent banner aligned with India DPDP Act & GDPR.
 */
export function CookieConsent() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const existing = localStorage.getItem(STORAGE_KEY);
      if (!existing) {
        setVisible(true);
      }
    } catch {
      setVisible(false);
    }
  }, []);

  if (!visible) return null;

  const saveChoice = (level) => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ level, decidedAt: new Date().toISOString() })
      );
    } catch {}
    setVisible(false);
  };

  return (
    <div
      className="cookie-consent-banner"
      role="dialog"
      aria-label="Privacy and cookie preferences"
      style={{
        position: 'fixed',
        bottom: '1rem',
        left: '1rem',
        right: '1rem',
        maxWidth: '720px',
        margin: '0 auto',
        zIndex: 1200,
        background: 'var(--bg-elevated, var(--bg-card))',
        border: '1px solid var(--border-medium, var(--border-subtle))',
        borderRadius: 'var(--radius-md)',
        padding: '0.85rem 1.05rem',
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.25)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '0.75rem'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem', flex: '1 1 320px' }}>
        <ShieldCheck size={18} style={{ color: 'var(--text-cyan)', flexShrink: 0, marginTop: '2px' }} aria-hidden="true" />
        <p style={{ margin: 0, fontSize: '0.75rem', lineHeight: 1.5, color: 'var(--text-secondary)' }}>
          AuraTrade stores essential session preferences locally to keep your theme, watchlist, and sign-in state working. You can export or delete your account data anytime under <strong>Profile → Privacy &amp; Data Rights</strong>.
        </p>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexShrink: 0 }}>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ fontSize: '0.74rem', padding: '0.4rem 0.75rem' }}
          onClick={() => saveChoice('essential')}
        >
          Essential Only
        </button>
        <button
          type="button"
          className="btn btn-primary"
          style={{ fontSize: '0.74rem', padding: '0.4rem 0.85rem' }}
          onClick={() => saveChoice('all')}
        >
          Accept
        </button>
      </div>
    </div>
  );
}
