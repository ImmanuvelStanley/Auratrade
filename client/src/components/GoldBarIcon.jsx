import React, { useId } from 'react';

// Precision 3D Minted Gold Bullion Bar
export const GoldBarIcon = React.memo(function GoldBarIcon({ size = 28, style, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const topGradId = `${uid}-goldBarTop`;
  const frontGradId = `${uid}-goldBarFront`;
  const leftGradId = `${uid}-goldBarLeft`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
      style={{ display: 'inline-block', verticalAlign: 'middle', flexShrink: 0, ...style }}
    >
      <defs>
        <linearGradient id={topGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="30%" stopColor="#FEF08A" />
          <stop offset="65%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id={frontGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F59E0B" />
          <stop offset="40%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#78350F" />
        </linearGradient>
        <linearGradient id={leftGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="100%" stopColor="#451A03" />
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="26.5" rx="13" ry="3.5" fill="rgba(0,0,0,0.45)" filter="blur(1px)" />
      <polygon points="4,21 8,10 11,14 6,24.5" fill={`url(#${leftGradId})`} stroke="#78350F" strokeWidth="0.5" strokeLinejoin="round" />
      <polygon points="8,10 24,5 28,10.5 11,14" fill={`url(#${topGradId})`} stroke="#FFFBEB" strokeWidth="0.6" strokeLinejoin="round" />
      <polygon points="11,14 28,10.5 26.5,21 6,24.5" fill={`url(#${frontGradId})`} stroke="#78350F" strokeWidth="0.5" strokeLinejoin="round" />
      <rect x="13.5" y="14" width="10" height="5.5" rx="1" transform="rotate(-8 13.5 14)" fill="rgba(0,0,0,0.2)" stroke="#FEF08A" strokeWidth="0.5" opacity="0.9" />
      <text x="14" y="18" fill="#FFFBEB" fontSize="3" fontWeight="900" fontFamily="-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" letterSpacing="0.4" transform="rotate(-8 14 18)">999.9</text>
      <path d="M10 10.5L16 8.5L14 13L9 11.5Z" fill="#FFFFFF" opacity="0.45" />
    </svg>
  );
});
