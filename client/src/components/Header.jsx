import React, { useState } from 'react';
import { Bell, Menu } from 'lucide-react';
import { useSocketNotifications } from '../context/SocketContext';
import { NotificationCenter } from './NotificationCenter';
import { BrandLogo } from './BrandLogo';
import { StockSearch } from './StockSearch';

export const Header = React.memo(function Header({
  onToggleSidebar,
  onSelectSymbol,
  onGoHome
}) {
  const { notifications, markAllNotificationsRead, connectionStatus, feedMode, isFeedStale } = useSocketNotifications();
  const [showNotifications, setShowNotifications] = useState(false);

  const unreadCount = notifications.filter(n => !n.read).length;

  const feedStatusBadge = (() => {
    if (connectionStatus === 'offline') {
      return { label: 'Offline', tone: 'bear', title: 'Browser is offline — prices are paused.' };
    }
    if (connectionStatus === 'reconnecting') {
      return { label: 'Reconnecting', tone: 'amber', title: 'Reconnecting to real-time market stream...' };
    }
    if (isFeedStale) {
      return { label: 'Stale', tone: 'amber', title: 'No fresh server ticks received in over 30 seconds — prices may be stale.' };
    }
    if (feedMode === 'live') {
      return { label: 'Live', tone: 'bull', title: 'Real-time licensed market data feed connected.' };
    }
    if (feedMode === 'delayed') {
      return { label: 'Delayed', tone: 'amber', title: 'Quotes are delayed (~15 min). Configure FINNHUB_API_KEY or TWELVEDATA_API_KEY for real-time ticks.' };
    }
    return { label: 'Demo Feed', tone: 'muted', title: 'Simulated demo feed active (no live market provider connected).' };
  })();

  const feedToneStyles =
    feedStatusBadge.tone === 'bull'
      ? { bg: 'rgba(16, 185, 129, 0.12)', color: 'var(--text-bull)', border: 'rgba(16, 185, 129, 0.34)', dot: '#10b981' }
      : feedStatusBadge.tone === 'bear'
        ? { bg: 'var(--bear-red-bg)', color: 'var(--text-bear)', border: 'rgba(244, 63, 94, 0.36)', dot: '#f43f5e' }
        : feedStatusBadge.tone === 'amber'
          ? { bg: 'rgba(245, 158, 11, 0.13)', color: 'var(--text-amber)', border: 'rgba(245, 158, 11, 0.36)', dot: '#f59e0b' }
          : { bg: 'var(--bg-subtle)', color: 'var(--text-muted)', border: 'var(--border-subtle)', dot: '#94a3b8' };

  const handleToggleNotifications = () => {
    setShowNotifications((prev) => {
      const next = !prev;
      if (next && unreadCount > 0 && markAllNotificationsRead) {
        markAllNotificationsRead();
      }
      return next;
    });
  };

  return (
    <header className="navbar">
      {/* Brand Modern Geometric Logo (Always cleanly anchored top-left) */}
      <BrandLogo onClick={onGoHome} title="Return to homepage" />

      {/* Navigation Actions */}
      <div className="nav-actions">
        {/* Global Live Asset Search */}
        <StockSearch onSelectSymbol={onSelectSymbol} />

        {/* Quick Utility Control Icons (Feed Status, Notifications, Mobile Topics Drawer) */}
        <div className="header-controls-cluster">
          <span
            role="status"
            aria-live="polite"
            className="status-pill header-feed-status-pill font-mono"
            title={feedStatusBadge.title}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.67rem',
              fontWeight: 700,
              padding: '0.2rem 0.55rem',
              borderRadius: '9999px',
              background: feedToneStyles.bg,
              color: feedToneStyles.color,
              border: `1px solid ${feedToneStyles.border}`,
              whiteSpace: 'nowrap'
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: feedToneStyles.dot,
                flexShrink: 0
              }}
            />
            <span>{feedStatusBadge.label}</span>
          </span>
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
              <Bell size={18} strokeWidth={2.2} className="header-bell-icon" />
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

          {/* Mobile & Tablet Sidebar Drawer Button (Cleanly grouped on top-right controls) */}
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
