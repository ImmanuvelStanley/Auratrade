import React, { useState, useEffect } from 'react';
import { X, Bell } from 'lucide-react';
import { useSocketQuote } from '../context/SocketContext';
import { getCurrencyPrefix, inferCurrencyCode } from '../utils/currencyUtils';

const QUICK_ALERT_SYMBOLS = [
  'AAPL', 'MSFT', 'NVDA', 'TSLA', 'GOOGL', 'AMZN', 'META', 'SPY',
  'GOLD', 'SILVER', 'RELIANCE.NS', 'TCS.NS', 'HDFCBANK.NS', 'INFY.NS'
];

export function AlertModal({ symbol: propSymbol = 'AAPL', currentPrice: propPrice, watchlistSymbols = [], onClose, onAlertCreated }) {
  const [selectedSymbol, setSelectedSymbol] = useState(propSymbol || 'AAPL');
  const socketQuote = useSocketQuote(selectedSymbol);
  const currentPrice = (selectedSymbol === propSymbol ? propPrice : null) || socketQuote?.price;
  const currSym = getCurrencyPrefix(socketQuote?.currency, selectedSymbol);
  const currCode = socketQuote?.currency || inferCurrencyCode(selectedSymbol, 'USD');
  const [targetPrice, setTargetPrice] = useState(currentPrice ? (currentPrice * 1.02).toFixed(2) : '');
  const [condition, setCondition] = useState('ABOVE');
  const [cooldownMinutes, setCooldownMinutes] = useState('30');
  const [notifyEmail, setNotifyEmail] = useState(true);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onEsc = (e) => { if (e.key === 'Escape' && onClose) onClose(); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onClose]);

  useEffect(() => {
    if (propSymbol) setSelectedSymbol(propSymbol);
  }, [propSymbol]);

  // Reset sensible default ONLY when condition or symbol changes (never overwrite while typing)
  useEffect(() => {
    if (condition === 'PCT_CHANGE') {
      setTargetPrice('3.0');
      return;
    }
    if (condition === 'RSI_ABOVE') {
      setTargetPrice('70');
      return;
    }
    if (condition === 'RSI_BELOW') {
      setTargetPrice('30');
      return;
    }
    if (condition === 'VOLUME_SPIKE') {
      setTargetPrice('2.0');
      return;
    }
    if (currentPrice) {
      setTargetPrice((currentPrice * 1.02).toFixed(2));
    }
  }, [condition, selectedSymbol]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if ((condition === 'ABOVE' || condition === 'BELOW') && !targetPrice && currentPrice) {
      setTargetPrice((currentPrice * 1.02).toFixed(2));
    }
  }, [currentPrice]); // eslint-disable-line react-hooks/exhaustive-deps

  const symbolChoices = Array.from(new Set([selectedSymbol, ...(watchlistSymbols || []), ...QUICK_ALERT_SYMBOLS].filter(Boolean)));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const symClean = String(selectedSymbol || '').toUpperCase().trim();
    if (!symClean) {
      setError('Please enter or select a valid ticker symbol.');
      return;
    }
    if (!targetPrice || isNaN(targetPrice) || parseFloat(targetPrice) <= 0) {
      setError(
        condition === 'PCT_CHANGE'
          ? 'Please enter a valid positive percentage threshold.'
          : condition === 'RSI_ABOVE' || condition === 'RSI_BELOW'
            ? 'Please enter a valid RSI threshold between 1 and 99.'
            : condition === 'VOLUME_SPIKE'
              ? 'Please enter a valid volume spike multiplier (e.g. 2.0).'
              : 'Please enter a valid positive target price.'
      );
      return;
    }
    if ((condition === 'RSI_ABOVE' || condition === 'RSI_BELOW') && (parseFloat(targetPrice) < 1 || parseFloat(targetPrice) > 99)) {
      setError('RSI threshold must be between 1 and 99.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const token = localStorage.getItem('auratrade_token');
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          symbol: symClean,
          targetPrice: parseFloat(targetPrice),
          condition,
          cooldownMinutes: parseInt(cooldownMinutes, 10),
          notifyEmail,
          webhookUrl: webhookUrl.trim()
        })
      });

      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to create alert');

      onAlertCreated(json.alert);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="glass-card-header">
          <div className="glass-card-title">
            <Bell size={18} style={{ color: 'var(--warning-amber)' }} />
            <span>Create Price Alert • {selectedSymbol}</span>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close alert dialog">
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
          {error && (
            <div style={{ padding: '0.65rem 0.85rem', background: 'var(--bear-red-bg)', color: 'var(--bear-red)', borderRadius: 'var(--radius-sm)', fontSize: '0.8rem' }}>
              {error}
            </div>
          )}

          <div className="input-group">
            <label className="input-label">Target Ticker / Security</label>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                type="text"
                list="alert-symbol-options"
                className="input-field font-mono"
                value={selectedSymbol}
                onChange={(e) => {
                  setSelectedSymbol(e.target.value.toUpperCase());
                  if (condition !== 'PCT_CHANGE') setTargetPrice('');
                }}
                placeholder="AAPL, RELIANCE.NS, GOLD..."
                style={{ flex: 1, textTransform: 'uppercase' }}
              />
              <datalist id="alert-symbol-options">
                {symbolChoices.map((s) => <option key={s} value={s} />)}
              </datalist>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.75rem', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Live Price ({selectedSymbol}):</span>
            <span className="font-mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
              {currSym}{currentPrice ? currentPrice.toFixed(2) : '--'}
            </span>
          </div>

          <div className="input-group">
            <label className="input-label">Trigger Condition</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
              <button
                type="button"
                className={`btn ${condition === 'ABOVE' ? 'btn-bull' : 'btn-secondary'}`}
                onClick={() => {
                  setCondition('ABOVE');
                  if (currentPrice) setTargetPrice((currentPrice * 1.02).toFixed(2));
                }}
                style={{ fontSize: '0.76rem' }}
              >
                Rises Above (≥)
              </button>
              <button
                type="button"
                className={`btn ${condition === 'BELOW' ? 'btn-bear' : 'btn-secondary'}`}
                onClick={() => {
                  setCondition('BELOW');
                  if (currentPrice) setTargetPrice((currentPrice * 0.98).toFixed(2));
                }}
                style={{ fontSize: '0.76rem' }}
              >
                Drops Below (≤)
              </button>
              <button
                type="button"
                className={`btn ${condition === 'PCT_CHANGE' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setCondition('PCT_CHANGE');
                  setTargetPrice('3.0');
                }}
                style={{ fontSize: '0.76rem' }}
              >
                Move (±%)
              </button>
              <button
                type="button"
                className={`btn ${condition === 'RSI_ABOVE' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setCondition('RSI_ABOVE');
                  setTargetPrice('70');
                }}
                style={{ fontSize: '0.74rem' }}
                title="Trigger when 14-period RSI crosses above overbought threshold"
              >
                RSI Overbought (&gt;)
              </button>
              <button
                type="button"
                className={`btn ${condition === 'RSI_BELOW' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setCondition('RSI_BELOW');
                  setTargetPrice('30');
                }}
                style={{ fontSize: '0.74rem' }}
                title="Trigger when 14-period RSI drops below oversold threshold"
              >
                RSI Oversold (&lt;)
              </button>
              <button
                type="button"
                className={`btn ${condition === 'VOLUME_SPIKE' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => {
                  setCondition('VOLUME_SPIKE');
                  setTargetPrice('2.0');
                }}
                style={{ fontSize: '0.74rem' }}
                title="Trigger when live session volume exceeds N× average volume"
              >
                Volume Spike (×)
              </button>
            </div>
          </div>

          <div className="input-group">
            <label className="input-label">
              {condition === 'PCT_CHANGE'
                ? 'Intraday Move Threshold (%)'
                : condition === 'RSI_ABOVE' || condition === 'RSI_BELOW'
                  ? 'RSI (14) Threshold (1 – 99)'
                  : condition === 'VOLUME_SPIKE'
                    ? 'Volume Surge Multiplier (× Avg Volume)'
                    : `Target Price (${currSym} ${currCode})`}
            </label>
            <input
              type="number"
              id="alert-target-price-input"
              name="targetPrice"
              step={condition === 'RSI_ABOVE' || condition === 'RSI_BELOW' ? '1' : '0.01'}
              min={condition === 'RSI_ABOVE' || condition === 'RSI_BELOW' ? '1' : condition === 'VOLUME_SPIKE' ? '1.1' : '0.01'}
              max={condition === 'RSI_ABOVE' || condition === 'RSI_BELOW' ? '99' : undefined}
              required
              className="input-field font-mono"
              placeholder={
                condition === 'PCT_CHANGE'
                  ? 'e.g. 3.0'
                  : condition === 'RSI_ABOVE'
                    ? 'e.g. 70'
                    : condition === 'RSI_BELOW'
                      ? 'e.g. 30'
                      : condition === 'VOLUME_SPIKE'
                        ? 'e.g. 2.0'
                        : 'e.g. 245.50'
              }
              value={targetPrice}
              onChange={(e) => setTargetPrice(e.target.value)}
            />
          </div>

          <div className="input-group">
            <label className="input-label">Anti-Spam Cooldown</label>
            <select
              id="alert-cooldown-select"
              name="cooldownMinutes"
              className="input-field font-mono"
              value={cooldownMinutes}
              onChange={(e) => setCooldownMinutes(e.target.value)}
            >
              <option value="5">5 minutes</option>
              <option value="15">15 minutes</option>
              <option value="30">30 minutes (Standard)</option>
              <option value="60">1 hour</option>
              <option value="1440">Once per day</option>
            </select>
          </div>

          <div className="input-group">
            <label className="input-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span>Webhook URL (Optional Discord / Slack / Custom Endpoint)</span>
            </label>
            <input
              type="url"
              id="alert-webhook-url-input"
              name="webhookUrl"
              className="input-field font-mono"
              placeholder="https://hooks.example.com/auratrade-alert"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
            />
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--text-secondary)', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={notifyEmail}
              onChange={(e) => setNotifyEmail(e.target.checked)}
              style={{ accentColor: 'var(--accent-cyan)', width: '15px', height: '15px' }}
            />
            <span>Also send an email notice when triggered</span>
          </label>

          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={loading}>
              {loading ? 'Arming Alert...' : 'Arm Price Alert'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
