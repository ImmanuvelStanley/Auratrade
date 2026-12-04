import React from 'react';

export function BrandLogo({
  size = 'normal',
  showBadge = true,
  layout = 'horizontal',
  subtitle,
  className = '',
  onClick,
  title
}) {
  const isLarge = size === 'large' || size === 'portal';
  const isVertical = layout === 'vertical';

  const emblemSize = isLarge ? 56 : 46;
  const svgSize = isLarge ? 38 : 32;
  const wordmarkSize = isLarge ? '1.85rem' : '1.58rem';
  const subtextSize = isLarge ? '0.72rem' : '0.66rem';

  const isClickable = Boolean(onClick);

  const handleKeyDown = (e) => {
    if (isClickable && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      onClick(e);
    }
  };

  return (
    <div
      className={`stealth-logo-wrapper ${className}${isClickable ? ' is-clickable' : ''}`}
      onClick={onClick}
      onKeyDown={handleKeyDown}
      role={isClickable ? 'button' : undefined}
      tabIndex={isClickable ? 0 : undefined}
      aria-label={isClickable ? 'AuraTrade Home - Return to homepage' : undefined}
      title={title || (isClickable ? 'Return to homepage' : undefined)}
      style={{
        display: isVertical ? 'flex' : 'inline-flex',
        flexDirection: isVertical ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: isVertical ? 'center' : 'flex-start',
        gap: isVertical ? '0.65rem' : '0.8rem',
        textAlign: isVertical ? 'center' : 'left',
        cursor: isClickable ? 'pointer' : 'default',
        flexShrink: 0
      }}
    >
      {/* Precision Obsidian & Emerald Geometric Emblem */}
      <div
        className="stealth-emblem-box"
        style={{
          width: `${emblemSize}px`,
          height: `${emblemSize}px`,
          borderRadius: isLarge ? '14px' : '11px',
          boxShadow: isLarge
            ? '0 8px 24px -2px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.2)'
            : undefined,
          borderColor: isLarge ? 'rgba(16, 185, 129, 0.45)' : undefined
        }}
      >
        <svg
          width={svgSize}
          height={svgSize}
          viewBox="4.5 3.6 17 18.8"
          shapeRendering="geometricPrecision"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="stealthPlatinum" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fff3c4" />
              <stop offset="55%" stopColor="#efc66d" />
              <stop offset="100%" stopColor="#bd8d36" />
            </linearGradient>
            <linearGradient id="stealthEmerald" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ffe2a0" />
              <stop offset="50%" stopColor="#d9a64b" />
              <stop offset="100%" stopColor="#9d6d20" />
            </linearGradient>
          </defs>

          {/* Precision Interlocking Delta Monogram: Left Champagne Gold Blade */}
          <path
            d="M6 21 L13 5 L16.5 13 L10.5 21 Z"
            fill="url(#stealthPlatinum)"
          />

          {/* Right Burnished Gold Facet Blade */}
          <path
            d="M13 5 L20 21 L15.5 21 L13 15 Z"
            fill="url(#stealthEmerald)"
          />

          {/* Center Geometric Core Diamond */}
          <polygon
            points="13,10 15,14 13,18 11,14"
            fill="#0a0f12"
            stroke="rgba(255, 226, 160, 0.35)"
            strokeWidth="0.8"
          />

          {/* Apex Micro-Gem Jewel */}
          <circle cx="13" cy="5" r="1.45" fill="#fff0b3" />
        </svg>
      </div>

      {/* Brand Wordmark with High-End Minimalist Stealth Typography */}
      <div
        className="brand-wordmark"
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: isVertical ? 'center' : 'flex-start',
          gap: '0.1rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', justifyContent: isVertical ? 'center' : 'flex-start', lineHeight: 1.05 }}>
          <span
            className="brand-word-aura"
            style={{
              fontFamily: "var(--font-brand)",
              fontWeight: 800,
              fontSize: wordmarkSize,
              letterSpacing: '-0.02em',
              lineHeight: 1.05,
              color: 'var(--text-primary)'
            }}
          >
            AURA
          </span>
          <span
            className="brand-word-trade"
            style={{
              fontFamily: "var(--font-brand)",
              fontWeight: 700,
              fontSize: wordmarkSize,
              letterSpacing: '-0.02em',
              lineHeight: 1.05,
              color: 'var(--brand-trade-color, #e2e8f0)'
            }}
          >
            TRADE
          </span>
        </div>


        <div
          className="brand-subtext"
          style={{
            fontSize: subtextSize,
            color: 'var(--text-muted)',
            letterSpacing: '0.14em',
            lineHeight: 1.15,
            textTransform: 'uppercase',
            fontWeight: 700,
            fontFamily: "var(--font-label)"
          }}
        >
          {subtitle || 'Institutional Workstation'}
        </div>
      </div>
    </div>
  );
}
