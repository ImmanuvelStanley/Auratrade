import React, { useState, useEffect } from 'react';
import { Bell, Menu, Sun, Moon } from 'lucide-react';
import { useSocketNotifications } from '../context/SocketContext';
import { useTheme } from '../context/ThemeContext';
import { NotificationCenter } from './NotificationCenter';
import { BrandLogo } from './BrandLogo';
import { StockSearch } from './StockSearch';

function getCompactExchangeLabel() {
  try {
    const now = new Date();
    const check = (tz, openMin, closeMin) => {
      const fmt = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        weekday: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      });
      const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
      if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return false;
      const mins = (Number(parts.hour === '24' ? 0 : parts.hour) * 60) + Number(parts.minute || 0);
      return mins >= openMin && mins < closeMin;
    };
    const usOpen = check('America/New_York', 9 * 60 + 30, 16 * 60);
    const inOpen = check('Asia/Kolkata', 9 * 60 + 15, 15 * 60 + 30);
    if (usOpen && inOpen) return 'US & NSE Open';
    if (usOpen) return 'US Open';
    if (inOpen) return 'NSE Open';
    return 'Markets Closed';
  } catch {
    return 'System Status';
  }
}

export const Header = React.memo(function Header({
  onToggleSidebar,
  onSelectSymbol,
  onGoHome,
  onOpenStatus
}) {
  const { notifications, markAllNotificationsRead, connectionStatus, feedMode, isFeedStale } = useSocketNotifications();
  const { theme, toggleTheme } = useTheme();
  const [showNotifications, setShowNotifications] = useState(false);
  const [marketLabel, setMarketLabel] = useState(getCompactExchangeLabel);

  useEffect(() => {
    const id = setInterval(() => setMarketLabel(getCompactExchangeLabel()), 60000);
    return () => clearInterval(id);
  }, []);

  const unreadCount = notifications.filter(n => !n.read).length;

  const isOffline = connectionStatus === 'offline';
  const isReconnecting = connectionStatus === 'reconnecting' || isFeedStale;
  const isMarketClosed = !isOffline && !isReconnecting && marketLabel === 'Markets Closed';
  const statusTone = isOffline
    ? 'is-offline'
    : isReconnecting
      ? 'is-warn'
      : isMarketClosed
        ? 'is-closed'
        : 'is-online';
  const statusText = isOffline
    ? 'Offline'
    : isReconnecting
      ? 'Reconnecting'
      : marketLabel;
  const feedBadge = feedMode === 'live' ? 'Live' : feedMode === 'simulated' ? 'Sim' : '15m';

  const handleToggleNotifications = () => {
    const next = !showNotifications;
    setShowNotifications(next);
    if (next && unreadCount > 0 && markAllNotificationsRead) {
      markAllNotificationsRead();
    }
  };

  return (
    <header className="navbar">
      {/* Left Anchor: Brand Logo + Live Exchange Session Status Pill */}
      <div className="header-brand-group">
        <BrandLogo onClick={onGoHome} title="Return to homepage" />

        <span className="header-brand-divider" aria-hidden="true" />

        <button
          type="button"
          className={`header-status-pill ${statusTone}`}
          onClick={() => {
            if (onOpenStatus) {
              onOpenStatus();
            } else if (typeof window !== 'undefined') {
              window.location.href = '/status';
            }
          }}
          title={`Connection: ${connectionStatus} (${feedBadge} feed) • Click for System Status & Exchange Hours`}
          aria-label={`System status: ${statusText}`}
        >
          <span className="header-status-dot" />
          <span className="header-status-text">{statusText}</span>
        </button>
      </div>

      {/* Right Anchor: Global Search + Unified Utility Controls (Notifications, Theme, Mobile Menu) */}
      <div className="nav-actions">
        <StockSearch onSelectSymbol={onSelectSymbol} />

        <span className="header-nav-divider" aria-hidden="true" />

        <div className="header-controls-cluster">
          {/* Notification Bell */}
          <div style={{ position: 'relative' }} className="header-notification-container">
            <button
              type="button"
              className={`header-bell-btn${unreadCount > 0 ? ' has-unread' : ''}${showNotifications ? ' is-open' : ''}`}
              title="Market Intelligence, News & Triggered Alerts"
              aria-label={`Notifications (${unreadCount} unread)`}
              aria-expanded={showNotifications}
              onClick={handleToggleNotifications}
              id="header-notification-bell-btn"
            >
              <Bell size={16} strokeWidth={2.1} className="header-bell-icon" />
              {unreadCount > 0 && (
                <span className="notification-badge" aria-hidden="true">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {showNotifications && (
              <>
                {/* Dismissible Invisible Backdrop for Empty Area Clicking */}
                <div
                  className="notification-backdrop"
                  onClick={() => setShowNotifications(false)}
                  aria-label="Close notifications"
                  style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 2990,
                    background: 'transparent',
                    cursor: 'default'
                  }}
                />
                <NotificationCenter
                  onClose={() => setShowNotifications(false)}
                  onSelectSymbol={onSelectSymbol}
                />
              </>
            )}
          </div>

          {/* Quick Dark / Light Theme Switcher */}
          <button
            type="button"
            className="header-theme-toggle-btn"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to Warm Ivory Light Theme' : 'Switch to Obsidian & Gold Dark Theme'}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            id="header-theme-toggle-btn"
          >
            {theme === 'dark' ? <Sun size={16} strokeWidth={2.1} /> : <Moon size={16} strokeWidth={2.1} />}
          </button>

          {/* Mobile & Tablet Sidebar Drawer Button */}
          {onToggleSidebar && (
            <button
              type="button"
              className="btn-icon header-mobile-menu-btn"
              onClick={onToggleSidebar}
              title="Open Topics Menu"
              aria-label="Open Topics Navigation Drawer"
            >
              <Menu size={17} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
});
