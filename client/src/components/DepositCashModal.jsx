import React, { useState, useEffect } from 'react';
import {
  X,
  DollarSign,
  CreditCard,
  Building2,
  Zap,
  CheckCircle2,
  ShieldCheck,
  Sparkles,
  ArrowRight,
  RefreshCw,
  Wallet
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { soundFx } from '../utils/audio';
import { CANONICAL_FX_RATES, CURRENCY_SYMBOL_MAP } from '../utils/currencyUtils';
import { PaperTradingRibbon } from './ComplianceNotice';

const PRESET_AMOUNTS = [250, 500, 1000, 2500, 5000, 10000];
const TRANSFER_CURRENCIES = ['USD', 'INR', 'EUR', 'GBP', 'AED', 'JPY'];

const PAYMENT_METHODS = [
  {
    id: 'card',
    name: 'Instant Card Purchase',
    sub: 'Visa, Mastercard, Amex • Instant Credit',
    icon: CreditCard,
    badge: 'Zero Fee'
  },
  {
    id: 'wire',
    name: 'Institutional Wire / Bank Transfer',
    sub: 'Fedwire / SEPA / RTGS Direct Clearing',
    icon: Building2,
    badge: 'Real-Time'
  },
  {
    id: 'upi_wallet',
    name: 'Digital Wallet / UPI Fastlane',
    sub: 'Apple Pay, Google Pay, UPI Rails',
    icon: Zap,
    badge: '1-Click'
  }
];

export function DepositCashModal({ isOpen, onClose, currentCashBalance = 0, onDepositSuccess }) {
  const { token, user } = useAuth();
  const [transferMode, setTransferMode] = useState('deposit'); // 'deposit' | 'withdraw'
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [amount, setAmount] = useState('1000');
  const [selectedMethod, setSelectedMethod] = useState('card');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successData, setSuccessData] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    const onEsc = (e) => { if (e.key === 'Escape') handleClose(); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [isOpen]);

  if (!isOpen) return null;

  const fxRate = CANONICAL_FX_RATES[currencyCode] || 1.0;
  const currPrefix = CURRENCY_SYMBOL_MAP[currencyCode] || '$';
  const rawInputAmount = parseFloat(amount) || 0;
  const numAmountUsd = parseFloat((rawInputAmount / fxRate).toFixed(2));
  const projectedBalance = transferMode === 'withdraw'
    ? Math.max(0, (Number(currentCashBalance) || 0) - numAmountUsd)
    : (Number(currentCashBalance) || 0) + numAmountUsd;

  const handleDepositSubmit = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    setError('');

    if (numAmountUsd <= 0) {
      setError('Please select or enter an amount greater than 0.');
      return;
    }

    if (transferMode === 'withdraw' && numAmountUsd > Number(currentCashBalance || 0) + 0.001) {
      const convertedAvail = (Number(currentCashBalance || 0) * fxRate).toFixed(2);
      setError(
        `Insufficient cash balance (${currPrefix}${convertedAvail} ${currencyCode}${currencyCode !== 'USD' ? ` / $${Number(currentCashBalance || 0).toFixed(2)} USD` : ''} available).`
      );
      return;
    }

    if (numAmountUsd > 50000000) {
      setError(`Maximum single transaction limit is ${currPrefix}${(50000000 * fxRate).toLocaleString('en-US', { maximumFractionDigits: 0 })} ${currencyCode} ($50,000,000 USD).`);
      return;
    }

    setLoading(true);
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const endpoint = transferMode === 'withdraw' ? '/api/portfolio/withdraw' : '/api/portfolio/deposit';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          amount: numAmountUsd,
          paymentMethod: `${PAYMENT_METHODS.find(m => m.id === selectedMethod)?.name || 'Instant Transfer'} (${currencyCode})`
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Failed to complete ${transferMode}.`);
      }

      try {
        soundFx.playAlertChime();
      } catch (err) {}

      window.dispatchEvent(
        new CustomEvent('auratrade_user_updated', {
          detail: { cashBalance: data.cashBalance }
        })
      );

      setSuccessData(data);
      if (onDepositSuccess) {
        onDepositSuccess(data.cashBalance, numAmountUsd);
      }
    } catch (err) {
      setError(err.message || 'Transfer error. Please verify your connection.');
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setSuccessData(null);
    setError('');
    onClose();
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" onClick={handleClose} style={{ zIndex: 999999 }}>
      <div
        className="modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '520px',
          width: '95%',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: 'var(--shadow-modal)'
        }}
      >
        {/* Top Institutional Accent Line */}
        <div
          style={{
            height: '2px',
            width: '100%',
            flexShrink: 0,
            background: 'var(--accent-primary, #2563eb)'
          }}
        />
        <div style={{ padding: '0.5rem 1.25rem 0', flexShrink: 0 }}>
          <PaperTradingRibbon compact />
        </div>

        {/* Modal Header */}
        <div
          style={{
            padding: '0.85rem 1.25rem',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'var(--bg-input)',
            flexShrink: 0
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(16, 185, 129, 0.15)',
                border: '1px solid rgba(16, 185, 129, 0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--bull-green)'
              }}
            >
              <Wallet size={19} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <span style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-primary)' }}>
                  {transferMode === 'withdraw' ? 'Withdraw Trading Cash' : 'Purchase Trading Cash'}
                </span>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    padding: '0.12rem 0.45rem',
                    borderRadius: '4px',
                    background: transferMode === 'withdraw' ? 'rgba(245, 158, 11, 0.15)' : 'rgba(16, 185, 129, 0.15)',
                    color: transferMode === 'withdraw' ? 'var(--warning-amber)' : 'var(--bull-green)',
                    border: transferMode === 'withdraw' ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid rgba(16, 185, 129, 0.35)'
                  }}
                >
                  {transferMode === 'withdraw' ? 'SIMULATED PAYOUT' : 'INSTANT CREDIT'}
                </span>
              </div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                {transferMode === 'withdraw'
                  ? 'Simulate payout transfer from your available trading balance'
                  : 'Add funds directly to your verified trader cash balance'}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="btn-icon"
            onClick={handleClose}
            aria-label="Close cash transfer modal"
            style={{ width: '32px', height: '32px', borderRadius: '6px' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Deposit / Withdraw Switcher & Currency Selector */}
        {!successData && (
          <div
            style={{
              padding: '0.75rem 1.25rem 0',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              flexShrink: 0
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '4px',
                background: 'var(--bg-input)',
                padding: '3px',
                borderRadius: '8px',
                border: '1px solid var(--border-subtle)'
              }}
            >
              {[
                { id: 'deposit', label: 'Deposit Funds' },
                { id: 'withdraw', label: 'Withdraw Funds' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => { setTransferMode(tab.id); setError(''); }}
                  style={{
                    padding: '0.42rem 0.75rem',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'center',
                    background: transferMode === tab.id ? 'var(--bg-card)' : 'transparent',
                    color: transferMode === tab.id ? 'var(--accent-cyan)' : 'var(--text-muted)',
                    boxShadow: transferMode === tab.id ? '0 1px 4px rgba(0, 0, 0, 0.25)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '0.35rem' }}>
              {TRANSFER_CURRENCIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCurrencyCode(c)}
                  style={{
                    padding: '0.3rem 0.25rem',
                    borderRadius: '6px',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    textAlign: 'center',
                    border: `1px solid ${currencyCode === c ? 'var(--accent-cyan)' : 'var(--border-subtle)'}`,
                    background: currencyCode === c ? 'rgba(6, 182, 212, 0.16)' : 'var(--bg-input)',
                    color: currencyCode === c ? 'var(--accent-cyan)' : 'var(--text-muted)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Modal Body (Scrollable if viewport is short) */}
        <div
          data-lenis-prevent
          style={{
            padding: '0.9rem 1.25rem 1.15rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.95rem',
            overflowY: 'auto',
            flex: 1,
            minHeight: 0
          }}
        >
          {successData ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                padding: '1.5rem 1rem',
                gap: '1rem'
              }}
            >
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'rgba(16, 185, 129, 0.16)',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--bull-green)'
                }}
              >
                <CheckCircle2 size={32} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                  {transferMode === 'withdraw' ? 'Withdrawal Processed!' : 'Funds Added Successfully!'}
                </h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.35rem', marginBottom: 0 }}>
                  {currPrefix}{rawInputAmount.toLocaleString('en-US', { minimumFractionDigits: 2 })} ({numAmountUsd.toLocaleString('en-US', { minimumFractionDigits: 2 })} USD) has been {transferMode === 'withdraw' ? 'deducted from' : 'credited to'} your trader balance.
                </p>
              </div>

              <div
                style={{
                  width: '100%',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '10px',
                  padding: '1rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '0.5rem'
                }}
              >
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Updated Available Balance</span>
                <span className="font-mono" style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--bull-green)' }}>
                  {currPrefix}{(successData.cashBalance * fxRate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  {currencyCode !== 'USD' && (
                    <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-muted)', marginLeft: '0.4rem' }}>
                      (${successData.cashBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD)
                    </span>
                  )}
                </span>
              </div>

              <button
                type="button"
                className="btn btn-primary"
                onClick={handleClose}
                style={{ width: '100%', marginTop: '0.5rem', padding: '0.7rem' }}
              >
                Done • Start Trading
              </button>
            </div>
          ) : (
            <form id="deposit-cash-form" onSubmit={handleDepositSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
              {/* Balance Summary HUD */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: '0.75rem',
                  padding: '0.85rem 1rem',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: '10px'
                }}
              >
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>CURRENT BALANCE</div>
                  <div className="font-mono" style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                    {currPrefix}{((Number(currentCashBalance) || 0) * fxRate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600 }}>PROJECTED BALANCE</div>
                  <div className="font-mono" style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--bull-green)', marginTop: '2px' }}>
                    {currPrefix}{(projectedBalance * fxRate).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>

              {/* Amount Selector */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                  {transferMode === 'withdraw' ? 'Withdrawal' : 'Purchase'} Amount ({currPrefix} {currencyCode}{currencyCode !== 'USD' ? ` ≈ $${numAmountUsd.toFixed(2)} USD` : ''})
                </label>

                {/* Preset Chips */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem', marginBottom: '0.65rem' }}>
                  {PRESET_AMOUNTS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmount(preset.toString())}
                      style={{
                        padding: '0.5rem 0.4rem',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        borderRadius: '8px',
                        border: amount === preset.toString() ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
                        background: amount === preset.toString() ? 'rgba(6, 182, 212, 0.18)' : 'var(--bg-input)',
                        color: amount === preset.toString() ? 'var(--accent-cyan)' : 'var(--text-secondary)',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {transferMode === 'withdraw' ? '-' : '+'}{currPrefix}{preset.toLocaleString()}
                    </button>
                  ))}
                </div>

                {/* Custom Amount Input */}
                <div style={{ position: 'relative' }}>
                  <span
                    className="font-mono"
                    style={{
                      position: 'absolute',
                      left: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--text-muted)',
                      fontWeight: 700,
                      fontSize: '0.92rem',
                      pointerEvents: 'none'
                    }}
                  >
                    {currPrefix}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    id="deposit-cash-amount-input"
                    name="depositAmount"
                    value={amount}
                    onChange={(e) => {
                      const val = e.target.value.replace(/[^0-9.]/g, '');
                      setAmount(val);
                    }}
                    placeholder="Enter custom amount..."
                    className="custom-input"
                    style={{
                      width: '100%',
                      paddingLeft: '2.4rem',
                      fontSize: '1.05rem',
                      fontWeight: 700,
                      fontFamily: 'var(--font-mono)',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

              {/* Payment Methods */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                  Funding Source
                </label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  {PAYMENT_METHODS.map((method) => {
                    const isSelected = selectedMethod === method.id;
                    const Icon = method.icon;
                    return (
                      <div
                        key={method.id}
                        onClick={() => setSelectedMethod(method.id)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '0.62rem 0.85rem',
                          borderRadius: '8px',
                          border: isSelected ? '1px solid var(--accent-cyan)' : '1px solid var(--border-subtle)',
                          background: isSelected ? 'rgba(6, 182, 212, 0.12)' : 'var(--bg-input)',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                          <Icon size={18} style={{ color: isSelected ? 'var(--accent-cyan)' : 'var(--text-muted)' }} />
                          <div>
                            <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                              {method.name}
                            </div>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                              {method.sub}
                            </div>
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: '0.65rem',
                            fontWeight: 700,
                            padding: '0.12rem 0.4rem',
                            borderRadius: '4px',
                            background: isSelected ? 'rgba(6, 182, 212, 0.25)' : 'var(--bg-subtle)',
                            color: isSelected ? 'var(--accent-cyan)' : 'var(--text-muted)'
                          }}
                        >
                          {method.badge}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div
                  style={{
                    padding: '0.6rem 0.85rem',
                    borderRadius: '8px',
                    background: 'rgba(244, 63, 94, 0.14)',
                    border: '1px solid rgba(244, 63, 94, 0.35)',
                    color: 'var(--bear-red)',
                    fontSize: '0.78rem'
                  }}
                >
                  {error}
                </div>
              )}

            </form>
          )}
        </div>

        {/* Sticky Bottom CTA Footer (Always visible without scrolling) */}
        {!successData && (
          <div
            style={{
              padding: '0.85rem 1.25rem 1rem',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--bg-input)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              flexShrink: 0
            }}
          >
            <button
              type="submit"
              form="deposit-cash-form"
              className="btn btn-primary"
              disabled={loading || numAmountUsd <= 0}
              style={{
                width: '100%',
                padding: '0.78rem',
                fontSize: '0.9rem',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                background: transferMode === 'withdraw'
                  ? 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)'
                  : 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                boxShadow: transferMode === 'withdraw'
                  ? '0 4px 18px rgba(245, 158, 11, 0.35)'
                  : '0 4px 18px rgba(16, 185, 129, 0.35)',
                cursor: loading || numAmountUsd <= 0 ? 'not-allowed' : 'pointer'
              }}
            >
              {loading ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Processing Transfer...</span>
                </>
              ) : (
                <>
                  <span>
                    {transferMode === 'withdraw'
                      ? `Withdraw -${currPrefix}${rawInputAmount.toLocaleString()} ($${numAmountUsd.toLocaleString()} USD)`
                      : `Purchase & Credit +${currPrefix}${rawInputAmount.toLocaleString()} ($${numAmountUsd.toLocaleString()} USD)`}
                  </span>
                  <ArrowRight size={16} />
                </>
              )}
            </button>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
              <ShieldCheck size={13} style={{ color: 'var(--bull-green)' }} />
              <span>Simulated zero-risk instant funding • Immediate purchasing power update</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
