import React, { createContext, useContext, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { soundFx } from '../utils/audio';
import { getAllClientQuotes, getClientQuote } from '../services/clientFallbackData';

const SocketContext = createContext(null);
const SocketActionsContext = createContext(null);
const SocketNotificationsContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, user } = useAuth();
  const socketRef = useRef(null);
  const quotesRef = useRef(getAllClientQuotes());
  const listenersRef = useRef(new Map());
  const activeAlertsRef = useRef([]);

  // Connection state: 'online' | 'reconnecting' | 'offline'
  const [connectionStatus, setConnectionStatus] = useState('online');
  const [feedMode, setFeedMode] = useState('delayed'); // 'live' | 'delayed' | 'simulated'
  const [isFeedStale, setIsFeedStale] = useState(false);
  const lastServerTickAtRef = useRef(Date.now());
  const [latencyMs, setLatencyMs] = useState(14);
  const [quotes, setQuotes] = useState(() => getAllClientQuotes());
  const [notifications, setNotifications] = useState([]);
  const [activeSubscriptions, setActiveSubscriptions] = useState(new Set());
  const activeSubscriptionsRef = useRef(new Set());
  const notificationsSyncBusyRef = useRef(false);

  const tokenRef = useRef(token);
  tokenRef.current = token;

  // Individual symbol subscription callback system
  const subscribeQuote = useCallback((symbol, callback) => {
    if (!symbol || !callback) return () => {};
    const sym = symbol.toUpperCase().trim();
    if (!listenersRef.current.has(sym)) {
      listenersRef.current.set(sym, new Set());
    }
    listenersRef.current.get(sym).add(callback);

    // Immediately invoke callback if we already have a cached quote
    const current = quotesRef.current[sym];
    if (current) {
      try { callback(current); } catch (_) {}
    }

    return () => {
      clearInterval(staleWatchdog);
      const set = listenersRef.current.get(sym);
      if (set) {
        set.delete(callback);
        if (set.size === 0) listenersRef.current.delete(sym);
      }
    };
  }, []);

  const getQuote = useCallback((symbol) => {
    if (!symbol) return null;
    const sym = symbol.toUpperCase().trim();
    return quotesRef.current[sym] || getClientQuote(sym) || null;
  }, []);

  // Fetch user active alerts so the client-side streaming engine can evaluate them in real-time
  useEffect(() => {
    if (!token) {
      activeAlertsRef.current = [];
      return;
    }
    let isCurrent = true;
    async function loadAlerts() {
      try {
        const res = await fetch('/api/alerts', {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json();
        if (isCurrent && data.success && Array.isArray(data.alerts)) {
          activeAlertsRef.current = data.alerts.filter(a => a.status === 'ACTIVE');
        }
      } catch (_) {}
    }
    loadAlerts();
    const interval = setInterval(loadAlerts, 15000);
    return () => {
      clearInterval(staleWatchdog);
      isCurrent = false;
      clearInterval(interval);
    };
  }, [token]);

  // Evaluate tick against active user alerts
  const checkAlertTriggers = useCallback((quote) => {
    if (!quote || !quote.symbol || !activeAlertsRef.current.length) return;
    const sym = quote.symbol.toUpperCase().trim();
    const currentPrice = quote.price;

    activeAlertsRef.current.forEach(alert => {
      if (alert.symbol !== sym || alert.status !== 'ACTIVE') return;

      const target = parseFloat(alert.targetPrice);
      const isAbove = alert.condition === 'ABOVE' && currentPrice >= target;
      const isBelow = alert.condition === 'BELOW' && currentPrice <= target;
      const chgPct = Number(quote.changePercent || 0);
      const isPctMove = alert.condition === 'PCT_CHANGE' && Math.abs(chgPct) >= target;

      if (isAbove || isBelow || isPctMove) {
        const condPhrase = alert.condition === 'PCT_CHANGE'
          ? `moved ${chgPct >= 0 ? '+' : ''}${chgPct.toFixed(2)}% (Threshold: ±${target.toFixed(2)}%)`
          : `has reached ${alert.condition === 'ABOVE' ? 'or exceeded' : 'or dropped below'} ${target.toFixed(2)} (Current: ${currentPrice.toFixed(2)})`;
        // Trigger alert notification
        const notif = {
          id: 'notif_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
          alertId: alert.id,
          title: `Price Alert: ${sym}`,
          message: `${sym} ${condPhrase}`,
          symbol: sym,
          price: currentPrice,
          condition: alert.condition,
          targetPrice: target,
          read: false,
          timestamp: new Date().toISOString()
        };

        // Suppress rapid duplicates within 60s
        alert.status = 'TRIGGERED';
        soundFx.playAlertChime();

        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification(notif.title, { body: notif.message, icon: '/favicon.ico' });
          } catch (_) {}
        }

        setNotifications(prev => [notif, ...prev]);

        // Sync triggered status cleanly with backend
        if (tokenRef.current) {
          fetch(`/api/alerts/${alert.id}/trigger`, {
            method: 'PATCH',
            headers: { Authorization: `Bearer ${tokenRef.current}` }
          }).catch(() => {});
        }
      }
    });
  }, []);

  // Dispatch incoming tick to memory, individual listeners, and global table batch
  const processQuoteTick = useCallback((quote) => {
    if (!quote || !quote.symbol) return;
    const sym = quote.symbol.toUpperCase().trim();

    // Store in memory ref
    quotesRef.current[sym] = quote;

    // Immediately notify individual symbol subscriber (e.g. LiveQuoteCard, StockChart)
    const listeners = listenersRef.current.get(sym);
    if (listeners) {
      listeners.forEach((cb) => {
        try { cb(quote); } catch (e) { console.error(e); }
      });
    }

    // Evaluate price alerts
    checkAlertTriggers(quote);
  }, [checkAlertTriggers]);

  // Dispatch external REST market snapshot ticks to symbol listeners without triggering global React re-renders
  const publishTicks = useCallback((items = []) => {
    if (!Array.isArray(items) || items.length === 0) return;
    items.forEach((raw) => {
      if (!raw || !raw.symbol || raw.price === undefined) return;
      const sym = String(raw.symbol).toUpperCase().trim();
      const existing = quotesRef.current[sym] || {};
      const mergedQuote = {
        ...existing,
        ...raw,
        symbol: sym,
        price: Number(raw.price),
        changePercent: raw.changePercent !== undefined ? Number(raw.changePercent) : (existing.changePercent ?? 0),
        timestamp: Date.now()
      };
      quotesRef.current[sym] = mergedQuote;
      const listeners = listenersRef.current.get(sym);
      if (listeners) {
        listeners.forEach((cb) => {
          try { cb(mergedQuote); } catch (_) {}
        });
      }
    });
  }, []);

  // Dual-Engine Real-Time Ingestion (WebSocket with Seamless Serverless Fallback)
  useEffect(() => {
    // Real-time transport selection:
    // - VITE_SOCKET_URL: connect to a dedicated always-on backend (e.g. frontend on Vercel, backend on Render)
    // - VITE_SAME_ORIGIN_SOCKET=true: frontend is served by the always-on backend itself (single Render service)
    // - dev: local backend on :5000
    // - otherwise (static/serverless hosting): REST polling only
    const explicitSocketUrl = import.meta.env.VITE_SOCKET_URL;
    const sameOriginSocket = String(import.meta.env.VITE_SAME_ORIGIN_SOCKET || '').toLowerCase() === 'true';
    const isDev = Boolean(import.meta.env.DEV);
    const shouldAttemptSocket = Boolean(explicitSocketUrl || sameOriginSocket || (isDev && !window.__FORCE_SERVERLESS__));

    let socket = null;
    let isSocketAlive = false;

    if (shouldAttemptSocket) {
      const socketUrl = explicitSocketUrl
        || (sameOriginSocket ? window.location.origin : `${window.location.protocol}//${window.location.hostname}:5000`);

      try {
        socket = io(socketUrl, {
          auth: { token: tokenRef.current },
          // Keep reconnecting forever with capped exponential backoff (production networks drop connections)
          reconnection: true,
          reconnectionAttempts: isDev ? 2 : Infinity,
          reconnectionDelay: 1000,
          reconnectionDelayMax: 15000,
          randomizationFactor: 0.5,
          timeout: isDev ? 2500 : 8000,
          transports: ['polling', 'websocket'],
          upgrade: true,
          withCredentials: true
        });

        socketRef.current = socket;

        socket.on('connect', () => {
          isSocketAlive = true;
          setConnectionStatus('online');

          if (tokenRef.current) {
            socket.emit('authenticate', { token: tokenRef.current });
          }

          const start = Date.now();
          socket.emit('ping-check', start, () => {
            setLatencyMs(Math.max(4, Date.now() - start));
          });

          if (activeSubscriptionsRef.current.size > 0) {
            socket.emit('subscribe-batch', Array.from(activeSubscriptionsRef.current));
          }
        });

        socket.on('disconnect', () => {
          isSocketAlive = false;
          setConnectionStatus('reconnecting');
        });

        socket.on('connect_error', () => {
          isSocketAlive = false;
          setConnectionStatus('reconnecting');
        });

        socket.on('price-update', (quote) => {
          lastServerTickAtRef.current = Date.now();
          setIsFeedStale(false);
          if (quote) {
            if (quote.isSimulated || quote.source === 'MarketEngine') setFeedMode('simulated');
            else if (quote.isDelayed || String(quote.source || '').includes('Delayed') || String(quote.source || '').includes('Yahoo')) setFeedMode('delayed');
            else setFeedMode('live');
          }
          processQuoteTick(quote);
          setQuotes(prev => ({ ...prev, [quote.symbol.toUpperCase().trim()]: quote }));
        });

        socket.on('alert-triggered', (notification) => {
          soundFx.playAlertChime();
          if ('Notification' in window && Notification.permission === 'granted') {
            new Notification(notification.title || 'Price Alert Triggered', {
              body: notification.message,
              icon: '/favicon.ico'
            });
          }
          setNotifications(prev => {
            const nid = notification.id || notification._id;
            const filtered = nid ? prev.filter((item) => (item.id || item._id) !== nid) : prev;
            return [{ ...notification, read: false }, ...filtered].slice(0, 30);
          });
        });

        socket.on('market-notification', (mktNotif) => {
          if (!mktNotif || !mktNotif.id) return;
          try {
            const dismissed = JSON.parse(sessionStorage.getItem('auratrade_dismissed_mkt_ids') || '[]');
            if (dismissed.includes(mktNotif.id)) return;
          } catch (_) {}
          setNotifications(prev => {
            const filtered = prev.filter((item) => (item.id || item._id) !== mktNotif.id);
            return [{ ...mktNotif, read: false }, ...filtered].slice(0, 30);
          });
        });
      } catch (err) {
        isSocketAlive = false;
      }
    } else {
      // Vercel Serverless Mode: Sockets not attempted, Serverless Live Stream active
      setConnectionStatus('online');
    }

    // High-Performance Serverless Live Ticks Poller (Active across Vercel & as backup for WebSocket)
    let isPollingBusy = false;
    let consecutivePollFailures = 0;

    const handleOffline = () => setConnectionStatus('offline');
    const handleOnline = () => {
      setConnectionStatus('reconnecting');
      pollLiveTicks();
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    const pollLiveTicks = async () => {
      if (isPollingBusy) return;
      isPollingBusy = true;
      const start = Date.now();

      try {
        const subList = Array.from(activeSubscriptionsRef.current);
        const query = subList.length > 0 ? `?symbols=${encodeURIComponent(subList.join(','))}` : '';
        const res = await fetch(`/api/stocks/live-ticks${query}`, {
          cache: 'no-store',
          headers: { 'Accept': 'application/json' }
        });

        if (res.ok) {
          const data = await res.json();
          if (data.success && data.ticks) {
            consecutivePollFailures = 0;
            setConnectionStatus('online');
            const measuredLatency = Math.max(6, Math.min(60, Date.now() - start));
            setLatencyMs(measuredLatency);

            const tickList = Object.values(data.ticks);
            if (tickList.length > 0) {
              lastServerTickAtRef.current = Date.now();
              setIsFeedStale(false);
              const hasLive = tickList.some((t) => t && !t.isSimulated && !t.isDelayed && t.source && t.source !== 'MarketEngine' && !String(t.source).includes('Yahoo'));
              const hasRealDelayed = tickList.some((t) => t && !t.isSimulated && t.source && t.source !== 'MarketEngine');
              setFeedMode(hasLive ? 'live' : hasRealDelayed ? 'delayed' : 'simulated');
            }

            // Batch notify and update
            tickList.forEach(tick => {
              processQuoteTick(tick);
            });

            setQuotes(prev => ({
              ...prev,
              ...data.ticks
            }));
          }
        } else {
          consecutivePollFailures += 1;
          if (!isSocketAlive) {
            setConnectionStatus(consecutivePollFailures >= 2 ? 'offline' : 'reconnecting');
          }
        }
      } catch (_) {
        consecutivePollFailures += 1;
        if (!isSocketAlive) {
          setConnectionStatus(consecutivePollFailures >= 2 ? 'offline' : 'reconnecting');
        }
      } finally {
        isPollingBusy = false;
      }
    };

    // Immediate first tick sync
    pollLiveTicks();
    const liveTicksInterval = setInterval(pollLiveTicks, 1800);
    const staleWatchdog = setInterval(() => {
      if (Date.now() - lastServerTickAtRef.current > 30000) {
        setIsFeedStale(true);
      }
    }, 5000);

    // Continuous Sub-Second Micro-Tick Animator (rotates cleanly across all workstation companies + indices)
    let microTickCursor = 0;
    const microTickInterval = setInterval(() => {
      const allKnownSymbols = Object.keys(quotesRef.current || {});
      const subSymbols = Array.from(activeSubscriptionsRef.current || []);
      const candidatePool = allKnownSymbols.length > 0
        ? allKnownSymbols
        : (subSymbols.length > 0 ? subSymbols : ['AAPL', 'NVDA', 'MSFT', 'GOLD', 'SILVER', 'NIFTY 50', 'S&P 500', 'NASDAQ', 'RELIANCE', 'TSLA']);

      if (candidatePool.length === 0) return;

      // Update a rolling slice (~14 assets per 700ms tick) + active focus subscriptions smoothly
      const sliceCount = Math.min(14, candidatePool.length);
      const batchSet = new Set();
      for (let i = 0; i < sliceCount; i++) {
        batchSet.add(candidatePool[(microTickCursor + i) % candidatePool.length]);
      }
      microTickCursor = (microTickCursor + sliceCount) % candidatePool.length;
      subSymbols.slice(0, 6).forEach((s) => batchSet.add(s));

      const updatedTicks = {};

      batchSet.forEach(sym => {
        const current = quotesRef.current[sym];
        if (!current || !current.price) return;

        const jitter = (Math.random() - 0.495) * 0.00035;
        let newPrice = parseFloat((current.price * (1 + jitter)).toFixed(2));
        if (newPrice === current.price) {
          newPrice = +(newPrice + (Math.random() > 0.5 ? 0.01 : -0.01)).toFixed(2);
        }
        newPrice = Math.max(0.01, newPrice);

        const prevClose = current.previousClose || current.price;
        const change = parseFloat((newPrice - prevClose).toFixed(2));
        const changePercent = prevClose > 0 ? parseFloat(((change / prevClose) * 100).toFixed(2)) : 0;
        const dir = newPrice > current.price ? 'up' : newPrice < current.price ? 'down' : (current.lastTickDirection || 'neutral');

        const updatedQuote = {
          ...current,
          price: newPrice,
          change,
          changePercent,
          dayHigh: Math.max(current.dayHigh || newPrice, newPrice),
          dayLow: Math.min(current.dayLow || newPrice, newPrice),
          lastTickDirection: dir,
          timestamp: Date.now()
        };

        processQuoteTick(updatedQuote);
        updatedTicks[sym] = updatedQuote;
      });

      if (Object.keys(updatedTicks).length > 0) {
        setQuotes(prev => ({ ...prev, ...updatedTicks }));
      }
    }, 2000);

    return () => {
      clearInterval(staleWatchdog);
      clearInterval(liveTicksInterval);
      clearInterval(microTickInterval);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);

      if (socket) {
        socket.off('connect');
        socket.off('disconnect');
        socket.off('connect_error');
        socket.off('price-update');
        socket.off('alert-triggered');
        socket.off('market-notification');
        try {
          socket.disconnect();
        } catch (_) {}
      }
    };
  }, [processQuoteTick]);

  // Sync token changes with active socket
  useEffect(() => {
    tokenRef.current = token;
    const socket = socketRef.current;
    if (socket && socket.connected) {
      socket.auth = { token };
      socket.emit('authenticate', { token });
    }
  }, [token]);

  // Request browser notification permission once
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  const getSessionIdSet = (key) => {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(key) || '[]');
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch (_) {
      return new Set();
    }
  };

  const saveSessionIdSet = (key, idSet) => {
    try {
      sessionStorage.setItem(key, JSON.stringify(Array.from(idSet).slice(-120)));
    } catch (_) {}
  };

  const fetchNotificationsFeed = useCallback(async ({ resetDismissed = false } = {}) => {
    if (notificationsSyncBusyRef.current) return;
    notificationsSyncBusyRef.current = true;
    try {
      if (resetDismissed) {
        try { sessionStorage.removeItem('auratrade_dismissed_mkt_ids'); } catch (_) {}
      }
      const focusList = Array.from(activeSubscriptionsRef.current).slice(0, 5);
      const focusQuery = focusList.length > 0 ? `?focus=${encodeURIComponent(focusList.join(','))}` : '';
      const headers = tokenRef.current ? { Authorization: `Bearer ${tokenRef.current}` } : {};
      const res = await fetch(`/api/alerts/notifications${focusQuery}`, { headers });
      const data = await res.json();
      if (data.success && Array.isArray(data.notifications)) {
        const dismissed = getSessionIdSet('auratrade_dismissed_mkt_ids');
        const readSet = getSessionIdSet('auratrade_read_mkt_ids');
        const prepared = data.notifications
          .filter((n) => !dismissed.has(n.id || n._id))
          .map((n) => {
            const nid = n.id || n._id;
            const isMarketFeed = n.kind === 'market' || n.kind === 'news' || String(nid || '').startsWith('mkt_');
            return {
              ...n,
              read: n.read || (isMarketFeed && readSet.has(nid))
            };
          });
        setNotifications(prepared);
      }
    } catch (err) {
      console.error('Failed to load market notifications:', err);
    } finally {
      notificationsSyncBusyRef.current = false;
    }
  }, []);

  // Fetch initial, periodic, and focus-triggered real Market + Alert notifications automatically
  useEffect(() => {
    fetchNotificationsFeed();
    const interval = setInterval(() => {
      fetchNotificationsFeed();
    }, 25000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        fetchNotificationsFeed();
      }
    };
    window.addEventListener('focus', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(staleWatchdog);
      clearInterval(interval);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [token, fetchNotificationsFeed]);

  const subscribe = useCallback((symbol) => {
    if (!symbol) return;
    const sym = symbol.toUpperCase().trim();
    setActiveSubscriptions((prev) => {
      const next = new Set(prev).add(sym);
      activeSubscriptionsRef.current = next;
      return next;
    });

    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('subscribe', sym);
    }

    // Immediately fetch quote if not already present
    if (!quotesRef.current[sym]) {
      fetch(`/api/stocks/quote/${encodeURIComponent(sym)}`)
        .then(res => res.json())
        .then(json => {
          if (json.success && json.data) {
            processQuoteTick(json.data);
            setQuotes(prev => ({ ...prev, [sym]: json.data }));
          }
        })
        .catch(() => {});
    }
  }, [processQuoteTick]);

  const unsubscribe = useCallback((symbol) => {
    if (!symbol) return;
    const sym = symbol.toUpperCase().trim();
    setActiveSubscriptions((prev) => {
      const next = new Set(prev);
      next.delete(sym);
      activeSubscriptionsRef.current = next;
      return next;
    });
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('unsubscribe', sym);
    }
  }, []);

  const subscribeBatch = useCallback((symbols) => {
    if (!Array.isArray(symbols)) return;
    const upperList = symbols.map(s => String(s).toUpperCase().trim());
    setActiveSubscriptions((prev) => {
      const next = new Set(prev);
      upperList.forEach(s => next.add(s));
      activeSubscriptionsRef.current = next;
      return next;
    });
    if (socketRef.current && socketRef.current.connected) {
      socketRef.current.emit('subscribe-batch', upperList);
    }
  }, []);

  const unsubscribeBatch = useCallback((symbols) => {
    if (!Array.isArray(symbols)) return;
    const upperList = symbols.map(s => String(s).toUpperCase().trim());
    setActiveSubscriptions((prev) => {
      const next = new Set(prev);
      upperList.forEach(s => next.delete(s));
      activeSubscriptionsRef.current = next;
      return next;
    });
    if (socketRef.current && socketRef.current.connected) {
      upperList.forEach(sym => socketRef.current.emit('unsubscribe', sym));
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const readSet = getSessionIdSet('auratrade_read_mkt_ids');
    setNotifications((prev) =>
      prev.map((n) => {
        const nid = n.id || n._id;
        if (nid) readSet.add(nid);
        return { ...n, read: true };
      })
    );
    saveSessionIdSet('auratrade_read_mkt_ids', readSet);
    try {
      if (token) {
        await fetch('/api/alerts/notifications/read', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` }
        });
      }
    } catch (_) {}
  }, [token]);

  const clearNotifications = useCallback(async () => {
    const dismissed = getSessionIdSet('auratrade_dismissed_mkt_ids');
    setNotifications((prev) => {
      prev.forEach((n) => {
        const nid = n.id || n._id;
        if (nid && (n.kind === 'market' || n.kind === 'news' || String(nid).startsWith('mkt_'))) {
          dismissed.add(nid);
        }
      });
      saveSessionIdSet('auratrade_dismissed_mkt_ids', dismissed);
      return [];
    });
    try {
      if (token) {
        await fetch('/api/alerts/notifications', {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        });
      }
    } catch (e) {
      console.error('Failed to clear notifications:', e);
    }
  }, [token]);

  const dismissNotification = useCallback(async (id) => {
    if (id && String(id).startsWith('mkt_')) {
      const dismissed = getSessionIdSet('auratrade_dismissed_mkt_ids');
      dismissed.add(id);
      saveSessionIdSet('auratrade_dismissed_mkt_ids', dismissed);
    }
    setNotifications((prev) => prev.filter(n => (n.id || n._id) !== id));
    try {
      if (token && id && !String(id).startsWith('mkt_')) {
        await fetch(`/api/alerts/notifications/${id}`, {
          method: 'DELETE',
          headers: { Authorization: `Bearer ${token}` }
        });
      }
    } catch (e) {
      console.error('Failed to dismiss notification:', e);
    }
  }, [token]);

  const actionsValue = useMemo(() => ({
    getQuote,
    subscribeQuote,
    subscribe,
    unsubscribe,
    subscribeBatch,
    unsubscribeBatch,
    clearNotifications,
    dismissNotification,
    markAllNotificationsRead,
    refreshMarketNotifications: fetchNotificationsFeed,
    publishTicks
  }), [
    getQuote,
    subscribeQuote,
    subscribe,
    unsubscribe,
    subscribeBatch,
    unsubscribeBatch,
    clearNotifications,
    dismissNotification,
    markAllNotificationsRead,
    fetchNotificationsFeed,
    publishTicks
  ]);

  const notificationsValue = useMemo(() => ({
    connectionStatus,
    feedMode,
    isFeedStale,
    notifications,
    setNotifications,
    clearNotifications,
    dismissNotification,
    markAllNotificationsRead,
    refreshMarketNotifications: fetchNotificationsFeed
  }), [connectionStatus, feedMode, isFeedStale, notifications, clearNotifications, dismissNotification, markAllNotificationsRead, fetchNotificationsFeed]);

  const contextValue = useMemo(() => ({
    socket: socketRef.current,
    connectionStatus,
    feedMode,
    isFeedStale,
    latencyMs,
    quotes,
    getQuote,
    subscribeQuote,
    notifications,
    setNotifications,
    subscribe,
    unsubscribe,
    subscribeBatch,
    unsubscribeBatch,
    clearNotifications,
    dismissNotification,
    markAllNotificationsRead,
    refreshMarketNotifications: fetchNotificationsFeed,
    publishTicks
  }), [
    connectionStatus,
    latencyMs,
    quotes,
    getQuote,
    subscribeQuote,
    notifications,
    subscribe,
    unsubscribe,
    subscribeBatch,
    clearNotifications,
    dismissNotification,
    markAllNotificationsRead,
    fetchNotificationsFeed,
    publishTicks
  ]);

  return (
    <SocketActionsContext.Provider value={actionsValue}>
      <SocketNotificationsContext.Provider value={notificationsValue}>
        <SocketContext.Provider value={contextValue}>
          {children}
        </SocketContext.Provider>
      </SocketNotificationsContext.Provider>
    </SocketActionsContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used within a SocketProvider');
  return ctx;
}

export function useSocketNotifications() {
  const ctx = useContext(SocketNotificationsContext);
  if (!ctx) throw new Error('useSocketNotifications must be used within a SocketProvider');
  return ctx;
}

// Stable zero-rerender context hook for components that subscribe to specific symbols via subscribeQuote
export function useLiveTickerActions() {
  const ctx = useContext(SocketActionsContext);
  if (!ctx) throw new Error('useLiveTickerActions must be used within a SocketProvider');
  return ctx;
}

// Ultra high-performance hook that triggers updates ONLY when this specific symbol changes
export function useSocketQuote(symbol) {
  const actions = useContext(SocketActionsContext);
  const getQuote = actions?.getQuote;
  const subscribeQuote = actions?.subscribeQuote;

  const sym = symbol ? symbol.toUpperCase().trim() : '';
  const [quote, setQuote] = useState(() => (getQuote ? getQuote(sym) : null));

  useEffect(() => {
    if (!sym) return;
    const initial = getQuote ? getQuote(sym) : null;
    if (initial) setQuote(initial);

    if (subscribeQuote) {
      return subscribeQuote(sym, (newQuote) => {
        setQuote(newQuote);
      });
    }
  }, [sym, subscribeQuote, getQuote]);

  return quote;
}
