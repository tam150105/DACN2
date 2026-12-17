import { useId } from 'react';

interface ZendoLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'light' | 'icon-only';
  subtitle?: string;
  tagline?: string;
  className?: string;
}

const SIZE_MAP = {
  sm: { height: 24, icon: 28, gap: '0.45rem', taglineSize: '0.66rem' },
  md: { height: 32, icon: 34, gap: '0.55rem', taglineSize: '0.78rem' },
  lg: { height: 40, icon: 42, gap: '0.65rem', taglineSize: '0.88rem' },
} as const;

export function ZendoLogo({
  size = 'md',
  variant = 'default',
  subtitle,
  tagline,
  className = '',
}: ZendoLogoProps) {
  const uid = useId().replace(/:/g, '');
  const blueId = `mixi-blue-${uid}`;
  const goldTopId = `mixi-gold-top-${uid}`;
  const goldBotId = `mixi-gold-bot-${uid}`;
  const dims = SIZE_MAP[size];
  const isLight = variant === 'light';

  if (variant === 'icon-only') {
    return (
      <span
        className={`zendo-logo mixi-logo ${className}`.trim()}
        style={{ display: 'inline-flex', alignItems: 'center', lineHeight: 1, userSelect: 'none' }}
      >
        <svg
          width={dims.icon}
          height={dims.icon}
          viewBox="0 0 64 64"
          fill="none"
          aria-label="MIXI"
        >
          <defs>
            <linearGradient id={blueId} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1e80ff" />
              <stop offset="100%" stopColor="#0a68ff" />
            </linearGradient>
            <linearGradient id={goldTopId} x1="40" y1="14" x2="56" y2="48" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#ffd000" />
              <stop offset="100%" stopColor="#ff8c00" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${blueId})`} />
          <path
            d="M14 46V20L27 34L40 20V46"
            stroke="#ffffff"
            strokeWidth="7.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M50 18L44 32L50 46"
            stroke={`url(#${goldTopId})`}
            strokeWidth="7.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    );
  }

  const width = Math.round(dims.height * 3.12);

  return (
    <span
      className={`zendo-logo mixi-logo ${tagline ? 'has-tagline' : ''} ${className}`.trim()}
      style={{
        display: 'inline-flex',
        flexDirection: tagline && !subtitle ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: tagline && !subtitle ? '0.22rem' : dims.gap,
        lineHeight: 1,
        userSelect: 'none',
      }}
    >
      <svg
        width={width}
        height={dims.height}
        viewBox="0 0 206 64"
        fill="none"
        aria-label={tagline ? `MIXI — ${tagline}` : 'MIXI'}
        role="img"
        style={{ flex: 'none', display: 'block' }}
      >
        <defs>
          <linearGradient id={blueId} x1="12" y1="6" x2="192" y2="58" gradientUnits="userSpaceOnUse">
            {isLight ? (
              <>
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="100%" stopColor="#e0f2fe" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#1ba8ff" />
                <stop offset="52%" stopColor="#0a68ff" />
                <stop offset="100%" stopColor="#0052d9" />
              </>
            )}
          </linearGradient>
          <linearGradient id={goldTopId} x1="160" y1="10" x2="118" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffe135" />
            <stop offset="55%" stopColor="#ffb800" />
            <stop offset="100%" stopColor="#ff8c00" />
          </linearGradient>
          <linearGradient id={goldBotId} x1="118" y1="10" x2="160" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffa800" />
            <stop offset="100%" stopColor="#ff6b00" />
          </linearGradient>
        </defs>

        {/* Letter M — chunky Tiki-calibrated pill strokes */}
        <path
          d="M14 52V14L41 37L68 14V52"
          stroke={`url(#${blueId})`}
          strokeWidth="14"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Letter I (1st) */}
        <path
          d="M94 14V52"
          stroke={`url(#${blueId})`}
          strokeWidth="14"
          strokeLinecap="round"
        />

        {/* Letter X — signature golden-amber ribbon (echoing Tiki's warm yellow-orange accent) */}
        <path
          d="M120 14L160 52"
          stroke={`url(#${goldBotId})`}
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M160 14L120 52"
          stroke={`url(#${goldTopId})`}
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M135 28.5L145 38"
          stroke="#d95f00"
          strokeOpacity="0.28"
          strokeWidth="14"
          strokeLinecap="round"
        />
        <path
          d="M160 14L120 52"
          stroke={`url(#${goldTopId})`}
          strokeWidth="14"
          strokeLinecap="round"
        />

        {/* Letter I (2nd) with tiny golden AI spark dot */}
        <path
          d="M186 24V52"
          stroke={`url(#${blueId})`}
          strokeWidth="14"
          strokeLinecap="round"
        />
        <circle cx="186" cy="10.5" r="5.5" fill={`url(#${goldTopId})`} />
      </svg>

      {tagline && !subtitle && (
        <span
          className="mixi-logo-tagline"
          style={{
            fontSize: dims.taglineSize,
            fontWeight: 740,
            letterSpacing: '0.01em',
            color: isLight ? '#e0f2fe' : '#003ea1',
            whiteSpace: 'nowrap',
          }}
        >
          {tagline}
        </span>
      )}

      {subtitle && (
        <span
          style={{
            fontSize: '0.72rem',
            fontWeight: 700,
            padding: '0.18rem 0.5rem',
            borderRadius: 999,
            background: isLight ? 'rgba(255,255,255,0.16)' : 'var(--brand-rose-soft, #eff6ff)',
            border: isLight
              ? '1px solid rgba(255,255,255,0.28)'
              : '1px solid var(--brand-rose-border, #bfdbfe)',
            color: isLight ? '#ffffff' : 'var(--brand-rose-hover, #1d4ed8)',
            whiteSpace: 'nowrap',
          }}
        >
          {subtitle}
        </span>
      )}
    </span>
  );
}
