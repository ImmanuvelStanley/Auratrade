import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Scale, Plus, Trash2, Play, Save, RefreshCw, CheckCircle2, AlertTriangle } from 'lucide-react';

const REBALANCE_PRESETS = [
  {
    id: 'core_60_40',
    label: '60/40 Core',
    targets: { SPY: 60, GOLD: 20, AAPL: 10 }
  },
  {
    id: 'ai_bullion',
    label: 'AI & Bullion',
    targets: { NVDA: 25, MSFT: 25, AAPL: 20, GOLD: 20 }
  },
  {
    id: 'global_india_us',
    label: 'Global US + NSE',
    targets: { AAPL: 25, NVDA: 20, 'RELIANCE.NS': 25, 'TCS.NS': 20 }
  }
];

const formatQty = (v) => {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10000) / 10000);
};

export function PortfolioRebalancerCard({
  userId,
  holdings = [],
  savedTargets = {},
  fmtMoney,
  onRebalanceComplete
}) {
  const [draftTargets, setDraftTargets] = useState({});
  const [preview, setPreview] = useState(null);
  const [newSymbol, setNewSymbol] = useState('');
  const [newPct, setNewPct] = useState('15');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null); // { type: 'success' | 'error', text }

  const getAuthHeaders = () => {
    const token = localStorage.getItem('auratrade_token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    return headers;
  };

  useEffect(() => {
    if (savedTargets && typeof savedTargets === 'object' && Object.keys(savedTargets).length > 0) {
      setDraftTargets(savedTargets);
    }
  }, [savedTargets]);

  const fetchPreview = useCallback(async () => {
    const token = localStorage.getItem('auratrade_token');
    if (!token || !userId) return;
    setLoadingPreview(true);
    try {
      const res = await fetch('/api/portfolio/rebalance/preview', { headers: getAuthHeaders() });
      const json = await res.json();
      if (json.success && json.preview) {
        setPreview(json.preview);
        if (json.preview.targets && Object.keys(json.preview.targets).length > 0) {
          setDraftTargets((prev) => (Object.keys(prev).length === 0 ? json.preview.targets : prev));
        }
      }
    } catch (_) {
    } finally {
      setLoadingPreview(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchPreview();
  }, [fetchPreview, holdings.length]);

  const totalDraftPct = useMemo(
    () => Object.values(draftTargets).reduce((sum, v) => sum + (parseFloat(v) || 0), 0),
    [draftTargets]
  );
  const impliedCashPct = Math.max(0, 100 - totalDraftPct);
  const isOver100 = totalDraftPct > 100.01;

  const handleApplyEqualWeight = () => {
    const baseSymbols = holdings.length > 0
      ? holdings.map((h) => String(h.symbol).toUpperCase())
      : ['AAPL', 'MSFT', 'NVDA'];
    const each = parseFloat((90 / baseSymbols.length).toFixed(1));
    const next = {};
    baseSymbols.forEach((sym) => { next[sym] = each; });
    setDraftTargets(next);
    setStatusMsg(null);
  };

  const handleApplyPreset = (preset) => {
    setDraftTargets({ ...preset.targets });
    setStatusMsg(null);
  };

  const handleAddTarget = (e) => {
    e.preventDefault();
    const sym = newSymbol.toUpperCase().trim();
    const pct = parseFloat(newPct);
    if (!sym || sym === 'CASH' || sym === 'USD') return;
    if (!Number.isFinite(pct) || pct <= 0 || pct > 100) return;
    setDraftTargets((prev) => ({ ...prev, [sym]: parseFloat(pct.toFixed(1)) }));
    setNewSymbol('');
    setNewPct('15');
    setStatusMsg(null);
  };

  const handleWeightChange = (sym, val) => {
    const parsed = parseFloat(val);
    setDraftTargets((prev) => ({
      ...prev,
      [sym]: Number.isFinite(parsed) ? Math.max(0, Math.min(100, parsed)) : 0
    }));
  };

  const handleRemoveTarget = (sym) => {
    setDraftTargets((prev) => {
      const next = { ...prev };
      delete next[sym];
      return next;
    });
  };

  const handleSaveTargets = async () => {
    if (isOver100) {
      setStatusMsg({ type: 'error', text: `Total allocation (${totalDraftPct.toFixed(1)}%) exceeds 100%. Reduce weights first.` });
      return;
    }
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/portfolio/rebalance/targets', {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ targets: draftTargets })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not save target allocations');
      setPreview(json.preview);
      setDraftTargets(json.targets || {});
      setStatusMsg({ type: 'success', text: json.message });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleExecuteRebalance = async () => {
    if (isOver100) {
      setStatusMsg({ type: 'error', text: `Total allocation (${totalDraftPct.toFixed(1)}%) exceeds 100%.` });
      return;
    }
    setExecuting(true);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/portfolio/rebalance/execute', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ targets: draftTargets, allowReserveBreach: true })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Rebalance execution failed');
      setPreview(json.preview);
      setStatusMsg({ type: 'success', text: json.message });
      if (onRebalanceComplete) await onRebalanceComplete();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message });
    } finally {
      setExecuting(false);
    }
  };

  if (!userId) return null;

  // Merge union of draft target symbols and preview rows for immediate editing feedback
  const displayRows = useMemo(() => {
    const map = new Map();
    (preview?.rows || []).forEach((r) => {
      map.set(r.symbol, {
        ...r,
        targetWeightPct: draftTargets[r.symbol] !== undefined ? Number(draftTargets[r.symbol]) : r.targetWeightPct
      });
    });
    Object.entries(draftTargets).forEach(([sym, pct]) => {
      if (!map.has(sym)) {
        map.set(sym, {
          symbol: sym,
          name: sym,
          currentShares: 0,
          currentValueUsd: 0,
          currentWeightPct: 0,
          targetWeightPct: Number(pct) || 0,
          driftPct: -(Number(pct) || 0),
          action: Number(pct) > 0 ? 'BUY' : 'HOLD',
          estShares: null,
          deltaUsd: preview?.rebalanceableNav ? (preview.rebalanceableNav * (Number(pct) / 100)) : 0
        });
      }
    });
    return Array.from(map.values()).map((r) => ({
      ...r,
      driftPct: parseFloat(((r.currentWeightPct || 0) - (r.targetWeightPct || 0)).toFixed(2))
    }));
  }, [preview, draftTargets]);

  return (
    <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '9px',
              background: 'rgba(239, 198, 109, 0.14)',
              border: '1px solid rgba(239, 198, 109, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <Scale size={16} style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div>
            <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              Target-Allocation Portfolio Rebalancer &amp; Drift Monitor
            </h4>
            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: '1px' }}>
              Set target portfolio weights, inspect live drift, and auto-execute SELL-first / BUY-second rebalance orders
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleApplyEqualWeight}
            style={{ fontSize: '0.7rem', padding: '0.26rem 0.55rem' }}
          >
            Equal Weight
          </button>
          {REBALANCE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="btn btn-secondary"
              onClick={() => handleApplyPreset(p)}
              style={{ fontSize: '0.7rem', padding: '0.26rem 0.55rem' }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {statusMsg && (
        <div
          style={{
            padding: '0.55rem 0.8rem',
            borderRadius: '8px',
            background: statusMsg.type === 'success' ? 'var(--bull-green-bg)' : 'var(--bear-red-bg)',
            border: `1px solid ${statusMsg.type === 'success' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)'}`,
            color: statusMsg.type === 'success' ? 'var(--bull-green)' : 'var(--bear-red)',
            fontSize: '0.76rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem'
          }}
        >
          {statusMsg.type === 'success' ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Allocation Summary & Add Ticker Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem' }}>
        <form onSubmit={handleAddTarget} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="input-field font-mono"
            placeholder="Add ticker (e.g. NVDA, GOLD)"
            value={newSymbol}
            onChange={(e) => setNewSymbol(e.target.value)}
            style={{ width: '175px', padding: '0.34rem 0.58rem', fontSize: '0.76rem' }}
          />
          <input
            type="number"
            min="1"
            max="100"
            step="0.5"
            className="input-field font-mono"
            value={newPct}
            onChange={(e) => setNewPct(e.target.value)}
            style={{ width: '68px', padding: '0.34rem 0.48rem', fontSize: '0.76rem', textAlign: 'center' }}
            title="Target Weight %"
          />
          <button
            type="submit"
            className="btn btn-secondary"
            style={{ fontSize: '0.72rem', padding: '0.34rem 0.62rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
          >
            <Plus size={13} /> Add Target
          </button>
        </form>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap', fontSize: '0.73rem' }}>
          <span style={{ color: 'var(--text-muted)' }}>
            Allocated: <strong className={`font-mono ${isOver100 ? 'text-bear' : 'text-bull'}`}>{totalDraftPct.toFixed(1)}%</strong>
          </span>
          <span style={{ color: 'var(--text-muted)' }}>
            Target Cash: <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>{impliedCashPct.toFixed(1)}%</strong>
          </span>
          {preview && (
            <span style={{ color: 'var(--text-muted)' }}>
              Max Drift: <strong className="font-mono" style={{ color: preview.maxAbsDriftPct > 5 ? 'var(--warning-amber)' : 'var(--bull-green)' }}>{preview.maxAbsDriftPct.toFixed(1)}%</strong>
            </span>
          )}
        </div>
      </div>

      {/* Drift Monitor & Order Plan Table */}
      {displayRows.length > 0 ? (
        <div style={{ overflowX: 'auto' }}>
          <table className="custom-table" style={{ fontSize: '0.76rem' }}>
            <thead>
              <tr>
                <th>Asset</th>
                <th>Current Weight</th>
                <th>Target Weight %</th>
                <th>Live vs Target Drift</th>
                <th style={{ textAlign: 'right' }}>Planned Action</th>
                <th style={{ textAlign: 'right', width: '48px' }}></th>
              </tr>
            </thead>
            <tbody>
              {displayRows.map((row) => {
                const driftAbs = Math.abs(row.driftPct || 0);
                const driftColor = driftAbs < 1.5
                  ? 'var(--bull-green)'
                  : row.driftPct > 0
                    ? 'var(--warning-amber)'
                    : 'var(--accent-cyan)';
                return (
                  <tr key={row.symbol}>
                    <td className="font-mono" style={{ fontWeight: 800, color: 'var(--accent-cyan)' }}>{row.symbol}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <span className="font-mono" style={{ minWidth: '42px', fontWeight: 700 }}>{(row.currentWeightPct || 0).toFixed(1)}%</span>
                        <div style={{ width: '70px', height: '6px', borderRadius: '999px', background: 'var(--bg-input)', overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(100, row.currentWeightPct || 0)}%`, height: '100%', background: 'var(--accent-cyan)' }} />
                        </div>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          step="1"
                          className="input-field font-mono"
                          value={draftTargets[row.symbol] ?? row.targetWeightPct ?? 0}
                          onChange={(e) => handleWeightChange(row.symbol, e.target.value)}
                          style={{ width: '64px', padding: '0.22rem 0.4rem', fontSize: '0.75rem', fontWeight: 700, textAlign: 'center' }}
                        />
                        <span style={{ color: 'var(--text-muted)' }}>%</span>
                      </div>
                    </td>
                    <td>
                      <span
                        className="font-mono"
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '0.16rem 0.48rem',
                          borderRadius: '6px',
                          background: 'var(--bg-input)',
                          border: '1px solid var(--border-subtle)',
                          color: driftColor
                        }}
                      >
                        {row.driftPct > 0 ? `+${row.driftPct.toFixed(1)}% Over` : row.driftPct < 0 ? `${row.driftPct.toFixed(1)}% Under` : '0.0% Aligned'}
                      </span>
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {row.action === 'BUY' ? (
                        <span className="font-mono text-bull" style={{ fontWeight: 700 }}>
                          BUY {row.estShares ? `${formatQty(row.estShares)} sh` : ''} ({fmtMoney(Math.abs(row.deltaUsd || 0))})
                        </span>
                      ) : row.action === 'SELL' ? (
                        <span className="font-mono text-bear" style={{ fontWeight: 700 }}>
                          SELL {row.estShares ? `${formatQty(row.estShares)} sh` : ''} ({fmtMoney(Math.abs(row.deltaUsd || 0))})
                        </span>
                      ) : (
                        <span className="font-mono" style={{ color: 'var(--text-muted)' }}>HOLD</span>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={() => handleRemoveTarget(row.symbol)}
                        title={`Remove ${row.symbol} target`}
                        style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', padding: '4px' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ padding: '0.9rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)', fontSize: '0.76rem', color: 'var(--text-muted)', textAlign: 'center' }}>
          Select a preset above (e.g. <strong>60/40 Core</strong> or <strong>AI &amp; Bullion</strong>) or add custom ticker target weights to monitor drift and rebalance in one click.
        </div>
      )}

      {/* Action Footer */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem', paddingTop: '0.4rem', borderTop: '1px solid var(--border-subtle)' }}>
        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
          {preview ? `Est. Turnover: ${fmtMoney(preview.estTurnoverUsd)} · ${preview.actionableCount} ${preview.actionableCount === 1 ? 'order' : 'orders'} queued` : 'Save targets to calculate exact live share quantities'}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={loadingPreview}
            onClick={fetchPreview}
            style={{ fontSize: '0.72rem', padding: '0.32rem 0.62rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
          >
            <RefreshCw size={12} /> Refresh Drift
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={saving || isOver100}
            onClick={handleSaveTargets}
            style={{ fontSize: '0.72rem', padding: '0.32rem 0.68rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
          >
            <Save size={12} /> {saving ? 'Saving...' : 'Save & Preview Plan'}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={executing || isOver100 || Object.keys(draftTargets).length === 0}
            onClick={handleExecuteRebalance}
            style={{ fontSize: '0.73rem', padding: '0.34rem 0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
          >
            <Play size={12} /> {executing ? 'Rebalancing...' : 'Execute 1-Click Rebalance'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default PortfolioRebalancerCard;
