import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  ShoppingCart,
  DollarSign,
  CheckCircle2,
  BookmarkCheck,
  ShieldCheck,
  Target,
  Search,
  Sparkles,
  TrendingUp,
  TrendingDown,
  FileDown,
  Printer,
  FileText,
  ArrowRight,
  Plus,
  Minus,
  Activity,
  Zap,
  Clock,
  Layers
} from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { PaperTradingRibbon } from './ComplianceNotice';
import { useAuth } from '../context/AuthContext';
import { downloadOrderPdf } from '../utils/statementPdfGenerator';
import { soundFx } from '../utils/audio';
import { BrandLogo } from './BrandLogo';
import { DepositCashModal } from './DepositCashModal';
import { CountryFlag } from './CountryFlag';
import { getCurrencyPrefix, getFxRate, inferCurrencyCode } from '../utils/currencyUtils';

// Institutional quick-select chips for market titans and commodities
const TOP_TECH_TITANS = [
  { symbol: 'GOLD', name: 'Gold Spot', tag: 'Bullion' },
  { symbol: 'SILVER', name: 'Silver Spot', tag: 'Bullion' },
  { symbol: 'GOLDBEES.NS', name: 'Gold ETF', tag: 'ETF' },
  { symbol: 'AAPL', name: 'Apple', tag: 'Tech' },
  { symbol: 'NVDA', name: 'NVIDIA', tag: 'AI/Semis' },
  { symbol: 'MSFT', name: 'Microsoft', tag: 'Cloud' },
  { symbol: 'GOOGL', name: 'Google', tag: 'Tech' },
  { symbol: 'META', name: 'Meta', tag: 'Social' },
  { symbol: 'AMZN', name: 'Amazon', tag: 'E-Comm' },
  { symbol: 'TSLA', name: 'Tesla', tag: 'EV' },
  { symbol: 'PLTR', name: 'Palantir', tag: 'Data' },
  { symbol: 'COIN', name: 'Coinbase', tag: 'Crypto' }
];

export function TradeModal({
  defaultSymbol = 'AAPL',
  portfolio,
  onClose,
  onTradeComplete,
  lockedAsset
}) {
  const { user } = useAuth();
  const { quotes, subscribe } = useSocket();
  const readPrefs = () => {
    try {
      const k = user?.id ? `trader_workstation_prefs_${user.id}` : 'trader_workstation_prefs_guest';
      const raw = localStorage.getItem(k);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  };
  const initPrefs = readPrefs();
  const mapOrderPref = (val) => {
    const up = String(val || 'MARKET').toUpperCase();
    return ['MARKET', 'LIMIT', 'STOP_LOSS', 'TAKE_PROFIT'].includes(up) ? up : 'MARKET';
  };

  const [symbol, setSymbol] = useState(defaultSymbol);
  const [orderType, setOrderType] = useState('BUY'); // 'BUY' | 'SELL' | 'SHORT' | 'COVER'
  const [orderKind, setOrderKind] = useState(() => mapOrderPref(initPrefs.defaultOrderType));
  const [limitPrice, setLimitPrice] = useState('');
  const [trailingPct, setTrailingPct] = useState('');
  const [sizeMode, setSizeMode] = useState('SHARES'); // 'SHARES' | 'USD'
  const [shares, setShares] = useState(() => String(initPrefs.defaultShares || 1));
  const [usdAmount, setUsdAmount] = useState('100');
  const [showRiskSizer, setShowRiskSizer] = useState(false);
  const [riskPct, setRiskPct] = useState('1.5');
  const [sizerStopPrice, setSizerStopPrice] = useState('');
  const [stopLossPrice, setStopLossPrice] = useState('');
  const [takeProfitPrice, setTakeProfitPrice] = useState('');
  const [strategyTag, setStrategyTag] = useState('');
  const [journalNote, setJournalNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [executedTrade, setExecutedTrade] = useState(null);
  const [queuedOrder, setQueuedOrder] = useState(null);
  const [latestCashBalance, setLatestCashBalance] = useState(null);

  // Read extended trader profile for PDF statement personalization (user-scoped)
  const traderProfile = (() => {
    try {
      const saved = user?.id
        ? (localStorage.getItem(`trader_extended_profile_${user.id}`) || localStorage.getItem(`trader_profile_${user.id}`))
        : (localStorage.getItem('trader_extended_profile_guest') || localStorage.getItem('trader_extended_profile'));
      if (saved) return JSON.parse(saved);
      if (user?.traderProfile) return user.traderProfile;
    } catch (e) {}
    return { name: user?.name || 'Institutional Trader', currency: user?.traderProfile?.currency || 'USD' };
  })();
  const activeCurrency = traderProfile.currency || 'USD';

  // Live searchable ticker input state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState(false);
  const searchDropdownRef = useRef(null);
  const autoCloseTimerRef = useRef(null);

  useEffect(() => () => {
    if (autoCloseTimerRef.current) clearTimeout(autoCloseTimerRef.current);
  }, []);

  // Sync internal symbol if defaultSymbol prop changes + close on Escape
  useEffect(() => {
    if (defaultSymbol) {
      setSymbol(defaultSymbol);
    }
  }, [defaultSymbol]);

  useEffect(() => {
    const onEsc = (e) => { if (e.key === 'Escape' && onClose) onClose(); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [onClose]);

  // Subscribe to live websocket updates for selected ticker
  useEffect(() => {
    if (symbol && subscribe) {
      subscribe(symbol);
    }
  }, [symbol, subscribe]);

  // Real-time debounced symbol search across entire market catalog
  useEffect(() => {
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setShowSearchDropdown(false);
      return;
    }
    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(`/api/stocks/search?q=${encodeURIComponent(searchQuery.trim())}`);
        const json = await res.json();
        if (json.success && json.data) {
          setSearchResults(json.data);
          setShowSearchDropdown(true);
        }
      } catch (e) {
      } finally {
        setIsSearching(false);
      }
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Dismiss dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (searchDropdownRef.current && !searchDropdownRef.current.contains(e.target)) {
        setShowSearchDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectSymbol = (newSym) => {
    setSymbol(newSym);
    setSearchQuery('');
    setShowSearchDropdown(false);
    setLimitPrice('');
    setStopLossPrice('');
    setTakeProfitPrice('');
    setError('');
  };

  const floorShares = (val) => Math.max(0, Math.floor(Number(val || 0) * 10000) / 10000);
  const formatSharesQty = (val) => {
    const n = Number(val || 0);
    return Number.isInteger(n) ? String(n) : String(Math.round(n * 10000) / 10000);
  };

  const liveQuote = quotes[symbol];
  const price = liveQuote?.price || 150.00;
  const assetCurrency = String(liveQuote?.currency || inferCurrencyCode(symbol, 'USD')).toUpperCase();
  const unitsPerUsd = getFxRate(assetCurrency);
  const fxRateToUsd = unitsPerUsd > 0 ? (1 / unitsPerUsd) : 1;
  const isForeignCurrency = assetCurrency !== 'USD';
  const currSym = getCurrencyPrefix(assetCurrency, symbol);
  const parsedLimitPrice = parseFloat(limitPrice);
  const execPrice = orderKind !== 'MARKET' && Number.isFinite(parsedLimitPrice) && parsedLimitPrice > 0 ? parsedLimitPrice : price;
  const usdExecPrice = execPrice * fxRateToUsd;
  const rawShares = sizeMode === 'USD'
    ? floorShares((parseFloat(usdAmount) || 0) / (usdExecPrice || 1))
    : (parseFloat(shares) || 0);
  const numShares = Math.round(rawShares * 10000) / 10000;
  const execSettings = portfolio?.executionSettings || { preset: 'zero_fee', commissionFlatUsd: 0, commissionBps: 0, slippageBps: 0 };
  const marginEnabled = Boolean(portfolio?.marginEnabled);
  const marginLeverage = Math.min(4, Math.max(1, Number(portfolio?.marginLeverage || 2.0)));
  const isMarginSide = orderType === 'SHORT' || orderType === 'COVER';
  const appliedSlipBps = orderKind === 'MARKET' ? Math.max(0, Number(execSettings.slippageBps || 0)) : 0;
  const isBuySide = orderType === 'BUY' || orderType === 'COVER';
  const slipMult = appliedSlipBps > 0
    ? (isBuySide ? (1 + appliedSlipBps / 10000) : Math.max(0.01, 1 - appliedSlipBps / 10000))
    : 1;
  const estFillPriceNative = execPrice * slipMult;
  const estFillPriceUsd = usdExecPrice * slipMult;
  const totalCost = Math.round(numShares * estFillPriceNative * 100) / 100;
  const totalGrossUsd = Math.round(numShares * estFillPriceUsd * 100) / 100;
  const flatFeeUsd = Math.max(0, Number(execSettings.commissionFlatUsd || 0));
  const bpsFeeUsd = totalGrossUsd * (Math.max(0, Number(execSettings.commissionBps || 0)) / 10000);
  const estCommissionUsd = (flatFeeUsd > 0 || bpsFeeUsd > 0) ? Math.round((flatFeeUsd + bpsFeeUsd) * 100) / 100 : 0;
  const shortCollateralUsd = orderType === 'SHORT'
    ? Math.round((totalGrossUsd / marginLeverage) * 100) / 100
    : 0;
  const totalCostUsd = orderType === 'BUY'
    ? Math.round((totalGrossUsd + estCommissionUsd) * 100) / 100
    : orderType === 'SHORT'
      ? Math.round((shortCollateralUsd + estCommissionUsd) * 100) / 100
      : orderType === 'COVER'
        ? Math.round((totalGrossUsd + estCommissionUsd) * 100) / 100
        : Math.max(0, Math.round((totalGrossUsd - estCommissionUsd) * 100) / 100);

  const currentHolding = portfolio?.holdings?.find(h => h.symbol === symbol);
  const currentShort = portfolio?.shortPositions?.find(s => s.symbol === symbol);
  const showShortControls = marginEnabled || Boolean(currentShort);
  const userCash = portfolio?.cashBalance !== undefined ? Number(portfolio.cashBalance) : 0;
  const accountEquity = Math.max(100, Number(portfolio?.totalPortfolioValue ?? userCash ?? 1000));
  const reservedCash = Number(portfolio?.reservedCash || 0);
  const availableCash = portfolio?.availableCash !== undefined ? Number(portfolio.availableCash) : Math.max(0, userCash - reservedCash);
  const marginBuyingPower = marginEnabled ? Math.round(availableCash * marginLeverage * 100) / 100 : availableCash;
  const minBalance = Number(user?.minBalance ?? portfolio?.minBalance ?? 100);
  const safeTradingPower = Math.max(0, availableCash - minBalance);
  const isCashDebitingOrder = orderType === 'BUY' || orderType === 'SHORT';
  const isSafeZoneBreach = isCashDebitingOrder && totalCostUsd > safeTradingPower && totalCostUsd <= availableCash;

  // Risk-Based Position Sizer math: floor((Account Equity * Risk%) / |Entry - Stop|)
  const parsedRiskPct = Math.min(25, Math.max(0.1, parseFloat(riskPct) || 0));
  const effectiveStopNative = parseFloat(sizerStopPrice) || (orderType === 'SHORT' ? price * 1.04 : price * 0.96);
  const riskPerShareNative = Math.abs(execPrice - effectiveStopNative);
  const riskPerShareUsd = riskPerShareNative * fxRateToUsd;
  const riskBudgetUsd = Math.round((accountEquity * (parsedRiskPct / 100)) * 100) / 100;
  const sizerCalculatedShares = riskPerShareUsd > 0.0001
    ? floorShares(riskBudgetUsd / riskPerShareUsd)
    : 0;
  const sizerNotionalUsd = Math.round(sizerCalculatedShares * usdExecPrice * 100) / 100;
  const sizerStopPct = execPrice > 0 ? (riskPerShareNative / execPrice) * 100 : 0;
  const [allowReserveBreach, setAllowReserveBreach] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState(false);
  const [confirmOrdersGuard, setConfirmOrdersGuard] = useState(() => initPrefs.confirmOrders !== false);
  useEffect(() => {
    const onPrefs = (e) => {
      if (e.detail?.confirmOrders !== undefined) {
        setConfirmOrdersGuard(e.detail.confirmOrders !== false);
      }
    };
    window.addEventListener('workstation_prefs_changed', onPrefs);
    return () => window.removeEventListener('workstation_prefs_changed', onPrefs);
  }, []);
  const isPos = liveQuote?.change !== undefined ? liveQuote.change >= 0 : true;

  const handleStepShares = (delta) => {
    if (sizeMode === 'USD') {
      const nextUsd = Math.max(10, (parseFloat(usdAmount) || 0) + (delta < 0 ? -25 : delta * 25));
      setUsdAmount(String(Math.round(nextUsd * 100) / 100));
    } else {
      const nextVal = Math.max(0.0001, (parseFloat(shares) || 0) + delta);
      setShares(formatSharesQty(nextVal));
    }
  };

  const handleQuickPercent = (pct) => {
    if (orderType === 'BUY' || orderType === 'SHORT') {
      const deployableCash = safeTradingPower > 0 && !allowReserveBreach ? safeTradingPower : availableCash;
      const effectiveBuyingPower = orderType === 'SHORT' ? deployableCash * marginLeverage : deployableCash;
      if (sizeMode === 'USD') {
        const targetUsd = Math.max(1, Math.round(effectiveBuyingPower * pct * 100) / 100);
        setUsdAmount(String(targetUsd));
      } else {
        const feeRate = (orderType === 'SHORT' ? (1 / marginLeverage) : 1) + (Math.max(0, Number(execSettings.commissionBps || 0)) / 10000);
        const spendableAfterFlat = Math.max(0, deployableCash - flatFeeUsd);
        const maxShares = floorShares(spendableAfterFlat / Math.max(0.0001, estFillPriceUsd * feeRate));
        const qty = floorShares(maxShares * pct);
        setShares(qty >= 0.0001 ? formatSharesQty(qty) : '0.0001');
      }
    } else if (orderType === 'COVER') {
      const shortShares = Number(currentShort?.shares || 0);
      const qty = pct === 1.0 ? shortShares : floorShares(shortShares * pct);
      if (sizeMode === 'USD') {
        setUsdAmount(String(Math.max(1, Math.round(qty * usdExecPrice * 100) / 100)));
      } else {
        setShares(qty > 0 ? formatSharesQty(qty) : '0');
      }
    } else {
      const holdingShares = Number(currentHolding?.shares || 0);
      const qty = pct === 1.0 ? holdingShares : floorShares(holdingShares * pct);
      if (sizeMode === 'USD') {
        setUsdAmount(String(Math.max(1, Math.round(qty * usdExecPrice * 100) / 100)));
      } else {
        setShares(qty > 0 ? formatSharesQty(qty) : '0');
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!Number.isFinite(numShares) || numShares < 0.0001) {
      setError('Please specify at least 0.0001 shares (or a larger dollar amount).');
      return;
    }

    const isPendingKind = !isMarginSide && orderKind !== 'MARKET';
    if (isPendingKind && (!Number.isFinite(parsedLimitPrice) || parsedLimitPrice <= 0)) {
      setError(`Please enter a valid positive ${orderKind.replace('_', ' ')} target price.`);
      return;
    }

    if ((orderType === 'BUY' || orderType === 'SHORT') && totalCostUsd > availableCash) {
      const reserveText = reservedCash > 0 ? ` ($${reservedCash.toFixed(2)} locked in open BUY orders)` : '';
      const reqLabel = orderType === 'SHORT' ? `Margin Collateral Required (${Math.round((1 / marginLeverage) * 100)}%)` : 'Required';
      setError(`Insufficient cash. ${reqLabel}: $${totalCostUsd.toFixed(2)} USD${isForeignCurrency && orderType === 'BUY' ? ` (${currSym}${totalCost.toFixed(2)} ${assetCurrency})` : ''}, Available: $${availableCash.toFixed(2)} USD${reserveText}`);
      return;
    }

    if ((orderType === 'BUY' || orderType === 'SHORT') && totalCostUsd > safeTradingPower && !allowReserveBreach) {
      setError(`Safe Zone Protection: This ${orderType} order ($${totalCostUsd.toFixed(2)} USD) leaves $${(availableCash - totalCostUsd).toFixed(2)} USD, which breaches your required safe reserve of $${minBalance.toFixed(2)} USD. Max safe allocation: $${safeTradingPower.toFixed(2)} USD. Check 'Authorize Safe Zone Breach' below to proceed.`);
      return;
    }

    if (orderType === 'SELL' && (!currentHolding || Number(currentHolding.shares) + 1e-6 < numShares)) {
      setError(`Insufficient shares. You own ${currentHolding ? currentHolding.shares : 0} shares of ${symbol}.`);
      return;
    }

    if (orderType === 'COVER' && (!currentShort || Number(currentShort.shares) + 1e-6 < numShares)) {
      setError(`Insufficient short position. You are short ${currentShort ? currentShort.shares : 0} shares of ${symbol}.`);
      return;
    }

    const parsedSL = stopLossPrice ? parseFloat(stopLossPrice) : undefined;
    const parsedTP = takeProfitPrice ? parseFloat(takeProfitPrice) : undefined;
    if (orderKind === 'MARKET' && orderType === 'BUY') {
      if (parsedSL !== undefined && (!Number.isFinite(parsedSL) || parsedSL <= 0 || parsedSL >= execPrice)) {
        setError(`Stop-Loss price must be greater than ${currSym}0 and below current entry (${currSym}${execPrice.toFixed(2)}).`);
        return;
      }
      if (parsedTP !== undefined && (!Number.isFinite(parsedTP) || parsedTP <= execPrice)) {
        setError(`Take-Profit price must be above current entry (${currSym}${execPrice.toFixed(2)}).`);
        return;
      }
    }

    setLoading(true);
    setError('');

    try {
      const token = localStorage.getItem('auratrade_token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const isStandingTriggerOrder = !isMarginSide && (orderKind === 'STOP_LOSS' || orderKind === 'TAKE_PROFIT');
      const endpoint = isStandingTriggerOrder ? '/api/portfolio/orders' : '/api/portfolio/trade';
      const payload = isStandingTriggerOrder
        ? {
            symbol,
            type: orderType,
            orderKind,
            shares: numShares,
            targetPrice: parsedLimitPrice,
            trailingPct: (orderKind === 'STOP_LOSS' && orderType === 'SELL' && trailingPct) ? parseFloat(trailingPct) : undefined,
            allowReserveBreach,
            strategyTag,
            note: journalNote
          }
        : {
            symbol,
            type: orderType,
            shares: numShares,
            allowReserveBreach,
            orderKind: isMarginSide ? 'MARKET' : orderKind,
            limitPrice: (!isMarginSide && orderKind === 'LIMIT') ? parsedLimitPrice : undefined,
            stopLossPrice: (orderKind === 'MARKET' && orderType === 'BUY' && parsedSL) ? parsedSL : undefined,
            takeProfitPrice: (orderKind === 'MARKET' && orderType === 'BUY' && parsedTP) ? parsedTP : undefined,
            strategyTag,
            note: journalNote
          };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload)
      });

      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Trade order failed');

      if ((json.pending || isStandingTriggerOrder) && json.order) {
        setQueuedOrder({
          ...json.order,
          name: liveQuote?.name || symbol
        });
        setExecutedTrade(null);
      } else {
        const tradeDetails = {
          id: json.trade?.id || `tx_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
          symbol: json.trade?.symbol || symbol,
          type: json.trade?.type || orderType,
          shares: json.trade?.shares || numShares,
          price: json.trade?.price || usdExecPrice,
          nativePrice: json.trade?.nativePrice ?? execPrice,
          nativeCurrency: json.trade?.nativeCurrency || assetCurrency,
          commissionUsd: json.trade?.commissionUsd || 0,
          netTotal: json.trade?.netTotal ?? totalCostUsd,
          realizedPnL: json.trade?.realizedPnL,
          bracketOrders: json.bracketOrders || [],
          timestamp: json.trade?.timestamp || new Date().toISOString(),
          name: liveQuote?.name || symbol
        };
        setExecutedTrade(tradeDetails);
        setQueuedOrder(null);
      }

      const updatedCash = json.cashBalance !== undefined
        ? json.cashBalance
        : (orderKind === 'MARKET'
            ? (orderType === 'BUY' ? userCash - totalCostUsd : userCash + totalCostUsd)
            : userCash);
      setLatestCashBalance(updatedCash);
      setSuccessMsg(json.message);

      // Play audio chime for verified execution / order queue
      soundFx.playAlertChime();

      if (onTradeComplete) onTradeComplete();

      if (readPrefs()?.autoCloseTradeModal) {
        if (autoCloseTimerRef.current) clearTimeout(autoCloseTimerRef.current);
        autoCloseTimerRef.current = setTimeout(() => {
          if (onClose) onClose();
        }, 1200);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div
        className="modal-card pro-trade-modal-card"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '560px',
          width: '100%',
          maxHeight: 'min(92vh, 790px)',
          borderRadius: '16px',
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
          boxShadow: '0 24px 64px -12px rgba(0, 0, 0, 0.5), 0 0 32px rgba(6, 182, 212, 0.12)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative'
        }}
      >
        {/* Top Dynamic Ambient Aura Bar */}
        <div
          style={{
            height: '3px',
            width: '100%',
            flexShrink: 0,
            background: orderType === 'BUY'
              ? '#10b981'
              : orderType === 'SHORT'
                ? '#d97706'
                : orderType === 'COVER'
                  ? '#6366f1'
                  : '#f43f5e',
            transition: 'background 0.3s ease'
          }}
        />

        {/* =================================================================
            PREMIUM HEADER WITH AURA TRADE BRAND LOGO & LIVE STATUS
            ================================================================= */}
        <div
          style={{
            padding: '0.9rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-input)',
            flexShrink: 0
          }}
        >
          {/* Official Brand Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <BrandLogo size="normal" layout="horizontal" subtitle="Order Execution Terminal" />
          </div>

          {/* Close Button */}
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            aria-label="Close Trade Portal"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <X size={16} />
            </button>
        </div>

        {/* =================================================================
            POST-TRADE CONFIRMATION SCREEN (QUEUED LIMIT OR EXECUTED MARKET)
            ================================================================= */}
        {queuedOrder ? (
          <div style={{ padding: '1.6rem', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem' }}>
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'rgba(6, 182, 212, 0.14)',
                  border: '1px solid rgba(6, 182, 212, 0.42)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--accent-cyan)',
                  boxShadow: '0 0 20px rgba(6, 182, 212, 0.22)'
                }}
              >
                <Clock size={30} />
              </div>
              <div style={{ fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.2rem', fontFamily: 'var(--font-brand)' }}>
                {queuedOrder.orderKind} Order Queued
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0, maxWidth: '420px' }}>
                {successMsg || `Working ${queuedOrder.type} ${queuedOrder.shares} ${queuedOrder.symbol} @ ${getCurrencyPrefix(undefined, queuedOrder.symbol)}${Number(queuedOrder.targetPrice).toFixed(2)}. Automatically fills when live market reaches your target.`}
              </p>
            </div>

            <div
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '1.05rem 1.2rem',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '0.8rem',
                fontSize: '0.84rem'
              }}
            >
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Order ID</div>
                <div className="font-mono" style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>{queuedOrder.id}</div>
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Security / Side</div>
                <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                  {queuedOrder.symbol} · <span style={{ color: queuedOrder.type === 'BUY' ? 'var(--bull-green)' : 'var(--bear-red)' }}>{queuedOrder.type}</span>
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Order Quantity</div>
                <div className="font-mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{formatSharesQty(queuedOrder.shares)} shares</div>
              </div>
              <div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Trigger Price</div>
                <div className="font-mono" style={{ fontWeight: 700, color: 'var(--warning-amber)' }}>{getCurrencyPrefix(undefined, queuedOrder.symbol)}{Number(queuedOrder.targetPrice).toFixed(2)}</div>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setQueuedOrder(null);
                  setShares('1');
                }}
                style={{ width: '100%', padding: '0.75rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.45rem' }}
              >
                <ShoppingCart size={16} /> Place Another Order
              </button>
              <button
                type="button"
                className="btn"
                onClick={onClose}
                style={{ fontSize: '0.8rem', padding: '0.45rem', background: 'transparent', color: 'var(--text-muted)', border: 'none', cursor: 'pointer' }}
              >
                Done & Return to Portfolio
              </button>
            </div>
          </div>
        ) : executedTrade ? (
          <div style={{ padding: '1.6rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.4rem' }}>
              <div
                style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  background: 'rgba(16, 185, 129, 0.15)',
                  border: '1px solid rgba(16, 185, 129, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--bull-green)',
                  boxShadow: '0 0 20px rgba(16, 185, 129, 0.25)'
                }}
              >
                <CheckCircle2 size={32} />
              </div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.2rem', fontFamily: 'var(--font-brand)' }}>
                Order Executed & Cleared
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: 0, maxWidth: '420px' }}>
                {successMsg || `Executed ${executedTrade.type} ${executedTrade.shares} shares of ${executedTrade.symbol} at ${getCurrencyPrefix(undefined, executedTrade.symbol)}${Number(executedTrade.price).toFixed(2)}`}
              </p>
            </div>

            {/* Official Soft Copy Particulars Card */}
            <div
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                padding: '1.1rem 1.25rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.75rem',
                fontSize: '0.84rem'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border-subtle)' }}>
                <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 }}>
                  Order Confirmation Ref:
                </span>
                <span className="font-mono" style={{ color: 'var(--accent-cyan)', fontWeight: 700, fontSize: '0.8rem' }}>
                  {executedTrade.id}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.85rem' }}>
                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Security Instrument</div>
                  <div style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <CountryFlag symbol={executedTrade.symbol} size="xs" />
                    <span>{executedTrade.symbol}</span> <span style={{ fontSize: '0.72rem', fontWeight: 500, color: 'var(--text-secondary)' }}>({executedTrade.name || 'Equity'})</span>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Order Type & Settlement</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '2px' }}>
                    <span
                      style={{
                        padding: '0.12rem 0.48rem',
                        borderRadius: '4px',
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        background: executedTrade.type === 'BUY' ? 'rgba(16, 185, 129, 0.2)' : 'rgba(244, 63, 94, 0.2)',
                        color: executedTrade.type === 'BUY' ? '#34d399' : '#f87171',
                        border: `1px solid ${executedTrade.type === 'BUY' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)'}`
                      }}
                    >
                      {executedTrade.type}
                    </span>
                    <span style={{ fontSize: '0.68rem', color: '#10b981', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>SETTLED (T+0)</span>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Executed Shares</div>
                  <div className="font-mono" style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                    {executedTrade.shares} shares
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Execution Price</div>
                  <div className="font-mono" style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.95rem' }}>
                    {getCurrencyPrefix(executedTrade.nativeCurrency, executedTrade.symbol)}{Number(executedTrade.nativePrice ?? executedTrade.price).toFixed(2)}
                  </div>
                </div>
              </div>

              <div
                style={{
                  paddingTop: '0.65rem',
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: '0.84rem' }}>
                  Total Settlement{executedTrade.commissionUsd > 0 ? ` (incl. $${Number(executedTrade.commissionUsd).toFixed(2)} fee)` : ''}:
                </span>
                <span className="font-mono" style={{ fontSize: '1.15rem', fontWeight: 800, color: executedTrade.type === 'BUY' ? 'var(--bull-green)' : 'var(--accent-cyan)' }}>
                  ${Number(executedTrade.netTotal ?? (Number(executedTrade.shares) * Number(executedTrade.price))).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                </span>
              </div>

              {executedTrade.bracketOrders?.length > 0 && (
                <div style={{ paddingTop: '0.55rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>OCO Protection Active:</span>
                  {executedTrade.bracketOrders.map((bo) => (
                    <span
                      key={bo.id}
                      className="font-mono"
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.15rem 0.5rem',
                        borderRadius: '4px',
                        background: bo.orderKind === 'TAKE_PROFIT' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(244, 63, 94, 0.14)',
                        color: bo.orderKind === 'TAKE_PROFIT' ? 'var(--bull-green)' : 'var(--bear-red)',
                        border: `1px solid ${bo.orderKind === 'TAKE_PROFIT' ? 'rgba(16, 185, 129, 0.35)' : 'rgba(244, 63, 94, 0.35)'}`
                      }}
                    >
                      {bo.orderKind === 'TAKE_PROFIT' ? 'TP' : 'SL'} @ {getCurrencyPrefix(undefined, executedTrade.symbol)}{Number(bo.targetPrice).toFixed(2)}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Action Bar with PDF Soft Copy Download */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  downloadOrderPdf(executedTrade, {
                    user,
                    traderProfile,
                    cashBalance: latestCashBalance ?? userCash,
                    currency: activeCurrency,
                    fxRate: traderProfile.fxRate || getFxRate(activeCurrency)
                  });
                }}
                style={{
                  width: '100%',
                  padding: '0.85rem 1rem',
                  fontSize: '0.88rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.55rem',
                  fontWeight: 700,
                  background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                  border: 'none',
                  borderRadius: 'var(--radius-md)',
                  boxShadow: '0 4px 16px rgba(16, 185, 129, 0.3)',
                  cursor: 'pointer'
                }}
              >
                <FileDown size={18} /> Download Paper Trade Summary (PDF)
              </button>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    downloadOrderPdf(executedTrade, {
                      user,
                      traderProfile,
                      cashBalance: latestCashBalance ?? userCash,
                      currency: activeCurrency,
                      fxRate: traderProfile.fxRate || getFxRate(activeCurrency),
                      isInvoice: true
                    });
                  }}
                  style={{
                    padding: '0.65rem',
                    fontSize: '0.78rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  <FileText size={15} /> Trade Invoice
                </button>

                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setExecutedTrade(null);
                    setQueuedOrder(null);
                    setShares('1');
                  }}
                  style={{
                    padding: '0.65rem',
                    fontSize: '0.78rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.4rem',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-secondary)',
                    cursor: 'pointer'
                  }}
                >
                  <ShoppingCart size={15} /> Place Another Order
                </button>
              </div>

              <button
                type="button"
                className="btn"
                onClick={onClose}
                style={{
                  fontSize: '0.8rem',
                  padding: '0.45rem',
                  background: 'transparent',
                  color: 'var(--text-muted)',
                  border: 'none',
                  cursor: 'pointer',
                  textAlign: 'center',
                  marginTop: '0.25rem'
                }}
              >
                Done & Return to Terminal
              </button>
            </div>
          </div>
        ) : (
          /* =================================================================
             ORDER PLACEMENT FORM
             ================================================================= */
          <form
            onSubmit={handleSubmit}
            style={{
              padding: '0.9rem clamp(0.9rem, 2.5vw, 1.35rem) 1.2rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              boxSizing: 'border-box',
              overflowY: 'auto',
              flex: 1,
              WebkitOverflowScrolling: 'touch'
            }}
          >
            {error && (
              <div
                style={{
                  padding: '0.75rem 1rem',
                  background: 'var(--bear-red-bg)',
                  color: 'var(--bear-red)',
                  border: '1px solid rgba(244, 63, 94, 0.3)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem'
                }}
              >
                <span>{error}</span>
              </div>
            )}

            {/* ASSET SELECTOR & LIVE SEARCH HEADER */}
            <div ref={searchDropdownRef} style={{ position: 'relative' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem', flexWrap: 'wrap', gap: '0.35rem' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', fontFamily: 'var(--font-brand)' }}>
                  SELECT COMPANY / ASSET TO TRADE:
                </span>
                <span style={{ fontSize: '0.74rem', color: 'var(--accent-cyan)', fontFamily: 'var(--font-mono)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  Active: <CountryFlag symbol={symbol} size="xs" /><strong style={{ color: 'var(--text-primary)', fontWeight: 800 }}>{symbol}</strong>
                </span>
              </div>

              {/* Real-time search bar */}
              <div style={{ position: 'relative' }}>
                <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  className="custom-input"
                  style={{
                    width: '100%',
                    paddingLeft: '2.3rem',
                    paddingRight: '2rem',
                    fontSize: '0.85rem',
                    height: '38px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-medium)',
                    borderRadius: 'var(--radius-md)',
                    color: 'var(--text-primary)'
                  }}
                  placeholder="Search any ticker (Apple, NVIDIA, Google, Gold, Silver...)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onFocus={() => { if (searchResults.length > 0) setShowSearchDropdown(true); }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(''); setShowSearchDropdown(false); }}
                    style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Search dropdown results */}
              {showSearchDropdown && searchResults.length > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    top: '100%',
                    marginTop: '6px',
                    background: 'var(--bg-card)',
                    border: '1px solid var(--border-medium)',
                    borderRadius: 'var(--radius-md)',
                    boxShadow: 'var(--shadow-elevated)',
                    zIndex: 100,
                    maxHeight: '230px',
                    overflowY: 'auto'
                  }}
                >
                  {searchResults.map((item) => (
                    <div
                      key={item.symbol}
                      onClick={() => handleSelectSymbol(item.symbol)}
                      style={{
                        padding: '0.65rem 0.95rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        borderBottom: '1px solid var(--border-subtle)',
                        background: item.symbol === symbol ? 'var(--accent-primary-bg)' : 'transparent',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-subtle-hover)'}
                      onMouseLeave={(e) => e.currentTarget.style.background = item.symbol === symbol ? 'var(--accent-primary-bg)' : 'transparent'}
                    >
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <CountryFlag country={item.country} symbol={item.symbol} size="xs" />
                          <strong style={{ color: 'var(--text-primary)', fontSize: '0.88rem' }}>{item.symbol}</strong>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>({item.sector || 'Market'})</span>
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '280px' }}>
                          {item.name}
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.88rem', fontWeight: 700, color: 'var(--accent-cyan)' }}>
                        {getCurrencyPrefix(item.currency, item.symbol)}{item.price?.toFixed(2) || '--'}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Quick Tech Titans & Commodities Select Chips */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  overflowX: 'auto',
                  marginTop: '0.55rem',
                  paddingBottom: '0.25rem',
                  WebkitOverflowScrolling: 'touch'
                }}
              >
                {TOP_TECH_TITANS.map((t) => {
                  const isSelected = t.symbol === symbol;
                  const isBullion = t.tag === 'Bullion';
                  return (
                    <button
                      key={t.symbol}
                      type="button"
                      onClick={() => handleSelectSymbol(t.symbol)}
                      style={{
                        flexShrink: 0,
                        padding: '0.3rem 0.65rem',
                        borderRadius: '6px',
                        fontSize: '0.72rem',
                        fontWeight: isSelected ? 800 : 600,
                        cursor: 'pointer',
                        border: isSelected
                          ? (isBullion ? '1px solid #f59e0b' : '1px solid var(--accent-cyan)')
                          : '1px solid var(--border-subtle)',
                        background: isSelected
                          ? (isBullion ? 'var(--warning-amber-bg)' : 'var(--accent-primary-bg)')
                          : 'var(--bg-subtle)',
                        color: isSelected
                          ? (isBullion ? 'var(--text-amber)' : 'var(--text-cyan)')
                          : 'var(--text-secondary)',
                        boxShadow: isSelected
                          ? (isBullion ? '0 0 12px rgba(245, 158, 11, 0.2)' : '0 0 12px rgba(6, 182, 212, 0.2)')
                          : 'none',
                        transition: 'all 0.15s ease',
                        fontFamily: 'var(--font-sans)'
                      }}
                    >
                      {t.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* PAPER TRADING DISCLOSURE */}
            <PaperTradingRibbon compact />

            {/* LOCKED PROFIT PROTOCOL ACTIVE BANNER (IF APPLICABLE) */}
            {lockedAsset && lockedAsset.symbol === symbol && (() => {
              const planCurr = lockedAsset.currencySymbol || '$';
              return (
                <div
                  style={{
                    background: 'linear-gradient(90deg, rgba(6, 182, 212, 0.12) 0%, rgba(16, 185, 129, 0.15) 100%)',
                    border: '1px solid rgba(16, 185, 129, 0.4)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.75rem 0.95rem',
                    fontSize: '0.8rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.25rem', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 800, color: 'var(--bull-green)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <BookmarkCheck size={14} /> AI STRATEGY PLAN GUARD ACTIVE {lockedAsset.timeHorizon ? `(${lockedAsset.timeHorizon})` : ''}
                    </span>
                    <span style={{ color: 'var(--accent-cyan)', fontWeight: 700, fontFamily: 'var(--font-mono)' }}>
                      R:R {lockedAsset.rewardRiskRatio} : 1 {lockedAsset.expectationMatchScore ? `• ${lockedAsset.expectationMatchScore}% Fit` : ''}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem', color: 'var(--text-secondary)' }}>
                    <span>Goal Target: <strong style={{ color: 'var(--bull-green)' }}>{planCurr}{lockedAsset.targetPrice?.toFixed(2)} (+{lockedAsset.profitGainPercent}%)</strong></span>
                    <span>Risk Floor: <strong style={{ color: '#f43f5e' }}>{planCurr}{lockedAsset.stopLossPrice?.toFixed(2)} (-{lockedAsset.maxLossPercent}%)</strong></span>
                    {lockedAsset.suggestedShares && (
                      <button
                        type="button"
                        onClick={() => {
                          setSizeMode('SHARES');
                          setShares(String(lockedAsset.suggestedShares));
                        }}
                        style={{
                          padding: '2px 8px',
                          borderRadius: '5px',
                          background: 'rgba(16, 185, 129, 0.18)',
                          border: '1px solid rgba(16, 185, 129, 0.45)',
                          color: 'var(--bull-green)',
                          fontSize: '0.72rem',
                          fontWeight: 800,
                          cursor: 'pointer'
                        }}
                      >
                        Use {lockedAsset.suggestedShares} Plan Units
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* BUY / SELL / SHORT / COVER ORDER TOGGLE */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: showShortControls ? 'repeat(4, 1fr)' : '1fr 1fr',
                gap: '0.4rem',
                background: 'var(--bg-input)',
                padding: '5px',
                borderRadius: '10px',
                border: '1px solid var(--border-subtle)'
              }}
            >
              <button
                type="button"
                onClick={() => setOrderType('BUY')}
                style={{
                  padding: showShortControls ? '0.58rem 0.5rem' : '0.65rem 1rem',
                  borderRadius: '8px',
                  fontWeight: 800,
                  fontSize: showShortControls ? '0.78rem' : '0.88rem',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem',
                  transition: 'all 0.2s ease',
                  background: orderType === 'BUY'
                    ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                    : 'transparent',
                  color: orderType === 'BUY' ? '#ffffff' : 'var(--text-secondary)',
                  boxShadow: orderType === 'BUY' ? '0 4px 14px rgba(16, 185, 129, 0.4)' : 'none',
                  fontFamily: 'var(--font-brand)'
                }}
              >
                <TrendingUp size={15} /> {showShortControls ? 'BUY' : 'BUY Order'}
              </button>

              <button
                type="button"
                onClick={() => setOrderType('SELL')}
                style={{
                  padding: showShortControls ? '0.58rem 0.5rem' : '0.65rem 1rem',
                  borderRadius: '8px',
                  fontWeight: 800,
                  fontSize: showShortControls ? '0.78rem' : '0.88rem',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem',
                  transition: 'all 0.2s ease',
                  background: orderType === 'SELL'
                    ? 'linear-gradient(135deg, #f43f5e 0%, #be123c 100%)'
                    : 'transparent',
                  color: orderType === 'SELL' ? '#ffffff' : 'var(--text-secondary)',
                  boxShadow: orderType === 'SELL' ? '0 4px 14px rgba(244, 63, 94, 0.4)' : 'none',
                  fontFamily: 'var(--font-brand)'
                }}
              >
                <TrendingDown size={15} /> {showShortControls ? 'SELL' : 'SELL Order'}
              </button>

              {showShortControls && (
                <>
                  <button
                    type="button"
                    onClick={() => { setOrderType('SHORT'); setOrderKind('MARKET'); }}
                    style={{
                      padding: '0.58rem 0.5rem',
                      borderRadius: '8px',
                      fontWeight: 800,
                      fontSize: '0.78rem',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.3rem',
                      transition: 'all 0.2s ease',
                      background: orderType === 'SHORT'
                        ? 'linear-gradient(135deg, #d97706 0%, #b45309 100%)'
                        : 'transparent',
                      color: orderType === 'SHORT' ? '#ffffff' : 'var(--text-secondary)',
                      boxShadow: orderType === 'SHORT' ? '0 4px 14px rgba(217, 119, 6, 0.35)' : 'none',
                      fontFamily: 'var(--font-brand)'
                    }}
                  >
                    <TrendingDown size={14} /> SHORT
                  </button>
                  <button
                    type="button"
                    onClick={() => { setOrderType('COVER'); setOrderKind('MARKET'); }}
                    style={{
                      padding: '0.58rem 0.5rem',
                      borderRadius: '8px',
                      fontWeight: 800,
                      fontSize: '0.78rem',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.3rem',
                      transition: 'all 0.2s ease',
                      background: orderType === 'COVER'
                        ? 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)'
                        : 'transparent',
                      color: orderType === 'COVER' ? '#ffffff' : 'var(--text-secondary)',
                      boxShadow: orderType === 'COVER' ? '0 4px 14px rgba(99, 102, 241, 0.35)' : 'none',
                      fontFamily: 'var(--font-brand)'
                    }}
                  >
                    <TrendingUp size={14} /> COVER
                  </button>
                </>
              )}
            </div>

            {/* LIVE ASSET SPOTLIGHT HUD CARD */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
                padding: '0.9rem 1.15rem',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)'
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <span
                    style={{
                      fontFamily: 'var(--font-brand)',
                      fontSize: '1.35rem',
                      fontWeight: 800,
                      color: 'var(--text-primary)',
                      letterSpacing: '-0.01em'
                    }}
                  >
                    {symbol}
                  </span>
                  {liveQuote?.name && (
                    <span
                      style={{
                        fontSize: '0.78rem',
                        color: 'var(--text-secondary)',
                        fontWeight: 600,
                        maxWidth: '220px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {liveQuote.name}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: '0.2rem' }}>
                  <span
                    style={{
                      width: '6px',
                      height: '6px',
                      borderRadius: '50%',
                      background: isPos ? 'var(--bull-green)' : 'var(--bear-red)'
                    }}
                  />
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    Institutional Real-Time Execution (T+0)
                  </span>
                </div>
              </div>

              <div style={{ textAlign: 'right' }}>
                <div
                  className="font-mono"
                  style={{
                    fontSize: '1.35rem',
                    fontWeight: 800,
                    color: isPos ? 'var(--bull-green)' : 'var(--text-primary)',
                    letterSpacing: '-0.02em'
                  }}
                >
                  {currSym}{price.toFixed(2)}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                  Long: <strong style={{ color: 'var(--text-primary)' }}>{currentHolding ? formatSharesQty(currentHolding.shares) : 0}</strong>
                  {showShortControls && (
                    <> · Short: <strong style={{ color: currentShort ? 'var(--warning-amber)' : 'var(--text-primary)' }}>{currentShort ? formatSharesQty(currentShort.shares) : 0}</strong></>
                  )}
                </div>
              </div>
            </div>

            {/* ORDER EXECUTION MODE: MARKET vs LIMIT */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
                padding: '0.6rem 0.75rem',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Zap size={13} style={{ color: 'var(--accent-cyan)' }} /> Execution Type
                </span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', background: 'var(--bg-segment)', padding: '3px', borderRadius: '7px', border: '1px solid var(--border-subtle)' }}>
                  {[
                    { id: 'MARKET', label: 'Market (Instant)' },
                    { id: 'LIMIT', label: 'Limit (Target Price)' },
                    { id: 'STOP_LOSS', label: 'Stop-Loss' },
                    { id: 'TAKE_PROFIT', label: 'Take-Profit' }
                  ].map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setOrderKind(mode.id);
                        if (mode.id === 'LIMIT') {
                          const defaultLimit = orderType === 'BUY' ? price * 0.985 : price * 1.02;
                          setLimitPrice(defaultLimit.toFixed(2));
                        } else if (mode.id === 'STOP_LOSS') {
                          const defaultStop = orderType === 'SELL' ? price * 0.95 : price * 1.03;
                          setLimitPrice(defaultStop.toFixed(2));
                        } else if (mode.id === 'TAKE_PROFIT') {
                          const defaultTp = orderType === 'SELL' ? price * 1.08 : price * 0.94;
                          setLimitPrice(defaultTp.toFixed(2));
                        }
                      }}
                      style={{
                        padding: '0.24rem 0.52rem',
                        borderRadius: '5px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        border: 'none',
                        cursor: 'pointer',
                        background: orderKind === mode.id ? 'var(--bg-card)' : 'transparent',
                        color: orderKind === mode.id ? 'var(--text-cyan)' : 'var(--text-secondary)',
                        boxShadow: orderKind === mode.id ? 'var(--shadow-sm)' : 'none'
                      }}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {orderKind !== 'MARKET' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.15rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                    <div style={{ flex: 1, minWidth: '140px' }}>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: '0.2rem' }}>
                        {orderKind === 'STOP_LOSS'
                          ? `Stop-Loss Trigger (${currSym}) • ${orderType === 'SELL' ? 'triggers if price drops ≤ trigger' : 'triggers if price rises ≥ trigger'}`
                          : orderKind === 'TAKE_PROFIT'
                            ? `Take-Profit Trigger (${currSym}) • ${orderType === 'SELL' ? 'triggers if price rises ≥ target' : 'triggers if price drops ≤ target'}`
                            : (orderType === 'BUY' ? `Fill at or below Limit Price (${currSym})` : `Fill at or above Limit Price (${currSym})`)}
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        className="input-field font-mono"
                        style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.9rem', fontWeight: 700 }}
                        value={limitPrice}
                        onChange={(e) => setLimitPrice(e.target.value)}
                        placeholder={price.toFixed(2)}
                      />
                    </div>
                    <div style={{ display: 'flex', gap: '0.25rem', alignSelf: 'flex-end', paddingBottom: '2px' }}>
                      {(orderKind === 'STOP_LOSS'
                        ? (orderType === 'SELL' ? [-0.03, -0.05] : [0.03, 0.05])
                        : orderKind === 'TAKE_PROFIT'
                          ? (orderType === 'SELL' ? [0.05, 0.1] : [-0.05, -0.1])
                          : (orderType === 'BUY' ? [-0.02, -0.05] : [0.02, 0.05])
                      ).map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setLimitPrice((price * (1 + pct)).toFixed(2))}
                          style={{
                            padding: '0.42rem 0.5rem',
                            borderRadius: '6px',
                            background: 'var(--bg-subtle)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        {pct > 0 ? `+${pct * 100}%` : `${pct * 100}%`}
                      </button>
                    ))}
                    </div>
                  </div>
                  {orderKind === 'STOP_LOSS' && orderType === 'SELL' && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap', paddingTop: '0.2rem' }}>
                      <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        Trailing Stop Offset (auto-ratchets up with highs)
                      </span>
                      <div style={{ display: 'flex', gap: '0.25rem' }}>
                        {[
                          { val: '', label: 'Fixed' },
                          { val: '2', label: '2% Trail' },
                          { val: '5', label: '5% Trail' },
                          { val: '10', label: '10% Trail' }
                        ].map((opt) => (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => {
                              setTrailingPct(opt.val);
                              if (opt.val) setLimitPrice((price * (1 - parseFloat(opt.val) / 100)).toFixed(2));
                            }}
                            style={{
                              padding: '0.2rem 0.45rem',
                              borderRadius: '5px',
                              fontSize: '0.66rem',
                              fontWeight: 700,
                              border: '1px solid var(--border-subtle)',
                              background: trailingPct === opt.val ? 'rgba(6, 182, 212, 0.16)' : 'transparent',
                              color: trailingPct === opt.val ? 'var(--accent-cyan)' : 'var(--text-muted)',
                              cursor: 'pointer'
                            }}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* RISK-BASED POSITION SIZER CALCULATOR (BUY & SHORT) */}
            {(orderType === 'BUY' || orderType === 'SHORT') && (
              <div
                style={{
                  padding: '0.58rem 0.78rem',
                  background: 'var(--bg-input)',
                  border: showRiskSizer ? '1px solid rgba(239, 198, 109, 0.42)' : '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Target size={13} style={{ color: 'var(--accent-primary)' }} /> Risk-Based Position Sizer
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowRiskSizer((prev) => {
                        const next = !prev;
                        if (next && !sizerStopPrice) {
                          setSizerStopPrice((orderType === 'SHORT' ? price * 1.04 : price * 0.96).toFixed(2));
                        }
                        return next;
                      });
                    }}
                    style={{
                      padding: '0.18rem 0.55rem',
                      borderRadius: '6px',
                      fontSize: '0.69rem',
                      fontWeight: 700,
                      border: '1px solid var(--border-subtle)',
                      background: showRiskSizer ? 'rgba(239, 198, 109, 0.16)' : 'var(--bg-subtle)',
                      color: showRiskSizer ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                  >
                    {showRiskSizer ? 'Hide Sizer' : 'Size by Risk %'}
                  </button>
                </div>

                {showRiskSizer && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <div>
                        <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '0.2rem' }}>
                          Account Risk % (Equity ${accountEquity.toFixed(0)})
                        </div>
                        <div style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}>
                          <input
                            type="number"
                            step="0.25"
                            min="0.1"
                            max="25"
                            className="input-field font-mono"
                            style={{ width: '68px', padding: '0.32rem 0.45rem', fontSize: '0.8rem', fontWeight: 700 }}
                            value={riskPct}
                            onChange={(e) => setRiskPct(e.target.value)}
                          />
                          {['0.5', '1', '2', '3'].map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setRiskPct(p)}
                              style={{
                                padding: '0.24rem 0.36rem',
                                borderRadius: '5px',
                                border: '1px solid var(--border-subtle)',
                                background: riskPct === p ? 'rgba(239, 198, 109, 0.16)' : 'var(--bg-subtle)',
                                color: riskPct === p ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                fontSize: '0.65rem',
                                fontWeight: 700,
                                cursor: 'pointer'
                              }}
                            >
                              {p}%
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '0.2rem' }}>
                          Stop-Loss Price ({currSym} · {sizerStopPct.toFixed(1)}% away)
                        </div>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          className="input-field font-mono"
                          style={{ width: '100%', padding: '0.32rem 0.5rem', fontSize: '0.8rem', fontWeight: 700 }}
                          value={sizerStopPrice}
                          onChange={(e) => setSizerStopPrice(e.target.value)}
                          placeholder={(orderType === 'SHORT' ? price * 1.04 : price * 0.96).toFixed(2)}
                        />
                      </div>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '0.45rem',
                        padding: '0.42rem 0.6rem',
                        borderRadius: '7px',
                        background: 'var(--bg-subtle)',
                        border: '1px solid var(--border-subtle)',
                        fontSize: '0.72rem'
                      }}
                    >
                      <span style={{ color: 'var(--text-secondary)' }}>
                        Max Loss: <strong className="font-mono" style={{ color: 'var(--bear-red)' }}>${riskBudgetUsd.toFixed(2)}</strong>
                        {' · '}Size: <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>{formatSharesQty(sizerCalculatedShares)} sh</strong>
                        {' '}(${sizerNotionalUsd.toFixed(2)})
                      </span>
                      <button
                        type="button"
                        disabled={sizerCalculatedShares < 0.0001}
                        onClick={() => {
                          setSizeMode('SHARES');
                          setShares(formatSharesQty(sizerCalculatedShares));
                          if (orderType === 'BUY' && effectiveStopNative > 0 && effectiveStopNative < execPrice) {
                            setStopLossPrice(effectiveStopNative.toFixed(2));
                          }
                        }}
                        style={{
                          padding: '0.24rem 0.6rem',
                          borderRadius: '6px',
                          border: '1px solid rgba(16, 185, 129, 0.45)',
                          background: 'rgba(16, 185, 129, 0.16)',
                          color: 'var(--bull-green)',
                          fontSize: '0.7rem',
                          fontWeight: 800,
                          cursor: sizerCalculatedShares >= 0.0001 ? 'pointer' : 'not-allowed'
                        }}
                      >
                        Apply {formatSharesQty(sizerCalculatedShares)} Shares
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* QUANTITY & SMART SIZING STEPPERS (SHARES vs $ AMOUNT) */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '0.4rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <button
                    type="button"
                    onClick={() => setSizeMode('SHARES')}
                    style={{
                      padding: '0.22rem 0.55rem',
                      borderRadius: '5px',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      border: '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      background: sizeMode === 'SHARES' ? 'rgba(59, 130, 246, 0.18)' : 'var(--bg-input)',
                      color: sizeMode === 'SHARES' ? '#60a5fa' : 'var(--text-muted)'
                    }}
                  >
                    Shares (Fractional)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSizeMode('USD')}
                    style={{
                      padding: '0.22rem 0.55rem',
                      borderRadius: '5px',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      border: '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      background: sizeMode === 'USD' ? 'rgba(16, 185, 129, 0.18)' : 'var(--bg-input)',
                      color: sizeMode === 'USD' ? 'var(--bull-green)' : 'var(--text-muted)'
                    }}
                  >
                    $ Amount
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '0.3rem', flexWrap: 'wrap' }}>
                  {sizeMode === 'SHARES'
                    ? [0.25, 0.5, 1, 5, 10].map((step) => (
                        <button
                          key={step}
                          type="button"
                          onClick={() => handleStepShares(step)}
                          style={{
                            padding: '0.15rem 0.45rem',
                            borderRadius: '4px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-secondary)',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          +{step}
                        </button>
                      ))
                    : [25, 50, 100, 250].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setUsdAmount(String(amt))}
                          style={{
                            padding: '0.15rem 0.45rem',
                            borderRadius: '4px',
                            background: 'var(--bg-input)',
                            border: '1px solid var(--border-subtle)',
                            color: 'var(--text-secondary)',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          ${amt}
                        </button>
                      ))}
                </div>
              </div>

              {/* Stepper Input Row */}
              <div style={{ display: 'flex', alignItems: 'stretch', gap: '0.45rem' }}>
                <button
                  type="button"
                  onClick={() => handleStepShares(sizeMode === 'SHARES' ? -0.5 : -1)}
                  style={{
                    width: '42px',
                    borderRadius: '8px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Minus size={16} />
                </button>

                {sizeMode === 'SHARES' ? (
                  <input
                    type="number"
                    step="any"
                    min="0.0001"
                    required
                    className="input-field font-mono"
                    style={{
                      flex: 1,
                      textAlign: 'center',
                      fontSize: '1.15rem',
                      fontWeight: 800,
                      height: '42px',
                      borderRadius: '8px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                    value={shares}
                    onChange={(e) => setShares(e.target.value)}
                  />
                ) : (
                  <input
                    type="number"
                    step="any"
                    min="1"
                    required
                    className="input-field font-mono"
                    style={{
                      flex: 1,
                      textAlign: 'center',
                      fontSize: '1.15rem',
                      fontWeight: 800,
                      height: '42px',
                      borderRadius: '8px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-primary)'
                    }}
                    value={usdAmount}
                    onChange={(e) => setUsdAmount(e.target.value)}
                  />
                )}

                <button
                  type="button"
                  onClick={() => handleStepShares(sizeMode === 'SHARES' ? 0.5 : 1)}
                  style={{
                    width: '42px',
                    borderRadius: '8px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-subtle)',
                    color: 'var(--text-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Plus size={16} />
                </button>
              </div>

              {sizeMode === 'USD' && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.32rem', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                  <span>Calculated Fractional Allocation:</span>
                  <span className="font-mono" style={{ color: 'var(--accent-cyan)', fontWeight: 700 }}>
                    ≈ {formatSharesQty(numShares)} shares @ {currSym}{execPrice.toFixed(2)}{isForeignCurrency ? ` (~$${usdExecPrice.toFixed(2)})` : ''}
                  </span>
                </div>
              )}

              {/* Percentage Allocators */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.45rem', marginTop: '0.55rem' }}>
                {[0.25, 0.5, 0.75, 1.0].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className="btn btn-secondary"
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '0.35rem',
                      borderRadius: '6px',
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-subtle)',
                      color: 'var(--text-secondary)',
                      cursor: 'pointer'
                    }}
                    onClick={() => handleQuickPercent(pct)}
                  >
                    {pct === 1.0 ? 'MAX (100%)' : `${pct * 100}%`}
                  </button>
                ))}
              </div>
            </div>

            {/* OPTIONAL OCO RISK BRACKETS FOR MARKET BUY */}
            {orderType === 'BUY' && orderKind === 'MARKET' && (
              <div
                style={{
                  padding: '0.65rem 0.75rem',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-md)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Target size={13} style={{ color: 'var(--warning-amber)' }} /> Protective Brackets (Optional Auto SL / TP)
                  </span>
                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                    {lockedAsset?.symbol === symbol && lockedAsset?.stopLossPrice && lockedAsset?.targetPrice && (
                      <button
                        type="button"
                        onClick={() => {
                          setStopLossPrice(Number(lockedAsset.stopLossPrice).toFixed(2));
                          setTakeProfitPrice(Number(lockedAsset.targetPrice).toFixed(2));
                        }}
                        style={{
                          padding: '0.15rem 0.45rem',
                          borderRadius: '4px',
                          background: 'rgba(16, 185, 129, 0.16)',
                          border: '1px solid rgba(16, 185, 129, 0.35)',
                          color: 'var(--bull-green)',
                          fontSize: '0.66rem',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Apply Guard SL/TP
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setStopLossPrice((price * 0.95).toFixed(2));
                        setTakeProfitPrice((price * 1.1).toFixed(2));
                      }}
                      style={{
                        padding: '0.15rem 0.45rem',
                        borderRadius: '4px',
                        background: 'var(--bg-subtle)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-secondary)',
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      -5% / +10%
                    </button>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontSize: '0.66rem', color: 'var(--bear-red)', fontWeight: 700, marginBottom: '0.2rem' }}>Stop-Loss Price ({currSym})</div>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder={`< ${currSym}${price.toFixed(2)}`}
                      className="input-field font-mono"
                      style={{ width: '100%', padding: '0.38rem 0.55rem', fontSize: '0.82rem' }}
                      value={stopLossPrice}
                      onChange={(e) => setStopLossPrice(e.target.value)}
                    />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.66rem', color: 'var(--bull-green)', fontWeight: 700, marginBottom: '0.2rem' }}>Take-Profit Price ({currSym})</div>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder={`> ${currSym}${price.toFixed(2)}`}
                      className="input-field font-mono"
                      style={{ width: '100%', padding: '0.38rem 0.55rem', fontSize: '0.82rem' }}
                      value={takeProfitPrice}
                      onChange={(e) => setTakeProfitPrice(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* OPTIONAL TRADE JOURNAL STRATEGY TAG & NOTE */}
            <div style={{ display: 'grid', gridTemplateColumns: '140px 1fr', gap: '0.45rem' }}>
              <select
                className="input-field"
                aria-label="Strategy Tag (Optional)"
                value={strategyTag}
                onChange={(e) => setStrategyTag(e.target.value)}
                style={{ fontSize: '0.76rem', padding: '0.38rem 0.5rem' }}
              >
                <option value="">Strategy Tag...</option>
                <option value="Breakout">Breakout</option>
                <option value="Swing">Swing</option>
                <option value="Value">Value</option>
                <option value="Dividend">Dividend</option>
                <option value="Earnings">Earnings</option>
                <option value="Hedge">Hedge</option>
              </select>
              <input
                type="text"
                className="input-field"
                placeholder="Trade journal note (optional entry thesis)..."
                aria-label="Trade journal note"
                maxLength={180}
                value={journalNote}
                onChange={(e) => setJournalNote(e.target.value)}
                style={{ fontSize: '0.76rem', padding: '0.38rem 0.6rem' }}
              />
            </div>

            {/* INSTITUTIONAL FINANCIAL LEDGER & SAFE ZONE RESERVE */}
            <div
              style={{
                padding: '0.75rem 1rem',
                background: 'var(--bg-input)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-md)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.4rem',
                fontSize: '0.82rem'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-secondary)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <span>Account Cash Balance:</span>
                  <button
                    type="button"
                    onClick={() => setShowDepositModal(true)}
                    style={{
                      background: 'rgba(16, 185, 129, 0.15)',
                      color: 'var(--bull-green)',
                      border: '1px solid rgba(16, 185, 129, 0.35)',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      padding: '0.12rem 0.45rem',
                      borderRadius: '4px',
                      cursor: 'pointer'
                    }}
                  >
                    + Purchase Cash
                  </button>
                </span>
                <span className="font-mono" style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
                  ${userCash.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              {reservedCash > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.76rem' }}>
                  <span>Reserved in Open BUY Orders:</span>
                  <span className="font-mono" style={{ color: 'var(--warning-amber)', fontWeight: 700 }}>
                    -${reservedCash.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <ShieldCheck size={14} style={{ color: 'var(--warning-amber)' }} />
                  Safe Zone Reserve:
                </span>
                <span className="font-mono" style={{ color: 'var(--warning-amber)', fontWeight: 700 }}>
                  ${minBalance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                <span>Safe Buying Power:</span>
                <span className="font-mono" style={{ color: safeTradingPower > 0 ? '#34d399' : '#f43f5e', fontWeight: 700 }}>
                  ${safeTradingPower.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.73rem',
                  color: 'var(--text-secondary)',
                  paddingTop: '0.25rem'
                }}
              >
                <span style={{ fontWeight: 600 }}>
                  Execution Fee &amp; Slippage ({(execSettings.preset || 'zero_fee').replace('_', ' ')}):
                </span>
                <span className="font-mono" style={{ color: (estCommissionUsd > 0 || appliedSlipBps > 0) ? 'var(--warning-amber)' : 'var(--text-muted)', fontWeight: 700 }}>
                  {estCommissionUsd > 0 || appliedSlipBps > 0
                    ? `$${estCommissionUsd.toFixed(2)} fee${appliedSlipBps > 0 ? ` · ${appliedSlipBps} bps slip` : ''}`
                    : '$0.00 (Zero-Fee Mode)'}
                </span>
              </div>

              {marginEnabled && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: '0.76rem' }}>
                  <span>Margin Buying Power ({marginLeverage.toFixed(1)}×):</span>
                  <span className="font-mono" style={{ color: 'var(--accent-primary)', fontWeight: 700 }}>
                    ${marginBuyingPower.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              )}

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  fontWeight: 800,
                  fontSize: '0.96rem',
                  paddingTop: '0.45rem',
                  marginTop: '0.15rem',
                  borderTop: '1px solid var(--border-subtle)'
                }}
              >
                <span style={{ color: 'var(--text-primary)' }}>
                  {orderType === 'BUY'
                    ? 'Estimated Total Cost:'
                    : orderType === 'SHORT'
                      ? `Margin Collateral (${Math.round((1 / marginLeverage) * 100)}% of $${totalGrossUsd.toFixed(2)}):`
                      : orderType === 'COVER'
                        ? 'Estimated Cover Value:'
                        : 'Estimated Net Proceeds:'}
                </span>
                <span
                  className="font-mono"
                  style={{
                    fontSize: '1.18rem',
                    fontWeight: 800,
                    color: orderType === 'BUY'
                      ? 'var(--bull-green)'
                      : orderType === 'SHORT'
                        ? 'var(--warning-amber)'
                        : 'var(--accent-cyan)'
                  }}
                >
                  {isForeignCurrency && orderType !== 'SHORT'
                    ? `${currSym}${totalCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                    : `$${totalCostUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </span>
              </div>
              {isForeignCurrency && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.72rem', color: 'var(--accent-cyan)', paddingTop: '0.15rem' }}>
                  <span>FX Account Settlement (1 USD = {unitsPerUsd} {assetCurrency}):</span>
                  <span className="font-mono" style={{ fontWeight: 700 }}>
                    ≈ ${totalCostUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
                  </span>
                </div>
              )}
            </div>

            {/* SAFE ZONE PROTECTION ALERT (IF BREACHED) */}
            {isSafeZoneBreach && (
              <div
                style={{
                  padding: '0.75rem 0.95rem',
                  background: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  borderRadius: 'var(--radius-md)',
                  fontSize: '0.8rem',
                  color: 'var(--warning-amber)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 800 }}>
                  <ShieldCheck size={16} /> Safe Zone Protection Active
                </div>
                <div style={{ lineHeight: 1.5 }}>
                  This trade of <strong>${totalCostUsd.toFixed(2)} USD{isForeignCurrency ? ` (${currSym}${totalCost.toFixed(2)})` : ''}</strong> leaves <strong>${(availableCash - totalCostUsd).toFixed(2)} USD</strong>, which drops below your configured minimum safe reserve of <strong>${minBalance.toFixed(2)} USD</strong>.
                </div>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    marginTop: '0.25rem',
                    cursor: 'pointer',
                    fontSize: '0.78rem',
                    color: 'var(--text-primary)',
                    fontWeight: 600
                  }}
                >
                  <input
                    type="checkbox"
                    checked={allowReserveBreach}
                    onChange={(e) => setAllowReserveBreach(e.target.checked)}
                    style={{ accentColor: 'var(--warning-amber)', width: '16px', height: '16px', cursor: 'pointer' }}
                  />
                  <span>Authorize Safe Zone Reserve Breach for this order</span>
                </label>
              </div>
            )}

            {/* HIGH-IMPACT COMMANDING CONFIRMATION BUTTON */}
            <button
              type="submit"
              className="pro-trade-confirm-btn"
              style={{
                width: '100%',
                padding: '0.85rem 1.15rem',
                borderRadius: '10px',
                border: 'none',
                cursor: (isSafeZoneBreach && !allowReserveBreach) ? 'not-allowed' : 'pointer',
                fontWeight: 800,
                fontSize: '0.92rem',
                letterSpacing: '0.01em',
                fontFamily: 'var(--font-brand)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.55rem',
                transition: 'all 0.2s ease',
                background: orderType === 'BUY'
                  ? 'linear-gradient(135deg, #10b981 0%, #059669 100%)'
                  : orderType === 'SHORT'
                    ? 'linear-gradient(135deg, #d97706 0%, #b45309 100%)'
                    : orderType === 'COVER'
                      ? 'linear-gradient(135deg, #6366f1 0%, #4338ca 100%)'
                      : 'linear-gradient(135deg, #f43f5e 0%, #be123c 100%)',
                color: '#ffffff',
                boxShadow: orderType === 'BUY'
                  ? '0 6px 20px rgba(16, 185, 129, 0.4)'
                  : orderType === 'SHORT'
                    ? '0 6px 20px rgba(217, 119, 6, 0.35)'
                    : orderType === 'COVER'
                      ? '0 6px 20px rgba(99, 102, 241, 0.35)'
                      : '0 6px 20px rgba(244, 63, 94, 0.4)',
                opacity: (isSafeZoneBreach && !allowReserveBreach) ? 0.65 : 1,
                flexShrink: 0,
                marginTop: '0.2rem',
                marginBottom: '0.25rem'
              }}
              disabled={loading || (isSafeZoneBreach && !allowReserveBreach)}
            >
              {loading ? (
                <span>Submitting to Direct DMA...</span>
              ) : (isSafeZoneBreach && !allowReserveBreach) ? (
                <span>ALERT: Exceeds Safe Reserve (${minBalance.toFixed(2)})</span>
              ) : (
                <>
                  <span>
                    {orderKind !== 'MARKET'
                      ? `Queue ${orderType} ${orderKind.replace('_', ' ')}`
                      : confirmOrdersGuard
                        ? `Confirm ${orderType}`
                        : `Instant ${orderType}`} {formatSharesQty(numShares)} {symbol} • {isForeignCurrency ? `${currSym}${totalCost.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `$${totalCostUsd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>
        )}
      </div>

      {/* Instant Cash Purchase Modal */}
      <DepositCashModal
        isOpen={showDepositModal}
        onClose={() => setShowDepositModal(false)}
        currentCashBalance={userCash}
        onDepositSuccess={() => {
          if (onTradeComplete) onTradeComplete();
        }}
      />
    </div>
  );
}

export default TradeModal;
