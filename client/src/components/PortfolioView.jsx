import React, { useState, useEffect, useMemo } from 'react';
import {
  Briefcase,
  ArrowUpRight,
  ArrowDownRight,
  DollarSign,
  PieChart,
  ShoppingBag,
  FileDown,
  PlusCircle,
  RotateCcw,
  Award,
  Clock,
  XCircle,
  LogOut,
  TrendingUp,
  ShieldCheck,
  FileSpreadsheet,
  Upload,
  Calendar,
  BarChart3
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { useWorkstationPrefs } from '../utils/workstationPrefs';
import { downloadOrderPdf, downloadStatementPdf } from '../utils/statementPdfGenerator';
import { DepositCashModal } from './DepositCashModal';
import { PortfolioRebalancerCard } from './PortfolioRebalancerCard';
import { DcaDripAutomationCard } from './DcaDripAutomationCard';
import { ModernSelect } from './ModernSelect';
import { PaperTradingRibbon } from './ComplianceNotice';
import { getFxRate, getCurrencyPrefix, inferCurrencyCode } from '../utils/currencyUtils';

const ALLOCATION_COLORS = [
  '#06b6d4',
  '#3b82f6',
  '#8b5cf6',
  '#f59e0b',
  '#ec4899',
  '#14b8a6',
  '#6366f1'
];

const formatSharesQty = (val) => {
  const num = Number(val || 0);
  if (!Number.isFinite(num)) return '0';
  return Number.isInteger(num) ? String(num) : String(Math.round(num * 10000) / 10000);
};

// Newton-Raphson Extended Internal Rate of Return (XIRR) for irregular dated cash flows
function computeXirr(cashFlows) {
  if (!Array.isArray(cashFlows) || cashFlows.length < 2) return null;
  const hasNeg = cashFlows.some((cf) => cf.amount < 0);
  const hasPos = cashFlows.some((cf) => cf.amount > 0);
  if (!hasNeg || !hasPos) return null;

  const t0 = cashFlows[0].dateMs;
  const maxSpanDays = (cashFlows[cashFlows.length - 1].dateMs - t0) / 86400000;
  if (maxSpanDays < 1) return null;

  let rate = 0.12;
  for (let iter = 0; iter < 40; iter++) {
    let npv = 0;
    let dNpv = 0;
    for (const cf of cashFlows) {
      const years = (cf.dateMs - t0) / (365.0 * 86400000);
      const denom = Math.pow(1 + rate, years);
      if (!Number.isFinite(denom) || denom <= 0) return null;
      npv += cf.amount / denom;
      if (years !== 0) {
        dNpv -= (years * cf.amount) / (denom * (1 + rate));
      }
    }
    if (Math.abs(npv) < 1e-4) break;
    if (!Number.isFinite(dNpv) || Math.abs(dNpv) < 1e-9) return null;
    const nextRate = rate - npv / dNpv;
    if (!Number.isFinite(nextRate) || nextRate <= -0.99 || nextRate > 50) return null;
    rate = nextRate;
  }
  const pct = rate * 100;
  return Number.isFinite(pct) && Math.abs(pct) <= 999 ? parseFloat(pct.toFixed(2)) : null;
}

function parseHoldingsCsv(rawText) {
  const lines = String(rawText || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const parsed = [];
  for (const line of lines) {
    const cols = line.split(/[,\t;]+/).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 3) continue;
    const sym = cols[0].toUpperCase();
    if (!sym || sym === 'SYMBOL' || sym === 'TICKER' || sym === 'INSTRUMENT') continue;
    const shares = parseFloat(cols[1]);
    const avgPrice = parseFloat(cols[2]);
    const curr = cols[3] ? cols[3].toUpperCase() : '';
    if (!Number.isFinite(shares) || shares <= 0 || !Number.isFinite(avgPrice) || avgPrice <= 0) continue;
    parsed.push({ symbol: sym, shares, averagePrice: avgPrice, nativeCurrency: curr || undefined });
  }
  return parsed.slice(0, 50);
}

export const PortfolioView = React.memo(function PortfolioView({
  portfolio,
  onOpenTradeModal,
  onTradeComplete,
  onSelectSymbol
}) {
  const { quotes } = useSocket();
  const { user } = useAuth();
  const workstationPrefs = useWorkstationPrefs(user?.id);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [closingSymbol, setClosingSymbol] = useState(null);
  const [coveringSymbol, setCoveringSymbol] = useState(null);
  const [marginSaving, setMarginSaving] = useState(false);
  const [cancellingOrderId, setCancellingOrderId] = useState(null);
  const [actionBanner, setActionBanner] = useState(null); // { type: 'success' | 'error', text }
  const [orderTab, setOrderTab] = useState('PENDING'); // 'PENDING' | 'ALL'
  const [txFilter, setTxFilter] = useState('ALL'); // 'ALL' | 'BUY' | 'SELL' | 'DEPOSIT'
  const [showAllTx, setShowAllTx] = useState(false);
  const [benchmarkKey, setBenchmarkKey] = useState('SPY'); // 'SPY' | '^NSEI' | 'OFF'
  const [benchmarkCandles, setBenchmarkCandles] = useState([]);
  const [hoveredNavIdx, setHoveredNavIdx] = useState(null);
  const [journalBreakdown, setJournalBreakdown] = useState([]);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [execSaving, setExecSaving] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [csvImportText, setCsvImportText] = useState('AAPL, 2, 185.50, USD\nRELIANCE, 5, 1280.00, INR');
  const [importLoading, setImportLoading] = useState(false);

  // Fetch real historical benchmark candles (SPY or NIFTY 50) for authentic curve comparison
  useEffect(() => {
    if (benchmarkKey === 'OFF') {
      setBenchmarkCandles([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/stocks/history/${encodeURIComponent(benchmarkKey)}?range=1M`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json?.success && Array.isArray(json.candles) && json.candles.length >= 2) {
          setBenchmarkCandles(json.candles);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [benchmarkKey]);

  // Fetch backend strategy journal analytics & server-computed risk/attribution/FIFO tax analytics
  useEffect(() => {
    const token = localStorage.getItem('auratrade_token');
    if (!token || !user?.id) {
      setJournalBreakdown([]);
      setAnalyticsData(null);
      return;
    }
    let cancelled = false;
    const authHdr = { Authorization: `Bearer ${token}` };
    fetch('/api/portfolio/journal-analytics', { headers: authHdr })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json?.success && Array.isArray(json.breakdown)) {
          setJournalBreakdown(json.breakdown);
        }
      })
      .catch(() => {});
    fetch('/api/portfolio/analytics', { headers: authHdr })
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => {
        if (!cancelled && json?.success && json.analytics) {
          setAnalyticsData(json.analytics);
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [user?.id, portfolio?.transactions?.length, portfolio?.holdings?.length, portfolio?.orders?.length]);

  const traderProfile = (() => {
    try {
      const saved = user?.id
        ? (localStorage.getItem(`trader_extended_profile_${user.id}`) || localStorage.getItem(`trader_profile_${user.id}`))
        : (localStorage.getItem('trader_extended_profile_guest') || localStorage.getItem('trader_extended_profile'));
      if (saved) return JSON.parse(saved);
      if (user?.traderProfile) return user.traderProfile;
    } catch (e) {}
    return { name: user?.name || 'Trader', currency: user?.traderProfile?.currency || 'USD' };
  })();
  const activeCurrency = traderProfile.currency || 'USD';
  const activeFxRate = getFxRate(activeCurrency);
  const currPrefix = getCurrencyPrefix(activeCurrency);
  const fmtMoney = (usdVal, decimals = 2) => {
    const val = Number(usdVal || 0) * activeFxRate;
    const abs = Math.abs(val);
    const str = abs.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return `${val < 0 ? '-' : ''}${currPrefix}${str}`;
  };
  const fmtSignedMoney = (usdVal, decimals = 2) => {
    const val = Number(usdVal || 0) * activeFxRate;
    const str = Math.abs(val).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return `${val >= 0 ? '+' : '-'}${currPrefix}${str}`;
  };

  // Instant guaranteed safe fallback ($1,000 baseline) so user never sees an infinite loading block
  const safePortfolio = portfolio || {
    cashBalance: 1000.00,
    minBalance: 100.00,
    investedValue: 0.00,
    totalPortfolioValue: 1000.00,
    totalUnrealizedPnL: 0.00,
    totalPnLPercent: 0.00,
    realizedPnL: 0.00,
    winRate: 0,
    closedTradesCount: 0,
    winningTradesCount: 0,
    holdings: [],
    orders: [],
    transactions: []
  };

  const effectiveMinBalance = Number(safePortfolio.minBalance ?? user?.minBalance ?? 100);
  const reservedCash = Number(safePortfolio.reservedCash || 0);
  const availableCash = safePortfolio.availableCash !== undefined
    ? Number(safePortfolio.availableCash)
    : Math.max(0, Number(safePortfolio.cashBalance || 0) - reservedCash);
  const safeBuffer = Math.max(0, availableCash - effectiveMinBalance);
  const totalFeesPaid = Number(safePortfolio.totalFeesPaid ?? analyticsData?.taxLots?.totalFeesPaid ?? 0);
  const executionSettings = safePortfolio.executionSettings || { preset: 'zero_fee', commissionFlatUsd: 0, commissionBps: 0, slippageBps: 0 };
  const marginEnabled = Boolean(safePortfolio.marginEnabled);
  const marginLeverage = Number(safePortfolio.marginLeverage || 2.0);
  const marginBuyingPower = marginEnabled
    ? Number(safePortfolio.marginBuyingPower ?? (availableCash * marginLeverage))
    : availableCash;

  const handleUpdateMarginSettings = async (updates) => {
    setMarginSaving(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/portfolio/margin-settings', {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify(updates)
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not update margin mode');
      setActionBanner({ type: 'success', text: json.message || 'Margin settings updated.' });
      if (onTradeComplete) await onTradeComplete();
    } catch (err) {
      setActionBanner({ type: 'error', text: err.message });
    } finally {
      setMarginSaving(false);
    }
  };

  const handleCoverShortPosition = async (pos) => {
    setCoveringSymbol(pos.symbol);
    setActionBanner(null);
    try {
      const res = await fetch('/api/portfolio/trade', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          symbol: pos.symbol,
          type: 'COVER',
          shares: pos.shares,
          orderKind: 'MARKET'
        })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to cover short position');
      setActionBanner({ type: 'success', text: json.message || `Covered 100% of ${pos.symbol} short.` });
      if (onTradeComplete) await onTradeComplete();
    } catch (err) {
      setActionBanner({ type: 'error', text: err.message });
    } finally {
      setCoveringSymbol(null);
    }
  };

  const handleUpdateExecutionPreset = async (presetId) => {
    setExecSaving(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/portfolio/execution-settings', {
        method: 'PATCH',
        headers: getAuthHeaders(),
        body: JSON.stringify({ preset: presetId })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Could not update execution model');
      setActionBanner({ type: 'success', text: json.message || 'Execution fee & slippage profile updated.' });
      if (onTradeComplete) await onTradeComplete();
    } catch (err) {
      setActionBanner({ type: 'error', text: err.message });
    } finally {
      setExecSaving(false);
    }
  };

  // Recalculate dynamic live values with incoming socket quotes (Long + Short)
  let currentHoldingsValue = 0;
  let totalInvestedCost = 0;
  let totalMarginLocked = 0;
  let totalShortExposure = 0;
  let totalShortEntryCost = 0;
  let totalShortUnrealizedPnL = 0;

  const dynamicHoldings = (safePortfolio.holdings || []).map((h) => {
    const liveQuote = quotes[h.symbol];
    const holdingCurr = String(liveQuote?.currency || h.nativeCurrency || inferCurrencyCode(h.symbol, 'USD')).toUpperCase();
    const holdingUnitsPerUsd = getFxRate(holdingCurr);
    const holdingFxToUsd = holdingUnitsPerUsd > 0 ? (1 / holdingUnitsPerUsd) : 1;
    const livePrice = liveQuote?.price
      ? parseFloat((Number(liveQuote.price) * holdingFxToUsd).toFixed(4))
      : (h.currentPrice || h.averagePrice);
    const invested = h.shares * h.averagePrice;
    const currentVal = h.shares * livePrice;
    const pnl = currentVal - invested;
    const pnlPercent = invested > 0 ? (pnl / invested) * 100 : 0;

    totalInvestedCost += invested;
    currentHoldingsValue += currentVal;

    return {
      ...h,
      livePrice,
      currentVal,
      pnl,
      pnlPercent
    };
  });

  const dynamicShorts = (safePortfolio.shortPositions || []).map((s) => {
    const liveQuote = quotes[s.symbol];
    const shortCurr = String(liveQuote?.currency || s.nativeCurrency || inferCurrencyCode(s.symbol, 'USD')).toUpperCase();
    const shortUnitsPerUsd = getFxRate(shortCurr);
    const shortFxToUsd = shortUnitsPerUsd > 0 ? (1 / shortUnitsPerUsd) : 1;
    const livePrice = liveQuote?.price
      ? parseFloat((Number(liveQuote.price) * shortFxToUsd).toFixed(4))
      : (s.currentPrice || s.entryPrice);
    const entryNotional = s.shares * s.entryPrice;
    const currentLiability = s.shares * livePrice;
    const pnl = entryNotional - currentLiability;
    const pnlPercent = entryNotional > 0 ? (pnl / entryNotional) * 100 : 0;
    const collateralLocked = Number(s.collateralLocked || 0);
    const marginRatioPct = currentLiability > 0 ? ((collateralLocked + pnl) / currentLiability) * 100 : 0;
    const liquidationPrice = s.shares > 0
      ? ((entryNotional + collateralLocked) / (s.shares * 1.25))
      : 0;

    totalMarginLocked += collateralLocked;
    totalShortExposure += currentLiability;
    totalShortEntryCost += entryNotional;
    totalShortUnrealizedPnL += pnl;

    return {
      ...s,
      livePrice,
      entryNotional,
      currentLiability,
      collateralLocked,
      pnl,
      pnlPercent,
      marginRatioPct,
      liquidationPrice
    };
  });

  const maintenanceMarginRatio = totalShortExposure > 0
    ? ((totalMarginLocked + totalShortUnrealizedPnL) / totalShortExposure) * 100
    : null;
  const totalValue = Number(safePortfolio.cashBalance || 0) + currentHoldingsValue + totalMarginLocked + totalShortUnrealizedPnL;
  const totalPnL = (currentHoldingsValue - totalInvestedCost) + totalShortUnrealizedPnL;
  const totalBasis = totalInvestedCost + totalShortEntryCost;
  const totalPnLPercent = totalBasis > 0 ? (totalPnL / totalBasis) * 100 : 0;
  const isOverallBull = totalPnL >= 0;

  const realizedPnL = Number(safePortfolio.realizedPnL || 0);
  const closedTradesCount = Number(safePortfolio.closedTradesCount || 0);
  const winRate = Number(safePortfolio.winRate || 0);
  const isRealizedBull = realizedPnL >= 0;

  // Portfolio allocation slices (Cash + Holdings)
  const allocationSlices = [];
  if (totalValue > 0) {
    allocationSlices.push({
      label: 'Cash',
      value: Number(safePortfolio.cashBalance || 0),
      pct: (Number(safePortfolio.cashBalance || 0) / totalValue) * 100,
      color: '#10b981'
    });
    dynamicHoldings.forEach((h, idx) => {
      if (h.currentVal > 0) {
        allocationSlices.push({
          label: h.symbol,
          value: h.currentVal,
          pct: (h.currentVal / totalValue) * 100,
          color: ALLOCATION_COLORS[idx % ALLOCATION_COLORS.length]
        });
      }
    });
  }

  const getAuthHeaders = () => {
    const token = localStorage.getItem('auratrade_token');
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    return headers;
  };

  const handleResetPortfolio = async () => {
    setResetLoading(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/portfolio/reset', {
        method: 'POST',
        headers: getAuthHeaders()
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to reset paper account');
      setConfirmReset(false);
      setActionBanner({ type: 'success', text: json.message || 'Paper account reset to $1,000.00 successfully.' });
      if (onTradeComplete) await onTradeComplete();
    } catch (err) {
      setActionBanner({ type: 'error', text: err.message });
    } finally {
      setResetLoading(false);
    }
  };

  const handleClosePosition = async (holding) => {
    setClosingSymbol(holding.symbol);
    setActionBanner(null);
    try {
      const res = await fetch('/api/portfolio/trade', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          symbol: holding.symbol,
          type: 'SELL',
          shares: holding.shares,
          orderKind: 'MARKET',
          cancelConflictingOrders: true
        })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to close position');
      setActionBanner({ type: 'success', text: json.message || `Closed 100% of ${holding.symbol}.` });
      if (onTradeComplete) await onTradeComplete();
    } catch (err) {
      setActionBanner({ type: 'error', text: err.message });
    } finally {
      setClosingSymbol(null);
    }
  };

  const handleCancelOrder = async (orderId) => {
    setCancellingOrderId(orderId);
    setActionBanner(null);
    try {
      const res = await fetch(`/api/portfolio/orders/${encodeURIComponent(orderId)}`, {
        method: 'DELETE',
        headers: getAuthHeaders()
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to cancel order');
      setActionBanner({ type: 'success', text: json.message || 'Order cancelled.' });
      if (onTradeComplete) await onTradeComplete();
    } catch (err) {
      setActionBanner({ type: 'error', text: err.message });
    } finally {
      setCancellingOrderId(null);
    }
  };

  const allOrders = safePortfolio.orders || [];
  const pendingOrdersCount = allOrders.filter((o) => o.status === 'PENDING').length;
  const visibleOrders = orderTab === 'PENDING' ? allOrders.filter((o) => o.status === 'PENDING') : allOrders;

  const allTransactions = safePortfolio.transactions || [];
  const filteredTransactions = txFilter === 'ALL'
    ? allTransactions
    : allTransactions.filter((tx) => tx.type === txFilter);
  const displayedTransactions = showAllTx ? filteredTransactions : filteredTransactions.slice(0, 10);

  const handleExportCsv = () => {
    const headers = ['Timestamp', 'Type', 'Symbol', 'Shares', 'Price', 'Total Amount', 'Realized PnL'];
    const rows = (allTransactions || []).map((t) => {
      const qty = Number(t.shares) || 0;
      const px = Number(t.price) || 0;
      const computedTotal = t.total !== undefined ? Number(t.total) : (t.amount !== undefined ? Number(t.amount) : qty * px);
      return [
        t.timestamp ? `"${new Date(t.timestamp).toLocaleString()}"` : '""',
        `"${t.type || ''}"`,
        `"${t.symbol || ''}"`,
        qty,
        px.toFixed(2),
        Number.isFinite(computedTotal) ? computedTotal.toFixed(2) : '0.00',
        Number(t.realizedPnL || 0).toFixed(2)
      ];
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `auratrade_paper_trading_statement_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportDoc = () => {
    const htmlRows = (allTransactions || [])
      .map((t) => {
        const qty = Number(t.shares) || 0;
        const px = Number(t.price) || 0;
        const val = (qty || 1) * px;
        return `<tr><td>${t.timestamp ? new Date(t.timestamp).toLocaleString() : ''}</td><td>${t.type}</td><td>${t.symbol}</td><td>${qty}</td><td>${fmtMoney(px)}</td><td>${fmtMoney(val)}</td></tr>`;
      })
      .join('');
    const html = `<html><head><meta charset="utf-8"><title>AuraTrade Statement</title></head><body><h2>AuraTrade Statement (${activeCurrency})</h2><p>Account Holder: ${user?.name || 'Trader'} | Total NAV: ${fmtMoney(totalValue)}</p><table border="1" cellspacing="0" cellpadding="6"><thead><tr><th>Timestamp</th><th>Type</th><th>Symbol</th><th>Shares</th><th>Price</th><th>Total</th></tr></thead><tbody>${htmlRows}</tbody></table></body></html>`;
    const blob = new Blob([html], { type: 'application/msword;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `auratrade_statement_${Date.now()}.doc`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const preferredExportFmt = (workstationPrefs.defaultExportFormat || 'pdf').toLowerCase();
  const handlePreferredExport = () => {
    if (preferredExportFmt === 'csv') {
      handleExportCsv();
      return;
    }
    if (preferredExportFmt === 'doc') {
      handleExportDoc();
      return;
    }
    downloadStatementPdf(allTransactions, {
      user,
      traderProfile,
      portfolio: safePortfolio,
      currency: activeCurrency,
      fxRate: activeFxRate
    });
  };

  // Track cumulative funded capital (Baseline $1,000 + net deposits - withdrawals) for accurate NAV & Net Growth %
  const { netFundedCapital, navPoints } = useMemo(() => {
    const baseline = 1000.0;
    let funded = baseline;
    if (!allTransactions || allTransactions.length === 0) {
      return {
        netFundedCapital: funded,
        navPoints: [
          { label: 'Inception', val: baseline },
          { label: 'Current Live', val: totalValue }
        ]
      };
    }
    const sorted = [...allTransactions].reverse();
    let runningVal = baseline;
    const pts = [{ label: 'Inception ($1,000)', val: baseline }];
    sorted.forEach((tx) => {
      const txType = String(tx.type || '').toUpperCase();
      if (txType === 'DEPOSIT') {
        const dep = Number(tx.price || tx.amount || tx.total || 0);
        funded += dep;
        runningVal += dep;
      } else if (txType === 'WITHDRAW') {
        const wd = Number(tx.price || tx.amount || tx.total || 0);
        funded = Math.max(1, funded - wd);
        runningVal -= wd;
      } else {
        runningVal += Number(tx.realizedPnL || 0);
      }
      pts.push({
        label: `${tx.type} ${tx.symbol || 'CASH'}`,
        val: parseFloat(runningVal.toFixed(2))
      });
    });
    pts.push({ label: 'Current Live NAV', val: parseFloat(totalValue.toFixed(2)) });
    return { netFundedCapital: Math.max(1, funded), navPoints: pts };
  }, [allTransactions, totalValue]);

  const netGrowthAmount = totalValue - netFundedCapital;
  const netGrowthPercent = (netGrowthAmount / netFundedCapital) * 100;

  // Cash-flow-weighted annualized XIRR (Newton-Raphson)
  const xirrPercent = useMemo(() => {
    const sorted = [...(allTransactions || [])].reverse();
    const earliestTxMs = sorted.length > 0 && sorted[0].timestamp ? Date.parse(sorted[0].timestamp) : NaN;
    const createdMs = user?.createdAt ? Date.parse(user.createdAt) : NaN;
    const nowMs = Date.now();
    const inceptionMs = Number.isFinite(earliestTxMs)
      ? Math.min(earliestTxMs, Number.isFinite(createdMs) ? createdMs : earliestTxMs)
      : (Number.isFinite(createdMs) ? createdMs : nowMs - 86400000);

    const flows = [{ amount: -1000.0, dateMs: inceptionMs }];
    for (const tx of sorted) {
      const t = String(tx.type || '').toUpperCase();
      const ts = tx.timestamp ? Date.parse(tx.timestamp) : NaN;
      if (!Number.isFinite(ts)) continue;
      if (t === 'DEPOSIT') {
        const amt = Number(tx.price || tx.amount || 0);
        if (amt > 0) flows.push({ amount: -amt, dateMs: ts });
      } else if (t === 'WITHDRAW') {
        const amt = Number(tx.price || tx.amount || 0);
        if (amt > 0) flows.push({ amount: amt, dateMs: ts });
      }
    }
    flows.push({ amount: Math.max(0.01, totalValue), dateMs: nowMs });
    return computeXirr(flows);
  }, [allTransactions, totalValue, user?.createdAt]);

  // 42-Day (6-Week) Daily Realized P&L Calendar Heatmap
  const pnlHeatmapDays = useMemo(() => {
    const byDate = new Map();
    for (const tx of allTransactions || []) {
      if ((tx.type !== 'SELL' && tx.type !== 'COVER') || tx.realizedPnL === null || tx.realizedPnL === undefined || !tx.timestamp) continue;
      const key = new Date(tx.timestamp).toISOString().slice(0, 10);
      const prev = byDate.get(key) || { pnl: 0, trades: 0 };
      prev.pnl += Number(tx.realizedPnL) || 0;
      prev.trades += 1;
      byDate.set(key, prev);
    }
    const days = [];
    const today = new Date();
    for (let i = 41; i >= 0; i--) {
      const d = new Date(today.getTime() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const rec = byDate.get(key) || { pnl: 0, trades: 0 };
      days.push({
        key,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        pnl: parseFloat(rec.pnl.toFixed(2)),
        trades: rec.trades
      });
    }
    return days;
  }, [allTransactions]);

  // Strategy Journal Breakdown (prefers backend /journal-analytics, falls back to local transactions)
  const effectiveJournalBreakdown = useMemo(() => {
    if (Array.isArray(journalBreakdown) && journalBreakdown.length > 0) return journalBreakdown;
    const map = {};
    for (const tx of allTransactions || []) {
      if (tx.type !== 'BUY' && tx.type !== 'SELL') continue;
      const tag = tx.strategyTag || 'Untagged';
      if (!map[tag]) map[tag] = { strategy: tag, trades: 0, closedTrades: 0, wins: 0, realizedPnL: 0 };
      map[tag].trades += 1;
      if (tx.type === 'SELL' && tx.realizedPnL !== null && tx.realizedPnL !== undefined) {
        const pnl = Number(tx.realizedPnL) || 0;
        map[tag].closedTrades += 1;
        if (pnl > 0) map[tag].wins += 1;
        map[tag].realizedPnL = parseFloat((map[tag].realizedPnL + pnl).toFixed(2));
      }
    }
    return Object.values(map).map((s) => ({
      ...s,
      winRate: s.closedTrades > 0 ? parseFloat(((s.wins / s.closedTrades) * 100).toFixed(1)) : null
    }));
  }, [journalBreakdown, allTransactions]);

  const parsedCsvPreview = useMemo(() => parseHoldingsCsv(csvImportText), [csvImportText]);

  const handleImportCsvHoldings = async () => {
    if (parsedCsvPreview.length === 0) return;
    setImportLoading(true);
    setActionBanner(null);
    try {
      const res = await fetch('/api/portfolio/import-holdings', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ holdings: parsedCsvPreview })
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'CSV holdings import failed');
      setShowImportModal(false);
      setActionBanner({ type: 'success', text: json.message || `Imported ${parsedCsvPreview.length} holdings.` });
      if (onTradeComplete) await onTradeComplete();
    } catch (err) {
      setActionBanner({ type: 'error', text: err.message });
    } finally {
      setImportLoading(false);
    }
  };

  return (
    <div className="motion-entry" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
      <PaperTradingRibbon />
      {actionBanner && (
        <div
          style={{
            padding: '0.7rem 1rem',
            borderRadius: 'var(--radius-md)',
            background: actionBanner.type === 'success' ? 'var(--bull-green-bg)' : 'var(--bear-red-bg)',
            border: `1px solid ${actionBanner.type === 'success' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)'}`,
            color: actionBanner.type === 'success' ? 'var(--bull-green)' : 'var(--bear-red)',
            fontSize: '0.82rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem'
          }}
        >
          <span>{actionBanner.text}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '0.78rem', fontWeight: 700 }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Metrics Banner (4 balanced KPI Cards) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem'
        }}
      >
        {/* 1. Total Portfolio Value */}
        <div className="glass-card" style={{ padding: '1.2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            <span>Total Portfolio Value</span>
            <Briefcase size={16} style={{ color: 'var(--accent-cyan)' }} />
          </div>
          <div className="font-mono" style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.4rem' }}>
            {fmtMoney(totalValue)}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.75rem', marginTop: '0.35rem', flexWrap: 'wrap' }}>
            <span className={`font-mono ${isOverallBull ? 'text-bull' : 'text-bear'}`} style={{ fontWeight: 600 }}>
              {fmtSignedMoney(totalPnL)} ({totalPnLPercent.toFixed(2)}%)
            </span>
            <span style={{ color: 'var(--text-muted)' }}>Unrealized</span>
          </div>
        </div>

        {/* 2. Available Cash & Safe Zone */}
        <div className="glass-card" style={{ padding: '1.2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            <span>Available Cash</span>
            <DollarSign size={16} style={{ color: 'var(--bull-green)' }} />
          </div>
          <div className="font-mono" style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.4rem' }}>
            {fmtMoney(availableCash)}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '0.35rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.25rem' }}>
            {reservedCash > 0 ? (
              <span>Locked in Orders: <strong className="font-mono" style={{ color: 'var(--warning-amber)' }}>{fmtMoney(reservedCash)}</strong></span>
            ) : (
              <span>Safe Reserve: <strong style={{ color: 'var(--warning-amber)' }}>{fmtMoney(effectiveMinBalance, 0)}</strong></span>
            )}
            <span style={{ color: (availableCash - effectiveMinBalance) >= 0 ? 'var(--bull-green)' : 'var(--bear-red)', fontWeight: 600 }}>
              {fmtMoney(safeBuffer, 0)} Buffer
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowDepositModal(true)}
            style={{
              marginTop: '0.6rem',
              width: '100%',
              padding: '0.38rem 0.65rem',
              fontSize: '0.75rem',
              fontWeight: 700,
              borderRadius: '6px',
              background: 'rgba(16, 185, 129, 0.16)',
              color: 'var(--bull-green)',
              border: '1px solid rgba(16, 185, 129, 0.4)',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.35rem'
            }}
          >
            <PlusCircle size={13} />
            <span>Purchase Cash / Add Funds</span>
          </button>
        </div>

        {/* 3. Invested Holdings Value */}
        <div className="glass-card" style={{ padding: '1.2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            <span>Active Positions Value</span>
            <PieChart size={16} style={{ color: 'var(--accent-indigo)' }} />
          </div>
          <div className="font-mono" style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.4rem' }}>
            {fmtMoney(currentHoldingsValue)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem', display: 'flex', justifyContent: 'space-between', gap: '0.3rem', flexWrap: 'wrap' }}>
            <span>Across {dynamicHoldings.length} {dynamicHoldings.length === 1 ? 'security' : 'securities'}</span>
            <span className="font-mono" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
              {totalValue > 0 ? ((currentHoldingsValue / totalValue) * 100).toFixed(1) : '0.0'}% deployed
            </span>
          </div>
        </div>

        {/* 4. Realized P&L & Win Rate */}
        <div className="glass-card" style={{ padding: '1.2rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
            <span>Realized P&amp;L &amp; Win Rate</span>
            <Award size={16} style={{ color: 'var(--warning-amber)' }} />
          </div>
          <div
            className={`font-mono ${isRealizedBull ? 'text-bull' : 'text-bear'}`}
            style={{ fontSize: '1.65rem', fontWeight: 800, marginTop: '0.4rem' }}
          >
            {fmtSignedMoney(realizedPnL)}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.3rem' }}>
            <span>Win Rate: <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>{winRate.toFixed(1)}%</strong></span>
            <span>{totalFeesPaid > 0 ? `Fees: ${fmtMoney(totalFeesPaid)}` : `${closedTradesCount} closed ${closedTradesCount === 1 ? 'exit' : 'exits'}`}</span>
          </div>
        </div>
      </div>

      {/* Portfolio Equity Growth & Net Asset Value (NAV) Performance Curve */}
      <div className="glass-card" style={{ padding: '1.15rem 1.35rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                background: totalValue >= 1000 ? 'var(--bull-green-bg)' : 'var(--bear-red-bg)',
                border: `1px solid ${totalValue >= 1000 ? 'rgba(16, 185, 129, 0.28)' : 'rgba(244, 63, 94, 0.28)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <TrendingUp size={16} style={{ color: totalValue >= 1000 ? 'var(--bull-green)' : 'var(--bear-red)' }} />
            </div>
            <div>
              <h4 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                Portfolio Equity Growth &amp; NAV Trajectory
              </h4>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '1px' }}>
                Account performance trajectory anchored to {fmtMoney(1000)} baseline
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.74rem' }}>
            <div style={{ display: 'inline-flex', background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', borderRadius: '8px', padding: '2px', gap: '2px' }}>
              {[
                { key: 'SPY', label: 'vs SPY' },
                { key: '^NSEI', label: 'vs NIFTY 50' },
                { key: 'OFF', label: 'Off' }
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setBenchmarkKey(opt.key)}
                  style={{
                    padding: '0.22rem 0.52rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: benchmarkKey === opt.key ? 'rgba(99, 102, 241, 0.22)' : 'transparent',
                    color: benchmarkKey === opt.key ? '#a5b4fc' : 'var(--text-muted)',
                    fontWeight: 700,
                    fontSize: '0.7rem',
                    cursor: 'pointer'
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div
              style={{
                padding: '0.28rem 0.65rem',
                borderRadius: '8px',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
              title="Cash-flow-weighted annualized Extended Internal Rate of Return (XIRR)"
            >
              <span style={{ color: 'var(--text-muted)' }}>XIRR:</span>
              <strong className={`font-mono ${xirrPercent === null ? '' : xirrPercent >= 0 ? 'text-bull' : 'text-bear'}`}>
                {xirrPercent !== null ? `${xirrPercent >= 0 ? '+' : ''}${xirrPercent.toFixed(1)}% p.a.` : 'N/A (<1d)'}
              </strong>
            </div>
            <div
              style={{
                padding: '0.28rem 0.65rem',
                borderRadius: '8px',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              <span style={{ color: 'var(--text-muted)' }}>High-Water Mark:</span>
              <strong className="font-mono text-bull">{fmtMoney(Math.max(1000, ...navPoints.map((p) => p.val)))}</strong>
            </div>
            <div
              style={{
                padding: '0.28rem 0.65rem',
                borderRadius: '8px',
                background: netGrowthPercent >= 0 ? 'var(--bull-green-bg)' : 'var(--bear-red-bg)',
                border: `1px solid ${netGrowthPercent >= 0 ? 'rgba(16, 185, 129, 0.28)' : 'rgba(244, 63, 94, 0.28)'}`,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem'
              }}
            >
              <span style={{ color: 'var(--text-muted)' }}>Net Growth:</span>
              <strong className={`font-mono ${netGrowthPercent >= 0 ? 'text-bull' : 'text-bear'}`}>
                {netGrowthPercent >= 0 ? '+' : ''}{netGrowthPercent.toFixed(2)}%
              </strong>
            </div>
          </div>
        </div>

        {/* SVG Equity Trajectory Curve with Fixed Viewport & Aligned Y/X Axes */}
        {(() => {
          const vals = navPoints.map((p) => p.val);
          const rawMin = Math.min(...vals, 1000);
          const rawMax = Math.max(...vals, 1000);
          const span = Math.max(20, rawMax - rawMin);
          const padAmt = rawMax === rawMin ? 20 : span * 0.22;
          const minVal = rawMin - padAmt;
          const maxVal = rawMax + padAmt;
          const midVal = (minVal + maxVal) / 2;
          const range = maxVal - minVal || 1;
          const baselinePct = ((maxVal - 1000) / range) * 100;

          const width = 800;
          const height = 120;
          const padX = 12;
          const padY = 12;
          const plotW = width - padX * 2;
          const plotH = height - padY * 2;

          const coords = navPoints.map((p, i) => {
            const xRatio = navPoints.length <= 1 ? 0.5 : i / (navPoints.length - 1);
            const yRatio = 1 - (p.val - minVal) / range;
            return {
              x: padX + xRatio * plotW,
              y: padY + yRatio * plotH,
              xPct: ((padX + xRatio * plotW) / width) * 100,
              yPct: ((padY + yRatio * plotH) / height) * 100,
              val: p.val,
              label: p.label
            };
          });

          const pathD = `M ${coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' L ')}`;
          const areaD = `${pathD} L ${coords[coords.length - 1].x.toFixed(1)},${height} L ${coords[0].x.toFixed(1)},${height} Z`;
          const isGain = totalValue >= 1000;
          const strokeColor = isGain ? '#10b981' : '#f43f5e';
          const highWaterMark = Math.max(1000, ...vals);
          const safeHoverIdx = hoveredNavIdx !== null && coords[hoveredNavIdx] ? hoveredNavIdx : null;
          const activeCoord = safeHoverIdx !== null ? coords[safeHoverIdx] : coords[coords.length - 1];
          const activeRetPct = ((activeCoord.val - 1000) / 1000) * 100;
          const activeDdFromHwm = highWaterMark > 0 ? ((activeCoord.val - highWaterMark) / highWaterMark) * 100 : 0;

          // Compute normalized benchmark value at active snapshot position
          const benchLabel = benchmarkKey === '^NSEI' ? 'NIFTY 50' : benchmarkKey;
          let activeBenchVal = null;
          if (benchmarkKey !== 'OFF') {
            const frac = coords.length <= 1 ? 1 : (safeHoverIdx !== null ? safeHoverIdx : coords.length - 1) / Math.max(1, coords.length - 1);
            if (benchmarkCandles.length >= 2) {
              const firstClose = Number(benchmarkCandles[0].close) || 1;
              const bIdx = Math.min(benchmarkCandles.length - 1, Math.round(frac * (benchmarkCandles.length - 1)));
              activeBenchVal = 1000 * (Number(benchmarkCandles[bIdx]?.close || firstClose) / firstClose);
            } else {
              const fallbackChg = Number(quotes?.[benchmarkKey]?.changePercent ?? 1.2);
              activeBenchVal = 1000 * (1 + (fallbackChg / 100) * frac);
            }
          }
          const activeBenchRetPct = activeBenchVal !== null ? ((activeBenchVal - 1000) / 1000) * 100 : null;
          const activeSpreadPct = activeBenchRetPct !== null ? activeRetPct - activeBenchRetPct : null;

          const handleNavMouseMove = (e) => {
            if (coords.length <= 1) return;
            const rect = e.currentTarget.getBoundingClientRect();
            if (!rect.width) return;
            const relX = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            const idx = Math.round(relX * (coords.length - 1));
            setHoveredNavIdx(idx);
          };

          return (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.5rem',
                padding: '0.75rem 0.9rem 0.75rem',
                borderRadius: '10px',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)'
              }}
            >
              {/* Live Interactive Legend & Snapshot Telemetry */}
              <div
                className="font-mono"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.55rem',
                  fontSize: '0.71rem',
                  paddingBottom: '0.45rem',
                  borderBottom: '1px solid var(--border-subtle)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.7rem' }}>
                  <span style={{ color: strokeColor, fontWeight: 800 }}>
                    ● Portfolio NAV: {fmtMoney(activeCoord.val)} ({activeRetPct >= 0 ? '+' : ''}{activeRetPct.toFixed(2)}%)
                  </span>
                  {activeBenchVal !== null && (
                    <span style={{ color: '#818cf8', fontWeight: 700 }}>
                      --- {benchLabel}: {fmtMoney(activeBenchVal)} ({activeBenchRetPct >= 0 ? '+' : ''}{activeBenchRetPct.toFixed(2)}%)
                    </span>
                  )}
                  {activeSpreadPct !== null && (
                    <span style={{ color: activeSpreadPct >= 0 ? 'var(--bull-green)' : 'var(--warning-amber)', fontWeight: 700 }}>
                      Alpha: {activeSpreadPct >= 0 ? '+' : ''}{activeSpreadPct.toFixed(2)}%
                    </span>
                  )}
                  <span style={{ color: activeDdFromHwm < 0 ? 'var(--bear-red)' : 'var(--text-muted)', fontWeight: 700 }}>
                    From Peak: {activeDdFromHwm.toFixed(2)}%
                  </span>
                </div>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem' }}>
                  {safeHoverIdx !== null
                    ? `Snapshot #${safeHoverIdx + 1}: ${activeCoord.label}`
                    : 'Hover chart or dots to inspect snapshots'}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'stretch', gap: '0.65rem' }}>
                {/* Left Y-Axis Labels */}
                <div
                  className="font-mono"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    alignItems: 'flex-end',
                    fontSize: '0.66rem',
                    fontWeight: 600,
                    color: 'var(--text-muted)',
                    minWidth: '58px',
                    padding: '2px 0',
                    flexShrink: 0,
                    userSelect: 'none'
                  }}
                >
                  <span>{fmtMoney(maxVal, 0)}</span>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
                    {fmtMoney(midVal, 0)}
                  </span>
                  <span>{fmtMoney(minVal, 0)}</span>
                </div>

                {/* Plot Viewport (explicit height overrides global svg { height: auto }) */}
                <div
                  style={{ position: 'relative', flex: '1 1 auto', minWidth: 0, height: '120px', cursor: 'crosshair' }}
                  onMouseMove={handleNavMouseMove}
                  onMouseLeave={() => setHoveredNavIdx(null)}
                >
                  {/* Reference Horizontal Gridlines */}
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      pointerEvents: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      padding: '10px 0'
                    }}
                  >
                    <div style={{ borderTop: '1px dashed var(--border-subtle)' }} />
                    <div style={{ borderTop: '1px dashed var(--border-dashed)' }} />
                    <div style={{ borderTop: '1px dashed var(--border-subtle)' }} />
                  </div>

                  {/* Baseline $1,000 Guide Pill if visible */}
                  {baselinePct >= 8 && baselinePct <= 92 && (
                    <div
                      className="font-mono"
                      style={{
                        position: 'absolute',
                        right: '6px',
                        top: `${baselinePct}%`,
                        transform: 'translateY(-115%)',
                        fontSize: '0.6rem',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: '4px',
                        background: 'var(--bg-card)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-muted)',
                        pointerEvents: 'none',
                        zIndex: 2
                      }}
                    >
                      {fmtMoney(1000, 0)} Baseline
                    </div>
                  )}

                  <svg
                    viewBox={`0 0 ${width} ${height}`}
                    preserveAspectRatio="none"
                    style={{
                      position: 'absolute',
                      inset: 0,
                      width: '100%',
                      height: '100%',
                      display: 'block',
                      overflow: 'visible'
                    }}
                  >
                    <defs>
                      <linearGradient id="nav-grad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={strokeColor} stopOpacity="0.24" />
                        <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
                      </linearGradient>
                    </defs>
                    <path d={areaD} fill="url(#nav-grad)" />
                    {benchmarkKey !== 'OFF' && coords.length >= 2 && (() => {
                      let benchPath = '';
                      if (benchmarkCandles.length >= 2) {
                        const firstClose = Number(benchmarkCandles[0].close) || 1;
                        benchPath = benchmarkCandles
                          .map((bar, idx) => {
                            const frac = idx / Math.max(1, benchmarkCandles.length - 1);
                            const xPx = padX + frac * plotW;
                            const valAtPt = 1000 * (Number(bar.close || firstClose) / firstClose);
                            const yPx = Math.max(padY, Math.min(height - padY, height - padY - ((valAtPt - minVal) / range) * plotH));
                            return `${idx === 0 ? 'M' : 'L'} ${xPx.toFixed(1)} ${yPx.toFixed(1)}`;
                          })
                          .join(' ');
                      } else {
                        const fallbackChg = Number(quotes?.[benchmarkKey]?.changePercent ?? 1.2);
                        const endVal = 1000 * (1 + fallbackChg / 100);
                        benchPath = coords
                          .map((c, idx) => {
                            const frac = idx / Math.max(1, coords.length - 1);
                            const valAtPt = 1000 + (endVal - 1000) * frac;
                            const yPx = Math.max(padY, Math.min(height - padY, height - padY - ((valAtPt - minVal) / range) * plotH));
                            return `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${yPx.toFixed(1)}`;
                          })
                          .join(' ');
                      }
                      return (
                        <path
                          d={benchPath}
                          fill="none"
                          stroke="#818cf8"
                          strokeWidth="1.8"
                          strokeDasharray="5 4"
                          vectorEffect="non-scaling-stroke"
                        />
                      );
                    })()}
                    <path
                      d={pathD}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      vectorEffect="non-scaling-stroke"
                    />
                    {safeHoverIdx !== null && coords[safeHoverIdx] && (
                      <line
                        x1={coords[safeHoverIdx].x}
                        y1={padY}
                        x2={coords[safeHoverIdx].x}
                        y2={height - padY}
                        stroke="rgba(239, 198, 109, 0.55)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </svg>

                  {/* Circular HTML Nodes (never distorted by aspect ratio) */}
                  {coords.map((c, i) => {
                    const isLatest = i === coords.length - 1;
                    const isHovered = safeHoverIdx === i;
                    return (
                      <div
                        key={i}
                        onMouseEnter={() => setHoveredNavIdx(i)}
                        title={`${c.label}: ${fmtMoney(c.val)}`}
                        style={{
                          position: 'absolute',
                          left: `${c.xPct}%`,
                          top: `${c.yPct}%`,
                          transform: 'translate(-50%, -50%)',
                          width: isHovered ? '13px' : isLatest ? '11px' : '9px',
                          height: isHovered ? '13px' : isLatest ? '11px' : '9px',
                          borderRadius: '50%',
                          background: strokeColor,
                          border: '2px solid var(--bg-card)',
                          boxShadow: isHovered
                            ? '0 0 0 4px rgba(239, 198, 109, 0.35)'
                            : isLatest
                              ? `0 0 0 3px ${isGain ? 'rgba(16, 185, 129, 0.22)' : 'rgba(244, 63, 94, 0.22)'}`
                              : '0 1px 3px rgba(15, 23, 42, 0.2)',
                          cursor: 'crosshair',
                          zIndex: isHovered ? 4 : 3
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Bottom X-Axis Labels */}
              <div
                className="font-mono"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingLeft: 'calc(58px + 0.65rem)',
                  fontSize: '0.66rem',
                  fontWeight: 600,
                  color: 'var(--text-muted)'
                }}
              >
                <span>{navPoints[0]?.label === 'Inception ($1,000)' ? `Inception (${fmtMoney(1000, 0)})` : (navPoints[0]?.label || `Inception (${fmtMoney(1000, 0)})`)}</span>
                {navPoints.length > 2 && (
                  <span>{navPoints.length} tracked {navPoints.length === 1 ? 'snapshot' : 'snapshots'}</span>
                )}
                <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
                  {navPoints[navPoints.length - 1]?.label || 'Current Live'} ({fmtMoney(totalValue)})
                </span>
              </div>

              {/* 3-Card Guide: How to Read Portfolio NAV Trajectory */}
              <div
                style={{
                  marginTop: '0.45rem',
                  paddingTop: '0.65rem',
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                  gap: '0.6rem'
                }}
              >
                <div style={{ padding: '0.55rem 0.7rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: strokeColor, marginBottom: '0.2rem' }}>
                    1. Portfolio NAV Curve (Solid Line)
                  </div>
                  <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    Tracks your total account value (<strong>Cash + Open Positions</strong>) across each trade snapshot from the {fmtMoney(1000, 0)} starting baseline. Each dot marks a recorded trade or balance checkpoint.
                  </p>
                </div>

                <div style={{ padding: '0.55rem 0.7rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#818cf8', marginBottom: '0.2rem' }}>
                    2. Benchmark Overlay (Dashed Line)
                  </div>
                  <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    Re-bases <strong>SPY</strong> (US S&amp;P 500) or <strong>NIFTY 50</strong> (India) to {fmtMoney(1000, 0)} over the same window. Staying above the dashed curve means your active trades are generating positive <strong>Alpha</strong>.
                  </p>
                </div>

                <div style={{ padding: '0.55rem 0.7rem', borderRadius: '8px', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#efc66d', marginBottom: '0.2rem' }}>
                    3. High-Water Mark &amp; XIRR
                  </div>
                  <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    <strong>High-Water Mark</strong> records your highest peak NAV achieved. <strong>XIRR</strong> calculates your annualized cash-flow-weighted return once account history spans at least 1 day.
                  </p>
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Portfolio Exposure Allocation Bar */}
      {allocationSlices.length > 0 && (
        <div className="glass-card" style={{ padding: '0.95rem 1.2rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Capital Allocation &amp; Exposure
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem', fontSize: '0.72rem' }}>
              {allocationSlices.map((slice) => (
                <span key={slice.label} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: slice.color, display: 'inline-block' }} />
                  <span>{slice.label}</span>
                  <span className="font-mono" style={{ color: 'var(--text-primary)' }}>{slice.pct.toFixed(1)}%</span>
                </span>
              ))}
            </div>
          </div>
          <div style={{ width: '100%', height: '10px', borderRadius: '999px', overflow: 'hidden', display: 'flex', background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}>
            {allocationSlices.map((slice) => (
              <div
                key={slice.label}
                title={`${slice.label}: ${fmtMoney(slice.value)} (${slice.pct.toFixed(1)}%)`}
                style={{ width: `${Math.max(1.5, slice.pct)}%`, background: slice.color, height: '100%' }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Target-Allocation Portfolio Rebalancer & Drift Executor */}
      <PortfolioRebalancerCard
        userId={user?.id}
        holdings={dynamicHoldings}
        savedTargets={safePortfolio.targetAllocations || {}}
        fmtMoney={fmtMoney}
        onRebalanceComplete={onTradeComplete}
      />

      {/* Automated Recurring DCA/SIP Schedules & Dividend Reinvestment (DRIP) */}
      <DcaDripAutomationCard
        userId={user?.id}
        dripEnabled={Boolean(safePortfolio.dripEnabled)}
        schedules={safePortfolio.dcaSchedules || []}
        fmtMoney={fmtMoney}
        onAutomationComplete={onTradeComplete}
      />

      {/* Institutional Portfolio Risk Analytics, Attribution (Region/Sector/Currency) & Execution Model */}
      {(() => {
        const cashVal = Number(safePortfolio.cashBalance || 0);
        const srvRisk = analyticsData?.riskMetrics || null;
        const srvAttr = analyticsData?.attribution || null;

        let peakNav = 0;
        let localMaxDdPct = 0;
        navPoints.forEach((p) => {
          if (p.val > peakNav) peakNav = p.val;
          if (peakNav > 0) {
            const dd = ((p.val - peakNav) / peakNav) * 100;
            if (dd < localMaxDdPct) localMaxDdPct = dd;
          }
        });

        const maxDdPct = srvRisk ? Number(srvRisk.maxDrawdownPct) : localMaxDdPct;
        const portfolioBeta = srvRisk ? Number(srvRisk.portfolioBeta) : 0;
        const annualVol = srvRisk ? Number(srvRisk.annualizedVolPct) : 0;
        const sharpeRatio = srvRisk ? Number(srvRisk.sharpeRatio) : 0;
        const sortinoRatio = srvRisk ? Number(srvRisk.sortinoRatio) : 0;
        const hhiIndex = srvRisk ? Number(srvRisk.hhiIndex) : 0;
        const concentrationLevel = srvRisk?.concentrationLevel || (dynamicHoldings.length === 0 ? 'All Cash' : 'Moderate');

        const regionItems = srvAttr?.regions?.length
          ? srvAttr.regions
          : (totalValue > 0 ? [{ label: 'Cash Reserve', valueUsd: cashVal, weightPct: parseFloat(((cashVal / totalValue) * 100).toFixed(1)) }] : []);
        const sectorItems = srvAttr?.sectors || [];
        const currencyItems = srvAttr?.currencies?.length
          ? srvAttr.currencies
          : (totalValue > 0 ? [{ label: 'USD (Cash)', valueUsd: cashVal, weightPct: parseFloat(((cashVal / totalValue) * 100).toFixed(1)) }] : []);

        const thresholdStr = String(workstationPrefs.riskWarningThreshold || '15%');
        const thresholdPct = thresholdStr === 'strict' ? 5 : parseFloat(thresholdStr) || 15;
        const maxPosPct = srvRisk
          ? Number(srvRisk.topHoldingWeightPct || 0)
          : dynamicHoldings.reduce((maxP, h) => Math.max(maxP, totalValue > 0 ? (h.currentVal / totalValue) * 100 : 0), 0);
        const isConcentrationWarning = maxPosPct > thresholdPct;
        const isDrawdownWarning = Math.abs(maxDdPct) > thresholdPct;

        const EXEC_OPTIONS = [
          { value: 'zero_fee', label: 'Zero-Fee Retail ($0 · 0 bps)', shortLabel: 'Zero-Fee Retail' },
          { value: 'discount', label: 'Discount Broker (5 bps · 3 bps slip)', shortLabel: 'Discount Broker (5 bps)' },
          { value: 'institutional', label: 'Institutional Desk ($1 + 2 bps · 2 bps slip)', shortLabel: 'Institutional ($1 + 2 bps)' }
        ];

        const MARGIN_OPTIONS = [
          { value: 'cash_1x', label: 'Cash 1× · Long-only (No Margin)', shortLabel: 'Cash 1× · Long-only' },
          { value: 'margin_2x', label: 'Margin 2× · 50% Collateral (SHORT enabled)', shortLabel: 'Margin 2× (50% Collat.)' },
          { value: 'margin_3x', label: 'Margin 3× · 33% Collateral (SHORT enabled)', shortLabel: 'Margin 3× (33% Collat.)' },
          { value: 'margin_4x', label: 'Margin 4× · 25% Collateral (SHORT enabled)', shortLabel: 'Margin 4× (25% Collat.)' }
        ];

        const activeMarginKey = !marginEnabled
          ? 'cash_1x'
          : (Math.abs(marginLeverage - 4) < 0.05 ? 'margin_4x' : Math.abs(marginLeverage - 3) < 0.05 ? 'margin_3x' : 'margin_2x');

        const handleMarginSelect = (val) => {
          if (val === 'cash_1x') handleUpdateMarginSettings({ marginEnabled: false, marginLeverage: 1.0 });
          else if (val === 'margin_2x') handleUpdateMarginSettings({ marginEnabled: true, marginLeverage: 2 });
          else if (val === 'margin_3x') handleUpdateMarginSettings({ marginEnabled: true, marginLeverage: 3 });
          else if (val === 'margin_4x') handleUpdateMarginSettings({ marginEnabled: true, marginLeverage: 4 });
        };

        const ATTR_PALETTE = ['#efc66d', '#10b981', '#38bdf8', '#a78bfa', '#f59e0b', '#f43f5e'];

        const renderAttrGroup = (title, items) => {
          if (!items || items.length === 0) return null;
          return (
            <div className="pr-attr-group">
              <div className="pr-attr-hdr">
                <span className="pr-attr-title">{title}</span>
                <span className="pr-attr-count font-mono">{items.length} {items.length === 1 ? 'bucket' : 'buckets'}</span>
              </div>
              <div className="pr-attr-bar">
                {items.map((item, idx) => (
                  <div
                    key={item.label}
                    className="pr-attr-seg"
                    style={{ width: `${Math.max(2, item.weightPct)}%`, background: ATTR_PALETTE[idx % ATTR_PALETTE.length] }}
                    title={`${item.label}: ${item.weightPct.toFixed(1)}%`}
                  />
                ))}
              </div>
              <div className="pr-attr-legend">
                {items.map((item, idx) => (
                  <span key={item.label} className="pr-attr-chip">
                    <span className="pr-attr-dot" style={{ background: ATTR_PALETTE[idx % ATTR_PALETTE.length] }} />
                    <span>{item.label}</span>
                    <strong className="font-mono">{item.weightPct.toFixed(1)}%</strong>
                  </span>
                ))}
              </div>
            </div>
          );
        };

        return (
          <div className="pr-suite">
            {/* 1. Risk Telemetry Strip */}
            <div className="glass-card pr-card">
              <div className="pr-card-head">
                <div className="pr-title-wrap">
                  <div className="pr-icon-box">
                    <ShieldCheck size={17} />
                  </div>
                  <div>
                    <h3 className="pr-title">Portfolio Risk Analytics &amp; Multi-Factor Attribution</h3>
                    <p className="pr-sub">
                      {srvRisk?.methodology || 'Weighted asset betas, Parkinson 52-week range volatility, and catalog sector/currency split'}
                    </p>
                  </div>
                </div>
                <span className={`tp-pill font-mono ${(isConcentrationWarning || isDrawdownWarning) ? 'is-warn' : 'is-good'}`}>
                  Risk Guard: {thresholdPct}%
                </span>
              </div>

              {workstationPrefs.volatilityAlertBanners !== false && (isConcentrationWarning || isDrawdownWarning) && (
                <div className="pr-alert-bar">
                  <span>
                    Risk Threshold Alert ({thresholdPct}% limit):{' '}
                    {isConcentrationWarning
                      ? `Largest single holding weight is ${maxPosPct.toFixed(1)}% of portfolio.`
                      : `Drawdown reached ${maxDdPct.toFixed(2)}%.`}
                  </span>
                  <span className="pr-alert-tag font-mono">SAFE ZONE MONITOR</span>
                </div>
              )}

              <div className="pr-kpi-grid">
                <div className="pr-kpi-tile">
                  <span className="pr-kpi-label">Sharpe Ratio</span>
                  <span className="pr-kpi-val font-mono" style={{ color: sharpeRatio >= 1 ? 'var(--bull-green)' : sharpeRatio < 0 ? 'var(--bear-red)' : 'var(--accent-cyan)' }}>
                    {sharpeRatio.toFixed(2)}
                  </span>
                  <span className="pr-kpi-sub">Risk-adjusted</span>
                </div>
                <div className="pr-kpi-tile">
                  <span className="pr-kpi-label">Sortino Ratio</span>
                  <span className="pr-kpi-val font-mono" style={{ color: sortinoRatio >= 1.2 ? 'var(--bull-green)' : sortinoRatio < 0 ? 'var(--bear-red)' : 'var(--text-primary)' }}>
                    {sortinoRatio.toFixed(2)}
                  </span>
                  <span className="pr-kpi-sub">Downside return</span>
                </div>
                <div className="pr-kpi-tile">
                  <span className="pr-kpi-label">Weighted Beta</span>
                  <span className="pr-kpi-val font-mono">{portfolioBeta.toFixed(2)}×</span>
                  <span className="pr-kpi-sub">Market sensitivity</span>
                </div>
                <div className="pr-kpi-tile">
                  <span className="pr-kpi-label">Annualized Vol</span>
                  <span className="pr-kpi-val font-mono" style={{ color: 'var(--warning-amber)' }}>{annualVol.toFixed(1)}%</span>
                  <span className="pr-kpi-sub">52-week range</span>
                </div>
                <div className="pr-kpi-tile">
                  <span className="pr-kpi-label">Max Drawdown</span>
                  <span className="pr-kpi-val font-mono" style={{ color: maxDdPct < -5 ? 'var(--bear-red)' : 'var(--text-primary)' }}>
                    {maxDdPct.toFixed(2)}%
                  </span>
                  <span className="pr-kpi-sub">Peak-to-trough</span>
                </div>
                <div className="pr-kpi-tile">
                  <span className="pr-kpi-label">Concentration</span>
                  <span className="pr-kpi-val font-mono" style={{ color: concentrationLevel === 'Concentrated' ? 'var(--warning-amber)' : 'var(--bull-green)', fontSize: '0.96rem' }}>
                    {concentrationLevel}
                  </span>
                  <span className="pr-kpi-sub font-mono">{hhiIndex > 0 ? `HHI ${hhiIndex.toLocaleString()}` : 'Diversified'}</span>
                </div>
              </div>
            </div>

            {/* 2. Balanced 2-Column Split: Exposure Attribution + Execution & Margin Desk */}
            <div className="pr-split-grid">
              <div className="glass-card pr-card">
                <div className="pr-card-head">
                  <div>
                    <h4 className="pr-sub-title"><PieChart size={15} style={{ color: 'var(--accent-primary)' }} /> Multi-Factor Exposure Attribution</h4>
                    <p className="pr-sub">Live portfolio weight split across geography, settlement currency, and sector.</p>
                  </div>
                </div>
                <div className="pr-attr-stack">
                  {renderAttrGroup('Region Exposure', regionItems)}
                  {renderAttrGroup('Currency Exposure', currencyItems)}
                  {sectorItems.length > 0 && renderAttrGroup('Sector Attribution', sectorItems)}
                </div>
              </div>

              {user?.id && (
                <div className="glass-card pr-card">
                  <div className="pr-card-head">
                    <div>
                      <h4 className="pr-sub-title"><BarChart3 size={15} style={{ color: 'var(--bull-green)' }} /> Execution Desk &amp; Margin Controls</h4>
                      <p className="pr-sub">Configure realistic commission/slippage simulation and account leverage mode.</p>
                    </div>
                    <span className={`tp-pill font-mono ${marginEnabled ? 'is-warn' : 'is-gold'}`}>
                      {marginEnabled ? `${marginLeverage.toFixed(1)}× Margin` : 'Cash 1.0×'}
                    </span>
                  </div>

                  <div className="pr-desk-controls">
                    <div className="pr-ctrl-field">
                      <div className="pr-ctrl-label-row">
                        <label className="pr-ctrl-label">Paper Execution Model</label>
                        <span className="pr-ctrl-hint">Applied to new market &amp; limit orders</span>
                      </div>
                      <ModernSelect
                        variant="field"
                        ariaLabel="Paper Execution Model"
                        style={{ width: '100%' }}
                        menuWidth={320}
                        value={executionSettings.preset || 'zero_fee'}
                        onChange={(val) => !execSaving && handleUpdateExecutionPreset(val)}
                        options={EXEC_OPTIONS}
                      />
                    </div>

                    <div className="pr-ctrl-field">
                      <div className="pr-ctrl-label-row">
                        <label className="pr-ctrl-label">Account Margin &amp; Shorting Mode</label>
                        <span className="pr-ctrl-hint">{marginEnabled ? 'SHORT / COVER unlocked' : 'Long-only cash account'}</span>
                      </div>
                      <ModernSelect
                        variant="field"
                        ariaLabel="Account Margin & Shorting Mode"
                        style={{ width: '100%' }}
                        menuWidth={320}
                        value={activeMarginKey}
                        onChange={(val) => !marginSaving && handleMarginSelect(val)}
                        options={MARGIN_OPTIONS}
                      />
                    </div>
                  </div>

                  <div className="pr-margin-strip">
                    <div className="pr-margin-stat">
                      <span className="pr-margin-k">Buying Power</span>
                      <span className="pr-margin-v font-mono" style={{ color: 'var(--bull-green)' }}>
                        {fmtMoney(marginEnabled ? marginBuyingPower : cashVal)}
                      </span>
                    </div>
                    <div className="pr-margin-stat">
                      <span className="pr-margin-k">Collateral Locked</span>
                      <span className="pr-margin-v font-mono" style={{ color: totalMarginLocked > 0 ? 'var(--warning-amber)' : 'var(--text-primary)' }}>
                        {fmtMoney(totalMarginLocked)}
                      </span>
                    </div>
                    <div className="pr-margin-stat">
                      <span className="pr-margin-k">Maint. Ratio</span>
                      <span className="pr-margin-v font-mono" style={{ color: maintenanceMarginRatio !== null && maintenanceMarginRatio < 30 ? 'var(--bear-red)' : 'var(--text-primary)' }}>
                        {maintenanceMarginRatio !== null ? `${maintenanceMarginRatio.toFixed(1)}%` : 'Optimal'}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* FIFO Tax-Lot Realized/Unrealized Schedule (STCG vs LTCG) & Projected Dividend Tracker */}
      {(() => {
        const srvTax = analyticsData?.taxLots || null;
        const stcgRealized = srvTax ? Number(srvTax.realizedStcg || 0) : 0;
        const ltcgRealized = srvTax ? Number(srvTax.realizedLtcg || 0) : 0;
        const closedLots = srvTax?.closedLots || [];
        const openLots = srvTax?.openLots || [];
        const annualDividendUsd = srvTax ? Number(srvTax.estAnnualDividendsUsd || 0) : 0;
        const avgYieldPct = analyticsData?.riskMetrics?.avgDividendYieldPct !== undefined
          ? Number(analyticsData.riskMetrics.avgDividendYieldPct)
          : (currentHoldingsValue > 0 ? (annualDividendUsd / currentHoldingsValue) * 100 : 0);

        const handleExportTaxCsv = () => {
          const headers = ['Status', 'Symbol', 'TaxTerm', 'Shares', 'AcquiredDate', 'DisposedDate', 'CostBasisUSD', 'ProceedsOrValueUSD', 'GainLossUSD', 'FeesUSD', 'HoldDays'];
          const rows = [];
          closedLots.forEach((lot) => {
            rows.push([
              'CLOSED_REALIZED',
              lot.symbol,
              lot.term,
              lot.shares,
              lot.buyDate ? lot.buyDate.slice(0, 10) : '',
              lot.sellDate ? lot.sellDate.slice(0, 10) : '',
              (lot.shares * lot.buyPrice).toFixed(2),
              (lot.shares * lot.sellPrice).toFixed(2),
              Number(lot.gain || 0).toFixed(2),
              Number(lot.fees || 0).toFixed(2),
              lot.holdDays
            ]);
          });
          openLots.forEach((lot) => {
            rows.push([
              'OPEN_UNREALIZED',
              lot.symbol,
              lot.term,
              lot.shares,
              lot.buyDate ? lot.buyDate.slice(0, 10) : '',
              'OPEN',
              Number(lot.costBasis || 0).toFixed(2),
              Number(lot.currentValue || 0).toFixed(2),
              Number(lot.unrealizedGain || 0).toFixed(2),
              '0.00',
              lot.holdDays
            ]);
          });
          const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
          const link = document.createElement('a');
          link.setAttribute('href', encodeURI(csv));
          link.setAttribute('download', `auratrade_fifo_tax_lots_${Date.now()}.csv`);
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        };

        return (
          <div className="glass-card" style={{ padding: '1rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  FIFO Tax-Lot Ledger (STCG / LTCG) &amp; Dividend Income Tracker
                </h4>
                <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  Server-verified First-In First-Out holding period split (&lt;365d Short-Term vs ≥365d Long-Term) &amp; projected annual dividend cashflow
                </span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <span className="font-mono" style={{ fontSize: '0.72rem', color: 'var(--accent-cyan)', fontWeight: 700 }}>
                  Yield: {avgYieldPct.toFixed(2)}% • {fmtMoney(annualDividendUsd)}/yr
                </span>
                <button
                  type="button"
                  onClick={handleExportTaxCsv}
                  className="btn btn-secondary"
                  style={{ fontSize: '0.71rem', padding: '0.28rem 0.62rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                >
                  <FileDown size={13} />
                  <span>Export Tax CSV</span>
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.65rem' }}>
              <div style={{ padding: '0.6rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Realized STCG (&lt;365d)</div>
                <div className={`font-mono ${stcgRealized >= 0 ? 'text-bull' : 'text-bear'}`} style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '2px' }}>
                  {fmtSignedMoney(stcgRealized)}
                </div>
              </div>
              <div style={{ padding: '0.6rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Realized LTCG (≥365d)</div>
                <div className={`font-mono ${ltcgRealized >= 0 ? 'text-bull' : 'text-bear'}`} style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '2px' }}>
                  {fmtSignedMoney(ltcgRealized)}
                </div>
              </div>
              <div style={{ padding: '0.6rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Est. Annual Dividends</div>
                <div className="font-mono text-bull" style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '2px' }}>
                  {fmtMoney(annualDividendUsd)}
                </div>
              </div>
              <div style={{ padding: '0.6rem 0.75rem', background: 'var(--bg-input)', borderRadius: '8px', border: '1px solid var(--border-subtle)' }}>
                <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>FIFO Lots Tracked</div>
                <div className="font-mono" style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '2px' }}>
                  {closedLots.length} closed · {openLots.length} open
                </div>
              </div>
            </div>

            {openLots.length > 0 && (
              <div style={{ overflowX: 'auto' }}>
                <table className="custom-table" style={{ fontSize: '0.75rem' }}>
                  <thead>
                    <tr>
                      <th>Open Lot</th>
                      <th>Shares</th>
                      <th>Tax Term</th>
                      <th>Hold Age</th>
                      <th style={{ textAlign: 'right' }}>Unrealized P&amp;L</th>
                      <th style={{ textAlign: 'right' }}>Div Yield</th>
                      <th style={{ textAlign: 'right' }}>Est. Annual Div</th>
                    </tr>
                  </thead>
                  <tbody>
                    {openLots.map((lot, idx) => (
                      <tr key={`${lot.symbol}-${idx}`}>
                        <td className="font-mono" style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{lot.symbol}</td>
                        <td className="font-mono">{formatSharesQty(lot.shares)}</td>
                        <td>
                          <span
                            className="status-pill font-mono"
                            style={{
                              fontSize: '0.64rem',
                              fontWeight: 700,
                              background: lot.term === 'LTCG' ? 'var(--bull-green-bg)' : 'rgba(245, 158, 11, 0.14)',
                              color: lot.term === 'LTCG' ? 'var(--bull-green)' : 'var(--warning-amber)'
                            }}
                          >
                            {lot.term}
                          </span>
                        </td>
                        <td className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                          {lot.holdDays}d {lot.daysToLtcg > 0 ? `(${lot.daysToLtcg}d to LTCG)` : '✓'}
                        </td>
                        <td className={`font-mono ${lot.unrealizedGain >= 0 ? 'text-bull' : 'text-bear'}`} style={{ textAlign: 'right', fontWeight: 700 }}>
                          {fmtSignedMoney(lot.unrealizedGain)}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right' }}>{Number(lot.dividendYieldPct || 0).toFixed(2)}%</td>
                        <td className="font-mono text-bull" style={{ textAlign: 'right', fontWeight: 700 }}>{fmtMoney(lot.estAnnualDivUsd)}/yr</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* Pending Limit / Stop-Loss / Take-Profit Orders */}
      {allOrders.length > 0 && (
        <div className="glass-card">
          <div className="glass-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
            <div className="glass-card-title">
              <Clock size={17} style={{ color: 'var(--accent-cyan)' }} />
              <span>Working &amp; Bracket Orders ({pendingOrdersCount} Active)</span>
            </div>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              {[
                { id: 'PENDING', label: `Active (${pendingOrdersCount})` },
                { id: 'ALL', label: `All (${allOrders.length})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setOrderTab(tab.id)}
                  className="btn btn-secondary"
                  style={{
                    fontSize: '0.73rem',
                    padding: '0.28rem 0.65rem',
                    borderColor: orderTab === tab.id ? 'var(--accent-cyan)' : undefined,
                    color: orderTab === tab.id ? 'var(--accent-cyan)' : 'var(--text-secondary)'
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Kind / Side</th>
                  <th>Symbol</th>
                  <th>Qty</th>
                  <th>Trigger Target</th>
                  <th>Live Price</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleOrders.length === 0 ? (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '1.25rem', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                      No pending orders right now. Switch to <strong>All</strong> to view filled/cancelled orders.
                    </td>
                  </tr>
                ) : (
                  visibleOrders.map((ord) => {
                    const livePx = quotes[ord.symbol]?.price;
                    const ordPrefix = getCurrencyPrefix(ord.nativeCurrency, ord.symbol);
                    const gapPct = livePx && ord.targetPrice ? ((ord.targetPrice - livePx) / livePx) * 100 : null;
                    return (
                      <tr key={ord.id}>
                        <td>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                            <span
                              style={{
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                padding: '0.15rem 0.45rem',
                                borderRadius: '4px',
                                background: ord.type === 'BUY' ? 'var(--bull-green-bg)' : 'var(--bear-red-bg)',
                                color: ord.type === 'BUY' ? 'var(--bull-green)' : 'var(--bear-red)'
                              }}
                            >
                              {ord.type}
                            </span>
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 700,
                                padding: '0.15rem 0.45rem',
                                borderRadius: '4px',
                                background: 'rgba(6, 182, 212, 0.14)',
                                color: 'var(--accent-cyan)'
                              }}
                            >
                              {ord.orderKind}
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className="font-mono" style={{ fontWeight: 700 }}>{ord.symbol}</span>
                        </td>
                        <td>
                          <span className="font-mono">{formatSharesQty(ord.shares)}</span>
                        </td>
                        <td>
                          <span className="font-mono" style={{ fontWeight: 700, color: 'var(--warning-amber)' }}>
                            {ordPrefix}{Number(ord.targetPrice || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                          {gapPct !== null && (
                            <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginLeft: '0.4rem' }}>
                              ({gapPct >= 0 ? '+' : ''}{gapPct.toFixed(1)}%)
                            </span>
                          )}
                        </td>
                        <td>
                          <span className="font-mono">
                            {livePx ? `${ordPrefix}${Number(livePx).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—'}
                          </span>
                        </td>
                        <td>
                          <span
                            style={{
                              fontSize: '0.7rem',
                              fontWeight: 700,
                              padding: '0.15rem 0.45rem',
                              borderRadius: '4px',
                              background: ord.status === 'FILLED' ? 'var(--bull-green-bg)' : ord.status === 'PENDING' ? 'rgba(245, 158, 11, 0.14)' : 'var(--bg-input)',
                              color: ord.status === 'FILLED' ? 'var(--bull-green)' : ord.status === 'PENDING' ? 'var(--warning-amber)' : 'var(--text-muted)'
                            }}
                          >
                            {ord.status}
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          {ord.status === 'PENDING' ? (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={cancellingOrderId === ord.id}
                              onClick={() => handleCancelOrder(ord.id)}
                              style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem', color: 'var(--bear-red)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                            >
                              <XCircle size={12} />
                              <span>{cancellingOrderId === ord.id ? 'Cancelling...' : 'Cancel'}</span>
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Holdings Table */}
      <div className="glass-card">
        <div className="glass-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
          <div className="glass-card-title">
            <ShoppingBag size={18} style={{ color: 'var(--accent-cyan)' }} />
            <span>Open Positions &amp; Holdings</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowImportModal(true)}
              style={{ fontSize: '0.78rem', padding: '0.38rem 0.72rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
              title="Import external broker holdings via CSV (Symbol, Shares, AvgPrice)"
            >
              <Upload size={13} style={{ color: 'var(--accent-cyan)' }} />
              <span>Import CSV</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowDepositModal(true)}
              style={{ fontSize: '0.78rem', padding: '0.38rem 0.72rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
            >
              <PlusCircle size={14} style={{ color: 'var(--bull-green)' }} />
              <span>Purchase Cash</span>
            </button>

            {confirmReset ? (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={resetLoading}
                  onClick={handleResetPortfolio}
                  style={{
                    fontSize: '0.76rem',
                    padding: '0.38rem 0.7rem',
                    color: '#ffffff',
                    background: 'rgba(244, 63, 94, 0.85)',
                    borderColor: 'rgba(244, 63, 94, 0.9)'
                  }}
                >
                  {resetLoading ? 'Resetting...' : `Confirm Reset ${fmtMoney(1000, 0)}`}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={resetLoading}
                  onClick={() => setConfirmReset(false)}
                  style={{ fontSize: '0.74rem', padding: '0.38rem 0.55rem' }}
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmReset(true)}
                style={{ fontSize: '0.78rem', padding: '0.38rem 0.72rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                title={`Reset holdings, pending orders, and cash back to ${fmtMoney(1000)}`}
              >
                <RotateCcw size={13} style={{ color: 'var(--warning-amber)' }} />
                <span>Reset ({fmtMoney(1000, 0)})</span>
              </button>
            )}

            <button className="btn btn-primary" onClick={() => onOpenTradeModal()} style={{ fontSize: '0.78rem', padding: '0.38rem 0.78rem' }}>
              + Execute Trade
            </button>
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="custom-table">
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Shares</th>
                <th>Avg Buy Price</th>
                <th>Current Price</th>
                <th>Market Value</th>
                <th>Unrealized P&amp;L</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {dynamicHoldings.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '2.25rem', color: 'var(--text-muted)' }}>
                    No stock holdings yet. Use <strong>+ Execute Trade</strong> to buy whole or fractional shares ({currPrefix} or share amount) with your {fmtMoney(1000, 0)} starting paper balance.
                  </td>
                </tr>
              ) : (
                dynamicHoldings.map((h) => {
                  const isBull = h.pnl >= 0;
                  return (
                    <tr key={h.symbol}>
                      <td>
                        <button
                          type="button"
                          onClick={() => (onSelectSymbol ? onSelectSymbol(h.symbol) : onOpenTradeModal(h.symbol))}
                          title="Inspect live chart on Workstation"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            color: 'var(--accent-cyan)',
                            fontFamily: 'var(--font-mono)',
                            fontWeight: 800,
                            fontSize: '0.88rem',
                            textDecoration: 'underline',
                            textUnderlineOffset: '3px'
                          }}
                        >
                          {h.symbol}
                        </button>
                      </td>
                      <td>
                        <span className="font-mono">{formatSharesQty(h.shares)}</span>
                      </td>
                      <td>
                        <span className="font-mono">{fmtMoney(h.averagePrice)}</span>
                      </td>
                      <td>
                        <span className="font-mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                          {fmtMoney(h.livePrice)}
                        </span>
                      </td>
                      <td>
                        <span className="font-mono" style={{ fontWeight: 600 }}>
                          {fmtMoney(h.currentVal)}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`font-mono ${isBull ? 'text-bull' : 'text-bear'}`}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontWeight: 600 }}
                        >
                          {isBull ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                          {fmtSignedMoney(h.pnl)} ({h.pnlPercent.toFixed(2)}%)
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ fontSize: '0.73rem', padding: '0.28rem 0.58rem' }}
                            onClick={() => onOpenTradeModal(h.symbol)}
                          >
                            Trade
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            disabled={closingSymbol === h.symbol}
                            onClick={() => handleClosePosition(h)}
                            style={{
                              fontSize: '0.73rem',
                              padding: '0.28rem 0.58rem',
                              color: 'var(--bear-red)',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem'
                            }}
                            title={`Sell 100% of ${h.symbol} at market price`}
                          >
                            <LogOut size={12} />
                            <span>{closingSymbol === h.symbol ? 'Closing...' : 'Close 100%'}</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Open Short Positions (Margin Account) */}
      {(marginEnabled || dynamicShorts.length > 0) && (
        <div className="glass-card">
          <div className="glass-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.6rem' }}>
            <div className="glass-card-title">
              <ShieldCheck size={17} style={{ color: 'var(--warning-amber)' }} />
              <span>Open Short Positions ({dynamicShorts.length})</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.74rem', flexWrap: 'wrap' }}>
              <span style={{ color: 'var(--text-muted)' }}>
                Collateral Locked: <strong className="font-mono" style={{ color: 'var(--warning-amber)' }}>{fmtMoney(totalMarginLocked)}</strong>
              </span>
              <span style={{ color: 'var(--text-muted)' }}>
                Short Exposure: <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>{fmtMoney(totalShortExposure)}</strong>
              </span>
              <span className={`font-mono ${totalShortUnrealizedPnL >= 0 ? 'text-bull' : 'text-bear'}`} style={{ fontWeight: 700 }}>
                {fmtSignedMoney(totalShortUnrealizedPnL)} Unrealized
              </span>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Symbol</th>
                  <th>Short Shares</th>
                  <th>Avg Short Entry</th>
                  <th>Live Price</th>
                  <th>Collateral</th>
                  <th>Est. Call Price</th>
                  <th>Unrealized P&amp;L</th>
                  <th style={{ textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {dynamicShorts.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                      Margin {marginLeverage.toFixed(1)}× mode active with {fmtMoney(marginBuyingPower)} buying power. Open <strong>+ Execute Trade</strong> and choose <strong>SHORT</strong> to sell short.
                    </td>
                  </tr>
                ) : (
                  dynamicShorts.map((s) => {
                    const isBull = s.pnl >= 0;
                    const isLowMargin = s.marginRatioPct < 30;
                    return (
                      <tr key={s.symbol}>
                        <td>
                          <button
                            type="button"
                            onClick={() => (onSelectSymbol ? onSelectSymbol(s.symbol) : onOpenTradeModal(s.symbol))}
                            style={{
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                              cursor: 'pointer',
                              color: 'var(--warning-amber)',
                              fontFamily: 'var(--font-mono)',
                              fontWeight: 800,
                              fontSize: '0.88rem',
                              textDecoration: 'underline',
                              textUnderlineOffset: '3px'
                            }}
                          >
                            {s.symbol}
                          </button>
                        </td>
                        <td className="font-mono" style={{ color: 'var(--bear-red)', fontWeight: 700 }}>-{formatSharesQty(s.shares)}</td>
                        <td className="font-mono">{fmtMoney(s.entryPrice)}</td>
                        <td className="font-mono" style={{ fontWeight: 700 }}>{fmtMoney(s.livePrice)}</td>
                        <td className="font-mono">{fmtMoney(s.collateralLocked)}</td>
                        <td className="font-mono" style={{ color: isLowMargin ? 'var(--bear-red)' : 'var(--text-secondary)', fontWeight: isLowMargin ? 800 : 600 }}>
                          {fmtMoney(s.liquidationPrice)}
                        </td>
                        <td>
                          <span className={`font-mono ${isBull ? 'text-bull' : 'text-bear'}`} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.2rem', fontWeight: 700 }}>
                            {isBull ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                            {fmtSignedMoney(s.pnl)} ({s.pnlPercent.toFixed(2)}%)
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ fontSize: '0.73rem', padding: '0.28rem 0.58rem' }}
                              onClick={() => onOpenTradeModal(s.symbol)}
                            >
                              Trade
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              disabled={coveringSymbol === s.symbol}
                              onClick={() => handleCoverShortPosition(s)}
                              style={{
                                fontSize: '0.73rem',
                                padding: '0.28rem 0.58rem',
                                color: 'var(--accent-cyan)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem'
                              }}
                              title={`Buy to cover 100% of ${s.symbol} short at market price`}
                            >
                              <LogOut size={12} />
                              <span>{coveringSymbol === s.symbol ? 'Covering...' : 'Cover 100%'}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Transaction History Ledger */}
      {allTransactions.length > 0 && (
        <div className="glass-card">
          <div className="glass-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem' }}>
            <span className="glass-card-title">Order Execution &amp; Funding Ledger</span>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'inline-flex', gap: '0.25rem', flexWrap: 'wrap' }}>
                {['ALL', 'BUY', 'SELL', 'SHORT', 'COVER', 'DIVIDEND', 'DRIP', 'DEPOSIT', 'WITHDRAW'].map((f) => (
                  <button
                    key={f}
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setTxFilter(f)}
                    style={{
                      fontSize: '0.7rem',
                      padding: '0.24rem 0.52rem',
                      borderColor: txFilter === f ? 'var(--accent-cyan)' : undefined,
                      color: txFilter === f ? 'var(--accent-cyan)' : 'var(--text-secondary)'
                    }}
                  >
                    {f === 'ALL' ? 'All' : f}
                  </button>
                ))}
              </div>

              {filteredTransactions.length > 10 && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowAllTx((prev) => !prev)}
                  style={{ fontSize: '0.72rem', padding: '0.26rem 0.58rem' }}
                >
                  {showAllTx ? 'Show Recent 10' : `Show All (${filteredTransactions.length})`}
                </button>
              )}

              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleExportCsv}
                style={{
                  fontSize: '0.75rem',
                  padding: '0.32rem 0.7rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: preferredExportFmt === 'csv' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(6, 182, 212, 0.12)',
                  border: preferredExportFmt === 'csv' ? '1px solid rgba(16, 185, 129, 0.4)' : '1px solid rgba(6, 182, 212, 0.35)',
                  color: preferredExportFmt === 'csv' ? 'var(--bull-green)' : 'var(--accent-cyan)'
                }}
                title="Download Account Ledger as CSV spreadsheet"
              >
                <FileSpreadsheet size={13} /> Export CSV{preferredExportFmt === 'csv' ? ' (Default)' : ''}
              </button>

              {preferredExportFmt === 'doc' && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleExportDoc}
                  style={{
                    fontSize: '0.75rem',
                    padding: '0.32rem 0.7rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    background: 'rgba(16, 185, 129, 0.14)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    color: 'var(--bull-green)'
                  }}
                  title="Download Account Statement as Word (.doc) document"
                >
                  <FileDown size={13} /> Export DOC (Default)
                </button>
              )}

              <button
                className="btn btn-secondary"
                onClick={handlePreferredExport}
                style={{
                  fontSize: '0.75rem',
                  padding: '0.32rem 0.7rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  background: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  color: 'var(--bull-green)'
                }}
                title={`Download Institutional Account Statement (Preferred: ${preferredExportFmt.toUpperCase()})`}
              >
                <FileDown size={13} /> Export Statement ({preferredExportFmt.toUpperCase()})
              </button>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Type</th>
                  <th>Symbol</th>
                  <th>Shares</th>
                  <th>Price</th>
                  <th>Total Value</th>
                  <th>Realized P&amp;L</th>
                  <th style={{ textAlign: 'center', width: '80px' }}>Soft Copy</th>
                </tr>
              </thead>
              <tbody>
                {displayedTransactions.map((tx) => {
                  const isBuy = tx.type === 'BUY' || tx.type === 'DRIP';
                  const isDeposit = tx.type === 'DEPOSIT' || tx.type === 'DIVIDEND';
                  const isShort = tx.type === 'SHORT';
                  const isCover = tx.type === 'COVER';
                  const badgeBg = isBuy
                    ? 'var(--bull-green-bg)'
                    : isDeposit
                      ? 'rgba(6, 182, 212, 0.14)'
                      : isShort
                        ? 'rgba(245, 158, 11, 0.16)'
                        : isCover
                          ? 'rgba(99, 102, 241, 0.16)'
                          : 'var(--bear-red-bg)';
                  const badgeColor = isBuy
                    ? 'var(--bull-green)'
                    : isDeposit
                      ? 'var(--accent-cyan)'
                      : isShort
                        ? 'var(--warning-amber)'
                        : isCover
                          ? '#818cf8'
                          : 'var(--bear-red)';
                  const hasRealized = (tx.type === 'SELL' || tx.type === 'COVER' || tx.type === 'DIVIDEND' || tx.type === 'DRIP') && tx.realizedPnL !== null && tx.realizedPnL !== undefined;

                  return (
                    <tr key={tx.id}>
                      <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {new Date(tx.timestamp).toLocaleString()}
                      </td>
                      <td>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexWrap: 'wrap' }}>
                          <span
                            style={{
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              padding: '0.18rem 0.48rem',
                              borderRadius: 'var(--radius-sm)',
                              background: badgeBg,
                              color: badgeColor
                            }}
                          >
                            {tx.type}
                          </span>
                          {tx.executionMode && tx.executionMode !== 'MARKET' && (
                            <span style={{ fontSize: '0.66rem', fontWeight: 700, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                              {tx.executionMode}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                          <span className="font-mono" style={{ fontWeight: 700 }}>
                            {tx.symbol}
                          </span>
                          {(tx.strategyTag || tx.note) && (
                            <span style={{ fontSize: '0.67rem', color: 'var(--text-muted)', lineHeight: 1.3 }}>
                              {tx.strategyTag ? `[${tx.strategyTag}] ` : ''}{tx.note || ''}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <span className="font-mono">{(isDeposit || tx.type === 'WITHDRAW') ? '—' : formatSharesQty(tx.shares)}</span>
                      </td>
                      <td>
                        <span className="font-mono">{fmtMoney(tx.price)}</span>
                      </td>
                      <td>
                        <span className="font-mono" style={{ fontWeight: 600 }}>
                          {fmtMoney((Number(tx.shares) || 1) * Number(tx.price))}
                        </span>
                      </td>
                      <td>
                        {hasRealized ? (
                          <span className={`font-mono ${Number(tx.realizedPnL) >= 0 ? 'text-bull' : 'text-bear'}`} style={{ fontWeight: 700, fontSize: '0.8rem' }}>
                            {fmtSignedMoney(tx.realizedPnL)}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>—</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <button
                          className="btn btn-secondary"
                          onClick={() => {
                            downloadOrderPdf(tx, {
                              user,
                              traderProfile,
                              cashBalance: safePortfolio.cashBalance,
                              currency: activeCurrency,
                              fxRate: activeFxRate
                            });
                          }}
                          style={{
                            padding: '0.18rem 0.5rem',
                            fontSize: '0.7rem',
                            gap: '0.2rem',
                            display: 'inline-flex',
                            alignItems: 'center',
                            border: '1px solid rgba(6, 182, 212, 0.3)',
                            color: 'var(--accent-cyan)',
                            background: 'rgba(6, 182, 212, 0.08)'
                          }}
                          title="Download Order Contract Note (PDF)"
                        >
                          <FileDown size={11} /> PDF
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pro Analytics Grid: Daily P&L Calendar Heatmap & Strategy Journal Performance */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
        {/* Daily Realized P&L Calendar Heatmap (Last 42 Days) */}
        <div className="glass-card" style={{ padding: '1.15rem 1.3rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              <Calendar size={16} style={{ color: 'var(--accent-cyan)' }} />
              <span>Daily P&amp;L Calendar Heatmap (6 Weeks)</span>
            </div>
            <span className="font-mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Realized P&amp;L</span>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.32rem' }}>
            {pnlHeatmapDays.map((day) => {
              const hasTrades = day.trades > 0;
              const isPos = day.pnl > 0;
              const isNeg = day.pnl < 0;
              const intensity = Math.min(1, Math.abs(day.pnl) / 120);
              const bg = !hasTrades
                ? 'var(--bg-subtle)'
                : isPos
                  ? `rgba(16, 185, 129, ${(0.18 + intensity * 0.62).toFixed(2)})`
                  : isNeg
                    ? `rgba(244, 63, 94, ${(0.18 + intensity * 0.62).toFixed(2)})`
                    : 'rgba(148, 163, 184, 0.22)';
              return (
                <div
                  key={day.key}
                  title={`${day.label} (${day.key}): ${hasTrades ? `${fmtSignedMoney(day.pnl)} across ${day.trades} exit${day.trades === 1 ? '' : 's'}` : 'No closed trades'}`}
                  style={{
                    height: '28px',
                    borderRadius: '5px',
                    background: bg,
                    border: `1px solid ${hasTrades ? (isPos ? 'rgba(16, 185, 129, 0.45)' : isNeg ? 'rgba(244, 63, 94, 0.45)' : 'var(--border-subtle)') : 'var(--border-subtle)'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.62rem',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: hasTrades ? 800 : 500,
                    color: hasTrades ? '#ffffff' : 'var(--text-muted)'
                  }}
                >
                  {day.key.slice(-2)}
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
            <span>Hover any day for realized P&amp;L &amp; trade count</span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <span style={{ width: '9px', height: '9px', borderRadius: '2px', background: 'rgba(244, 63, 94, 0.65)', display: 'inline-block' }} /> Loss
              <span style={{ width: '9px', height: '9px', borderRadius: '2px', background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', display: 'inline-block' }} /> Flat
              <span style={{ width: '9px', height: '9px', borderRadius: '2px', background: 'rgba(16, 185, 129, 0.7)', display: 'inline-block' }} /> Gain
            </div>
          </div>
        </div>

        {/* Strategy Journal Analytics Breakdown */}
        <div className="glass-card" style={{ padding: '1.15rem 1.3rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.9rem', fontWeight: 800, color: 'var(--text-primary)' }}>
              <BarChart3 size={16} style={{ color: 'var(--accent-indigo)' }} />
              <span>Strategy Journal Analytics</span>
            </div>
            <span className="font-mono" style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              {effectiveJournalBreakdown.length} {effectiveJournalBreakdown.length === 1 ? 'Tag' : 'Tags'}
            </span>
          </div>
          {effectiveJournalBreakdown.length === 0 ? (
            <div style={{ padding: '1.35rem 0.75rem', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)', background: 'var(--bg-subtle)', borderRadius: '8px', border: '1px dashed var(--border-subtle)' }}>
              Tag trades with a strategy (<strong>Breakout</strong>, <strong>Swing</strong>, <strong>Value</strong>, <strong>Earnings</strong>) in the Trade ticket to track Win Rate &amp; Realized P&amp;L by setup.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="custom-table" style={{ width: '100%', fontSize: '0.76rem' }}>
                <thead>
                  <tr>
                    <th>Strategy</th>
                    <th style={{ textAlign: 'right' }}>Trades</th>
                    <th style={{ textAlign: 'right' }}>Win Rate</th>
                    <th style={{ textAlign: 'right' }}>Realized P&amp;L</th>
                  </tr>
                </thead>
                <tbody>
                  {effectiveJournalBreakdown.map((row) => (
                    <tr key={row.strategy}>
                      <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{row.strategy}</td>
                      <td className="font-mono" style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
                        {row.trades} {row.closedTrades > 0 ? `(${row.closedTrades} cl.)` : ''}
                      </td>
                      <td className="font-mono" style={{ textAlign: 'right', fontWeight: 700, color: row.winRate !== null && row.winRate >= 50 ? 'var(--bull-green)' : 'var(--text-secondary)' }}>
                        {row.winRate !== null ? `${row.winRate.toFixed(1)}%` : '—'}
                      </td>
                      <td className={`font-mono ${Number(row.realizedPnL) >= 0 ? 'text-bull' : 'text-bear'}`} style={{ textAlign: 'right', fontWeight: 700 }}>
                        {fmtSignedMoney(row.realizedPnL)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* CSV Holdings Import Modal */}
      {showImportModal && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => setShowImportModal(false)}>
          <div className="modal-card" style={{ maxWidth: '540px', width: '100%' }} onClick={(e) => e.stopPropagation()}>
            <div className="glass-card-header">
              <div className="glass-card-title">
                <Upload size={17} style={{ color: 'var(--accent-cyan)' }} />
                <span>Import Broker Holdings (CSV)</span>
              </div>
              <button type="button" className="btn-icon" onClick={() => setShowImportModal(false)} aria-label="Close import dialog">
                <XCircle size={16} />
              </button>
            </div>
            <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                Upload a CSV file or paste rows as <code className="font-mono">Symbol, Shares, AvgPrice, Currency</code> (Currency optional — auto-detected for NSE/US/EU tickers and FX-converted to USD).
              </div>
              <input
                type="file"
                accept=".csv,.txt"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => setCsvImportText(String(reader.result || ''));
                  reader.readAsText(file);
                }}
                style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}
              />
              <textarea
                rows={5}
                className="input-field font-mono"
                value={csvImportText}
                onChange={(e) => setCsvImportText(e.target.value)}
                placeholder={'AAPL, 5, 192.50, USD\nRELIANCE, 10, 1285.00, INR'}
                style={{ width: '100%', padding: '0.6rem', fontSize: '0.76rem', resize: 'vertical' }}
              />
              <div style={{ fontSize: '0.72rem', color: parsedCsvPreview.length > 0 ? 'var(--bull-green)' : 'var(--warning-amber)', fontWeight: 700 }}>
                {parsedCsvPreview.length > 0
                  ? `Ready to import ${parsedCsvPreview.length} valid position${parsedCsvPreview.length === 1 ? '' : 's'}: ${parsedCsvPreview.slice(0, 4).map((p) => `${p.symbol} (${p.shares})`).join(', ')}${parsedCsvPreview.length > 4 ? '…' : ''}`
                  : 'Enter at least one valid row (Symbol, Shares, AvgPrice).'}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowImportModal(false)}>Cancel</button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={importLoading || parsedCsvPreview.length === 0}
                  onClick={handleImportCsvHoldings}
                >
                  {importLoading ? 'Importing...' : `Import ${parsedCsvPreview.length} Holding${parsedCsvPreview.length === 1 ? '' : 's'}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Purchase Cash & Deposit Modal */}
      <DepositCashModal
        isOpen={showDepositModal}
        onClose={() => setShowDepositModal(false)}
        currentCashBalance={safePortfolio.cashBalance}
        onDepositSuccess={() => {
          if (onTradeComplete) onTradeComplete();
        }}
      />
    </div>
  );
});

export default PortfolioView;
