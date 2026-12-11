import React, { useState, useEffect } from 'react';
import {
  FileText,
  Layers,
  Sparkles,
  Scale,
  ChevronRight,
  X,
  Printer
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

export function Footer({
  onNavigateTab,
  onNavigateDoc,
  onOpenAutoPredictor,
  onOpenTradeModal,
  onOpenAlertModal
}) {
  const currentYear = new Date().getFullYear();
  const [legalModalOpen, setLegalModalOpen] = useState(false);
  const [activeLegalDoc, setActiveLegalDoc] = useState('terms'); // 'terms' | 'privacy' | 'risk' | 'regulatory'

  const handleNav = (tab) => {
    if (onNavigateTab) {
      onNavigateTab(tab);
    }
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  const openLegalDocument = (docType) => {
    setActiveLegalDoc(docType);
    setLegalModalOpen(true);
  };

  useEffect(() => {
    if (!legalModalOpen) return;
    const onEsc = (e) => {
      if (e.key === 'Escape') setLegalModalOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [legalModalOpen]);

  return (
    <footer className="pro-site-footer" id="site-global-footer">
      {/* Top Ambient Glow Line */}
      <div className="footer-glow-bar" />

      <div className="footer-container">
        {/* Brand Header */}
        <div className="footer-brand-header">
          <BrandLogo
            size="normal"
            layout="horizontal"
            subtitle="Institutional Workstation"
            onClick={() => onNavigateTab && onNavigateTab('all-markets')}
            title="Return to homepage"
          />
        </div>

        {/* 3-Column Institutional Directory */}
        <div className="footer-nav-grid">
          {/* Column 1: Market Desks & Liquidity */}
          <div className="footer-nav-col">
            <h4 className="footer-nav-title">
              <Layers size={15} className="col-icon" /> Market Desks & Feeds
            </h4>
            <ul className="footer-nav-list">
              <li>
                <button type="button" onClick={() => handleNav('all-markets')}>
                  <ChevronRight size={13} /> All Companies Screener
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('dashboard')}>
                  <ChevronRight size={13} /> Workstation Terminal (US Equities)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('nse-india')}>
                  <ChevronRight size={13} /> NSE India Market (NIFTY & SENSEX)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('gold-silver')}>
                  <ChevronRight size={13} /> Bullion Desk (Gold 24K & Silver 999)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('global-indices')}>
                  <ChevronRight size={13} /> Global Sovereign & Macro Indices
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('news-calendar')}>
                  <ChevronRight size={13} /> Market News &amp; Economic Calendar
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('options-chain')}>
                  <ChevronRight size={13} /> Options Chain &amp; Derivatives Desk (F&amp;O)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('backtest-lab')}>
                  <ChevronRight size={13} /> Strategy Backtester &amp; Chart Replay
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('watchlist-alerts')}>
                  <ChevronRight size={13} /> Market Radar & Watchlist Hub
                </button>
              </li>
            </ul>
          </div>

          {/* Column 2: Algorithmic Intelligence & Interactive Tools */}
          <div className="footer-nav-col">
            <h4 className="footer-nav-title">
              <Sparkles size={15} className="col-icon" /> Algorithmic Intelligence
            </h4>
            <ul className="footer-nav-list">
              <li>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenAutoPredictor) onOpenAutoPredictor();
                  }}
                >
                  <ChevronRight size={13} /> AI Goal-Fit Predictor & Strategy Blueprint
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenTradeModal) onOpenTradeModal();
                  }}
                >
                  <ChevronRight size={13} /> Paper Trade Order Ticket
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenAlertModal) onOpenAlertModal();
                  }}
                >
                  <ChevronRight size={13} /> Real-Time Price Alert Manager
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('portfolio')}>
                  <ChevronRight size={13} /> Virtual Paper Trading ($1,000)
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('profile')}>
                  <ChevronRight size={13} /> Safe Zone Minimum Balance Guardian
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('profile')}>
                  <ChevronRight size={13} /> Paper Portfolio PDF Statement
                </button>
              </li>
            </ul>
          </div>

          {/* Column 3: Legal & Regulatory Framework */}
          <div className="footer-nav-col">
            <h4 className="footer-nav-title">
              <Scale size={15} className="col-icon" /> Legal & Governance
            </h4>
            <ul className="footer-nav-list">
              <li>
                <a href="/terms" onClick={(e) => { e.preventDefault(); openLegalDocument('terms'); }} style={{ color: 'inherit', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.84rem' }}>
                  <ChevronRight size={13} /> Workstation Terms of Service
                </a>
              </li>
              <li>
                <a href="/privacy" onClick={(e) => { e.preventDefault(); openLegalDocument('privacy'); }} style={{ color: 'inherit', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.84rem' }}>
                  <ChevronRight size={13} /> Privacy Policy &amp; Data Rights
                </a>
              </li>
              <li>
                <a href="/disclaimer" onClick={(e) => { e.preventDefault(); openLegalDocument('risk'); }} style={{ color: 'inherit', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.84rem' }}>
                  <ChevronRight size={13} /> SEBI / SEC Risk Disclaimers
                </a>
              </li>
              <li>
                <button type="button" onClick={() => openLegalDocument('regulatory')}>
                  <ChevronRight size={13} /> Regulatory &amp; Simulation Notice
                </button>
              </li>
            </ul>
          </div>
        </div>

        {/* BOTTOM MASTER COPYRIGHT STRIP */}
        <div className="footer-bottom-strip">
          {/* Left: Professional Copyright Notice */}
          <div className="footer-copyright-block">
            <div className="copyright-main">
              © {currentYear} AuraTrade. All Rights Reserved.
            </div>
            <div className="copyright-sub">
              Paper Trading &amp; Market Intelligence Workstation — Educational &amp; Simulation Platform Only. Not a SEBI-registered adviser or SEC/FINRA broker-dealer.
            </div>
            <div className="copyright-sub" style={{ marginTop: '0.35rem', color: 'var(--text-muted)' }}>
              Market Data Notice: Quotes use live exchange providers when configured and fall back to quantitative simulation; Level-2 depth, option chains, and forward FY models are simulated for paper trading & educational research.
            </div>
          </div>

          {/* Right: Quick Legal & System Links */}
          <div className="footer-legal-links">
            {[
              { key: 'status', label: 'System Status' },
              { key: 'terms', label: 'Terms of Service' },
              { key: 'privacy', label: 'Privacy Policy' },
              { key: 'disclaimer', label: 'Risk Disclaimer' }
            ].map((item, idx) => (
              <React.Fragment key={item.key}>
                {idx > 0 && <span className="legal-dot">•</span>}
                <a
                  href={`/${item.key}`}
                  style={{ color: 'inherit', textDecoration: 'none' }}
                  onClick={(e) => {
                    if (onNavigateDoc) {
                      e.preventDefault();
                      onNavigateDoc(item.key);
                    }
                  }}
                >
                  {item.label}
                </a>
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* =================================================================
          INSTITUTIONAL LEGAL & REGULATORY MODAL (100% FUNCTIONAL)
          ================================================================= */}
      {legalModalOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" aria-label="Legal and Platform Disclosures" onClick={() => setLegalModalOpen(false)}>
          <div
            className="modal-content pro-legal-modal-container"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '820px', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }}
          >
            {/* Modal Header */}
            <div className="modal-header" style={{ padding: '1.25rem 1.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '8px',
                  background: 'rgba(6, 182, 212, 0.1)',
                  border: '1px solid rgba(6, 182, 212, 0.3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent-cyan)'
                }}>
                  <FileText size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-brand)' }}>
                    Institutional Governance & Legal Disclosures
                  </h3>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    AuraTrade • Legal, Privacy &amp; Non-Advisory Simulation Disclosures
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn-icon"
                  title="Print Disclosure"
                  onClick={() => window.print()}
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Printer size={18} />
                </button>
                <button
                  type="button"
                  className="btn-close"
                  onClick={() => setLegalModalOpen(false)}
                  style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Document Switcher Tabs */}
            <div style={{
              display: 'flex',
              gap: '0.5rem',
              padding: '0.75rem 1.75rem',
              background: 'var(--bg-input)',
              borderBottom: '1px solid var(--border-subtle)',
              overflowX: 'auto'
            }}>
              <button
                type="button"
                className={`tab-btn ${activeLegalDoc === 'terms' ? 'active' : ''}`}
                onClick={() => setActiveLegalDoc('terms')}
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.85rem' }}
              >
                Terms of Service
              </button>
              <button
                type="button"
                className={`tab-btn ${activeLegalDoc === 'privacy' ? 'active' : ''}`}
                onClick={() => setActiveLegalDoc('privacy')}
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.85rem' }}
              >
                Privacy & Data Security
              </button>
              <button
                type="button"
                className={`tab-btn ${activeLegalDoc === 'risk' ? 'active' : ''}`}
                onClick={() => setActiveLegalDoc('risk')}
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.85rem' }}
              >
                Risk Disclosures
              </button>
              <button
                type="button"
                className={`tab-btn ${activeLegalDoc === 'regulatory' ? 'active' : ''}`}
                onClick={() => setActiveLegalDoc('regulatory')}
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.85rem' }}
              >
                Regulatory Notice
              </button>
            </div>

            {/* Modal Scrollable Legal Text Body */}
            <div style={{
              padding: '1.75rem',
              overflowY: 'auto',
              flex: 1,
              fontSize: '0.86rem',
              lineHeight: 1.7,
              color: 'var(--text-secondary)'
            }}>
              {activeLegalDoc === 'terms' && (
                <div>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>1. Scope of Workstation License & Usage</h4>
                  <p style={{ marginBottom: '1rem' }}>
                    By accessing or utilizing AuraTrade Pro™, you agree to be bound by these Institutional Terms of Service. AuraTrade Pro grants each registered user a personal, revocable, non-exclusive, non-transferable license to access real-time market data, interactive charting tools, and algorithmic analytics solely for informational and educational simulation purposes.
                  </p>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>2. Virtual Simulation & Zero Legal Tender Clause</h4>
                  <p style={{ marginBottom: '1rem' }}>
                    All account balances, including the standard $1,000.00 baseline paper trading credits, margins, purchasing power, and realized or unrealized trading profits, are completely fictional and represent zero legal tender. No real currency is held in escrow, deposited, or transferred through these virtual simulation desks.
                  </p>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>3. Proprietary Intellectual Property</h4>
                  <p>
                    All algorithmic models, neural forecasting pipelines, design interfaces, and the Interlocking Delta Monogram are the exclusive proprietary property of AuraTrade Technologies Inc. Reverse engineering, automated data scraping, or unauthorized API routing without express written permission is strictly prohibited.
                  </p>
                </div>
              )}

              {activeLegalDoc === 'privacy' && (
                <div>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>1. Security Architecture &amp; Honest Disclosures</h4>
                  <p style={{ marginBottom: '1rem' }}>
                    AuraTrade protects user accounts with bcrypt password hashing, signed JWT authentication with server-side session revocation (<code className="font-mono">tokenVersion</code>), optional RFC-6238 TOTP Two-Factor Authentication, HTTPS/TLS transport encryption, and managed MongoDB Atlas cloud storage. AuraTrade is an independent educational software platform and does not claim third-party SOC 2 or ISO 27001 certification.
                  </p>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>2. Telemetry, Cookies &amp; Local Caching</h4>
                  <p style={{ marginBottom: '1rem' }}>
                    We store strictly necessary session preferences, custom safe zone balance thresholds, and watchlist configurations within your browser storage and cloud account. We do not sell, broker, or monetize your personal identifiers to third-party advertising exchanges.
                  </p>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>3. DPDP Act 2023, GDPR &amp; CCPA Data Rights</h4>
                  <p>
                    All users maintain full rights to export their account and simulated trading ledger (JSON) or permanently erase their profile and data from <strong>Profile → Privacy &amp; Data Rights</strong>. Full policy available at <a href="/privacy" style={{ color: 'var(--accent-cyan)' }}>https://www.auratrade.in/privacy</a>.
                  </p>
                </div>
              )}

              {activeLegalDoc === 'risk' && (
                <div>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>1. Comprehensive Financial Risk Warning</h4>
                  <p style={{ marginBottom: '1rem' }}>
                    Trading equities, options, exchange-traded funds, and bullion commodities carries extreme volatility and market risk. You should carefully consider whether trading is suitable for you in light of your financial condition. Simulated results do not reflect the impact of actual market liquidity, slippage, order routing delays, or transaction commissions.
                  </p>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>2. Algorithmic Prediction Limitations</h4>
                  <p style={{ marginBottom: '1rem' }}>
                    Neural forecasting models and machine-learning indicators displayed on the workstation represent mathematical projections based on historical pattern recognition. Past algorithmic accuracy is never a guarantee of future performance. Users assume full responsibility for any real-world trades executed outside this terminal.
                  </p>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>3. Physical Bullion Purity & MCX Variations</h4>
                  <p>
                    Quoted rates for Gold (24 Karat 999 Fine) and Silver (999 Purity) across Indian cities reflect spot bullion market estimates and LBMA benchmark conversions. Actual spot retail jewelry or physical coin over-the-counter purchases may incorporate regional making charges, bullion premiums, and local statutory taxes.
                  </p>
                </div>
              )}

              {activeLegalDoc === 'regulatory' && (
                <div>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>1. SEBI (India) &amp; SEC / FINRA (US) Non-Advisory Disclosure</h4>
                  <p style={{ marginBottom: '1rem' }}>
                    AuraTrade is an educational software and paper-trading analytics platform. AuraTrade is <strong>not</strong> registered as an Investment Adviser (IA) or Research Analyst (RA) with the Securities and Exchange Board of India (SEBI), and is <strong>not</strong> a registered broker-dealer or investment adviser with the U.S. SEC, FINRA, or SIPC. All scores, AI analyses, and projections are strictly for educational research.
                  </p>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>2. Simulated Trade Confirmations &amp; Tax Reporting</h4>
                  <p style={{ marginBottom: '1rem' }}>
                    Statements, invoices, and trade confirmation documents generated through the portfolio center are simulated paper-trading records created solely for educational visualization. They are not valid tax documents (ITR / Form 1099-B).
                  </p>
                  <h4 style={{ color: 'var(--text-primary)', marginBottom: '0.75rem', fontSize: '1.05rem' }}>3. Standalone Legal URLs</h4>
                  <p>
                    You may also view or bookmark our standalone pages at <a href="/privacy" style={{ color: 'var(--accent-cyan)' }}>/privacy</a>, <a href="/terms" style={{ color: 'var(--accent-cyan)' }}>/terms</a>, and <a href="/disclaimer" style={{ color: 'var(--accent-cyan)' }}>/disclaimer</a>.
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div style={{
              padding: '1rem 1.75rem',
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: 'var(--bg-input)'
            }}>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Certified Archival Copy • Version 2026.4
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setLegalModalOpen(false)}
                style={{ padding: '0.5rem 1.5rem', fontSize: '0.85rem' }}
              >
                Acknowledge & Close
              </button>
            </div>
          </div>
        </div>
      )}
    </footer>
  );
}
export default Footer;
