import React, { useState } from 'react';
import { Repeat, Play, Pause, Trash2, Plus, Sparkles, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react';
import { ModernSelect } from './ModernSelect';

const QUICK_SIP_TICKERS = ['SPY', 'AAPL', 'NVDA', 'GOLD', 'RELIANCE.NS'];

export function DcaDripAutomationCard({
  userId,
  dripEnabled = false,
  schedules = [],
  fmtMoney,
  onAutomationComplete
}) {
  const [symbol, setSymbol] = useState('SPY');
  const [amountUsd, setAmountUsd] = useState('100');
  const [frequency, setFrequency] = useState('WEEKLY');
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [dripBusy, setDripBusy] = useState(false);
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [banner, setBanner] = useState(null); // { type: 'success' | 'error', text }

  const getAuthHeaders = () => {
    const token = localStorage.getItem('auratrade_token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  };

  if (!userId) return null;

  const handleCreateSchedule = async (e) => {
    e.preventDefault();
    const sym = symbol.toUpperCase().trim();
    const amt = parseFloat(amountUsd);
    if (!sym || !Number.isFinite(amt) || amt < 5) {
      setBanner({ type: 'error', text: 'Enter a valid ticker and amount of at least $5 USD.' });
      return;
    }
    setCreating(true);
    setBanner(null);
    try {
      const res = await fetch('/api/portfolio/dca', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ symbol: sym, amountUsd: amt, frequency })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to create DCA/SIP plan');
      setBanner({ type: 'success', text: json.message });
      if (onAutomationComplete) await onAutomationComplete();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (sched) => {
    setBusyId(sched.id);
    setBanner(null);
    try {
      const res = await fetch(`/api/portfolio/dca/${encodeURIComponent(sched.id)}`, {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ active: !sched.active })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not update schedule');
      setBanner({ type: 'success', text: json.message });
      if (onAutomationComplete) await onAutomationComplete();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleRunNow = async (sched) => {
    setBusyId(sched.id);
    setBanner(null);
    try {
      const res = await fetch(`/api/portfolio/dca/${encodeURIComponent(sched.id)}/run-now`, {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'DCA execution failed');
      setBanner({ type: 'success', text: json.message });
      if (onAutomationComplete) await onAutomationComplete();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteSchedule = async (sched) => {
    setBusyId(sched.id);
    setBanner(null);
    try {
      const res = await fetch(`/api/portfolio/dca/${encodeURIComponent(sched.id)}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not delete schedule');
      setBanner({ type: 'success', text: json.message });
      if (onAutomationComplete) await onAutomationComplete();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleDrip = async () => {
    setDripBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/portfolio/drip-settings', {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ dripEnabled: !dripEnabled })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not toggle DRIP');
      setBanner({ type: 'success', text: json.message });
      if (onAutomationComplete) await onAutomationComplete();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setDripBusy(false);
    }
  };

  const handleSimulateDividend = async () => {
    setPayoutBusy(true);
    setBanner(null);
    try {
      const res = await fetch('/api/portfolio/drip/simulate-payout', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ reinvest: dripEnabled })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Dividend payout simulation failed');
      setBanner({ type: 'success', text: json.message });
      if (onAutomationComplete) await onAutomationComplete();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setPayoutBusy(false);
    }
  };

  const totalScheduledMonthly = schedules
    .filter((s) => s.active)
    .reduce((sum, s) => {
      const mult = s.frequency === 'DAILY' ? 30 : s.frequency === 'WEEKLY' ? 4.33 : 1;
      return sum + (Number(s.amountUsd || 0) * mult);
    }, 0);

  return (
    <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      {/* Header & DRIP Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.34)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <Repeat size={16} style={{ color: 'var(--bull-green)' }} />
          </div>
          <div>
            <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Automated Recurring DCA / SIP &amp; Dividend Reinvestment (DRIP)
            </h4>
            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: '1px' }}>
              Schedule dollar-cost averaging plans (auto-executed via daily cron or Run Now) &amp; compound dividends into fractional shares
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={dripBusy}
            onClick={handleToggleDrip}
            className="btn btn-secondary"
            style={{
              fontSize: '0.72rem',
              padding: '0.3rem 0.65rem',
              borderColor: dripEnabled ? 'var(--bull-green)' : undefined,
              background: dripEnabled ? 'var(--bull-green-bg)' : undefined,
              color: dripEnabled ? 'var(--bull-green)' : 'var(--text-secondary)',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.32rem'
            }}
          >
            <RefreshCw size={12} />
            <span>DRIP Auto-Reinvest: {dripEnabled ? 'ON' : 'OFF'}</span>
          </button>
          <button
            type="button"
            disabled={payoutBusy}
            onClick={handleSimulateDividend}
            className="btn btn-secondary"
            style={{ fontSize: '0.72rem', padding: '0.3rem 0.65rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
            title="Simulate quarterly dividend distribution across your yielding holdings"
          >
            <Sparkles size={12} style={{ color: 'var(--accent-primary)' }} />
            <span>{payoutBusy ? 'Distributing...' : 'Run Quarterly Dividend'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          style={{
            padding: '0.55rem 0.8rem',
            borderRadius: '8px',
            background: banner.type === 'success' ? 'var(--bull-green-bg)' : 'var(--bear-red-bg)',
            border: `1px solid ${banner.type === 'success' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)'}`,
            color: banner.type === 'success' ? 'var(--bull-green)' : 'var(--bear-red)',
            fontSize: '0.76rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem'
          }}
        >
          {banner.type === 'success' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Create New Recurring Plan Form */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem' }}>
        <form onSubmit={handleCreateSchedule} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="input-field font-mono"
            placeholder="Ticker (e.g. SPY)"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            style={{ width: '128px', height: '36px', padding: '0 0.65rem', fontSize: '0.78rem', fontWeight: 700, boxSizing: 'border-box' }}
          />
          <input
            type="number"
            min="5"
            max="1000000"
            step="5"
            className="input-field font-mono"
            value={amountUsd}
            onChange={(e) => setAmountUsd(e.target.value)}
            style={{ width: '96px', height: '36px', padding: '0 0.6rem', fontSize: '0.78rem', fontWeight: 700, boxSizing: 'border-box' }}
            title="Recurring USD amount per execution"
          />
          <ModernSelect
            variant="field"
            ariaLabel="SIP Frequency"
            menuWidth={148}
            style={{ minWidth: '122px', height: '36px' }}
            value={frequency}
            onChange={(val) => setFrequency(val)}
            options={[
              { value: 'DAILY', label: 'Daily' },
              { value: 'WEEKLY', label: 'Weekly' },
              { value: 'MONTHLY', label: 'Monthly' }
            ]}
          />
          <button
            type="submit"
            disabled={creating}
            className="btn btn-primary"
            style={{ height: '36px', fontSize: '0.75rem', padding: '0 0.85rem', display: 'inline-flex', alignItems: 'center', gap: '0.32rem' }}
          >
            <Plus size={13} /> {creating ? 'Creating...' : 'Create SIP Plan'}
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
          {QUICK_SIP_TICKERS.map((sym) => (
            <button
              key={sym}
              type="button"
              onClick={() => setSymbol(sym)}
              className="btn btn-secondary"
              style={{
                fontSize: '0.68rem',
                padding: '0.2rem 0.48rem',
                borderColor: symbol.toUpperCase() === sym ? 'var(--accent-primary)' : undefined,
                color: symbol.toUpperCase() === sym ? 'var(--text-primary)' : 'var(--text-muted)'
              }}
            >
              {sym}
            </button>
          ))}
        </div>
      </div>

      {/* Schedules Table */}
      {schedules.length > 0 ? (
        <div style={{ overflowX: 'auto' }}>
          <table className="custom-table" style={{ fontSize: '0.76rem' }}>
            <thead>
              <tr>
                <th>Symbol</th>
                <th>SIP Amount</th>
                <th>Cadence</th>
                <th>Next Run</th>
                <th>Runs / Invested</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((s) => (
                <tr key={s.id}>
                  <td className="font-mono" style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>{s.symbol}</td>
                  <td className="font-mono" style={{ fontWeight: 700 }}>{fmtMoney(s.amountUsd)}</td>
                  <td className="font-mono">{s.frequency}</td>
                  <td className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                    {s.nextRunAt ? new Date(s.nextRunAt).toLocaleDateString() : '—'}
                  </td>
                  <td className="font-mono">
                    {s.executionsCount || 0}× · <strong>{fmtMoney(s.totalInvestedUsd || 0)}</strong>
                  </td>
                  <td>
                    <span
                      className="status-pill font-mono"
                      style={{
                        fontSize: '0.65rem',
                        fontWeight: 800,
                        background: s.active ? 'var(--bull-green-bg)' : 'rgba(245, 158, 11, 0.14)',
                        color: s.active ? 'var(--bull-green)' : 'var(--warning-amber)'
                      }}
                    >
                      {s.active ? 'ACTIVE' : 'PAUSED'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => handleRunNow(s)}
                        className="btn btn-secondary"
                        style={{ fontSize: '0.69rem', padding: '0.24rem 0.52rem', color: 'var(--bull-green)', display: 'inline-flex', alignItems: 'center', gap: '0.22rem' }}
                      >
                        <Play size={11} /> Run Now
                      </button>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => handleToggleActive(s)}
                        className="btn btn-secondary"
                        style={{ fontSize: '0.69rem', padding: '0.24rem 0.5rem', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}
                      >
                        {s.active ? <><Pause size={11} /> Pause</> : <><Play size={11} /> Resume</>}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() => handleDeleteSchedule(s)}
                        title="Delete schedule"
                        style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ padding: '0.85rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center' }}>
          No active recurring DCA / SIP plans yet. Create one above to automate dollar-cost averaging, or toggle <strong>DRIP Auto-Reinvest</strong> to compound dividends into fractional shares.
        </div>
      )}

      {schedules.length > 0 && (
        <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem', paddingTop: '0.35rem', borderTop: '1px solid var(--border-subtle)' }}>
          <span>Active Monthly SIP Pace: <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>{fmtMoney(totalScheduledMonthly)}/mo</strong></span>
          <span>DRIP Mode: <strong style={{ color: dripEnabled ? 'var(--bull-green)' : 'var(--text-secondary)' }}>{dripEnabled ? 'Auto-Reinvest Fractional Shares' : 'Cash Credit'}</strong></span>
        </div>
      )}
    </div>
  );
}

export default DcaDripAutomationCard;
