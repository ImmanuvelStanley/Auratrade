import React from 'react';
import { ArrowLeft, ShieldCheck, Scale, FileText, AlertTriangle } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

const DOC_META = {
  privacy: {
    title: 'Privacy Policy & Data Rights',
    subtitle: 'DPDP Act 2023 (India), GDPR (EEA/UK), and CCPA Transparency Notice',
    icon: ShieldCheck,
    path: '/privacy'
  },
  terms: {
    title: 'Terms of Service',
    subtitle: 'AuraTrade Educational Market Intelligence & Paper Trading Platform',
    icon: FileText,
    path: '/terms'
  },
  disclaimer: {
    title: 'Regulatory & Market Risk Disclaimer',
    subtitle: 'SEBI (India) & SEC / FINRA (United States) Non-Advisory & Simulation Notice',
    icon: AlertTriangle,
    path: '/disclaimer'
  }
};

export function LegalDocumentView({ docType = 'privacy', onNavigateDoc, onBackHome }) {
  const activeKey = DOC_META[docType] ? docType : 'privacy';
  const meta = DOC_META[activeKey];
  const Icon = meta.icon;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-primary)', color: 'var(--text-primary)', padding: 'clamp(1rem, 3vw, 2.5rem) 1rem' }}>
      <div style={{ maxWidth: '880px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <BrandLogo size="normal" layout="horizontal" subtitle="Institutional Workstation" onClick={onBackHome} />
          <button type="button" className="btn btn-secondary" onClick={onBackHome} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}>
            <ArrowLeft size={14} /> Back to Workstation
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {Object.entries(DOC_META).map(([key, item]) => (
            <button
              key={key}
              type="button"
              className={`btn ${activeKey === key ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => onNavigateDoc && onNavigateDoc(key)}
              style={{ fontSize: '0.78rem', padding: '0.4rem 0.85rem' }}
            >
              {item.title}
            </button>
          ))}
        </div>

        <article className="glass-card" style={{ padding: 'clamp(1.25rem, 3vw, 2.25rem)', display: 'flex', flexDirection: 'column', gap: '1.25rem', lineHeight: 1.7 }}>
          <div style={{ borderBottom: '1px solid var(--border-subtle)', paddingBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div style={{ width: '42px', height: '42px', borderRadius: '10px', background: 'rgba(6, 182, 212, 0.12)', border: '1px solid rgba(6, 182, 212, 0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--accent-cyan)', flexShrink: 0 }}>
              <Icon size={20} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: 'var(--text-primary)' }}>{meta.title}</h1>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                {meta.subtitle} • Last Updated: 2026 • https://www.auratrade.in{meta.path}
              </div>
            </div>
          </div>

          {activeKey === 'privacy' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              <section>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>1. Information We Collect</h2>
                <p style={{ margin: 0 }}>
                  When you create an AuraTrade account via email/password, Email OTP, or Google OAuth, we store your name, email address, optional phone number, paper-trading portfolio records, watchlists, price alerts, saved screener presets, and chart drawings. We do not collect bank account credentials, brokerage passwords, PAN/SSN numbers, or real payment card numbers.
                </p>
              </section>
              <section>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>2. Security Engineering Practices</h2>
                <p style={{ margin: 0 }}>
                  Passwords are salted and hashed using bcrypt. Authenticated sessions use signed JSON Web Tokens (JWT) with server-side session revocation (<code className="font-mono">tokenVersion</code>), optional RFC-6238 TOTP Two-Factor Authentication (compatible with Google Authenticator, Authy, and 1Password), HTTPS/TLS encryption in transit, and managed MongoDB Atlas cloud persistence. AuraTrade does not claim third-party SOC 2 or ISO 27001 certification.
                </p>
              </section>
              <section>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>3. Third-Party Services & Market Feeds</h2>
                <p style={{ margin: 0 }}>
                  Market quotes, news, and filings are retrieved server-side from providers such as Yahoo Finance, Finnhub, Twelve Data, and U.S. SEC EDGAR. Optional AI Copilot queries may be sent to Google Gemini when enabled; please do not submit sensitive personal or financial identifiers in chat prompts. We never sell or rent user data to advertising brokers.
                </p>
              </section>
              <section>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>4. Your Data Rights (DPDP Act 2023 &amp; GDPR)</h2>
                <p style={{ margin: 0 }}>
                  You can export a complete machine-readable JSON copy of your account data or permanently delete your account and all associated records at any time from <strong>Profile → Privacy &amp; Data Rights</strong>, or by contacting <a href="mailto:immanuvelstanley@gmail.com" style={{ color: 'var(--accent-cyan)' }}>immanuvelstanley@gmail.com</a>.
                </p>
              </section>
            </div>
          )}

          {activeKey === 'terms' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              <section>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>1. Educational & Paper-Trading License</h2>
                <p style={{ margin: 0 }}>
                  AuraTrade (https://www.auratrade.in) is an informational market research, charting, screening, and simulated paper-trading web application. By using the platform, you acknowledge that all virtual account balances, cash deposits, order fills, and profit/loss metrics represent simulated paper money with zero real-world cash value.
                </p>
              </section>
              <section>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>2. Data Accuracy & Availability</h2>
                <p style={{ margin: 0 }}>
                  Market quotes may be real-time, 15-minute delayed, or reference snapshots depending on exchange licensing and provider availability (explicitly labeled as LIVE, 15M, or REF in the interface). Simulated fills do not account for live order-book depth, liquidity slippage, exchange circuit breakers, or real brokerage settlement rules.
                </p>
              </section>
              <section>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>3. Acceptable Use & Account Security</h2>
                <p style={{ margin: 0 }}>
                  You are responsible for safeguarding your account password and 2FA authenticator device. Automated scraping, denial-of-service probing, or attempts to bypass API rate limits are prohibited. We reserve the right to suspend accounts engaged in abusive traffic.
                </p>
              </section>
            </div>
          )}

          {activeKey === 'disclaimer' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
              <section>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>1. Not a SEBI-Registered Adviser or SEC/FINRA Broker-Dealer</h2>
                <p style={{ margin: 0 }}>
                  AuraTrade is an independent software and educational analytics platform. AuraTrade is <strong>NOT</strong> registered as an Investment Adviser (IA) or Research Analyst (RA) with the Securities and Exchange Board of India (SEBI), nor is it a broker-dealer or investment adviser registered with the U.S. Securities and Exchange Commission (SEC), FINRA, or SIPC. Nothing on this website constitutes personalized financial, investment, tax, or legal advice.
                </p>
              </section>
              <section>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>2. Market Risk & Quantitative Model Limitations</h2>
                <p style={{ margin: 0 }}>
                  Investments in equities, indices, derivatives, commodities, and digital assets are subject to market risk, including possible loss of principal. AI-generated commentary, technical indicators, screener scores, and 30-day quantitative projections are statistical estimates derived from historical data and are never guarantees of future performance. Always consult a SEBI/SEC-registered financial adviser before making real investment decisions.
                </p>
              </section>
              <section>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--text-primary)', marginBottom: '0.4rem' }}>3. Bullion & Simulated Documents</h2>
                <p style={{ margin: 0 }}>
                  Gold (24K/22K) and Silver Indian city rates are estimated from international spot bullion and FX conversions plus standard Indian customs duty and 3% GST; actual retail jeweller prices vary by local making charges and dealer spreads. Exported PDF contract notes and statements are simulated paper-trading records and are not valid for tax filing (ITR / Form 1099-B).
                </p>
              </section>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}

export default LegalDocumentView;
