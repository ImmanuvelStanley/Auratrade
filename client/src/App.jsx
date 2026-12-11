import React, { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { useAuth } from './context/AuthContext';
import { useLiveTickerActions } from './context/SocketContext';
import { useWorkstationPrefs, readWorkstationPrefs } from './utils/workstationPrefs';
import { Header } from './components/Header';
import { MarketRibbon } from './components/MarketRibbon';
import { Footer } from './components/Footer';
import { LegalDocumentView } from './components/LegalDocumentView';
import { CookieConsent } from './components/CookieConsent';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopicSidebar } from './components/TopicSidebar';
import { OpeningReveal } from './components/OpeningReveal';
import { LiveQuoteCard } from './components/LiveQuoteCard';
import { WatchlistTable } from './components/WatchlistTable';
import { QuickTradeWidget } from './components/QuickTradeWidget';
import { OrderBookDepthWidget } from './components/OrderBookDepthWidget';

const loadAllCompaniesMarket = () => import('./components/AllCompaniesMarket');
const loadStockChart = () => import('./components/StockChart');
const loadPortfolioView = () => import('./components/PortfolioView');
const loadMarketPredictionCard = () => import('./components/MarketPredictionCard');
const loadUserProfile = () => import('./components/UserProfile');
const loadNSEIndiaMarketDesk = () => import('./components/NSEIndiaMarketDesk');
const loadGlobalIndicesDesk = () => import('./components/GlobalIndicesDesk');
const loadGoldSilverMarketDesk = () => import('./components/GoldSilverMarketDesk');
const loadNewsCalendarDesk = () => import('./components/NewsCalendarDesk');
const loadOptionsChainDesk = () => import('./components/OptionsChainDesk');
const loadBacktestReplayDesk = () => import('./components/BacktestReplayDesk');
const loadMultiChartWorkspace = () => import('./components/MultiChartWorkspace');
const loadSystemStatusView = () => import('./components/SystemStatusView');
const loadWatchlistAlertsHub = () => import('./components/WatchlistAlertsHub');
const loadStockDeepRecord = () => import('./components/StockDeepRecordModal');

const loadAIAssistant = () => import('./components/AIAssistant');
const loadAlertModal = () => import('./components/AlertModal');
const loadTradeModal = () => import('./components/TradeModal');
const loadAuthModal = () => import('./components/AuthModal');
const loadAutoPredictorModal = () => import('./components/AutoPredictorModal');
const loadSecurityModal = () => import('./components/SecurityModal');

const TOPIC_PREFETCHERS = {
  'all-markets': loadAllCompaniesMarket,
  dashboard: () => { loadStockChart(); loadMarketPredictionCard(); },
  'gold-silver': loadGoldSilverMarketDesk,
  'news-calendar': loadNewsCalendarDesk,
  'options-chain': loadOptionsChainDesk,
  'backtest-lab': loadBacktestReplayDesk,
  'nse-india': loadNSEIndiaMarketDesk,
  'global-indices': loadGlobalIndicesDesk,
  'watchlist-alerts': loadWatchlistAlertsHub,
  portfolio: loadPortfolioView,
  profile: loadUserProfile
};
const prefetchTopicChunks = (topicId) => {
  const loader = TOPIC_PREFETCHERS[topicId];
  if (loader) {
    try { loader(); } catch {}
  }
};

const AllCompaniesMarket = lazyWithRetry(loadAllCompaniesMarket, 'AllCompaniesMarket');
const StockChart = lazyWithRetry(loadStockChart, 'StockChart');
const PortfolioView = lazyWithRetry(loadPortfolioView, 'PortfolioView');
const MarketPredictionCard = lazyWithRetry(loadMarketPredictionCard, 'MarketPredictionCard');
const UserProfile = lazyWithRetry(loadUserProfile, 'UserProfile');
const NSEIndiaMarketDesk = lazyWithRetry(loadNSEIndiaMarketDesk, 'NSEIndiaMarketDesk');
const GlobalIndicesDesk = lazyWithRetry(loadGlobalIndicesDesk, 'GlobalIndicesDesk');
const GoldSilverMarketDesk = lazyWithRetry(loadGoldSilverMarketDesk, 'GoldSilverMarketDesk');
const NewsCalendarDesk = lazyWithRetry(loadNewsCalendarDesk, 'NewsCalendarDesk');
const OptionsChainDesk = lazyWithRetry(loadOptionsChainDesk, 'OptionsChainDesk');
const BacktestReplayDesk = lazyWithRetry(loadBacktestReplayDesk, 'BacktestReplayDesk');
const MultiChartWorkspace = lazyWithRetry(loadMultiChartWorkspace, 'MultiChartWorkspace');
const SystemStatusView = lazyWithRetry(loadSystemStatusView, 'SystemStatusView');
const WatchlistAlertsHub = lazyWithRetry(loadWatchlistAlertsHub, 'WatchlistAlertsHub');
const StockDeepRecordModal = lazyWithRetry(loadStockDeepRecord, 'StockDeepRecordModal');
const StockDeepRecordSection = lazyWithRetry(loadStockDeepRecord, 'StockDeepRecordSection');

const AIAssistant = lazyWithRetry(loadAIAssistant, 'AIAssistant');
const AlertModal = lazyWithRetry(loadAlertModal, 'AlertModal');
const TradeModal = lazyWithRetry(loadTradeModal, 'TradeModal');
const AuthModal = lazyWithRetry(loadAuthModal, 'AuthModal');
const AutoPredictorModal = lazyWithRetry(loadAutoPredictorModal, 'AutoPredictorModal');
const SecurityModal = lazyWithRetry(loadSecurityModal, 'SecurityModal');

const VALID_URL_TABS = new Set([
  'all-markets',
  'dashboard',
  'gold-silver',
  'news-calendar',
  'options-chain',
  'backtest-lab',
  'nse-india',
  'global-indices',
  'watchlist-alerts',
  'watchlist',
  'alerts',
  'portfolio',
  'profile'
]);

const SHORTCUT_ITEMS = [
  { keys: ['/', 'Ctrl + K'], label: 'Focus Global Symbol & Asset Search' },
  { keys: ['?'], label: 'Toggle Keyboard Shortcuts Guide' },
  { keys: ['Esc'], label: 'Close Active Modal, Drawer, or Search Dropdown' },
  { keys: ['Alt + 1'], label: 'Jump to All Companies Market' },
  { keys: ['Alt + 2'], label: 'Jump to Workstation Terminal' },
  { keys: ['Alt + 3'], label: 'Jump to NSE Indian Market' },
  { keys: ['Alt + 4'], label: 'Jump to Global Major Indices' },
  { keys: ['Alt + 5'], label: 'Jump to Gold & Silver Market' }
];

export function App() {
  const { user, token } = useAuth();
  const { subscribe, unsubscribe, subscribeBatch } = useLiveTickerActions();
  const workstationPrefs = useWorkstationPrefs(user?.id);
  const lastLandingAppliedUserRef = useRef(null);
  const isPopstateSyncRef = useRef(false);

  const hasAppliedInitialUrlHistoryRef = useRef(false);

  const resolveLegalRouteFromPath = () => {
    try {
      const p = String(window.location.pathname || '').replace(/\/+$/, '').toLowerCase();
      if (p === '/privacy') return 'privacy';
      if (p === '/terms') return 'terms';
      if (p === '/disclaimer') return 'disclaimer';
      if (p === '/status') return 'status';
      return null;
    } catch {
      return null;
    }
  };
  const [standaloneLegalDoc, setStandaloneLegalDoc] = useState(resolveLegalRouteFromPath);

  useEffect(() => {
    const onPopState = () => setStandaloneLegalDoc(resolveLegalRouteFromPath());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleNavigateLegalDoc = useCallback((docKey) => {
    const nextPath = docKey ? `/${docKey}` : '/';
    try {
      window.history.pushState({}, '', nextPath);
    } catch {}
    setStandaloneLegalDoc(docKey || null);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);

  const [initialUrlParams] = useState(() => {
    try {
      const p = new URLSearchParams(window.location.search);
      const rawTab = p.get('tab');
      const rawSym = p.get('symbol');
      const hasReset = p.get('action') === 'reset-password' || p.get('token') || p.get('resetToken');
      return {
        tab: !hasReset && rawTab && VALID_URL_TABS.has(rawTab) ? rawTab : null,
        symbol: !hasReset && rawSym ? rawSym.toUpperCase().trim().slice(0, 20) : null
      };
    } catch {
      return { tab: null, symbol: null };
    }
  });

  const [activeTab, setActiveTabState] = useState(() => initialUrlParams.tab || (initialUrlParams.symbol ? 'dashboard' : 'all-markets')); // 'all-markets' | 'dashboard' | 'gold-silver' | 'watchlist' | 'alerts' | 'portfolio' | 'profile' | 'nse-india' | 'global-indices'
  const [visitedTabs, setVisitedTabs] = useState(() => {
    const startTab = initialUrlParams.tab || (initialUrlParams.symbol ? 'dashboard' : 'all-markets');
    const normalized = (startTab === 'watchlist' || startTab === 'alerts') ? 'watchlist-alerts' : startTab;
    return new Set(['all-markets', normalized]);
  });
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [workstationLayout, setWorkstationLayout] = useState('single'); // 'single' | 'split' | 'quad'

  // Synchronously mark target tab visited on navigation so content renders on Frame 0 with zero empty flash
  const setActiveTab = useCallback((nextTab) => {
    const normalized = (nextTab === 'watchlist' || nextTab === 'alerts') ? 'watchlist-alerts' : nextTab;
    setVisitedTabs((prev) => {
      if (prev.has(normalized)) return prev;
      const next = new Set(prev);
      next.add(normalized);
      return next;
    });
    setActiveTabState(nextTab);
  }, []);

  // Pre-warm lazy modal chunks cleanly on idle after initial paint
  useEffect(() => {
    const warmModals = () => {
      [loadAIAssistant, loadAlertModal, loadTradeModal, loadAuthModal, loadAutoPredictorModal, loadSecurityModal].forEach((fn) => {
        try { fn().catch(() => {}); } catch (e) {}
      });
    };
    const timer = typeof window !== 'undefined' && 'requestIdleCallback' in window
      ? window.requestIdleCallback(warmModals, { timeout: 600 })
      : setTimeout(warmModals, 250);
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

  // Honor saved defaultLandingTab when a returning signed-in user opens the root URL without an explicit ?tab/?symbol
  useEffect(() => {
    if (standaloneLegalDoc) return;
    if (!user?.id) {
      lastLandingAppliedUserRef.current = null;
      return;
    }
    if (lastLandingAppliedUserRef.current === user.id) return;
    lastLandingAppliedUserRef.current = user.id;
    if (initialUrlParams.tab || initialUrlParams.symbol) return;
    try {
      const savedRaw = localStorage.getItem(`trader_workstation_prefs_${user.id}`);
      if (savedRaw) {
        const saved = readWorkstationPrefs(user.id);
        const validTabs = ['all-markets', 'dashboard', 'gold-silver', 'nse-india', 'global-indices', 'news-calendar', 'options-chain', 'portfolio', 'watchlist', 'alerts'];
        if (saved.defaultLandingTab && validTabs.includes(saved.defaultLandingTab) && saved.defaultLandingTab !== 'all-markets') {
          setActiveTab(saved.defaultLandingTab);
        }
      }
    } catch (e) {}
  }, [standaloneLegalDoc, user?.id, initialUrlParams.tab, initialUrlParams.symbol, setActiveTab]);

  // Never leave the workspace empty if an auth-gated tab is open after session expiry on reload
  useEffect(() => {
    const gated = ['watchlist-alerts', 'watchlist', 'alerts', 'portfolio', 'profile'].includes(activeTab);
    if (gated && !token) {
      setActiveTab('all-markets');
    }
  }, [activeTab, token, setActiveTab]);

  // When switching tabs, immediately realign scroll to top without delay
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  // Close mobile sidebar drawer & shortcuts overlay on Escape + global ? / Alt+1..5 shortcuts
  useEffect(() => {
    if (standaloneLegalDoc) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (isShortcutsOpen) setIsShortcutsOpen(false);
        if (isMobileSidebarOpen) setIsMobileSidebarOpen(false);
        return;
      }
      const tag = (document.activeElement?.tagName || '').toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable;
      if (isTyping) return;

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
      } else if (e.altKey && ['1', '2', '3', '4', '5'].includes(e.key)) {
        e.preventDefault();
        const tabMap = { '1': 'all-markets', '2': 'dashboard', '3': 'nse-india', '4': 'global-indices', '5': 'gold-silver' };
        setActiveTab(tabMap[e.key]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [standaloneLegalDoc, isMobileSidebarOpen, isShortcutsOpen, setActiveTab]);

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
  const [activeSymbol, setActiveSymbol] = useState(() => initialUrlParams.symbol || 'AAPL');

  // Sync URL query params (?tab=...&symbol=...) & honor browser Back/Forward (popstate)
  useEffect(() => {
    const handlePopState = () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const tabParam = params.get('tab');
        const symParam = params.get('symbol');
        isPopstateSyncRef.current = true;
        if (symParam) setActiveSymbol(symParam.toUpperCase().trim());
        if (tabParam && VALID_URL_TABS.has(tabParam)) {
          const gated = ['watchlist-alerts', 'watchlist', 'alerts', 'portfolio', 'profile'].includes(tabParam);
          setActiveTab(gated && !token ? 'all-markets' : tabParam);
        } else {
          setActiveTab('all-markets');
        }
      } catch {}
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [token, setActiveTab]);

  useEffect(() => {
    if (standaloneLegalDoc) return;
    try {
      const currentParams = new URLSearchParams(window.location.search);
      if (currentParams.get('action') === 'reset-password' || currentParams.get('token') || currentParams.get('resetToken')) {
        return;
      }
      const nextParams = new URLSearchParams();
      if (activeTab && activeTab !== 'all-markets') {
        nextParams.set('tab', activeTab);
      }
      if (activeSymbol && (activeTab === 'dashboard' || activeSymbol !== 'AAPL')) {
        nextParams.set('symbol', activeSymbol);
      }
      // Preserve active screener filters across reloads when on all-markets (including shared Filter Studio params)
      if (activeTab === 'all-markets') {
        ['sq', 'region', 'tier', 'sector', 'preset', 'maxPe', 'minDiv', 'rsi', 'formula', 'minRoe', 'maxDe', 'maxPb', 'minGr', 'minPx', 'maxPx', 'perf', 'r52', 'minUp', 'rating', 'risk'].forEach((k) => {
          const val = currentParams.get(k);
          if (val) nextParams.set(k, val);
        });
      }
      const nextSearch = nextParams.toString();
      const targetUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ''}${window.location.hash || ''}`;
      const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash || ''}`;
      if (targetUrl !== currentUrl) {
        if (!hasAppliedInitialUrlHistoryRef.current || isPopstateSyncRef.current) {
          window.history.replaceState(null, '', targetUrl);
        } else {
          window.history.pushState(null, '', targetUrl);
        }
      }
      hasAppliedInitialUrlHistoryRef.current = true;
      isPopstateSyncRef.current = false;
    } catch {}
  }, [standaloneLegalDoc, activeTab, activeSymbol]);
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
    if (standaloneLegalDoc) return;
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
  }, [standaloneLegalDoc, token, user?.id, loadWatchlist, loadAlerts, loadPortfolio]);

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
    const targetSym = typeof sym === 'string' && sym.trim() ? sym.trim() : activeSymbol;
    setTradeTargetSymbol(targetSym);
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

  if (standaloneLegalDoc === 'status') {
    return (
      <Suspense fallback={<div className="glass-card" style={{ padding: '2rem', margin: '2rem auto', maxWidth: '720px', textAlign: 'center', color: 'var(--text-muted)' }}>Loading System Status…</div>}>
        <SystemStatusView
          onBack={() => handleNavigateLegalDoc(null)}
          onNavigateDoc={handleNavigateLegalDoc}
        />
      </Suspense>
    );
  }

  if (standaloneLegalDoc) {
    return (
      <LegalDocumentView
        docType={standaloneLegalDoc}
        onNavigateDoc={handleNavigateLegalDoc}
        onBackHome={() => handleNavigateLegalDoc(null)}
      />
    );
  }

  return (
    <div className="app-container">
      <a href="#main-content" className="skip-to-content-link">
        Skip to main content
      </a>
      {/* Non-blocking Kinetic Split-Horizon Brand Entrance */}
      <OpeningReveal />

      {/* Top Navigation */}
      <Header
        onToggleSidebar={handleToggleMobileSidebar}
        onSelectSymbol={handleSelectSymbolAndGoDashboard}
        onGoHome={handleGoHome}
        onOpenStatus={() => handleNavigateLegalDoc('status')}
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
          <main id="main-content" tabIndex={-1} className="main-content">
            <Suspense fallback={<div className="glass-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading workstation module...</div>}>
            {/* Keep-alive visited desk containers for instant 0ms synchronous switching with isolated ErrorBoundaries */}
            {(activeTab === 'dashboard' || visitedTabs.has('dashboard')) && (
                <div style={{ display: activeTab === 'dashboard' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <div className="motion-entry" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%', maxWidth: '100%', boxSizing: 'border-box', minWidth: 0 }}>
                      {workstationLayout !== 'single' ? (
                        <MultiChartWorkspace
                          layout={workstationLayout}
                          activeSymbol={activeSymbol}
                          onChangeLayout={setWorkstationLayout}
                          onMaximizeSymbol={handleSelectSymbol}
                          onOpenTradeModal={handleOpenTrade}
                        />
                      ) : (
                      /* Upper Workstation Row: Charting Mainstage (Left) + Trading Desk Sidebar (Right) */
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
                            transactions={portfolio?.transactions || []}
                            isActive={activeTab === 'dashboard'}
                            workstationLayout={workstationLayout}
                            onChangeWorkstationLayout={setWorkstationLayout}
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
                      )}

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

              {(activeTab === 'all-markets' || visitedTabs.has('all-markets')) && (
                <div style={{ display: activeTab === 'all-markets' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <AllCompaniesMarket
                      isActive={activeTab === 'all-markets'}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                      onOpenDeepRecord={handleOpenDeepRecord}
                      onOpenTradeModal={handleOpenTrade}
                      onOpenAlertModal={handleOpenAlertModal}
                      onOpenAutoPredictor={handleOpenAutoPredictor}
                      onNavigateTab={(tab) => {
                        const gated = ['watchlist-alerts', 'watchlist', 'alerts', 'portfolio', 'profile'].includes(tab);
                        if (gated && !token) {
                          setIsAuthModalOpen(true);
                          return;
                        }
                        setActiveTab(tab);
                      }}
                      watchlistSymbols={watchlistSymbols}
                      onAddToWatchlist={handleAddToWatchlist}
                      onRemoveFromWatchlist={handleRemoveFromWatchlist}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {(activeTab === 'gold-silver' || visitedTabs.has('gold-silver')) && (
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

              {token && (activeTab === 'watchlist-alerts' || activeTab === 'watchlist' || activeTab === 'alerts' || visitedTabs.has('watchlist-alerts')) && (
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

              {token && (activeTab === 'portfolio' || visitedTabs.has('portfolio')) && (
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

              {token && (activeTab === 'profile' || visitedTabs.has('profile')) && (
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

              {(activeTab === 'nse-india' || visitedTabs.has('nse-india')) && (
                <div style={{ display: activeTab === 'nse-india' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <NSEIndiaMarketDesk
                      isActive={activeTab === 'nse-india'}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {(activeTab === 'global-indices' || visitedTabs.has('global-indices')) && (
                <div style={{ display: activeTab === 'global-indices' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <GlobalIndicesDesk
                      isActive={activeTab === 'global-indices'}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {(activeTab === 'news-calendar' || visitedTabs.has('news-calendar')) && (
                <div style={{ display: activeTab === 'news-calendar' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <NewsCalendarDesk
                      isActive={activeTab === 'news-calendar'}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                      onOpenTradeModal={handleOpenTrade}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {(activeTab === 'options-chain' || visitedTabs.has('options-chain')) && (
                <div style={{ display: activeTab === 'options-chain' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <OptionsChainDesk
                      defaultSymbol={activeSymbol || 'NVDA'}
                      isActive={activeTab === 'options-chain'}
                      onSelectSymbol={handleSelectSymbolAndGoDashboard}
                      onOpenTradeModal={handleOpenTrade}
                    />
                  </ErrorBoundary>
                </div>
              )}

              {(activeTab === 'backtest-lab' || visitedTabs.has('backtest-lab')) && (
                <div style={{ display: activeTab === 'backtest-lab' ? 'block' : 'none' }}>
                  <ErrorBoundary>
                    <BacktestReplayDesk
                      defaultSymbol={activeSymbol || 'NVDA'}
                      isActive={activeTab === 'backtest-lab'}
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
            onNavigateDoc={handleNavigateLegalDoc}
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

      {isShortcutsOpen && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Keyboard Shortcuts"
          onClick={() => setIsShortcutsOpen(false)}
        >
          <div
            className="modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: '460px', width: '92vw', padding: '1.25rem 1.4rem' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                  Keyboard Shortcuts & Hotkeys
                </h3>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  Navigate markets and launch tools cleanly from your keyboard
                </p>
              </div>
              <button
                type="button"
                className="btn-icon"
                onClick={() => setIsShortcutsOpen(false)}
                aria-label="Close Keyboard Shortcuts"
              >
                ×
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {SHORTCUT_ITEMS.map((item) => (
                <div
                  key={item.label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                    padding: '0.52rem 0.7rem',
                    borderRadius: '8px',
                    background: 'var(--bg-subtle)',
                    border: '1px solid var(--border-subtle)'
                  }}
                >
                  <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 500 }}>{item.label}</span>
                  <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                    {item.keys.map((k) => (
                      <kbd
                        key={k}
                        style={{
                          padding: '0.18rem 0.48rem',
                          borderRadius: '5px',
                          background: 'var(--bg-card)',
                          border: '1px solid var(--border-medium)',
                          fontFamily: 'var(--font-mono)',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          color: 'var(--text-primary)'
                        }}
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
      <CookieConsent />
    </div>
  );
}

export default App;
