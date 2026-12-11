import React, { useState, useEffect, useMemo } from 'react';
import { Calculator, FileSpreadsheet, RotateCcw, TrendingUp, TrendingDown, ShieldCheck, Layers } from 'lucide-react';

function fmtCompact(val, curr = '$') {
  if (val === null || val === undefined || !Number.isFinite(Number(val))) return '—';
  const n = Number(val);
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}${curr}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${curr}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${curr}${(abs / 1e6).toFixed(1)}M`;
  return `${sign}${curr}${abs.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

function calcDcfClient({ ttmFcf, sharesOutstanding, netDebt, fcfGrowthPct, waccPct, terminalGrowthPct }) {
  const fcf0 = Number(ttmFcf) || 0;
  const shares = Math.max(1, Number(sharesOutstanding) || 1);
  const nd = Number(netDebt) || 0;
  const g = (Number(fcfGrowthPct) || 0) / 100;
  const wacc = Math.max(0.03, (Number(waccPct) || 9.5) / 100);
  const tg = Math.min(wacc - 0.005, Math.max(0.005, (Number(terminalGrowthPct) || 2.5) / 100));

  let pvFcf = 0;
  let proj = fcf0;
  for (let yr = 1; yr <= 5; yr++) {
    proj = proj * (1 + g);
    pvFcf += proj / Math.pow(1 + wacc, yr);
  }
  const tv = (proj * (1 + tg)) / Math.max(0.005, wacc - tg);
  const pvTv = tv / Math.pow(1 + wacc, 5);
  const ev = pvFcf + pvTv;
  const eq = Math.max(0, ev - nd);
  return {
    intrinsic: eq / shares,
    ev,
    pvFcfPct: ev > 0 ? (pvFcf / ev) * 100 : 0,
    pvTvPct: ev > 0 ? (pvTv / ev) * 100 : 0
  };
}

function solveReverseDcfClient({ spotPrice, ttmFcf, sharesOutstanding, netDebt, waccPct, terminalGrowthPct }) {
  if (!Number.isFinite(spotPrice) || spotPrice <= 0 || !Number.isFinite(ttmFcf) || ttmFcf <= 0) return null;
  let lo = -30;
  let hi = 75;
  for (let i = 0; i < 32; i++) {
    const mid = (lo + hi) / 2;
    const val = calcDcfClient({ ttmFcf, sharesOutstanding, netDebt, fcfGrowthPct: mid, waccPct, terminalGrowthPct }).intrinsic;
    if (val < spotPrice) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function ValuationDcfPanel({ symbol, livePrice = null, currencySymbol = '$' }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fcfGrowth, setFcfGrowth] = useState(12);
  const [wacc, setWacc] = useState(9.5);
  const [termGrowth, setTermGrowth] = useState(2.5);
  const [mosPct, setMosPct] = useState(15);
  const [stmtTab, setStmtTab] = useState('income'); // 'income' | 'balance' | 'cashFlow'

  useEffect(() => {
    if (!symbol) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    fetch(`/api/stocks/valuation/${encodeURIComponent(symbol)}`)
      .then((r) => r.json())
      .then((json) => {
        if (cancelled) return;
        if (!json.success) {
          setError(json.error || 'Valuation data unavailable.');
          return;
        }
        setData(json);
        if (json.dcfDefaults) {
          setFcfGrowth(json.dcfDefaults.fcfGrowthPct);
          setWacc(json.dcfDefaults.waccPct);
          setTermGrowth(json.dcfDefaults.terminalGrowthPct);
          setMosPct(json.dcfDefaults.marginOfSafetyPct ?? 15);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Network error loading valuation.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [symbol]);

  const spot = Number(livePrice) > 0 ? Number(livePrice) : Number(data?.spotPrice || 0);
  const defaults = data?.dcfDefaults || null;

  const liveDcf = useMemo(() => {
    if (!defaults) return null;
    const res = calcDcfClient({
      ttmFcf: defaults.ttmFcf,
      sharesOutstanding: defaults.sharesOutstanding,
      netDebt: defaults.netDebt,
      fcfGrowthPct: fcfGrowth,
      waccPct: wacc,
      terminalGrowthPct: termGrowth
    });
    const upsidePct = spot > 0 ? ((res.intrinsic - spot) / spot) * 100 : 0;
    const mosBuyPrice = res.intrinsic * (1 - mosPct / 100);
    const impliedGrowth = solveReverseDcfClient({
      spotPrice: spot,
      ttmFcf: defaults.ttmFcf,
      sharesOutstanding: defaults.sharesOutstanding,
      netDebt: defaults.netDebt,
      waccPct: wacc,
      terminalGrowthPct: termGrowth
    });
    return {
      ...res,
      upsidePct,
      mosBuyPrice,
      impliedGrowth,
      verdict: upsidePct >= 15 ? 'UNDERVALUED' : upsidePct <= -15 ? 'OVERVALUED' : 'FAIR VALUE'
    };
  }, [defaults, fcfGrowth, wacc, termGrowth, mosPct, spot]);

  const liveMatrix = useMemo(() => {
    if (!defaults) return null;
    const wSteps = [-1.0, -0.5, 0, 0.5, 1.0].map((d) => parseFloat(Math.max(5.5, wacc + d).toFixed(2)));
    const gSteps = [-4, -2, 0, 2, 4].map((d) => parseFloat((fcfGrowth + d).toFixed(1)));
    return {
      wSteps,
      gSteps,
      rows: wSteps.map((w) => ({
        wacc: w,
        cells: gSteps.map((g) => {
          const val = calcDcfClient({
            ttmFcf: defaults.ttmFcf,
            sharesOutstanding: defaults.sharesOutstanding,
            netDebt: defaults.netDebt,
            fcfGrowthPct: g,
            waccPct: w,
            terminalGrowthPct: termGrowth
          }).intrinsic;
          const up = spot > 0 ? ((val - spot) / spot) * 100 : 0;
          return { g, val, up };
        })
      }))
    };
  }, [defaults, wacc, fcfGrowth, termGrowth, spot]);

  const applyScenario = (kind) => {
    if (!defaults) return;
    if (kind === 'bear') {
      setFcfGrowth(parseFloat(Math.max(1, defaults.fcfGrowthPct - 5).toFixed(1)));
      setWacc(parseFloat(Math.min(15, defaults.waccPct + 1.2).toFixed(2)));
      setTermGrowth(parseFloat(Math.max(1.5, defaults.terminalGrowthPct - 0.5).toFixed(2)));
    } else if (kind === 'bull') {
      setFcfGrowth(parseFloat(Math.min(35, defaults.fcfGrowthPct + 5).toFixed(1)));
      setWacc(parseFloat(Math.max(6.5, defaults.waccPct - 0.8).toFixed(2)));
      setTermGrowth(parseFloat(Math.min(4.5, defaults.terminalGrowthPct + 0.5).toFixed(2)));
    } else {
      setFcfGrowth(defaults.fcfGrowthPct);
      setWacc(defaults.waccPct);
      setTermGrowth(defaults.terminalGrowthPct);
      setMosPct(defaults.marginOfSafetyPct ?? 15);
    }
  };

  if (loading) {
    return (
      <div className="record-panel-card" style={{ padding: '1.25rem', borderRadius: '12px', background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
        Loading Interactive DCF Modeler &amp; 5-Year Financial Statements for <strong>{symbol}</strong>...
      </div>
    );
  }

  if (error || !data || !liveDcf) {
    return (
      <div className="record-panel-card" style={{ padding: '1rem', borderRadius: '12px', background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', fontSize: '0.78rem', color: 'var(--bear-red)' }}>
        {error || 'Valuation model unavailable for this asset.'}
      </div>
    );
  }

  const isUnder = liveDcf.upsidePct >= 0;
  const statements = data.statements || [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* PART 1: INTERACTIVE DCF & REVERSE-DCF VALUATION MODELER */}
      <div
        className="record-panel-card"
        style={{
          padding: '1.15rem 1.35rem',
          borderRadius: '12px',
          background: 'var(--bg-subtle)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.95rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
          <div>
            <div style={{ fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Calculator size={16} style={{ color: 'var(--accent-primary)' }} />
              <span>Interactive DCF &amp; Reverse-DCF Valuation Modeler ({symbol})</span>
            </div>
            <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              {data.provenance?.source}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            <span
              className="modelled-data-tag"
              style={data.provenance?.isLiveSec ? { background: 'var(--bull-green-bg)', color: 'var(--bull-green)', borderColor: 'rgba(16, 185, 129, 0.32)' } : undefined}
            >
              {data.provenance?.badge}
            </span>
            <button type="button" className="btn btn-secondary" onClick={() => applyScenario('bear')} style={{ fontSize: '0.69rem', padding: '0.24rem 0.52rem' }}>Bear</button>
            <button type="button" className="btn btn-secondary" onClick={() => applyScenario('base')} style={{ fontSize: '0.69rem', padding: '0.24rem 0.52rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <RotateCcw size={11} /> Base
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => applyScenario('bull')} style={{ fontSize: '0.69rem', padding: '0.24rem 0.52rem' }}>Bull</button>
          </div>
        </div>

        {/* 4 Headline Valuation KPI Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.65rem' }}>
          <div style={{ padding: '0.72rem 0.85rem', borderRadius: '9px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>DCF Intrinsic Value</div>
            <div className={`font-mono ${isUnder ? 'text-bull' : 'text-bear'}`} style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '3px' }}>
              {currencySymbol}{liveDcf.intrinsic.toFixed(2)}
            </div>
            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: isUnder ? 'var(--bull-green)' : 'var(--bear-red)', marginTop: '2px', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              {isUnder ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
              {liveDcf.verdict} ({liveDcf.upsidePct >= 0 ? '+' : ''}{liveDcf.upsidePct.toFixed(1)}% vs {currencySymbol}{spot.toFixed(2)})
            </div>
          </div>

          <div style={{ padding: '0.72rem 0.85rem', borderRadius: '9px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Margin-of-Safety Entry</div>
            <div className="font-mono" style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-primary)', marginTop: '3px' }}>
              {currencySymbol}{liveDcf.mosBuyPrice.toFixed(2)}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              At {mosPct}% safety discount
            </div>
          </div>

          <div style={{ padding: '0.72rem 0.85rem', borderRadius: '9px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Reverse-DCF Implied Growth</div>
            <div className="font-mono" style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-cyan)', marginTop: '3px' }}>
              {liveDcf.impliedGrowth !== null ? `${liveDcf.impliedGrowth >= 0 ? '+' : ''}${liveDcf.impliedGrowth.toFixed(1)}%/yr` : '—'}
            </div>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              5Y FCF CAGR priced in at {currencySymbol}{spot.toFixed(2)}
            </div>
          </div>

          <div style={{ padding: '0.72rem 0.85rem', borderRadius: '9px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>Enterprise Value Split</div>
            <div className="font-mono" style={{ fontSize: '1.18rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '3px' }}>
              {fmtCompact(liveDcf.ev, currencySymbol)}
            </div>
            <div style={{ fontSize: '0.69rem', color: 'var(--text-muted)', marginTop: '2px' }}>
              5Y FCF {liveDcf.pvFcfPct.toFixed(0)}% · Terminal {liveDcf.pvTvPct.toFixed(0)}%
            </div>
          </div>
        </div>

        {/* Interactive Assumption Sliders */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.8rem', padding: '0.8rem 0.95rem', borderRadius: '9px', background: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.73rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>5Y FCF Growth</span>
              <strong className="font-mono" style={{ color: 'var(--bull-green)' }}>{fcfGrowth.toFixed(1)}%</strong>
            </div>
            <input type="range" min="-10" max="40" step="0.5" value={fcfGrowth} onChange={(e) => setFcfGrowth(parseFloat(e.target.value))} />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.73rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>WACC (Discount Rate)</span>
              <strong className="font-mono" style={{ color: 'var(--warning-amber)' }}>{wacc.toFixed(2)}%</strong>
            </div>
            <input type="range" min="6" max="16" step="0.25" value={wacc} onChange={(e) => setWacc(parseFloat(e.target.value))} />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.73rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>Terminal Growth</span>
              <strong className="font-mono" style={{ color: 'var(--accent-cyan)' }}>{termGrowth.toFixed(2)}%</strong>
            </div>
            <input type="range" min="1" max="5" step="0.25" value={termGrowth} onChange={(e) => setTermGrowth(parseFloat(e.target.value))} />
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.73rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>Margin of Safety</span>
              <strong className="font-mono" style={{ color: 'var(--accent-primary)' }}>{mosPct}%</strong>
            </div>
            <input type="range" min="0" max="40" step="5" value={mosPct} onChange={(e) => setMosPct(parseInt(e.target.value, 10))} />
          </label>
        </div>

        {/* 5x5 WACC x FCF Growth Sensitivity Matrix */}
        {liveMatrix && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <ShieldCheck size={14} style={{ color: 'var(--accent-primary)' }} />
                Valuation Sensitivity Matrix (WACC vs. 5Y FCF Growth)
              </span>
              <span className="font-mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                TTM FCF: {fmtCompact(defaults.ttmFcf, currencySymbol)} · Net Debt: {fmtCompact(defaults.netDebt, currencySymbol)}
              </span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="custom-table font-mono" style={{ fontSize: '0.72rem', width: '100%' }}>
                <thead>
                  <tr>
                    <th>WACC \ Growth</th>
                    {liveMatrix.gSteps.map((g) => (
                      <th key={g} style={{ textAlign: 'right' }}>{g.toFixed(1)}%</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {liveMatrix.rows.map((row) => (
                    <tr key={row.wacc}>
                      <td style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>{row.wacc.toFixed(2)}%</td>
                      {row.cells.map((c) => {
                        const isCenter = Math.abs(row.wacc - wacc) < 0.01 && Math.abs(c.g - fcfGrowth) < 0.01;
                        const bull = c.up >= 0;
                        return (
                          <td
                            key={c.g}
                            style={{
                              textAlign: 'right',
                              fontWeight: isCenter ? 800 : 600,
                              color: bull ? 'var(--bull-green)' : 'var(--bear-red)',
                              background: isCenter
                                ? 'rgba(239, 198, 109, 0.18)'
                                : bull
                                  ? 'rgba(16, 185, 129, 0.07)'
                                  : 'rgba(244, 63, 94, 0.06)',
                              border: isCenter ? '1px solid var(--accent-primary)' : undefined
                            }}
                          >
                            {currencySymbol}{c.val.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* PART 2: 5-YEAR STANDARDIZED FINANCIAL STATEMENTS */}
      <div
        className="record-panel-card"
        style={{
          padding: '1.15rem 1.35rem',
          borderRadius: '12px',
          background: 'var(--bg-subtle)',
          border: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
          <div style={{ fontSize: '0.92rem', fontWeight: 800, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <FileSpreadsheet size={16} style={{ color: 'var(--accent-cyan)' }} />
            <span>5-Year Standardized Financial Statements ({symbol})</span>
          </div>
          <div style={{ display: 'inline-flex', gap: '0.3rem', flexWrap: 'wrap' }}>
            {[
              { id: 'income', label: 'Income Statement' },
              { id: 'balance', label: 'Balance Sheet' },
              { id: 'cashFlow', label: 'Cash Flow' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setStmtTab(t.id)}
                className="btn btn-secondary"
                style={{
                  fontSize: '0.71rem',
                  padding: '0.26rem 0.62rem',
                  borderColor: stmtTab === t.id ? 'var(--accent-primary)' : undefined,
                  background: stmtTab === t.id ? 'rgba(239, 198, 109, 0.14)' : undefined,
                  color: stmtTab === t.id ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: stmtTab === t.id ? 800 : 600
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="custom-table font-mono" style={{ fontSize: '0.75rem', width: '100%' }}>
            <thead>
              <tr>
                <th>Line Item ({data.currency})</th>
                {statements.map((st) => (
                  <th key={st.yr} style={{ textAlign: 'right' }}>
                    {st.yr}
                    <div style={{ fontSize: '0.6rem', color: 'var(--text-muted)', fontWeight: 500 }}>{st.source}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {stmtTab === 'income' && (
                <>
                  <tr>
                    <td style={{ fontWeight: 700, fontFamily: 'var(--font-sans)' }}>Total Revenue</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCompact(s.income.revenue, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>Revenue YoY Growth</td>
                    {statements.map((s) => (
                      <td key={s.yr} style={{ textAlign: 'right', color: s.income.revGrowthPct === null ? 'var(--text-muted)' : s.income.revGrowthPct >= 0 ? 'var(--bull-green)' : 'var(--bear-red)' }}>
                        {s.income.revGrowthPct === null ? '—' : `${s.income.revGrowthPct >= 0 ? '+' : ''}${s.income.revGrowthPct}%`}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>Gross Profit</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right' }}>{fmtCompact(s.income.grossProfit, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 700, fontFamily: 'var(--font-sans)' }}>Operating Income (EBIT)</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCompact(s.income.operatingIncome, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>Operating Margin</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', color: 'var(--accent-cyan)' }}>{s.income.operatingMarginPct}%</td>)}
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 700, fontFamily: 'var(--font-sans)' }}>Net Income</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', fontWeight: 700, color: 'var(--bull-green)' }}>{fmtCompact(s.income.netIncome, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>Diluted EPS</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', fontWeight: 700 }}>{currencySymbol}{Number(s.income.epsDiluted || 0).toFixed(2)}</td>)}
                  </tr>
                </>
              )}

              {stmtTab === 'balance' && (
                <>
                  <tr>
                    <td style={{ fontWeight: 700, fontFamily: 'var(--font-sans)' }}>Cash &amp; Equivalents</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', fontWeight: 700, color: 'var(--bull-green)' }}>{fmtCompact(s.balance.cashAndEquivalents, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 700, fontFamily: 'var(--font-sans)' }}>Total Assets</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCompact(s.balance.totalAssets, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>Total Debt</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', color: 'var(--warning-amber)' }}>{fmtCompact(s.balance.totalDebt, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>Net Debt (Debt − Cash)</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right' }}>{fmtCompact(s.balance.netDebt, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 700, fontFamily: 'var(--font-sans)' }}>Shareholders&apos; Equity</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCompact(s.balance.shareholdersEquity, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>Debt / Equity Ratio</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right' }}>{s.balance.debtToEquity}x</td>)}
                  </tr>
                </>
              )}

              {stmtTab === 'cashFlow' && (
                <>
                  <tr>
                    <td style={{ fontWeight: 700, fontFamily: 'var(--font-sans)' }}>Operating Cash Flow (OCF)</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', fontWeight: 700 }}>{fmtCompact(s.cashFlow.operatingCashFlow, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>Capital Expenditure (CapEx)</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', color: 'var(--bear-red)' }}>-{fmtCompact(s.cashFlow.capex, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 700, fontFamily: 'var(--font-sans)' }}>Free Cash Flow (FCF)</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', fontWeight: 800, color: 'var(--bull-green)' }}>{fmtCompact(s.cashFlow.freeCashFlow, currencySymbol)}</td>)}
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>FCF Margin</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right', color: 'var(--accent-cyan)' }}>{s.cashFlow.fcfMarginPct}%</td>)}
                  </tr>
                  <tr>
                    <td style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-sans)' }}>Dividends Paid</td>
                    {statements.map((s) => <td key={s.yr} style={{ textAlign: 'right' }}>{s.cashFlow.dividendsPaid > 0 ? fmtCompact(s.cashFlow.dividendsPaid, currencySymbol) : '—'}</td>)}
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default ValuationDcfPanel;
