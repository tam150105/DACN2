import { ArrowRight, Gift, Snowflake, Sparkle, Truck } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { useSeasonalPack } from '../context/SeasonalPackContext';
import '../styles/christmas-nordic.css';

interface ChristmasCountdownState {
  phase: 'countdown' | 'eve_or_day' | 'holiday_week';
  days: number;
  hours: string;
  minutes: string;
  seconds: string;
}

function computeChristmasCountdown(nowMs: number): ChristmasCountdownState {
  const now = new Date(nowMs);
  const year = now.getFullYear();
  const month = now.getMonth(); // 0-indexed (11 = December)
  const day = now.getDate();

  if (month === 11 && (day === 24 || day === 25)) {
    return { phase: 'eve_or_day', days: 0, hours: '00', minutes: '00', seconds: '00' };
  }
  if (month === 11 && day > 25) {
    return { phase: 'holiday_week', days: 0, hours: '00', minutes: '00', seconds: '00' };
  }

  const targetYear = month === 11 && day > 25 ? year + 1 : year;
  const target = new Date(targetYear, 11, 24, 23, 59, 59).getTime();
  const diff = Math.max(0, target - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = String(Math.floor((totalSec % 86400) / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSec % 60).padStart(2, '0');

  return { phase: 'countdown', days, hours, minutes, seconds };
}

const FAIRY_BULBS: ReadonlyArray<{
  leftPct: number;
  dropPx: number;
  tone: 'gold' | 'ice' | 'crimson' | 'warm';
  delay: string;
  dur: string;
}> = [
  { leftPct: 4, dropPx: 8, tone: 'gold', delay: '0s', dur: '3.2s' },
  { leftPct: 9.5, dropPx: 13, tone: 'ice', delay: '-1.1s', dur: '3.8s' },
  { leftPct: 15, dropPx: 10, tone: 'crimson', delay: '-2.2s', dur: '3.4s' },
  { leftPct: 20.5, dropPx: 14, tone: 'warm', delay: '-0.6s', dur: '4.1s' },
  { leftPct: 26, dropPx: 9, tone: 'gold', delay: '-1.8s', dur: '3.5s' },
  { leftPct: 31.5, dropPx: 14, tone: 'ice', delay: '-2.7s', dur: '3.9s' },
  { leftPct: 37, dropPx: 10, tone: 'warm', delay: '-0.9s', dur: '3.3s' },
  { leftPct: 42.5, dropPx: 14, tone: 'crimson', delay: '-2.0s', dur: '4.0s' },
  { leftPct: 48, dropPx: 9, tone: 'gold', delay: '-1.4s', dur: '3.1s' },
  { leftPct: 53.5, dropPx: 14, tone: 'ice', delay: '-0.4s', dur: '3.7s' },
  { leftPct: 59, dropPx: 10, tone: 'warm', delay: '-2.5s', dur: '3.6s' },
  { leftPct: 64.5, dropPx: 14, tone: 'gold', delay: '-1.2s', dur: '4.2s' },
  { leftPct: 70, dropPx: 9, tone: 'crimson', delay: '-2.9s', dur: '3.5s' },
  { leftPct: 75.5, dropPx: 14, tone: 'ice', delay: '-0.7s', dur: '3.8s' },
  { leftPct: 81, dropPx: 10, tone: 'gold', delay: '-1.9s', dur: '3.3s' },
  { leftPct: 86.5, dropPx: 13, tone: 'warm', delay: '-2.4s', dur: '4.0s' },
  { leftPct: 92, dropPx: 9, tone: 'crimson', delay: '-1.0s', dur: '3.6s' },
  { leftPct: 96.5, dropPx: 12, tone: 'ice', delay: '-1.6s', dur: '3.4s' },
];

export function ChristmasTopRibbon({
  onJumpToDeals,
}: {
  onJumpToDeals: () => void;
}) {
  const { isChristmas, effectsActive, toggleUserEffects } = useSeasonalPack();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isChristmas) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isChristmas]);

  if (!isChristmas) return null;

  const cd = computeChristmasCountdown(nowMs);

  return (
    <div className="xmas-top-ribbon" role="region" aria-label="Không khí Giáng Sinh MIXI Winter 2026">
      <div className="tiki-wrap xmas-top-ribbon-inner">
        <div className="xmas-ribbon-left">
          <span className="xmas-ribbon-brand">
            <Snowflake size={15} weight="duotone" className="xmas-spin-soft" aria-hidden="true" />
            <strong>MIXI WINTER 2026</strong>
          </span>
          <span className="xmas-ribbon-delivery">
            <Truck size={13} weight="fill" aria-hidden="true" />
            <span>Đặt hôm nay · Giao kịp trước 24/12</span>
          </span>
        </div>

        <div className="xmas-ribbon-center" aria-live="off">
          {cd.phase === 'countdown' ? (
            <>
              <span className="xmas-cd-label">Đếm ngược Đêm Noel:</span>
              <span className="xmas-cd-units">
                <b className="xmas-cd-day">{cd.days} ngày</b>
                <span className="xmas-cd-sep" aria-hidden="true">·</span>
                <b className="xmas-cd-box">{cd.hours}</b>
                <span className="xmas-cd-colon" aria-hidden="true">:</span>
                <b className="xmas-cd-box">{cd.minutes}</b>
                <span className="xmas-cd-colon" aria-hidden="true">:</span>
                <b className="xmas-cd-box">{cd.seconds}</b>
              </span>
            </>
          ) : cd.phase === 'eve_or_day' ? (
            <span className="xmas-cd-label is-live">
              <Sparkle size={14} weight="fill" aria-hidden="true" />
              <span>Giáng Sinh An Lành · Săn ưu đãi Đêm Noel hôm nay</span>
            </span>
          ) : (
            <span className="xmas-cd-label is-live">
              <Sparkle size={14} weight="fill" aria-hidden="true" />
              <span>Mùa Lễ Hội Cuối Năm · Quà tặng Freeship 0Đ</span>
            </span>
          )}
        </div>

        <div className="xmas-ribbon-actions">
          <button
            type="button"
            className="xmas-ribbon-cta"
            onClick={onJumpToDeals}
          >
            <Gift size={14} weight="duotone" aria-hidden="true" />
            <span>Săn quà Noel</span>
            <ArrowRight size={13} weight="bold" aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`xmas-effects-toggle ${effectsActive ? 'is-on' : ''}`}
            aria-pressed={effectsActive}
            title={effectsActive ? 'Tạm tắt tuyết rơi và đèn Giáng Sinh' : 'Bật tuyết rơi và đèn Giáng Sinh'}
            onClick={toggleUserEffects}
          >
            <Snowflake size={14} weight={effectsActive ? 'fill' : 'regular'} aria-hidden="true" />
            <span>{effectsActive ? 'Tuyết: Bật' : 'Tuyết: Tắt'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function InteractiveBauble({
  side,
  baubleFill,
  accentFill,
}: {
  side: 'left' | 'right';
  baubleFill: string;
  accentFill: string;
}) {
  const [jingleTick, setJingleTick] = useState(0);

  const triggerJingle = () => {
    setJingleTick((n) => n + 1);
  };

  return (
    <button
      type="button"
      className={`xmas-corner-ornament is-${side} ${jingleTick > 0 ? 'is-jingled' : ''}`}
      key={`${side}-${jingleTick}`}
      onMouseEnter={triggerJingle}
      onClick={triggerJingle}
      aria-label={side === 'left' ? 'Lắc nhánh thông và quả châu Giáng Sinh trái' : 'Lắc nhánh thông và quả châu Giáng Sinh phải'}
      title="Chạm nhẹ để lắc quả châu Giáng Sinh"
    >
      <svg
        width="108"
        height="58"
        viewBox="0 0 108 58"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        {/* Nordic Pine Sprig */}
        <g className="xmas-pine-sprig">
          <path
            d={
              side === 'left'
                ? 'M2 4 C24 8, 48 11, 74 6'
                : 'M106 4 C84 8, 60 11, 34 6'
            }
            stroke="#14532d"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          {side === 'left' ? (
            <>
              <path d="M12 6 L4 16 M20 7 L14 18 M28 8 L24 19 M38 9 L36 19 M48 9 L49 18 M58 8 L61 16" stroke="#166534" strokeWidth="2.1" strokeLinecap="round" />
              <path d="M16 6 L22 1 M32 8 L38 2 M46 8 L53 2 M60 7 L67 2" stroke="#15803d" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="24" cy="9" r="3" fill="#dc2626" />
              <circle cx="30" cy="11" r="2.6" fill="#ef4444" />
              <circle cx="27" cy="6" r="2.2" fill="#f59e0b" />
            </>
          ) : (
            <>
              <path d="M96 6 L104 16 M88 7 L94 18 M80 8 L84 19 M70 9 L72 19 M60 9 L59 18 M50 8 L47 16" stroke="#166534" strokeWidth="2.1" strokeLinecap="round" />
              <path d="M92 6 L86 1 M76 8 L70 2 M62 8 L55 2 M48 7 L41 2" stroke="#15803d" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="84" cy="9" r="3" fill="#dc2626" />
              <circle cx="78" cy="11" r="2.6" fill="#ef4444" />
              <circle cx="81" cy="6" r="2.2" fill="#f59e0b" />
            </>
          )}
        </g>

        {/* Hanging Swinging Bauble */}
        <g
          className="xmas-bauble-pendulum"
          style={{ transformOrigin: side === 'left' ? '34px 10px' : '74px 10px' }}
        >
          <line
            x1={side === 'left' ? 34 : 74}
            y1="10"
            x2={side === 'left' ? 34 : 74}
            y2="27"
            stroke="#f59e0b"
            strokeWidth="1.5"
          />
          <rect
            x={side === 'left' ? 30.5 : 70.5}
            y="25.5"
            width="7"
            height="4"
            rx="1.5"
            fill="#f59e0b"
          />
          <circle
            cx={side === 'left' ? 34 : 74}
            cy="39.5"
            r="11"
            fill={baubleFill}
          />
          <circle
            cx={side === 'left' ? 30.5 : 70.5}
            cy="35.5"
            r="3"
            fill="#ffffff"
            fillOpacity="0.34"
          />
          {/* Minimal 4-point Nordic star motif inside bauble */}
          <path
            d={
              side === 'left'
                ? 'M34 34 L35.5 38 L39.5 39.5 L35.5 41 L34 45 L32.5 41 L28.5 39.5 L32.5 38 Z'
                : 'M74 34 L75.5 38 L79.5 39.5 L75.5 41 L74 45 L72.5 41 L68.5 39.5 L72.5 38 Z'
            }
            fill={accentFill}
          />
        </g>

        {/* Secondary Small Frost Drop */}
        <g
          className="xmas-bauble-mini"
          style={{ transformOrigin: side === 'left' ? '60px 8px' : '48px 8px' }}
        >
          <line
            x1={side === 'left' ? 60 : 48}
            y1="8"
            x2={side === 'left' ? 60 : 48}
            y2="21"
            stroke="#93c5fd"
            strokeWidth="1.2"
          />
          <circle
            cx={side === 'left' ? 60 : 48}
            cy="26"
            r="5.2"
            fill="#f59e0b"
          />
          <circle
            cx={side === 'left' ? 58.3 : 46.3}
            cy="24.2"
            r="1.5"
            fill="#ffffff"
            fillOpacity="0.55"
          />
        </g>
      </svg>
    </button>
  );
}

export function ChristmasHeaderGarland() {
  const { effectsActive } = useSeasonalPack();
  if (!effectsActive) return null;

  return (
    <div className="xmas-lights-garland" aria-hidden="false">
      {/* Subtle scalloped pine wire across full header width */}
      <svg
        className="xmas-garland-wire"
        viewBox="0 0 1440 24"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 3 Q 90 19, 180 4 T 360 4 T 540 4 T 720 4 T 900 4 T 1080 4 T 1260 4 T 1440 4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>

      {/* Non-stretched responsive glowing fairy bulbs */}
      <div className="xmas-bulbs-track" aria-hidden="true">
        {FAIRY_BULBS.map((bulb, idx) => (
          <span
            key={idx}
            className={`xmas-bulb is-${bulb.tone}`}
            style={{
              left: `${bulb.leftPct}%`,
              top: `${bulb.dropPx}px`,
              animationDelay: bulb.delay,
              animationDuration: bulb.dur,
            }}
          />
        ))}
      </div>

      {/* Left & Right Interactive Pine Sprigs + Swinging Baubles */}
      <InteractiveBauble side="left" baubleFill="#0b57d0" accentFill="#fde68a" />
      <InteractiveBauble side="right" baubleFill="#c81e3a" accentFill="#fde68a" />
    </div>
  );
}

export function ChristmasSectionFrostCap({
  variant = 'hero',
}: {
  variant?: 'hero' | 'section';
}) {
  const { effectsActive } = useSeasonalPack();
  if (!effectsActive) return null;

  return (
    <div className={`xmas-frost-cap is-${variant}`} aria-hidden="true">
      <svg
        className="xmas-frost-edge is-left"
        width="160"
        height="16"
        viewBox="0 0 160 16"
        fill="none"
      >
        <path
          d="M0 0 H156 C138 1, 128 9, 108 7 C88 5, 76 13, 52 9 C32 6, 16 14, 0 10 Z"
          fill="currentColor"
        />
      </svg>
      <svg
        className="xmas-frost-edge is-right"
        width="136"
        height="15"
        viewBox="0 0 136 15"
        fill="none"
      >
        <path
          d="M4 0 H136 V10 C118 13, 104 5, 86 9 C66 13, 46 4, 24 7 C14 8, 8 3, 4 0 Z"
          fill="currentColor"
        />
      </svg>
    </div>
  );
}
