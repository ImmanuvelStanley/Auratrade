import React, { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { useAuth } from './context/AuthContext';
import { useLiveTickerActions } from './context/SocketContext';
import { useWorkstationPrefs, readWorkstationPrefs } from './utils/workstationPrefs';
import { Header } from './components/Header';
import { MarketRibbon } from './components/MarketRibbon';
import { AllCompaniesMarket } from './components/AllCompaniesMarket';
import { Footer } from './components/Footer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopicSidebar } from './components/TopicSidebar';
import { OpeningReveal } from './components/OpeningReveal';

const loadLiveQuoteCard = () => import('./components/LiveQuoteCard');
const loadStockChart = () => import('./components/StockChart');
const loadWatchlistTable = () => import('./components/WatchlistTable');
const loadPortfolioView = () => import('./components/PortfolioView');
const loadMarketPredictionCard = () => import('./components/MarketPredictionCard');
const loadQuickTradeWidget = () => import('./components/QuickTradeWidget');
const loadOrderBookDepthWidget = () => import('./components/OrderBookDepthWidget');
const loadAIAssistant = () => import('./components/AIAssistant');
const loadAlertModal = () => import('./components/AlertModal');
const loadTradeModal = () => import('./components/TradeModal');
const loadAuthModal = () => import('./components/AuthModal');
const loadUserProfile = () => import('./components/UserProfile');
const loadAutoPredictorModal = () => import('./components/AutoPredictorModal');
const loadNSEIndiaMarketDesk = () => import('./components/NSEIndiaMarketDesk');
const loadGlobalIndicesDesk = () => import('./components/GlobalIndicesDesk');
const loadGoldSilverMarketDesk = () => import('./components/GoldSilverMarketDesk');
const loadSecurityModal = () => import('./components/SecurityModal');
const loadWatchlistAlertsHub = () => import('./components/WatchlistAlertsHub');
const loadStockDeepRecordModal = () => import('./components/StockDeepRecordModal');

const TAB_PREFETCHERS = {
  dashboard: [loadLiveQuoteCard, loadStockChart, loadWatchlistTable, loadMarketPredictionCard, loadQuickTradeWidget, loadOrderBookDepthWidget, loadStockDeepRecordModal],
  'nse-india': [loadNSEIndiaMarketDesk],
  'global-indices': [loadGlobalIndicesDesk],
  'gold-silver': [loadGoldSilverMarketDesk],
  'watchlist-alerts': [loadWatchlistAlertsHub],
  watchlist: [loadWatchlistAlertsHub],
  alerts: [loadWatchlistAlertsHub],
  portfolio: [loadPortfolioView],
  profile: [loadUserProfile]
};

const prefetchTopicChunks = (topicId) => {
  const loaders = TAB_PREFETCHERS[topicId];
  if (!loaders) return;
  loaders.forEach((fn) => {
    try { fn().catch(() => {}); } catch (e) {}
  });
};

const LiveQuoteCard = lazy(() => loadLiveQuoteCard().then((m) => ({ default: m.LiveQuoteCard })));
const StockChart = lazy(() => loadStockChart().then((m) => ({ default: m.StockChart })));
const WatchlistTable = lazy(() => loadWatchlistTable().then((m) => ({ default: m.WatchlistTable })));
const PortfolioView = lazy(() => loadPortfolioView().then((m) => ({ default: m.PortfolioView })));
const MarketPredictionCard = lazy(() => loadMarketPredictionCard().then((m) => ({ default: m.MarketPredictionCard })));
const QuickTradeWidget = lazy(() => loadQuickTradeWidget().then((m) => ({ default: m.QuickTradeWidget })));
const OrderBookDepthWidget = lazy(() => loadOrderBookDepthWidget().then((m) => ({ default: m.OrderBookDepthWidget })));
const AIAssistant = lazy(() => loadAIAssistant().then((m) => ({ default: m.AIAssistant })));
const AlertModal = lazy(() => loadAlertModal().then((m) => ({ default: m.AlertModal })));
const TradeModal = lazy(() => loadTradeModal().then((m) => ({ default: m.TradeModal })));
const AuthModal = lazy(() => loadAuthModal().then((m) => ({ default: m.AuthModal })));
const UserProfile = lazy(() => loadUserProfile().then((m) => ({ default: m.UserProfile })));
const AutoPredictorModal = lazy(() => loadAutoPredictorModal().then((m) => ({ default: m.AutoPredictorModal })));
const NSEIndiaMarketDesk = lazy(() => loadNSEIndiaMarketDesk().then((m) => ({ default: m.NSEIndiaMarketDesk })));
const GlobalIndicesDesk = lazy(() => loadGlobalIndicesDesk().then((m) => ({ default: m.GlobalIndicesDesk })));
const GoldSilverMarketDesk = lazy(() => loadGoldSilverMarketDesk().then((m) => ({ default: m.GoldSilverMarketDesk })));
const SecurityModal = lazy(() => loadSecurityModal().then((m) => ({ default: m.SecurityModal })));
const WatchlistAlertsHub = lazy(() => loadWatchlistAlertsHub().then((m) => ({ default: m.WatchlistAlertsHub })));
const StockDeepRecordModal = lazy(() => loadStockDeepRecordModal().then((m) => ({ default: m.StockDeepRecordModal })));
const StockDeepRecordSection = lazy(() => loadStockDeepRecordModal().then((m) => ({ default: m.StockDeepRecordSection })));

export function App() {
  const { user, token } = useAuth();
  const { subscribe, unsubscribe, subscribeBatch } = useLiveTickerActions();
  const workstationPrefs = useWorkstationPrefs(user?.id);
  const lastLandingAppliedUserRef = useRef(null);

  const [activeTab, setActiveTab] = useState('all-markets'); // 'all-markets' | 'dashboard' | 'gold-silver' | 'watchlist' | 'alerts' | 'portfolio' | 'profile' | 'nse-india' | 'global-indices'
  const [visitedTabs, setVisitedTabs] = useState(() => new Set(['all-markets']));
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);

  // Track visited tabs so returning to any tab switches instantaneously with 0ms re-mount lag
  useEffect(() => {
    const normalized = (activeTab === 'watchlist' || activeTab === 'alerts') ? 'watchlist-alerts' : activeTab;
    setVisitedTabs((prev) => {
      if (prev.has(normalized)) return prev;
      const next = new Set(prev);
      next.add(normalized);
      return next;
    });
  }, [activeTab]);

  // Background idle prefetch of all secondary desk chunks right after first paint so clicks never wait
  useEffect(() => {
    const warmAllDesks = () => {
      ['dashboard', 'nse-india', 'global-indices', 'gold-silver', 'portfolio', 'watchlist-alerts', 'profile'].forEach(prefetchTopicChunks);
    };
    const timer = typeof window !== 'undefined' && 'requestIdleCallback' in window
      ? window.requestIdleCallback(warmAllDesks, { timeout: 600 })
      : setTimeout(warmAllDesks, 200);
    return () => {
      if (typeof window !== 'undefined' && 'cancelIdleCallback' in window && typeof timer === 'number') {
        window.cancelIdleCallback(timer);
      } else {
        clearTimeout(timer);
      }
    };
  }, []);

  // Sync global priceFlashes preference class on document.body
  useEffect(() => {
    document.body.classList.toggle('no-price-flashes', workstationPrefs.priceFlashes === false);
  }, [workstationPrefs.priceFlashes]);

  // Honor saved defaultLandingTab when a returning signed-in user authenticates
  useEffect(() => {
    if (!user?.id) {
      lastLandingAppliedUserRef.current = null;
      return;
    }
    if (lastLandingAppliedUserRef.current === user.id) return;
    lastLandingAppliedUserRef.current = user.id;
    try {
      const savedRaw = localStorage.getItem(`trader_workstation_prefs_${user.id}`);
      if (savedRaw) {
        const saved = readWorkstationPrefs(user.id);
        const validTabs = ['all-markets', 'dashboard', 'gold-silver', 'nse-india', 'global-indices', 'portfolio', 'watchlist', 'alerts'];
        if (saved.defaultLandingTab && validTabs.includes(saved.defaultLandingTab) && saved.defaultLandingTab !== 'all-markets') {
          setActiveTab(saved.defaultLandingTab);
        }
      }
    } catch (e) {}
  }, [user?.id]);

  // When switching tabs, immediately realign scroll to top without delay
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  // Close mobile sidebar drawer on Escape
  useEffect(() => {
    if (!isMobileSidebarOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsMobileSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileSidebarOpen]);

  const handleToggleMobileSidebar = useCallback(() => {
    setIsMobileSidebarOpen((prev) => !prev);
  }, []);

  const handleSelectSidebarTopic = useCallback((topicId, requiresAuth) => {
    if (requiresAuth && !token) {
      setIsMobileSidebarOpen(false);
      setIsAuthModalOpen(true);
      return;
    }
    setActiveTab(topicId);
    setIsMobileSidebarOpen(false);
  }, [token]);
  const [activeSymbol, setActiveSymbol] = useState('AAPL');
  const [watchlistSymbols, setWatchlistSymbols] = useState(['AAPL', 'NVDA', 'TSLA', 'MSFT', 'AMZN']);
  const [watchlistMeta, setWatchlistMeta] = useState({ activeList: 'Core Watchlist', lists: {} });
  const [alerts, setAlerts] = useState([]);
  const getPortfolioCacheKey = (userId) => `auratrade_portfolio_${userId || 'guest'}`;

  const [portfolio, setPortfolio] = useState(() => {
    try {
      const saved = localStorage.getItem(getPortfolioCacheKey(user?.id)) || localStorage.getItem('auratrade_portfolio_cache');
      return saved ? JSON.parse(saved) : {
        cashBalance: 1000.00,
        investedValue: 0.00,
        totalPortfolioValue: 1000.00,
        totalUnrealizedPnL: 0.00,
        totalPnLPercent: 0.00,
        holdings: [],
        transactions: []
      };
    } catch (e) {
      return {
        cashBalance: 1000.00,
        investedValue: 0.00,
        totalPortfolioValue: 1000.00,
        totalUnrealizedPnL: 0.00,
        totalPnLPercent: 0.00,
        holdings: [],
        transactions: []
      };
    }
  });

  // Auto-Predictor & Profit-Lock State (strictly isolated per user)
  const getLockedAssetKey = (userId) => `auratrade_strategy_plan_${userId || 'guest'}`;
  const getLegacyLockedAssetKey = (userId) => `auratrade_locked_asset_${userId || 'guest'}`;

  const [lockedAsset, setLockedAsset] = useState(() => {
    try {
      const key = getLockedAssetKey(user?.id);
      const saved = localStorage.getItem(key);
      if (saved) return JSON.parse(saved);
      const legacy = localStorage.getItem(getLegacyLockedAssetKey(user?.id));
      if (legacy) {
        localStorage.setItem(key, legacy);
        localStorage.removeItem(getLegacyLockedAssetKey(user?.id));
        return JSON.parse(legacy);
      }
      return null;
    } catch (e) {
      return null;
    }
  });
  const [isAutoPredictorOpen, setIsAutoPredictorOpen] = useState(false);

  useEffect(() => {
    const key = getLockedAssetKey(user?.id);
    try {
      const saved = localStorage.getItem(key);
      setLockedAsset(saved ? JSON.parse(saved) : null);
    } catch (e) {
      setLockedAsset(null);
    }
  }, [user?.id]);

  const handleLockAsset = useCallback((asset) => {
    setLockedAsset(asset);
    try {
      const key = getLockedAssetKey(user?.id);
      localStorage.setItem(key, JSON.stringify(asset));
    } catch (e) { }
    if (asset?.symbol) {
      setActiveSymbol(asset.symbol);
    }
  }, [user?.id]);

  const handleUnlockAsset = useCallback(() => {
    setLockedAsset(null);
    try {
      const key = getLockedAssetKey(user?.id);
      localStorage.removeItem(key);
      localStorage.removeItem(getLegacyLockedAssetKey(user?.id));
    } catch (e) { }
  }, [user?.id]);

  // Modals state
  const [isAlertModalOpen, setIsAlertModalOpen] = useState(false);
  const [isTradeModalOpen, setIsTradeModalOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isSecurityModalOpen, setIsSecurityModalOpen] = useState(false);
  const [tradeTargetSymbol, setTradeTargetSymbol] = useState('AAPL');
  const [deepRecordModal, setDeepRecordModal] = useState({ isOpen: false, symbol: null, item: null });
  const [resetTokenData, setResetTokenData] = useState(null);

  // Detect password reset link from email (e.g. ?action=reset-password&token=...&email=...)
  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const action = urlParams.get('action');
      const tokenParam = urlParams.get('token') || urlParams.get('resetToken');
      const emailParam = urlParams.get('email');

      if (action === 'reset-password' || tokenParam) {
        setResetTokenData({
          token: tokenParam || '',
          email: emailParam ? decodeURIComponent(emailParam) : ''
        });
        setIsAuthModalOpen(true);
      }
    } catch (e) { }
  }, []);

  const handleOpenAuthModal = useCallback(() => setIsAuthModalOpen(true), []);
  const handleCloseAuthModal = useCallback(() => {
    setIsAuthModalOpen(false);
    setResetTokenData(null);
  }, []);
  const handleOpenProfile = useCallback(() => {
    if (!token) { setIsAuthModalOpen(true); return; }
    setActiveTab('profile');
  }, [token]);
  const handleOpenAlertModal = useCallback((sym) => {
    if (!token) { setIsAuthModalOpen(true); return; }
    if (sym && typeof sym === 'string') {
      setActiveSymbol(sym);
    }
    setIsAlertModalOpen(true);
  }, [token]);
  const handleCloseAlertModal = useCallback(() => setIsAlertModalOpen(false), []);
  const handleOpenAutoPredictor = useCallback(() => setIsAutoPredictorOpen(true), []);
  const handleCloseAutoPredictor = useCallback(() => setIsAutoPredictorOpen(false), []);
  const handleCloseTradeModal = useCallback(() => setIsTradeModalOpen(false), []);

  // Load Watchlist from Server (supports both authenticated and guest/demo users)
  const loadWatchlist = useCallback(async () => {
    try {
      const headers = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch('/api/watchlist', { headers });
      const json = await res.json();
      if (json.success && json.symbols) {
        setWatchlistSymbols(json.symbols);
        if (json.activeList || json.lists) {
          setWatchlistMeta({ activeList: json.activeList || 'Core Watchlist', lists: json.lists || {} });
        }
      }
    } catch (e) { }
  }, [token]);

  // Load Alerts from Server
  const loadAlerts = useCallback(async () => {
    try {
      const headers = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch('/api/alerts', { headers });
      const json = await res.json();
      if (json.success && json.alerts) {
        setAlerts(json.alerts);
      }
    } catch (e) { }
  }, [token]);

  // Load Portfolio from Server keyed strictly to current user token
  const loadPortfolio = useCallback(async () => {
    try {
      const headers = {};
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch('/api/portfolio', { headers });
      const json = await res.json();
      if (json.success && json.portfolio) {
        setPortfolio(json.portfolio);
        try {
          const cacheKey = getPortfolioCacheKey(user?.id);
          localStorage.setItem(cacheKey, JSON.stringify(json.portfolio));
        } catch (e) { }
      }
    } catch (e) { }
  }, [token, user?.id]);

  // Immediate switch to exact user ID balance upon user state update
  useEffect(() => {
    if (user?.id) {
      try {
        const userCache = localStorage.getItem(getPortfolioCacheKey(user.id));
        if (userCache) {
          setPortfolio(JSON.parse(userCache));
        } else if (user.cashBalance !== undefined) {
          setPortfolio(prev => ({
            ...prev,
            cashBalance: user.cashBalance,
            minBalance: user.minBalance !== undefined ? user.minBalance : (prev?.minBalance || 100)
          }));
        }
      } catch (e) { }
    } else {
      setPortfolio({
        cashBalance: 1000.00,
        investedValue: 0.00,
        totalPortfolioValue: 1000.00,
        totalUnrealizedPnL: 0.00,
        totalPnLPercent: 0.00,
        holdings: [],
        transactions: []
      });
    }
  }, [user?.id, user?.cashBalance]);

  // Handle global auth events for zero-delay balance sync
  useEffect(() => {
    const handleUserUpdate = (e) => {
      if (e.detail?.cashBalance !== undefined) {
        setPortfolio(prev => ({
          ...prev,
          cashBalance: e.detail.cashBalance,
          minBalance: e.detail.minBalance !== undefined ? e.detail.minBalance : prev?.minBalance
        }));
      }
      loadPortfolio();
    };
    const handleLogout = () => {
      setPortfolio({
        cashBalance: 1000.00,
        investedValue: 0.00,
        totalPortfolioValue: 1000.00,
        totalUnrealizedPnL: 0.00,
        totalPnLPercent: 0.00,
        holdings: [],
        transactions: []
      });
      setWatchlistSymbols(['AAPL', 'NVDA', 'TSLA', 'MSFT', 'AMZN']);
      setAlerts([]);
      setLockedAsset(null);
    };
    window.addEventListener('auratrade_user_updated', handleUserUpdate);
    window.addEventListener('auratrade_logout', handleLogout);
    return () => {
      window.removeEventListener('auratrade_user_updated', handleUserUpdate);
      window.removeEventListener('auratrade_logout', handleLogout);
    };
  }, [loadPortfolio]);

  useEffect(() => {
    loadWatchlist();
    loadAlerts();
    loadPortfolio();
    // Warm up precious metals cache in background immediately on site load
    fetch('/api/stocks/precious-metals')
      .then(r => r.json())
      .then(json => {
        if (json.success && json.data) {
          try {
            localStorage.setItem('auratrade_precious_metals_cache', JSON.stringify(json.data));
          } catch (e) { }
        }
      })
      .catch(() => { });
  }, [token, user?.id, loadWatchlist, loadAlerts, loadPortfolio]);

  // Subscribe to active symbol and watchlist batch
  useEffect(() => {
    subscribe(activeSymbol);
    if (watchlistSymbols.length > 0) {
      subscribeBatch(watchlistSymbols);
    }
  }, [activeSymbol, watchlistSymbols, subscribe, subscribeBatch]);

  // Watchlist Actions
  const handleAddToWatchlist = useCallback(async (symbol) => {
    if (!token) {
      setIsAuthModalOpen(true);
      return;
    }
    try {
      const res = await fetch('/api/watchlist/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ symbol })
      });
      const json = await res.json();
      if (json.success && json.symbols) {
        setWatchlistSymbols(json.symbols);
        subscribe(symbol);
      }
    } catch (e) { }
  }, [token, subscribe]);

  const handleRemoveFromWatchlist = useCallback(async (symbol) => {
    if (!token) { setIsAuthModalOpen(true); return; }
    try {
      const res = await fetch('/api/watchlist/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ symbol })
      });
      const json = await res.json();
      if (json.success && json.symbols) {
        setWatchlistSymbols(json.symbols);
        unsubscribe(symbol);
      }
    } catch (e) { }
  }, [token, unsubscribe]);

  const handleReorderWatchlist = useCallback(async (nextSymbols) => {
    setWatchlistSymbols(nextSymbols);
    if (!token) return;
    try {
      await fetch('/api/watchlist/reorder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ symbols: nextSymbols })
      });
    } catch (e) { }
  }, [token]);

  const handleSwitchWatchlist = useCallback(async (name) => {
    if (!token) return;
    try {
      const res = await fetch('/api/watchlist/switch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name })
      });
      const json = await res.json();
      if (json.success) {
        setWatchlistSymbols(json.symbols || []);
        setWatchlistMeta({ activeList: json.activeList, lists: json.lists || {} });
      }
    } catch (e) { }
  }, [token]);

  const handleCreateWatchlist = useCallback(async (name) => {
    if (!token) return;
    try {
      const res = await fetch('/api/watchlist/lists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ name })
      });
      const json = await res.json();
      if (json.success) {
        setWatchlistSymbols(json.symbols || []);
        setWatchlistMeta({ activeList: json.activeList, lists: json.lists || {} });
      }
    } catch (e) { }
  }, [token]);

  const handleRenameWatchlist = useCallback(async (oldName, newName) => {
    if (!token) return;
    try {
      const res = await fetch('/api/watchlist/lists/rename', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ oldName, newName })
      });
      const json = await res.json();
      if (json.success) {
        setWatchlistSymbols(json.symbols || []);
        setWatchlistMeta({ activeList: json.activeList, lists: json.lists || {} });
      }
    } catch (e) { }
  }, [token]);

  const handleDeleteWatchlist = useCallback(async (name) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/watchlist/lists/${encodeURIComponent(name)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (json.success) {
        setWatchlistSymbols(json.symbols || []);
        setWatchlistMeta({ activeList: json.activeList, lists: json.lists || {} });
      }
    } catch (e) { }
  }, [token]);

  const handleToggleWatchlist = useCallback((sym) => {
    const target = typeof sym === 'string' && sym ? sym : activeSymbol;
    if (watchlistSymbols.includes(target)) {
      handleRemoveFromWatchlist(target);
    } else {
      handleAddToWatchlist(target);
    }
  }, [activeSymbol, watchlistSymbols, handleRemoveFromWatchlist, handleAddToWatchlist]);

  // Alert Actions
  const handleToggleAlert = useCallback(async (id) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/alerts/${id}/toggle`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (json.success) {
        loadAlerts();
      }
    } catch (e) { }
  }, [token, loadAlerts]);

  const handleDeleteAlert = useCallback(async (id) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/alerts/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      const json = await res.json();
      if (json.success) {
        loadAlerts();
      }
    } catch (e) { }
  }, [token, loadAlerts]);

  const handleUpdateAlert = useCallback(async (id, updates) => {
    if (!token) return;
    try {
      const res = await fetch(`/api/alerts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(updates)
      });
      const json = await res.json();
      if (json.success) {
        loadAlerts();
      }
    } catch (e) { }
  }, [token, loadAlerts]);

  const handleOpenTrade = useCallback((sym) => {
    if (!token) { setIsAuthModalOpen(true); return; }
    setTradeTargetSymbol(sym || activeSymbol);
    setIsTradeModalOpen(true);
  }, [activeSymbol, token]);

  const handleSelectSymbol = useCallback((sym) => {
    setActiveSymbol(sym);
  }, []);

  const handleSelectSymbolAndGoDashboard = useCallback((sym) => {
    setActiveSymbol(sym);
    setActiveTab('dashboard');
  }, []);

  const handleOpenDeepRecord = useCallback((sym, item = null) => {
    if (!sym) return;
    const mappedChartSym =
      sym === 'NIFTY 50' || sym === 'INDIA VIX' || sym === 'USD/INR' ? 'RELIANCE' :
        sym === 'BANK NIFTY' ? 'HDFCBANK' :
          sym === 'SENSEX' ? 'TCS' :
            sym === 'NIFTY IT' ? 'INFY' :
              sym === 'S&P 500' ? 'SPY' :
                sym === 'NASDAQ' ? 'QQQ' :
                  sym === 'DOW JONES' ? 'DIA' :
                    sym === 'DAX 40' ? 'SAP' :
                      sym === 'FTSE 100' ? 'SHEL' :
                        sym === 'CAC 40' ? 'MC.PA' :
                          sym === 'NIKKEI 225' ? 'TM' :
                            sym === 'HANG SENG' ? 'BABA' :
                              sym === 'ASX 200' ? 'BHP' :
                                sym === 'BTC/USD' ? 'IBIT' :
                                  sym;
    setActiveSymbol(mappedChartSym);
    setDeepRecordModal({ isOpen: true, symbol: sym, item });
  }, []);

  const handleCloseDeepRecord = useCallback(() => {
    setDeepRecordModal((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const handleGoHome = useCallback(() => {
    setActiveTab('all-markets');
    setIsMobileSidebarOpen(false);
    setDeepRecordModal((prev) => ({ ...prev, isOpen: false }));
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const isInWatchlist = watchlistSymbols.includes(activeSymbol);

  return (
    <div className="app-container">
      {/* Non-blocking Kinetic Split-Horizon Brand Entrance */}
      <OpeningReveal />

      {/* Top Navigation */}
      <Header
        onToggleSidebar={handleToggleMobileSidebar}
        onSelectSymbol={handleSelectSymbolAndGoDashboard}
        onGoHome={handleGoHome}
        onNavigateTab={setActiveTab}
      />

      {/* Institutional Shell Body: Fixed Auto-Expanding Hover Sidebar + Full-Width Workspace Column */}
      <div className="desk-shell-layout">
        <TopicSidebar
          activeTab={activeTab}
          onSelectTopic={handleSelectSidebarTopic}
          onPrefetchTopic={prefetchTopicChunks}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onOpenAuthModal={handleOpenAuthModal}
          onOpenProfile={handleOpenProfile}
          onGoHome={handleGoHome}
          watchlistCount={watchlistSymbols.length}
        />

        <div className="desk-main-column">
          {/* Market Indices Ribbon (Ticker Tape) */}
          <MarketRibbon onSelectSymbol={handleOpenDeepRecord} />

          {/* Main Container */}
          <main className="main-content">
            {/* Keep-alive visited desk containers for instant 0ms switching with isolated ErrorBoundaries */}
            <Suspense fallback={null}>
              {visitedTabs.has('dashboard') && (
                <div style={{ display: activeTab === 'dashboard' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <div className="motion-entry" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%', maxWidth: '100%', boxSizing: 'border-box', minWidth: 0 }}>
                      {/* Upper Workstation Row: Charting Mainstage (Left) + Trading Desk Sidebar (Right) */}
                      <div className="dashboard-grid">
                        {/* Left Column: Spotlight Live Quote & Interactive Chart */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', minWidth: 0, maxWidth: '100%', width: '100%', boxSizing: 'border-box' }}>
                          <LiveQuoteCard
                            symbol={activeSymbol}
                            isInWatchlist={isInWatchlist}
                            onToggleWatchlist={handleToggleWatchlist}
                            onOpenAlertModal={handleOpenAlertModal}
                            onOpenTradeModal={handleOpenTrade}
                            onOpenDeepRecord={handleOpenDeepRecord}
                          />

                          <StockChart
                            symbol={activeSymbol}
                            lockedAsset={lockedAsset}
                            onUnlockAsset={handleUnlockAsset}
                            onOpenAutoPredictor={handleOpenAutoPredictor}
                            onOpenTradeModal={handleOpenTrade}
                            onOpenAlertModal={handleOpenAlertModal}
                            isActive={activeTab === 'dashboard'}
                          />
                        </div>

                        {/* Right Column: Quick Trading Desk + Compact Live Watchlist */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', minWidth: 0, maxWidth: '100%', width: '100%', boxSizing: 'border-box' }}>
                          <QuickTradeWidget
                            symbol={activeSymbol}
                            portfolio={portfolio}
                            onOpenTradeModal={handleOpenTrade}
                            onTradeComplete={loadPortfolio}
                          />

                          <OrderBookDepthWidget
                            symbol={activeSymbol}
                            onOpenTradeModal={handleOpenTrade}
                          />

                          <WatchlistTable
                            watchlistSymbols={watchlistSymbols}
                            activeSymbol={activeSymbol}
                            compact={true}
                            alerts={alerts}
                            onSelectSymbol={handleSelectSymbol}
                            onAddToWatchlist={handleAddToWatchlist}
                            onRemoveFromWatchlist={handleRemoveFromWatchlist}
                            onOpenAlertModal={handleOpenAlertModal}
                          />
                        </div>
                      </div>

                      {/* Lower Workstation Row: Full-Width Panoramic Market Prediction & Future Valuation */}
                      <div className="perf-section" style={{ padding: 0 }}>
                        <MarketPredictionCard
                          symbol={activeSymbol}
                          lockedAsset={lockedAsset}
                          onLockAsset={handleLockAsset}
                          onUnlockAsset={handleUnlockAsset}
                          onOpenAutoPredictor={handleOpenAutoPredictor}
                          onOpenTradeModal={handleOpenTrade}
                          isActive={activeTab === 'dashboard'}
                        />
                      </div>

                      {/* Complete Inception-to-Present Stock Record & Valuation Intelligence Dossier */}
                      <div className="perf-section" style={{ padding: 0 }}>
                        <StockDeepRecordSection
                          symbol={activeSymbol}
                          isModal={false}
                          isInWatchlist={isInWatchlist}
                          onToggleWatchlist={() => handleToggleWatchlist(activeSymbol)}
                          onOpenAlertModal={() => handleOpenAlertModal(activeSymbol)}
                          onOpenTradeModal={() => handleOpenTrade(activeSymbol)}
                        />
                      </div>
                    </div>
                  </ErrorBoundary>
                </div>
              )}

              {visitedTabs.has('all-markets') && (
                <div style={{ display: activeTab === 'all-markets' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <AllCompaniesMarket
                      isActive={activeTab === 'all-markets'}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                      onOpenDeepRecord={handleOpenDeepRecord}
                      onOpenTradeModal={handleOpenTrade}
                      onOpenAlertModal={handleOpenAlertModal}
                      watchlistSymbols={watchlistSymbols}
                      onAddToWatchlist={handleAddToWatchlist}
                      onRemoveFromWatchlist={handleRemoveFromWatchlist}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {visitedTabs.has('gold-silver') && (
                <div style={{ display: activeTab === 'gold-silver' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <GoldSilverMarketDesk
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                      onOpenTradeModal={handleOpenTrade}
                      onOpenAlertModal={handleOpenAlertModal}
                      isActive={activeTab === 'gold-silver'}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {token && visitedTabs.has('watchlist-alerts') && (
                <div style={{ display: (activeTab === 'watchlist-alerts' || activeTab === 'watchlist' || activeTab === 'alerts') ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <WatchlistAlertsHub
                      watchlistSymbols={watchlistSymbols}
                      watchlistMeta={watchlistMeta}
                      activeSymbol={activeSymbol}
                      alerts={alerts}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                      onAddToWatchlist={handleAddToWatchlist}
                      onRemoveFromWatchlist={handleRemoveFromWatchlist}
                      onReorderWatchlist={handleReorderWatchlist}
                      onSwitchWatchlist={handleSwitchWatchlist}
                      onCreateWatchlist={handleCreateWatchlist}
                      onRenameWatchlist={handleRenameWatchlist}
                      onDeleteWatchlist={handleDeleteWatchlist}
                      onToggleAlert={handleToggleAlert}
                      onDeleteAlert={handleDeleteAlert}
                      onUpdateAlert={handleUpdateAlert}
                      onOpenCreateAlertModal={handleOpenAlertModal}
                      onOpenTradeModal={handleOpenTrade}
                      initialViewMode={activeTab === 'alerts' ? 'alerts' : (activeTab === 'watchlist' ? 'watchlist' : 'dual')}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {token && visitedTabs.has('portfolio') && (
                <div style={{ display: activeTab === 'portfolio' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <PortfolioView
                      portfolio={portfolio}
                      onOpenTradeModal={handleOpenTrade}
                      onTradeComplete={loadPortfolio}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                      lockedAsset={lockedAsset}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {token && visitedTabs.has('profile') && (
                <div style={{ display: activeTab === 'profile' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <UserProfile
                      portfolio={portfolio}
                      watchlistSymbols={watchlistSymbols}
                      alerts={alerts}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                      onOpenTradeModal={handleOpenTrade}
                      onResetPortfolio={loadPortfolio}
                      onNavigateTab={setActiveTab}
                      onOpenSecurityCenter={() => setIsSecurityModalOpen(true)}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {visitedTabs.has('nse-india') && (
                <div style={{ display: activeTab === 'nse-india' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <NSEIndiaMarketDesk
                      isActive={activeTab === 'nse-india'}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {visitedTabs.has('global-indices') && (
                <div style={{ display: activeTab === 'global-indices' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <GlobalIndicesDesk
                      isActive={activeTab === 'global-indices'}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                    />
                  </ErrorBoundary>
                </div>
              )}
            </Suspense>
          </main>

          {/* Global Institutional Footer & Copyright */}
          <Footer
            onNavigateTab={(tab) => {
              const gated = ['watchlist-alerts', 'watchlist', 'alerts', 'portfolio', 'profile'].includes(tab);
              if (gated && !token) {
                setIsAuthModalOpen(true);
                return;
              }
              setActiveTab(tab);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onOpenAutoPredictor={handleOpenAutoPredictor}
            onOpenTradeModal={() => handleOpenTrade(activeSymbol || 'AAPL')}
            onOpenAlertModal={() => {
              handleOpenAlertModal(activeSymbol || 'AAPL');
            }}
          />
        </div>
      </div>

      {/* Lazy-Loaded Modals */}
      <Suspense fallback={null}>
        {isAlertModalOpen && (
          <AlertModal
            symbol={activeSymbol}
            watchlistSymbols={watchlistSymbols}
            onClose={handleCloseAlertModal}
            onAlertCreated={(newAlert) => {
              setAlerts((prev) => [newAlert, ...prev]);
            }}
          />
        )}

        {isTradeModalOpen && (
          <TradeModal
            defaultSymbol={tradeTargetSymbol}
            portfolio={portfolio}
            user={user}
            onClose={handleCloseTradeModal}
            onTradeComplete={loadPortfolio}
            lockedAsset={lockedAsset}
          />
        )}

        {isAutoPredictorOpen && (
          <AutoPredictorModal
            isOpen={isAutoPredictorOpen}
            onClose={handleCloseAutoPredictor}
            onLockAsset={handleLockAsset}
            activeLockedAsset={lockedAsset}
            onSelectSymbol={handleSelectSymbolAndGoDashboard}
            onOpenTradeModal={handleOpenTrade}
          />
        )}

        {isAuthModalOpen && (
          <AuthModal
            onClose={handleCloseAuthModal}
            initialResetData={resetTokenData}
          />
        )}

        {isSecurityModalOpen && (
          <SecurityModal
            isOpen={isSecurityModalOpen}
            onClose={() => setIsSecurityModalOpen(false)}
          />
        )}

        {deepRecordModal.isOpen && (
          <StockDeepRecordModal
            isOpen={deepRecordModal.isOpen}
            symbol={deepRecordModal.symbol}
            initialItem={deepRecordModal.item}
            isInWatchlist={watchlistSymbols.includes(deepRecordModal.symbol || activeSymbol)}
            onToggleWatchlist={(sym) => handleToggleWatchlist(sym || activeSymbol)}
            onOpenAlertModal={(sym) => {
              handleCloseDeepRecord();
              handleOpenAlertModal(sym || activeSymbol);
            }}
            onOpenTradeModal={(sym) => {
              handleCloseDeepRecord();
              handleOpenTrade(sym || activeSymbol);
            }}
            onOpenWorkstationChart={(sym) => {
              handleCloseDeepRecord();
              if (sym) setActiveSymbol(sym);
              setActiveTab('dashboard');
            }}
            onClose={handleCloseDeepRecord}
          />
        )}

        {/* Floating AI Trading Advisor */}
        <AIAssistant
          activeSymbol={activeSymbol}
          onNavigate={(tab) => {
            const gated = ['watchlist-alerts', 'watchlist', 'alerts', 'portfolio', 'profile'].includes(tab);
            if (gated && !token) {
              setIsAuthModalOpen(true);
              return;
            }
            setActiveTab(tab);
            window.scrollTo({ top: 0, behavior: 'instant' });
          }}
          onOpenTrade={(sym) => handleOpenTrade(sym)}
          onOpenAutoPredictor={() => setIsAutoPredictorOpen(true)}
        />
      </Suspense>
    </div>
  );
}

export default App;
