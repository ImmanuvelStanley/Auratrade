import React, { useState } from 'react';
import { ShoppingBag, ArrowUpRight, ArrowDownRight, Zap, DollarSign } from 'lucide-react';
import { useSocketQuote } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { useWorkstationPrefs } from '../utils/workstationPrefs';
import { getCurrencyPrefix, getFxRate, inferCurrencyCode } from '../utils/currencyUtils';

export function QuickTradeWidget({ symbol, portfolio, onOpenTradeModal, onTradeComplete }) {
  const { user } = useAuth();
  const workstationPrefs = useWorkstationPrefs(user?.id);
  const liveQuote = useSocketQuote(symbol);
  const [loading, setLoading] = useState(false);
  const [quickStatus, setQuickStatus] = useState('');
  const [pendingConfirm, setPendingConfirm] = useState(null); // { side: 'BUY' | 'SELL', shares: number }

  const price = Number(liveQuote?.price || 0);
  const assetCurrency = String(liveQuote?.currency || inferCurrencyCode(symbol, 'USD')).toUpperCase();
  const unitsPerUsd = getFxRate(assetCurrency);
  const fxRateToUsd = unitsPerUsd > 0 ? (1 / unitsPerUsd) : 1;
  const priceUsd = price * fxRateToUsd;
  const currSym = getCurrencyPrefix(assetCurrency, symbol);
  const holding = portfolio?.holdings?.find(h => h.symbol === symbol);
  const sharesOwned = holding ? holding.shares : 0;
  const avgPriceUsd = holding ? holding.averagePrice : 0;
  const currentVal = sharesOwned * priceUsd;
  const pnl = currentVal - (sharesOwned * avgPriceUsd);
  const pnlPct = sharesOwned > 0 && avgPriceUsd > 0 ? (pnl / (sharesOwned * avgPriceUsd)) * 100 : 0;
  const isBull = pnl >= 0;

  const executeQuickBuy = async (sharesCount) => {
    const token = localStorage.getItem('auratrade_token');
    if (!token) {
      if (onOpenTradeModal) onOpenTradeModal(symbol);
      return;
    }
    if (!price || price <= 0) {
      setQuickStatus('Waiting for live market quote before placing order.');
      return;
    }

    setPendingConfirm(null);
    setLoading(true);
    setQuickStatus('');

    const userCash = portfolio?.cashBalance !== undefined ? Number(portfolio.cashBalance) : 1000;
    const minBalance = Number(portfolio?.minBalance !== undefined ? portfolio.minBalance : 100);
    const safeTradingPower = Math.max(0, userCash - minBalance);
    const orderCostNative = sharesCount * price;
    const orderCostUsd = sharesCount * priceUsd;

    if (orderCostUsd > safeTradingPower) {
      const costLabel = assetCurrency !== 'USD'
        ? `${currSym}${orderCostNative.toFixed(2)} (~$${orderCostUsd.toFixed(2)} USD)`
        : `$${orderCostUsd.toFixed(2)} USD`;
      setQuickStatus(
        `ALERT: Safe Zone Warning — Order of ${costLabel} leaves $${(userCash - orderCostUsd).toFixed(2)} USD, breaching your safe reserve ($${minBalance.toFixed(2)} USD).`
      );
      setLoading(false);
      return;
    }

    try {
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

      const res = await fetch('/api/portfolio/trade', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          symbol,
          type: 'BUY',
          shares: sharesCount
        })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed');
      setQuickStatus(`Bought ${sharesCount} ${symbol} @ ${currSym}${price.toFixed(2)}!`);
      if (onTradeComplete) onTradeComplete();
      setTimeout(() => setQuickStatus(''), 2500);
    } catch (err) {
      setQuickStatus(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleInstantBuy = (sharesCount) => {
    const token = localStorage.getItem('auratrade_token');
    if (!token) {
      if (onOpenTradeModal) onOpenTradeModal(symbol);
      return;
    }
    if (workstationPrefs.confirmOrders !== false) {
      setPendingConfirm({ side: 'BUY', shares: sharesCount });
      return;
    }
    executeQuickBuy(sharesCount);
  };

  const executeQuickSell = async (qtyToSell) => {
    const token = localStorage.getItem('auratrade_token');
    if (!token) {
      if (onOpenTradeModal) onOpenTradeModal(symbol);
      return;
    }
    setPendingConfirm(null);
    setLoading(true);
    setQuickStatus('');
    try {
      const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
      const res = await fetch('/api/portfolio/trade', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          symbol,
          type: 'SELL',
          shares: qtyToSell
        })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Sell failed');
      setQuickStatus(`Sold ${qtyToSell} ${symbol} @ ${currSym}${price.toFixed(2)}!`);
      if (onTradeComplete) onTradeComplete();
      setTimeout(() => setQuickStatus(''), 2500);
    } catch (err) {
      setQuickStatus(`Error: ${err.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleInstantSell = (sharesCount) => {
    const token = localStorage.getItem('auratrade_token');
    if (!token) {
      if (onOpenTradeModal) onOpenTradeModal(symbol);
      return;
    }
    const qtyToSell = Math.min(sharesOwned, sharesCount);
    if (qtyToSell <= 0) {
      setQuickStatus(`Error: No ${symbol} shares available to sell.`);
      return;
    }
    if (workstationPrefs.confirmOrders !== false) {
      setPendingConfirm({ side: 'SELL', shares: qtyToSell });
      return;
    }
    executeQuickSell(qtyToSell);
  };

  return (
    <div className="glass-card">
      <div className="glass-card-header" style={{ padding: '0.85rem 1rem' }}>
        <div className="glass-card-title" style={{ fontSize: '0.9rem' }}>
          <Zap size={16} style={{ color: 'var(--accent-cyan)' }} />
          <span>Quick Trading Desk • {symbol}</span>
        </div>
        <button
          className="btn btn-secondary"
          style={{ fontSize: '0.7rem', padding: '0.25rem 0.55rem' }}
          onClick={() => onOpenTradeModal(symbol)}
        >
          Custom Order
        </button>
      </div>

      <div className="glass-card-body" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
        {/* Current Position Snapshot */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.75rem', background: 'var(--bg-input)', borderRadius: 'var(--radius-md)' }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Position</div>
            <div className="font-mono" style={{ fontWeight: 800, fontSize: '1.05rem', color: 'var(--text-primary)', marginTop: '0.1rem' }}>
              {sharesOwned} <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-muted)' }}>Shares</span>
            </div>
          </div>

          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Unrealized Return</div>
            <div
              className={`font-mono ${isBull ? 'text-bull' : 'text-bear'}`}
              style={{ fontWeight: 700, fontSize: '0.95rem', marginTop: '0.1rem' }}
            >
              {sharesOwned > 0 ? (
                <>
                  {pnl >= 0 ? '+' : '-'}{currSym}{Math.abs(pnl).toFixed(2)} ({pnlPct >= 0 ? '+' : ''}{pnlPct.toFixed(1)}%)
                </>
              ) : (
                '--'
              )}
            </div>
          </div>
        </div>

        {pendingConfirm && (
          <div
            style={{
              padding: '0.55rem 0.65rem',
              borderRadius: 'var(--radius-sm)',
              background: pendingConfirm.side === 'BUY' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(244, 63, 94, 0.12)',
              border: `1px solid ${pendingConfirm.side === 'BUY' ? 'rgba(16, 185, 129, 0.4)' : 'rgba(244, 63, 94, 0.4)'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.45rem',
              flexWrap: 'wrap',
              fontSize: '0.73rem'
            }}
          >
            <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
              Confirm {pendingConfirm.side} {pendingConfirm.shares} {symbol} ({currSym}{(pendingConfirm.shares * price).toFixed(2)})?
            </span>
            <div style={{ display: 'flex', gap: '0.3rem' }}>
              <button
                type="button"
                className={pendingConfirm.side === 'BUY' ? 'btn btn-bull' : 'btn btn-bear'}
                style={{ fontSize: '0.7rem', padding: '0.22rem 0.55rem' }}
                disabled={loading}
                onClick={() => (pendingConfirm.side === 'BUY' ? executeQuickBuy(pendingConfirm.shares) : executeQuickSell(pendingConfirm.shares))}
              >
                Confirm
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: '0.7rem', padding: '0.22rem 0.5rem' }}
                onClick={() => setPendingConfirm(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {quickStatus && (
          <div
            style={{
              fontSize: '0.75rem',
              color: quickStatus.startsWith('Error')
                ? 'var(--bear-red)'
                : quickStatus.startsWith('ALERT:')
                  ? 'var(--warning-amber)'
                  : 'var(--bull-green)',
              textAlign: 'center',
              fontWeight: 600
            }}
          >
            {quickStatus}
          </div>
        )}

        {/* Instant Buy & Sell Tranches */}
        <div>
          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            1-Click Market Buy
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
            {[1, 5, 10].map((qty) => (
              <button
                key={qty}
                className="btn btn-bull"
                style={{ fontSize: '0.75rem', padding: '0.4rem' }}
                disabled={loading}
                onClick={() => handleInstantBuy(qty)}
              >
                +{qty} Shares
              </button>
            ))}
          </div>
          {sharesOwned > 0 && (
            <div style={{ marginTop: '0.55rem' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '0.35rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                1-Click Market Sell
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
                {[1, 5].map((qty) => (
                  <button
                    key={`sell-${qty}`}
                    className="btn btn-bear"
                    style={{ fontSize: '0.75rem', padding: '0.4rem' }}
                    disabled={loading || sharesOwned < 0.0001}
                    onClick={() => handleInstantSell(qty)}
                  >
                    -{Math.min(sharesOwned, qty)} Sh
                  </button>
                ))}
                <button
                  className="btn btn-bear"
                  style={{ fontSize: '0.75rem', padding: '0.4rem' }}
                  disabled={loading || sharesOwned <= 0}
                  onClick={() => handleInstantSell(sharesOwned)}
                  title="Close full position at market"
                >
                  Close All
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
