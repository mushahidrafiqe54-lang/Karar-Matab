import React, { useId } from 'react';
import type { PaymentMethodId } from './PaymentMethodModal';

export const JazzCashBrandIcon: React.FC<{ className?: string }> = ({ className = 'h-10 w-10' }) => (
  <svg viewBox="0 0 48 48" className={className} aria-label="JazzCash">
    <rect x="1.5" y="1.5" width="45" height="45" rx="11" fill="#FFFFFF" />
    {/* Right red crescent */}
    <path
      d="M36 14C31.5 10.5 24 11.5 20.5 17C17 22.5 18 30.5 23 34.5C27.5 38 33 37 36 34C30.5 34.5 26 29.8 26 24C26 18.2 30.5 13.5 36 14Z"
      fill="#E11D2E"
    />
    {/* Left golden-yellow wing */}
    <path
      d="M15.5 11.5C15.5 11.5 26 14 26 24C26 32.5 18 37.5 11.5 36C14.5 32.5 16 28 16 23.5C16 18 15.5 11.5 15.5 11.5Z"
      fill="#FBBF13"
    />
  </svg>
);

export const EasypaisaBrandIcon: React.FC<{ className?: string }> = ({ className = 'h-10 w-10' }) => (
  <svg viewBox="0 0 48 48" className={className} aria-label="Easypaisa">
    <rect x="1.5" y="1.5" width="45" height="45" rx="11" fill="#23232C" />
    {/* White tilted lowercase 'e' */}
    <path
      d="M25.5 9.5C16.8 9.5 10.8 15.4 10.8 21.8C10.8 27.4 15.8 31 23.2 31C28.8 31 33.4 29 36.1 26L31.4 23.1C29.4 25 26.5 26 23.4 26C19.6 26 17.2 24.5 16.6 22.1H37.6C37.9 20.9 38 19.9 38 18.8C38 13 33 9.5 25.5 9.5ZM17.2 17.8C18.3 15.2 21.1 13.8 24.8 13.8C28.5 13.8 31 15.3 31.6 17.8H17.2Z"
      fill="#FFFFFF"
      transform="rotate(-8 24 20)"
    />
    {/* Vibrant green crescent smile */}
    <path
      d="M8.5 28.5C11.2 36.2 18.6 40.5 26.8 39.8C32.4 39.3 37.2 36.8 40.2 33.1L34.5 29.2C32.4 32 29 33.8 24.8 34.1C18.6 34.6 12.6 31.8 8.5 28.5Z"
      fill="#00B14F"
    />
  </svg>
);

export const MeezanBankBrandIcon: React.FC<{ className?: string }> = ({ className = 'h-10 w-10' }) => {
  const uid = useId().replace(/:/g, '');
  const topArcId = `mb-top-${uid}`;
  const botArcId = `mb-bot-${uid}`;
  return (
    <svg viewBox="0 0 48 48" className={className} aria-label="Meezan Bank">
      <defs>
        <path id={topArcId} d="M 8,24 A 16,16 0 1,1 40,24" />
        <path id={botArcId} d="M 7.5,24.5 A 16.5,16.5 0 0,0 40.5,24.5" />
      </defs>
      {/* Outer green border & purple circular band */}
      <circle cx="24" cy="24" r="22.8" fill="#16A34A" />
      <circle cx="24" cy="24" r="21.4" fill="#FFFFFF" />
      <circle cx="24" cy="24" r="20.4" fill="#5B217D" />
      {/* Curved MEEZAN & BANK typography */}
      <text
        fill="#FFFFFF"
        fontSize="6.1"
        fontWeight="900"
        letterSpacing="1.1"
        fontFamily="Georgia, serif"
      >
        <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
          MEEZAN
        </textPath>
      </text>
      <text
        fill="#FFFFFF"
        fontSize="5.8"
        fontWeight="900"
        letterSpacing="1.3"
        fontFamily="Georgia, serif"
      >
        <textPath href={`#${botArcId}`} startOffset="50%" textAnchor="middle">
          BANK
        </textPath>
      </text>
      {/* Inner white medallion & dark green emblem */}
      <circle cx="24" cy="24" r="12.2" fill="#FFFFFF" stroke="#86EFAC" strokeWidth="1" />
      {/* Top chevron */}
      <path d="M24 14.5 L29.4 20.5 L26.3 22.2 L24 19.3 L21.7 22.2 L18.6 20.5 Z" fill="#0D4B28" />
      {/* Bottom left block */}
      <path d="M18.3 21.8 L22.9 24.1 L23.4 31 L15.9 31 L15.2 27.1 Z" fill="#0D4B28" />
      {/* Bottom right block */}
      <path d="M29.7 21.8 L32.8 27.1 L32.1 31 L24.6 31 L25.1 24.1 Z" fill="#0D4B28" />
    </svg>
  );
};

export const MastercardBrandIcon: React.FC<{ className?: string }> = ({ className = 'h-10 w-10' }) => (
  <svg viewBox="0 0 48 48" className={className} aria-label="Mastercard">
    <rect x="1.5" y="1.5" width="45" height="45" rx="11" fill="#18181B" />
    {/* Subtle geometric facet accent */}
    <path d="M2 14 L24 2 L46 18 L46 2 L2 2 Z" fill="#FFFFFF" fillOpacity="0.06" />
    {/* Left Red Circle */}
    <circle cx="18.2" cy="24" r="10.8" fill="#EB001B" />
    {/* Right Amber-Orange Circle */}
    <circle cx="29.8" cy="24" r="10.8" fill="#F79E1B" />
    {/* Overlapping Middle Orange Lens */}
    <path
      d="M24 14.95 A10.8 10.8 0 0 1 24 33.05 A10.8 10.8 0 0 1 24 14.95 Z"
      fill="#FF5F00"
    />
  </svg>
);

export const KararCodBrandIcon: React.FC<{ className?: string }> = ({ className = 'h-10 w-10' }) => (
  <div
    className={`${className} flex items-center justify-center rounded-xl bg-white p-1.5 shadow-[0_6px_16px_rgba(0,0,0,0.35)] ring-1 ring-white/40`}
  >
    <img
      src="/assets/extracted/logo_leaf.png"
      alt="Karar Matab COD"
      className="h-full w-full object-contain"
    />
  </div>
);

export const UblBankBrandIcon: React.FC<{ className?: string }> = ({ className = 'h-10 w-[86px]' }) => (
  <svg
    viewBox="0 0 182 96"
    className={className}
    role="img"
    aria-label="UBL - where you come first"
  >
    <rect width="182" height="96" rx="14" fill="#007DC3" />
    {/* Sweeping orbital swoosh arc */}
    <path
      d="M126 12 C86 2.5, 19 10.5, 19 37.5 C19 64.5, 76 74.5, 152 55 C83 70.5, 29 61, 29 37.5 C29 13, 86 5.5, 126 12 Z"
      fill="#FFFFFF"
    />
    {/* Top-right orbital dot */}
    <circle cx="128.5" cy="12.5" r="3.8" fill="#FFFFFF" />
    {/* UBL geometric wordmark */}
    <path
      d="M44 25.5 V42.5 C44 49 48.2 51.6 54.5 51.6 H69 C75.3 51.6 79.5 49 79.5 42.5 V25.5"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="5.4"
      strokeLinecap="butt"
    />
    <path
      d="M93.5 25.5 V54 M93.5 28 H113 C119 28 122 30.2 122 33.8 C122 37.2 119 39.5 113 39.5 H93.5 M93.5 39.5 H114.8 C121 39.5 124 42 124 45.8 C124 49.4 121 51.6 114.8 51.6 H93.5"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="5"
      strokeLinejoin="round"
    />
    <path
      d="M137.5 25.5 V51.6 H160.5"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="5.4"
      strokeLinecap="butt"
      strokeLinejoin="miter"
    />
    {/* Tagline */}
    <text
      x="91"
      y="81"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="12.5"
      fontStyle="italic"
      fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif"
      letterSpacing="0.15"
    >
      <tspan fontWeight="400">where </tspan>
      <tspan fontWeight="700">you</tspan>
      <tspan fontWeight="400"> come </tspan>
      <tspan fontWeight="700">first</tspan>
    </text>
  </svg>
);

export const PaymentCardBrandBadge: React.FC<{
  method: PaymentMethodId;
  className?: string;
}> = ({ method, className = 'h-10 w-10' }) => {
  if (method === 'jazzcash') {
    return <JazzCashBrandIcon className={`${className} rounded-xl shadow-[0_6px_16px_rgba(0,0,0,0.35)]`} />;
  }
  if (method === 'easypaisa') {
    return <EasypaisaBrandIcon className={`${className} rounded-xl shadow-[0_6px_16px_rgba(0,0,0,0.35)] ring-1 ring-white/15`} />;
  }
  if (method === 'ibft') {
    return <MeezanBankBrandIcon className={`${className} rounded-full shadow-[0_6px_16px_rgba(0,0,0,0.35)]`} />;
  }
  if (method === 'card') {
    return <MastercardBrandIcon className={`${className} rounded-xl shadow-[0_6px_16px_rgba(0,0,0,0.38)] ring-1 ring-white/20`} />;
  }
  if (method === 'cod') {
    return <KararCodBrandIcon className={className} />;
  }
  return null;
};
