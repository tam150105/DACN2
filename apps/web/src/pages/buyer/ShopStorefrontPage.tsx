import { CSSProperties, MouseEvent, ReactElement, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  ArrowsOutLineHorizontal,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  CopySimple,
  Gift,
  Lightning,
  MagnifyingGlass,
  PencilSimple,
  Scales,
  ShieldCheck,
  ShieldWarning,
  ShoppingCartSimple,
  Snowflake,
  Sparkle,
  Star,
  Storefront,
  Sun,
  Trash,
} from '@phosphor-icons/react';
import { Theme } from '@astryxdesign/core/theme';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Carousel } from '@astryxdesign/core/Carousel';
import { Divider } from '@astryxdesign/core/Divider';
import { Heading } from '@astryxdesign/core/Heading';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Text } from '@astryxdesign/core/Text';
import { VStack } from '@astryxdesign/core/VStack';
import { themes, ThemeSlug } from '../../astryx-themes';
import {
  buildShopPath,
  CATEGORY_LABELS,
  fetchPublicShopStorefront,
  formatVnd,
  getProductImageUrl,
  PublicProductDto,
  PublicShopStorefrontDto,
  PublicStorefrontBlockDto,
  resolveProductSkuShield,
  toShopSlug,
} from '../../services/catalogApi';
import {
  addCartItem,
  BuyerAuthSession,
  BuyerCartResponseDto,
  fetchCart,
  loadBuyerSession,
  loadCollectedShopVouchers,
  saveCollectedShopVoucher,
} from '../../services/orderApi';
import { BuyerAiDrawer } from '../../components/BuyerAiDrawer';
import { BuyerAuthModal } from '../../components/BuyerAuthModal';
import { BuyerCartDrawer } from '../../components/BuyerCartDrawer';
import { CompareFloatingBar } from '../../components/CompareFloatingBar';
import {
  buildFallbackSeasonalShowcase,
  SeasonalCampaignRibbon,
  SeasonalCampaignStage,
} from '../../components/SeasonalCampaignStage';
import {
  SeasonalCampaignShowcaseDto,
  SeasonKey,
} from '../../services/sellerApi';
import { useCompareSelection } from '../../utils/compareStore';
import {
  sanitizeHtmlFragmentClient,
  sanitizeScopedCssClient,
} from '../../utils/storefrontStudioCodeSync';
import '../../styles/buyer.css';
import '../../styles/astryx-tokens.css';
import '../../styles/storefront-2026.css';

type StorefrontTab = 'home' | 'campaign' | 'products' | 'policy';
type ProductSortMode = 'trusted' | 'price_asc' | 'price_desc';

function cleanViText(raw?: string | null): string {
  if (!raw) return '';
  return String(raw)
    .normalize('NFC')
    .replace(/Bính\s+Ngọ\s+2026/gi, 'Đinh Mùi 2027')
    .replace(/BÍNH\s+NGỌ\s+2026/g, 'ĐINH MÙI 2027')
    .replace(/giảm\s+(\d{1,3})\.0$/i, 'giảm $1.000₫');
}

function isDarkColorHint(bgHex?: string, bgGrad?: string, isTet?: boolean): boolean {
  const sample = (bgHex || '').trim().toLowerCase();
  if (isTet && (sample === '#28060a' || sample === '#1a080c' || sample === '#1f080b')) {
    return false;
  }
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(sample)) {
    const raw = sample.slice(1);
    const full =
      raw.length === 3
        ? raw
            .split('')
            .map((c) => c + c)
            .join('')
        : raw;
    const r = parseInt(full.slice(0, 2), 16) / 255;
    const g = parseInt(full.slice(2, 4), 16) / 255;
    const b = parseInt(full.slice(4, 6), 16) / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum < 0.34) return true;
  }
  if (!isTet && bgGrad && /#(0[0-9a-f]{5}|1[0-8][0-9a-f]{4})/i.test(bgGrad)) {
    return true;
  }
  return false;
}

function resolveAstryxStorefrontSlug(
  ps: NonNullable<PublicShopStorefrontDto['storefrontLayout']>['pageStyle'] | undefined,
  darkMode: boolean,
): ThemeSlug {
  if (ps?.atmosphereEffect === 'SAKURA_TET') return 'tet-lacquer';
  if (ps?.atmosphereEffect === 'SNOW') return darkMode ? 'winter-frost' : 'neutral';
  if (ps?.atmosphereEffect === 'SPARKLE') return darkMode ? 'gothic' : 'neutral';
  if (ps?.atmosphereEffect === 'AURORA' || darkMode) return 'gothic';
  if (ps?.fontPreset === 'LUXURY_SERIF') return 'chocolate';
  if (ps?.fontPreset === 'SOFT_BEAUTY') return 'matcha';
  return 'neutral';
}

function getMinPrice(p: PublicProductDto): number {
  const prices = p.variants.map((v) => v.sellingPrice).filter((n) => n > 0);
  return prices.length > 0 ? Math.min(...prices) : 0;
}

function getTotalStock(p: PublicProductDto): number {
  return p.variants.reduce((acc, v) => acc + v.stock, 0);
}

function selectCollectionProducts(
  allProducts: PublicProductDto[],
  block: PublicStorefrontBlockDto,
): PublicProductDto[] {
  const limit = Math.max(2, Math.min(12, block.limit ?? 4));
  const mode = block.selectionMode ?? 'TOP_TRUSTED';

  if (
    (mode === 'MANUAL' || block.type === 'FLASH_DEAL') &&
    block.productIds &&
    block.productIds.length > 0
  ) {
    const byId = new Map(allProducts.map((p) => [p.id, p]));
    const picked = block.productIds
      .map((id) => byId.get(id))
      .filter((x): x is PublicProductDto => Boolean(x));
    if (picked.length > 0) return picked.slice(0, limit);
  }

  const copy = [...allProducts];
  if (mode === 'BEST_PRICE') {
    copy.sort((a, b) => getMinPrice(a) - getMinPrice(b));
  } else if (mode === 'NEWEST') {
    copy.reverse();
  } else {
    copy.sort((a, b) => {
      const ra = a.reviewSummary?.trustWeightedRating ?? a.reviewSummary?.avgRating ?? 0;
      const rb = b.reviewSummary?.trustWeightedRating ?? b.reviewSummary?.avgRating ?? 0;
      if (rb !== ra) return rb - ra;
      return (b.reviewSummary?.reviewCount ?? 0) - (a.reviewSummary?.reviewCount ?? 0);
    });
  }
  return copy.slice(0, limit);
}

/**
 * Delicate Vietnamese Old Quarter Architectural Line-Art Panorama + Fixed Corner Đào/Mai Blossoms
 * Inspired by classic gentle Kinh Đô / Cocoon Tết campaigns — sits strictly behind the Frosted Glass Hero!
 */
function TetHeritageHeroBackdrop() {
  return (
    <>
      {/* Top-Left Peach Blossom Branch & Warm Red Lantern */}
      <svg
        className="sf26-corner-botanical-left"
        viewBox="0 0 320 210"
        fill="none"
        aria-hidden="true"
      >
        {/* Warm Gold & Red Silk Lanterns tucked at top-left */}
        <ellipse cx="46" cy="36" rx="28" ry="30" fill="#FBBF24" fillOpacity="0.88" />
        <ellipse cx="92" cy="24" rx="32" ry="34" fill="#DC2626" fillOpacity="0.9" />
        <path
          d="M0 44C58 52 118 76 178 116C205 134 234 146 266 148"
          stroke="#78350F"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <path
          d="M96 68C122 98 144 126 174 152"
          stroke="#78350F"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        {/* Hanging Lucky Tag */}
        <line x1="54" y1="64" x2="54" y2="108" stroke="#B45309" strokeWidth="1.4" />
        <rect x="46" y="108" width="16" height="24" rx="3" fill="#DC2626" stroke="#FDE68A" strokeWidth="1.2" />
        {/* Soft Peach Blossoms (Hoa Đào) */}
        {[
          { cx: 142, cy: 92, r: 12, fill: '#FB7185' },
          { cx: 188, cy: 120, r: 10, fill: '#FDA4AF' },
          { cx: 128, cy: 118, r: 9.5, fill: '#F43F5E' },
          { cx: 224, cy: 140, r: 8.5, fill: '#FDA4AF' },
          { cx: 166, cy: 144, r: 8, fill: '#FB7185' },
        ].map((fl, idx) => (
          <g key={idx} transform={`translate(${fl.cx}, ${fl.cy})`}>
            {[0, 72, 144, 216, 288].map((deg) => (
              <circle
                key={deg}
                cx={Math.cos((deg * Math.PI) / 180) * (fl.r * 0.65)}
                cy={Math.sin((deg * Math.PI) / 180) * (fl.r * 0.65)}
                r={fl.r * 0.54}
                fill={fl.fill}
                fillOpacity="0.88"
              />
            ))}
            <circle cx="0" cy="0" r={fl.r * 0.26} fill="#FFFBEB" />
          </g>
        ))}
      </svg>

      {/* Top-Right Golden Apricot Blossom Branch (Hoa Mai Vàng) */}
      <svg
        className="sf26-corner-botanical-right"
        viewBox="0 0 310 200"
        fill="none"
        aria-hidden="true"
      >
        <ellipse cx="282" cy="34" rx="28" ry="32" fill="#DC2626" fillOpacity="0.9" />
        <path
          d="M310 38C252 48 196 74 142 112C116 130 88 140 58 142"
          stroke="#78350F"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d="M214 66C192 94 170 118 144 140"
          stroke="#78350F"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {[
          { cx: 226, cy: 62, r: 12, fill: '#FACC15' },
          { cx: 178, cy: 88, r: 11, fill: '#FBBF24' },
          { cx: 136, cy: 114, r: 10, fill: '#FDE047' },
          { cx: 192, cy: 118, r: 9.5, fill: '#FACC15' },
          { cx: 98, cy: 134, r: 8.5, fill: '#FBBF24' },
        ].map((fl, idx) => (
          <g key={idx} transform={`translate(${fl.cx}, ${fl.cy})`}>
            {[0, 72, 144, 216, 288].map((deg) => (
              <circle
                key={deg}
                cx={Math.cos((deg * Math.PI) / 180) * (fl.r * 0.65)}
                cy={Math.sin((deg * Math.PI) / 180) * (fl.r * 0.65)}
                r={fl.r * 0.55}
                fill={fl.fill}
                fillOpacity="0.92"
              />
            ))}
            <circle cx="0" cy="0" r={fl.r * 0.26} fill="#92400E" />
          </g>
        ))}
      </svg>

      {/* Vietnamese Heritage Old Quarter Rooftop Line-Art Panorama along Bottom Horizon */}
      <svg
        className="sf26-old-quarter-svg"
        viewBox="0 0 1440 280"
        fill="none"
        aria-hidden="true"
      >
        <g stroke="#B69B74" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
          {/* Left Heritage Shophouses & Curved Tile Roofs */}
          <path d="M0 150 L110 115 L210 148 L210 278 L0 278 Z" />
          <path d="M-10 152 Q110 102 222 150" strokeWidth="2" />
          <rect x="34" y="172" width="42" height="64" rx="2" />
          <rect x="118" y="172" width="52" height="106" rx="26" />
          <path d="M210 165 L325 132 L420 165 L420 278 L210 278 Z" />
          <path d="M202 167 Q325 118 430 167" strokeWidth="1.8" />
          <rect x="248" y="188" width="38" height="54" />
          <rect x="318" y="188" width="62" height="90" rx="31" />
          {/* Center Distant Heritage Roofline */}
          <path d="M420 196 L560 168 L690 196 L690 278 L420 278 Z" strokeOpacity="0.65" />
          <path d="M690 194 L830 166 L980 194 L980 278 L690 278 Z" strokeOpacity="0.65" />
          {/* Right Heritage Shophouses & Curved Tile Roofs */}
          <path d="M980 166 L1105 132 L1225 166 L1225 278 L980 278 Z" />
          <path d="M970 168 Q1105 118 1235 168" strokeWidth="1.8" />
          <rect x="1024" y="188" width="60" height="90" rx="30" />
          <rect x="1126" y="188" width="42" height="54" />
          <path d="M1225 148 L1340 112 L1440 146 L1440 278 L1225 278 Z" />
          <path d="M1215 150 Q1340 98 1450 148" strokeWidth="2" />
          <rect x="1264" y="172" width="54" height="106" rx="27" />
          <rect x="1354" y="172" width="44" height="64" rx="2" />
        </g>
      </svg>
    </>
  );
}

/**
 * 4 Iconic Red & Gold Tết Countdown Tiles (`Ngày · Giờ · Phút · Giây`)
 * Counts down live to Giao Thừa Tết Nguyên Đán Đinh Mùi (`2027-02-06T00:00:00+07:00`).
 */
function TetLunarCountdownRow() {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const tetTarget = useMemo(() => {
    const t = Date.parse('2027-02-06T00:00:00+07:00');
    return nowMs < t ? t : nowMs + 19 * 86400000 + 12 * 3600000;
  }, [nowMs]);

  const totalSec = Math.max(0, Math.floor((tetTarget - nowMs) / 1000));
  const days = String(Math.floor(totalSec / 86400)).padStart(2, '0');
  const hours = String(Math.floor((totalSec % 86400) / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');

  const units = [
    { val: days, label: 'Ngày' },
    { val: hours, label: 'Giờ' },
    { val: mins, label: 'Phút' },
    { val: secs, label: 'Giây' },
  ];

  return (
    <div>
      <div className="sf26-tet-countdown-label">Chỉ còn</div>
      <div className="sf26-tet-countdown-row" aria-label="Đếm ngược đón Tết Đinh Mùi 2027">
        {units.map((u) => (
          <div key={u.label} className="sf26-tet-cd-tile">
            <span className="sf26-tet-cd-num">{u.val}</span>
            <span className="sf26-tet-cd-unit">{u.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FlashCountdownClock({ endsAt }: { endsAt?: string | null }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const targetMs = useMemo(() => {
    const parsed = endsAt ? Date.parse(endsAt) : NaN;
    if (!Number.isNaN(parsed) && parsed > Date.now()) return parsed;
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d.getTime();
  }, [endsAt]);

  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hrs = String(Math.floor(diffSec / 3600)).padStart(2, '0');
  const mins = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
  const secs = String(diffSec % 60).padStart(2, '0');

  return (
    <div className="sf26-countdown" aria-label="Thời gian còn lại">
      <Lightning size={14} weight="fill" />
      <span>
        {hrs}:{mins}:{secs}
      </span>
    </div>
  );
}

function NoelWinterCountdownRow() {
  const [left, setLeft] = useState(() => {
    const target = new Date('2026-12-25T00:00:00+07:00').getTime();
    const diff = Math.max(0, target - Date.now());
    return {
      days: Math.floor(diff / 86400000),
      hours: Math.floor((diff % 86400000) / 3600000),
      mins: Math.floor((diff % 3600000) / 60000),
      secs: Math.floor((diff % 60000) / 1000),
    };
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      const target = new Date('2026-12-25T00:00:00+07:00').getTime();
      const diff = Math.max(0, target - Date.now());
      setLeft({
        days: Math.floor(diff / 86400000),
        hours: Math.floor((diff % 86400000) / 3600000),
        mins: Math.floor((diff % 3600000) / 60000),
        secs: Math.floor((diff % 60000) / 1000),
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <div className="sf26-noel-countdown" aria-label="Đếm ngược đến Giáng Sinh 2026">
      <div className="sf26-noel-cd-label">
        <Snowflake size={13} weight="bold" />
        <span>Đếm ngược Đêm Giáng Sinh 25.12</span>
      </div>
      <div className="sf26-noel-cd-grid">
        {[
          { v: pad(left.days), l: 'Ngày' },
          { v: pad(left.hours), l: 'Giờ' },
          { v: pad(left.mins), l: 'Phút' },
          { v: pad(left.secs), l: 'Giây' },
        ].map((item) => (
          <div key={item.l} className="sf26-noel-cd-box">
            <strong>{item.v}</strong>
            <span>{item.l}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const SNOW_FLAKES = Array.from({ length: 26 }, (_, i) => ({
  id: i,
  left: `${(i * 3.9 + 1.5) % 97}%`,
  size: i % 2 === 0 ? 13 + (i % 4) * 3 : 5 + (i % 4) * 2,
  isCrystal: i % 2 === 0,
  isGold: i % 5 === 1,
  duration: `${9.5 + (i % 6) * 2.1}s`,
  delay: `${-(i * 0.85)}s`,
  opacity: i % 2 === 0 ? 0.55 + (i % 3) * 0.14 : 0.48 + (i % 4) * 0.12,
}));

function WinterFrostAtmosphere() {
  return (
    <>
      <div className="sf26-frost-backdrop" aria-hidden="true" />
      <div className="sf26-snow-layer" aria-hidden="true">
        {SNOW_FLAKES.map((f) =>
          f.isCrystal ? (
            <svg
              key={f.id}
              className="sf26-snow-crystal"
              viewBox="0 0 24 24"
              fill="none"
              style={{
                left: f.left,
                width: `${f.size}px`,
                height: `${f.size}px`,
                animationDuration: f.duration,
                animationDelay: f.delay,
                opacity: f.opacity,
              }}
            >
              <g
                stroke={f.isGold ? '#d4af68' : '#7dd3fc'}
                strokeWidth="1.6"
                strokeLinecap="round"
              >
                <line x1="12" y1="2" x2="12" y2="22" />
                <line x1="3.3" y1="7" x2="20.7" y2="17" />
                <line x1="20.7" y1="7" x2="3.3" y2="17" />
                <path d="M9.5 4.8L12 7.2L14.5 4.8M9.5 19.2L12 16.8L14.5 19.2" />
              </g>
              <circle cx="12" cy="12" r="2" fill="#ffffff" />
            </svg>
          ) : (
            <span
              key={f.id}
              className={`sf26-snow-dot ${f.isGold ? 'is-gold' : ''}`}
              style={{
                left: f.left,
                width: `${f.size}px`,
                height: `${f.size}px`,
                animationDuration: f.duration,
                animationDelay: f.delay,
                opacity: f.opacity,
              }}
            />
          ),
        )}
      </div>
    </>
  );
}

/**
 * Parisian Midnight Noel 2026: Delicate Warm Fairy Lights + Snow-Dusted Pine Boughs
 * & Suspended Champagne-Gold / Velvet-Cranberry Glass Baubles framing the Hero Card.
 */
function NoelFairyLightsGarland() {
  const bulbs = [
    { x: 54, y: 15, c: '#fde68a', r: 3.4 },
    { x: 148, y: 23, c: '#fffbeb', r: 3 },
    { x: 244, y: 18, c: '#f5d896', r: 3.6 },
    { x: 342, y: 11, c: '#fde68a', r: 3 },
    { x: 438, y: 21, c: '#fb7185', r: 3.1 },
    { x: 536, y: 25, c: '#fffbeb', r: 3.5 },
    { x: 632, y: 16, c: '#f5d896', r: 3.2 },
    { x: 720, y: 12, c: '#fde68a', r: 3.6 },
    { x: 814, y: 20, c: '#fffbeb', r: 3.1 },
    { x: 910, y: 24, c: '#f5d896', r: 3.5 },
    { x: 1006, y: 15, c: '#fb7185', r: 3 },
    { x: 1102, y: 12, c: '#fde68a', r: 3.4 },
    { x: 1198, y: 22, c: '#fffbeb', r: 3.1 },
    { x: 1294, y: 24, c: '#f5d896', r: 3.5 },
    { x: 1388, y: 15, c: '#fde68a', r: 3.2 },
  ];

  return (
    <div className="sf26-noel-fairy-bar" aria-hidden="true">
      <svg viewBox="0 0 1440 34" preserveAspectRatio="none" fill="none">
        <path
          d="M0 6 Q180 31 360 10 T720 11 T1080 11 T1440 8"
          stroke="#b48436"
          strokeOpacity="0.46"
          strokeWidth="1.25"
        />
        {bulbs.map((b, idx) => (
          <g key={idx} className={`sf26-fairy-bulb ${idx % 2 === 0 ? 'is-alt' : ''}`}>
            <circle cx={b.x} cy={b.y} r={b.r * 2.9} fill={b.c} fillOpacity="0.24" />
            <circle cx={b.x} cy={b.y} r={b.r} fill={b.c} />
            <circle cx={b.x - 0.8} cy={b.y - 0.8} r={b.r * 0.38} fill="#ffffff" />
          </g>
        ))}
      </svg>
    </div>
  );
}

function NoelParisianHeroBackdrop() {
  return (
    <>
      {/* Left Snow-Dusted Pine Bough + Velvet Cranberry & Champagne Gold Baubles */}
      <svg
        className="sf26-noel-corner-left"
        viewBox="0 0 300 240"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="lrpBaubleRed" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fb7185" />
            <stop offset="48%" stopColor="#be123c" />
            <stop offset="100%" stopColor="#6b0f27" />
          </radialGradient>
          <radialGradient id="lrpBaubleGold" cx="35%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="45%" stopColor="#e5be73" />
            <stop offset="100%" stopColor="#8c6221" />
          </radialGradient>
        </defs>
        {/* Evergreen pine needles layered */}
        <path
          d="M-8 22 C44 34 94 56 154 78 C192 92 224 96 254 90"
          stroke="#0f3d32"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <g stroke="#145344" strokeWidth="2.4" strokeLinecap="round">
          <path d="M20 26 L44 8 M36 32 L68 12 M58 40 L90 18 M84 48 L118 28 M112 60 L146 38 M142 72 L176 52 M176 84 L208 66 M206 90 L236 74" />
          <path d="M16 30 L32 62 M44 38 L58 76 M74 48 L88 86 M106 60 L118 96 M138 72 L148 108 M174 84 L182 114" />
        </g>
        {/* Frost highlights on needles */}
        <g stroke="#e0f2fe" strokeOpacity="0.65" strokeWidth="1.2" strokeLinecap="round">
          <path d="M40 28 L66 14 M86 44 L114 30 M138 66 L168 50 M188 84 L218 70" />
        </g>
        {/* Red Holly Berries */}
        <circle cx="96" cy="52" r="4" fill="#be123c" />
        <circle cx="104" cy="57" r="3.6" fill="#9f1239" />
        <circle cx="94" cy="60" r="3.4" fill="#e11d48" />
        {/* Suspended Velvet Cranberry Bauble */}
        <line x1="68" y1="45" x2="68" y2="112" stroke="#d4af68" strokeWidth="1.5" />
        <rect x="61" y="110" width="14" height="7" rx="2" fill="#d4af68" />
        <circle cx="68" cy="142" r="27" fill="url(#lrpBaubleRed)" />
        <ellipse cx="59" cy="132" rx="6" ry="9" fill="#ffffff" fillOpacity="0.34" transform="rotate(-22 59 132)" />
        <path d="M44 146 Q68 158 92 146" stroke="#f5d896" strokeWidth="1.4" strokeOpacity="0.72" fill="none" />
        {/* Suspended Champagne Gold Bauble */}
        <line x1="158" y1="78" x2="158" y2="128" stroke="#d4af68" strokeWidth="1.3" />
        <rect x="153" y="126" width="10" height="6" rx="1.5" fill="#b48436" />
        <circle cx="158" cy="149" r="19" fill="url(#lrpBaubleGold)" />
        <ellipse cx="152" cy="142" rx="4.5" ry="6.5" fill="#ffffff" fillOpacity="0.45" transform="rotate(-20 152 142)" />
        {/* Delicate 4-point Parisian Gold Star */}
        <line x1="216" y1="92" x2="216" y2="126" stroke="#d4af68" strokeWidth="1.1" strokeOpacity="0.8" />
        <path
          d="M216 122 L219 131 L228 134 L219 137 L216 146 L213 137 L204 134 L213 131 Z"
          fill="#f5d896"
        />
      </svg>

      {/* Right Snow-Dusted Pine Bough + Champagne Gold, Parisian Blue & Cranberry Baubles */}
      <svg
        className="sf26-noel-corner-right"
        viewBox="0 0 300 240"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="lrpBaubleBlue" cx="35%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#7dd3fc" />
            <stop offset="50%" stopColor="#0077c8" />
            <stop offset="100%" stopColor="#072448" />
          </radialGradient>
        </defs>
        <path
          d="M308 22 C256 34 206 56 146 78 C108 92 76 96 46 90"
          stroke="#0f3d32"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <g stroke="#145344" strokeWidth="2.4" strokeLinecap="round">
          <path d="M280 26 L256 8 M264 32 L232 12 M242 40 L210 18 M216 48 L182 28 M188 60 L154 38 M158 72 L124 52 M124 84 L92 66 M94 90 L64 74" />
          <path d="M284 30 L268 62 M256 38 L242 76 M226 48 L212 86 M194 60 L182 96 M162 72 L152 108 M126 84 L118 114" />
        </g>
        <g stroke="#e0f2fe" strokeOpacity="0.65" strokeWidth="1.2" strokeLinecap="round">
          <path d="M260 28 L234 14 M214 44 L186 30 M162 66 L132 50 M112 84 L82 70" />
        </g>
        {/* Suspended Champagne Gold Bauble */}
        <line x1="232" y1="45" x2="232" y2="112" stroke="#d4af68" strokeWidth="1.5" />
        <rect x="225" y="110" width="14" height="7" rx="2" fill="#b48436" />
        <circle cx="232" cy="142" r="26" fill="url(#lrpBaubleGold)" />
        <ellipse cx="223" cy="132" rx="6" ry="9" fill="#ffffff" fillOpacity="0.42" transform="rotate(-20 223 132)" />
        {/* Suspended Parisian Cobalt Blue Bauble */}
        <line x1="146" y1="78" x2="146" y2="128" stroke="#d4af68" strokeWidth="1.3" />
        <rect x="141" y="126" width="10" height="6" rx="1.5" fill="#d4af68" />
        <circle cx="146" cy="149" r="19" fill="url(#lrpBaubleBlue)" />
        <ellipse cx="140" cy="142" rx="4.5" ry="6.5" fill="#ffffff" fillOpacity="0.38" transform="rotate(-20 140 142)" />
        {/* Small Cranberry Berry Accent + Gold Star */}
        <circle cx="204" cy="54" r="4" fill="#be123c" />
        <circle cx="196" cy="59" r="3.5" fill="#9f1239" />
        <line x1="88" y1="92" x2="88" y2="124" stroke="#d4af68" strokeWidth="1.1" strokeOpacity="0.8" />
        <path
          d="M88 120 L91 129 L100 132 L91 135 L88 144 L85 135 L76 132 L85 129 Z"
          fill="#f5d896"
        />
      </svg>
    </>
  );
}

/**
 * 2026 Awwwards Swiss-Bento Streetwear Live Drop Clock (`JetBrains Mono` tabular readout)
 * Replaces dated boxed countdown tiles with a razor-sharp industrial status readout.
 */
function SummerDropMonoClock({ endsAt }: { endsAt?: string | null }) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const targetMs = useMemo(() => {
    const parsed = endsAt ? Date.parse(endsAt) : NaN;
    if (!Number.isNaN(parsed) && parsed > Date.now() + 3600000) return parsed;
    const summerTarget = Date.parse('2026-12-16T23:59:59+07:00');
    return Date.now() < summerTarget ? summerTarget : Date.now() + 14 * 86400000 + 8 * 3600000;
  }, [endsAt]);

  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  const days = pad(Math.floor(diffSec / 86400));
  const hours = pad(Math.floor((diffSec % 86400) / 3600));
  const mins = pad(Math.floor((diffSec % 3600) / 60));
  const secs = pad(diffSec % 60);

  return (
    <div className="sf26-ss26-clock-bar" aria-label="Đếm ngược Summer Drop 2026">
      <span className="sf26-ss26-live-pill">
        <span className="sf26-ss26-live-dot" aria-hidden="true" />
        <span>Đang mở bán</span>
      </span>
      <span className="sf26-ss26-clock-digits">
        {days} ngày · {hours}:{mins}:{secs}
      </span>
    </div>
  );
}

export function ShopStorefrontPage() {
  const { shopId = '' } = useParams<{ shopId: string }>();
  const navigate = useNavigate();
  const rootRef = useRef<HTMLDivElement | null>(null);

  const designMode =
    new URLSearchParams(window.location.search).get('design') === '1' &&
    window.parent !== window;
  const designDragIndex = useRef<number | null>(null);
  const [designSelectedBlockId, setDesignSelectedBlockId] = useState<string | null>(null);
  const [placingPinBlockId, setPlacingPinBlockId] = useState<string | null>(null);

  const [baseShop, setBaseShop] = useState<PublicShopStorefrontDto | null>(null);
  const [designDraft, setDesignDraft] = useState<{
    themeColor: string;
    logoUrl: string;
    coverUrl: string;
    blocks: PublicStorefrontBlockDto[];
    pageStyle?: NonNullable<PublicShopStorefrontDto['storefrontLayout']>['pageStyle'];
    customCss?: string;
  } | null>(null);

  const shop = useMemo<PublicShopStorefrontDto | null>(
    () =>
      baseShop && designDraft
        ? {
            ...baseShop,
            themeColor: designDraft.themeColor,
            logoUrl: designDraft.logoUrl,
            coverUrl: designDraft.coverUrl,
            storefrontLayout: {
              version: baseShop.storefrontLayout?.version ?? 1,
              blocks: designDraft.blocks,
              pageStyle: designDraft.pageStyle,
              customCss: designDraft.customCss,
            },
          }
        : baseShop,
    [baseShop, designDraft],
  );

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<StorefrontTab>('home');
  const [selectedSubCat, setSelectedSubCat] = useState<string>('ALL');
  const [searchText, setSearchText] = useState('');
  const [sortMode, setSortMode] = useState<ProductSortMode>('trusted');
  const [heroSlideIdx, setHeroSlideIdx] = useState(0);
  const [activeHotspotMap, setActiveHotspotMap] = useState<Record<string, string>>({});
  const [savedVouchers, setSavedVouchers] = useState<Record<string, boolean>>({});
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [buyerSession, setBuyerSession] = useState<BuyerAuthSession | null>(() =>
    loadBuyerSession(),
  );
  const [cart, setCart] = useState<BuyerCartResponseDto | null>(null);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState<string | undefined>(undefined);
  const [compareNotice, setCompareNotice] = useState<string | null>(null);

  const { isSelected: isInCompare, toggle: toggleCompare } = useCompareSelection();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setLoading(true);
    setActiveTab('home');
    setSelectedSubCat('ALL');
    setHeroSlideIdx(0);
    void fetchPublicShopStorefront(shopId).then((res) => {
      setBaseShop(res);
      if (res) {
        const realId = res.shopId;
        const savedCode = loadCollectedShopVouchers()[realId];
        if (savedCode) {
          setSavedVouchers((prev) => ({ ...prev, [savedCode]: true }));
        }
        const canonicalSlug = res.shopSlug || toShopSlug(res.shopName, res.shopId);
        if (!designMode && canonicalSlug && shopId !== canonicalSlug) {
          navigate(buildShopPath(res, window.location.search), { replace: true });
        }
      }
      setLoading(false);
    });
  }, [shopId, designMode, navigate]);

  // Show actual shop name in the browser tab title!
  useEffect(() => {
    if (!shop?.shopName) return;
    const prevTitle = document.title;
    document.title = `${shop.shopName} — Zendo Mall`;
    return () => {
      document.title = prevTitle;
    };
  }, [shop?.shopName]);

  useEffect(() => {
    if (!designMode) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window.parent) return;
      const data = event.data;
      if (data?.type === 'dacn2:studio-draft' && data.shopId === shopId && data.payload) {
        setDesignDraft(data.payload);
        if (data.selectedBlockId !== undefined) {
          setDesignSelectedBlockId(data.selectedBlockId);
        }
        if (data.placingPinBlockId !== undefined) {
          setPlacingPinBlockId(data.placingPinBlockId);
        }
      }
    };
    window.addEventListener('message', onMessage);
    if (baseShop) {
      window.parent.postMessage(
        { type: 'dacn2:studio-ready', shopId },
        window.location.origin,
      );
    }
    return () => window.removeEventListener('message', onMessage);
  }, [designMode, shopId, baseShop]);

  const emitStudioAction = (action: Record<string, unknown>) => {
    if (!designMode) return;
    window.parent.postMessage({ ...action, shopId }, window.location.origin);
  };

  useEffect(() => {
    if (!buyerSession?.accessToken) {
      setCart(null);
      return;
    }
    setCartLoading(true);
    void fetchCart(buyerSession.accessToken)
      .then(setCart)
      .catch(() => setCart(null))
      .finally(() => setCartLoading(false));
  }, [buyerSession?.accessToken]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  const subCategories = useMemo(() => {
    if (!shop) return [];
    const set = new Set<string>();
    for (const p of shop.products) {
      if (p.subCategory?.trim()) set.add(p.subCategory.trim());
    }
    return Array.from(set);
  }, [shop]);

  const filteredProducts = useMemo(() => {
    if (!shop) return [];
    const q = searchText.trim().toLowerCase();
    const list = shop.products.filter((p) => {
      if (selectedSubCat !== 'ALL' && p.subCategory !== selectedSubCat) {
        return false;
      }
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.subCategory ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortMode === 'price_asc') {
      list.sort((a, b) => getMinPrice(a) - getMinPrice(b));
    } else if (sortMode === 'price_desc') {
      list.sort((a, b) => getMinPrice(b) - getMinPrice(a));
    } else {
      list.sort((a, b) => {
        const ra = a.reviewSummary?.trustWeightedRating ?? a.reviewSummary?.avgRating ?? 0;
        const rb = b.reviewSummary?.trustWeightedRating ?? b.reviewSummary?.avgRating ?? 0;
        return rb - ra;
      });
    }
    return list;
  }, [shop, selectedSubCat, searchText, sortMode]);

  const previewSeasonParam = useMemo<SeasonKey | null>(() => {
    const raw = (new URLSearchParams(window.location.search).get('previewSeason') || '')
      .trim()
      .toUpperCase();
    const valid: SeasonKey[] = [
      'BLACK_FRIDAY',
      'NOEL',
      'TET',
      'HALLOWEEN',
      'SUMMER',
      'CUSTOM',
    ];
    return valid.includes(raw as SeasonKey) ? (raw as SeasonKey) : null;
  }, []);

  const activeBlocks = useMemo<PublicStorefrontBlockDto[]>(() => {
    if (!shop) return [];
    const custom = (shop.storefrontLayout?.blocks ?? []).filter((b) => b.enabled !== false);
    const baseList: PublicStorefrontBlockDto[] =
      custom.length > 0
        ? [...custom]
        : [
            {
              id: 'default-promo',
              type: 'PROMO_HIGHLIGHT',
              enabled: true,
              title: 'Ưu Đãi & Đặc Quyền Gian Hàng Chính Thức',
              subtitle: 'Áp dụng trực tiếp cho các đơn hàng đặt tại gian hàng',
            },
            {
              id: 'default-trusted',
              type: 'PRODUCT_COLLECTION',
              enabled: true,
              title: 'Thiết Kế Nổi Bật Bảo Chứng AI',
              subtitle: 'Tuyển chọn theo điểm Sao Thực & đánh giá minh bạch',
              selectionMode: 'TOP_TRUSTED',
              limit: 8,
              columns: 4,
            },
          ];

    // Live preview mode (`?previewSeason=BLACK_FRIDAY|NOEL|...`) inserts a non-destructive showcase without touching saved blocks
    if (previewSeasonParam && !baseList.some((b) => b.type === 'SEASONAL_CAMPAIGN')) {
      const virtualBlock: PublicStorefrontBlockDto = {
        id: `preview-campaign-${previewSeasonParam.toLowerCase()}`,
        type: 'SEASONAL_CAMPAIGN',
        enabled: true,
        width: 'FULL',
        title: `Chiến dịch ${previewSeasonParam}`,
        seasonalShowcase: buildFallbackSeasonalShowcase(shop, previewSeasonParam),
      };
      const insertIdx = baseList[0]?.type === 'HERO_BANNER' ? 1 : 0;
      baseList.splice(insertIdx, 0, virtualBlock);
    }

    return baseList;
  }, [shop, previewSeasonParam]);

  const activeCampaignShowcase = useMemo<SeasonalCampaignShowcaseDto | null>(() => {
    if (!shop) return null;
    const block = activeBlocks.find((b) => b.type === 'SEASONAL_CAMPAIGN' && b.enabled !== false);
    if (!block) return null;
    return block.seasonalShowcase ?? buildFallbackSeasonalShowcase(shop, 'BLACK_FRIDAY');
  }, [shop, activeBlocks]);

  const handleSaveVoucher = (code: string) => {
    const normalized = code.trim().toUpperCase();
    setSavedVouchers((prev) => ({ ...prev, [code]: true, [normalized]: true }));
    const realShopId = baseShop?.shopId || shopId;
    if (realShopId) {
      saveCollectedShopVoucher(realShopId, normalized);
    }
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(normalized).catch(() => {});
    }
    showToast(`Đã lưu mã "${normalized}" vào ví! Sẽ tự động gợi ý trừ tiền khi Thanh toán.`);
  };

  const handleCampaignQuickAdd = async (
    product: PublicProductDto,
    variant: PublicProductDto['variants'][number],
  ): Promise<boolean> => {
    if (designMode) return false;
    if (!buyerSession?.accessToken) {
      navigate(
        `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}&reason=${encodeURIComponent('Đăng nhập tài khoản Người mua để thêm sản phẩm vào giỏ hàng.')}`,
      );
      return false;
    }
    try {
      const updated = await addCartItem(buyerSession.accessToken, {
        productId: product.id,
        variantId: variant.id,
        quantity: 1,
      });
      setCart(updated);
      showToast(`Đã thêm "${product.name}" (${variant.skuCode}) vào giỏ hàng!`);
      return true;
    } catch {
      showToast('Không thể thêm sản phẩm vào giỏ lúc này. Vui lòng thử lại.');
      return false;
    }
  };

  const handleCampaignAddPair = async (
    mainProduct: PublicProductDto,
    mainVariant: PublicProductDto['variants'][number],
    boosterProduct: PublicProductDto,
    boosterVariant: PublicProductDto['variants'][number],
    voucherCode: string,
  ): Promise<void> => {
    if (designMode) return;
    if (!buyerSession?.accessToken) {
      navigate(
        `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}&reason=${encodeURIComponent('Đăng nhập tài khoản Người mua để thêm cặp sản phẩm vào giỏ.')}`,
      );
      return;
    }
    try {
      await addCartItem(buyerSession.accessToken, {
        productId: mainProduct.id,
        variantId: mainVariant.id,
        quantity: 1,
      });
      const updated = await addCartItem(buyerSession.accessToken, {
        productId: boosterProduct.id,
        variantId: boosterVariant.id,
        quantity: 1,
      });
      setCart(updated);
      showToast(`Đã thêm cả cặp đủ đơn & lưu mã "${voucherCode}" sẵn sàng ở bước Thanh toán!`);
    } catch {
      showToast('Không thể thêm cặp sản phẩm vào giỏ lúc này.');
    }
  };

  const renderProductCard = (product: PublicProductDto) => {
    const minPrice = getMinPrice(product);
    const totalStock = getTotalStock(product);
    const shield = resolveProductSkuShield(product);
    const rating =
      product.reviewSummary?.trustWeightedRating ??
      product.reviewSummary?.avgRating ??
      0;
    const revCount = product.reviewSummary?.reviewCount ?? 0;
    const compared = isInCompare(product.id);
    const primaryImg = getProductImageUrl(product);
    const secondaryImg =
      product.images && product.images.length > 1 && product.images[1] !== primaryImg
        ? product.images[1]
        : null;

    return (
      <article key={product.id} className="sf26-prod-card">
        <Link
          to={`/products/${product.id}`}
          className="sf26-prod-media"
          onClick={(e) => {
            if (designMode) e.preventDefault();
          }}
        >
          <img
            src={primaryImg}
            alt={product.name}
            loading="lazy"
            className={`sf26-prod-img-primary ${secondaryImg ? '' : 'is-single'}`}
          />
          {secondaryImg && (
            <img
              src={secondaryImg}
              alt={`${product.name} góc nhìn 2`}
              loading="lazy"
              className="sf26-prod-img-secondary"
            />
          )}

          <span
            className={`sf26-shield-tag ${shield.status === 'WARNING' ? 'is-warn' : ''}`}
          >
            {shield.status === 'WARNING' ? (
              <ShieldWarning size={12} weight="fill" />
            ) : (
              <ShieldCheck size={12} weight="fill" />
            )}
            <span>{shield.status === 'WARNING' ? 'Lưu ý review' : 'Khiên Xanh'}</span>
          </span>

          {totalStock <= 0 && (
            <span
              style={{
                position: 'absolute',
                top: 10,
                right: 10,
                zIndex: 3,
                padding: '4px 9px',
                borderRadius: 999,
                background: 'rgba(24,24,27,0.84)',
                color: '#fff',
                fontSize: 10.5,
                fontWeight: 700,
              }}
            >
              Hết hàng
            </span>
          )}

          <div className="sf26-prod-hover-bar">
            <span>Xem chi tiết</span>
            <button
              type="button"
              title="Đưa vào Bàn cân AI"
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '4px 9px',
                background: compared ? '#10b981' : 'rgba(255,255,255,0.18)',
                color: '#ffffff',
                fontSize: 11,
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
              }}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (designMode) return;
                const res = toggleCompare(product);
                if (!res.ok && res.message) {
                  setCompareNotice(res.message);
                }
              }}
            >
              <Scales size={13} weight={compared ? 'fill' : 'bold'} />
              <span>{compared ? 'Đã chọn' : 'So sánh'}</span>
            </button>
          </div>
        </Link>

        <div className="sf26-prod-meta">
          <div className="sf26-prod-cat-row">
            <span>{product.subCategory || CATEGORY_LABELS[product.category]}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
              <Star size={11} weight="fill" color="#d97706" />
              {rating > 0 ? rating.toFixed(1) : 'Mới'}
            </span>
          </div>
          <Link
            to={`/products/${product.id}`}
            className="sf26-prod-title"
            onClick={(e) => {
              if (designMode) e.preventDefault();
            }}
          >
            {product.name}
          </Link>
          <div className="sf26-prod-price-line">
            <strong className="sf26-prod-price">{formatVnd(minPrice)}</strong>
            <span style={{ fontSize: 11.5, color: 'var(--sf26-text-muted)' }}>
              {revCount > 0 ? `${revCount} review thực` : 'Mall 100%'}
            </span>
          </div>
        </div>
      </article>
    );
  };

  if (loading) {
    return (
      <div className="sf26-root" style={{ paddingTop: 120, textAlign: 'center' }}>
        <div className="sf26-container">
          <p style={{ color: 'var(--sf26-text-muted)', fontWeight: 600 }}>
            Đang tải gian hàng chính thức...
          </p>
        </div>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="sf26-root" style={{ paddingTop: 120, textAlign: 'center' }}>
        <div className="sf26-container">
          <h2>Gian hàng hiện không còn khả dụng</h2>
          <p style={{ color: 'var(--sf26-text-muted)', marginBottom: 20 }}>
            Gian hàng có thể đã bị tạm gỡ kiểm duyệt, tạm ngưng hoạt động hoặc
            đường dẫn không hợp lệ. Các đơn hàng cũ của bạn vẫn được giữ nguyên.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Button
              variant="primary"
              label="Quay về Trang chủ Zendo"
              onClick={() => navigate('/')}
            />
            <Button
              variant="secondary"
              label="Xem Đơn mua của tôi"
              onClick={() => navigate('/orders')}
            />
          </div>
        </div>
      </div>
    );
  }

  const ps = shop.storefrontLayout?.pageStyle;
  const isTetTheme = ps?.atmosphereEffect === 'SAKURA_TET';
  const isSnowTheme = ps?.atmosphereEffect === 'SNOW';
  const isSummerTheme =
    !isTetTheme &&
    !isSnowTheme &&
    (activeCampaignShowcase?.seasonKey === 'SUMMER' || ps?.atmosphereEffect === 'SPARKLE');
  const darkMode = isDarkColorHint(ps?.backgroundColor, ps?.backgroundGradient, isTetTheme);
  const accentColor = isTetTheme && !darkMode ? '#c81e1e' : shop.themeColor || '#18181b';
  const totalCartQty = cart?.totalItems ?? 0;

  const effectiveBgColor =
    isTetTheme && !darkMode ? '#fbf8f1' : ps?.backgroundColor || '#fbf8f1';

  const overlayAlpha = ((ps?.backgroundOverlayOpacity ?? 24) / 100).toFixed(2);
  let combinedBg = 'none';
  if (ps?.backgroundImageUrl) {
    combinedBg = `linear-gradient(rgba(9,9,11,${overlayAlpha}), rgba(9,9,11,${overlayAlpha})), url("${ps.backgroundImageUrl}")`;
  } else if (ps?.backgroundGradient && !(isTetTheme && !darkMode)) {
    combinedBg = ps.backgroundGradient;
  }

  let safeCustomCss = '';
  try {
    safeCustomCss = sanitizeScopedCssClient(shop.storefrontLayout?.customCss ?? '');
  } catch {
    safeCustomCss = '';
  }

  const shellVars: CSSProperties = {
    '--shop-accent': accentColor,
    '--sf-bg-color': effectiveBgColor,
    '--sf-bg-combined': combinedBg,
    '--sf-bg-fit': ps?.backgroundFit === 'CONTAIN' ? 'contain' : 'cover',
    '--sf-side-padding': `${ps?.sidePadding ?? 24}px`,
  } as CSSProperties;

  const hasTopHero =
    activeTab === 'home' &&
    activeBlocks.length > 0 &&
    activeBlocks[0].type === 'HERO_BANNER' &&
    (activeBlocks[0].slides?.length ?? 0) > 0;

  const wrapWithStudioControls = (
    block: PublicStorefrontBlockDto,
    bIndex: number,
    content: ReactElement,
  ) => {
    if (!designMode) {
      return <div key={block.id}>{content}</div>;
    }
    const isSelected = designSelectedBlockId === block.id;
    return (
      <div
        key={block.id}
        className={`sf-design-wrap ${isSelected ? 'is-selected' : ''}`}
        draggable
        onDragStart={() => {
          designDragIndex.current = bIndex;
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (designDragIndex.current !== null && designDragIndex.current !== bIndex) {
            emitStudioAction({
              type: 'dacn2:studio-move',
              from: designDragIndex.current,
              to: bIndex,
            });
          }
          designDragIndex.current = null;
        }}
        onClick={(e) => {
          e.stopPropagation();
          setDesignSelectedBlockId(block.id);
          emitStudioAction({
            type: 'dacn2:studio-select',
            region: 'block',
            blockId: block.id,
          });
        }}
      >
        <div className="sf-design-floating-bar" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            title="Chỉnh sửa / Thay đồ khối này"
            onClick={() => {
              setDesignSelectedBlockId(block.id);
              emitStudioAction({
                type: 'dacn2:studio-select',
                region: 'block',
                blockId: block.id,
              });
            }}
          >
            <PencilSimple size={13} weight="bold" />
            <span>Sửa</span>
          </button>
          <button
            type="button"
            title="Đưa khối lên trên"
            disabled={bIndex === 0}
            onClick={() =>
              emitStudioAction({
                type: 'dacn2:studio-move',
                from: bIndex,
                to: bIndex - 1,
              })
            }
          >
            <ArrowUp size={13} weight="bold" />
          </button>
          <button
            type="button"
            title="Đưa khối xuống dưới"
            disabled={bIndex === activeBlocks.length - 1}
            onClick={() =>
              emitStudioAction({
                type: 'dacn2:studio-move',
                from: bIndex,
                to: bIndex + 1,
              })
            }
          >
            <ArrowDown size={13} weight="bold" />
          </button>
          <button
            type="button"
            title="Đổi Tràn viền / Theo khung"
            onClick={() =>
              emitStudioAction({
                type: 'dacn2:studio-toggle-width',
                blockId: block.id,
              })
            }
          >
            <ArrowsOutLineHorizontal size={13} weight="bold" />
          </button>
          <button
            type="button"
            title="Nhân bản khối"
            onClick={() =>
              emitStudioAction({
                type: 'dacn2:studio-duplicate',
                blockId: block.id,
              })
            }
          >
            <CopySimple size={13} weight="bold" />
          </button>
          <button
            type="button"
            title="Xóa khối"
            onClick={() =>
              emitStudioAction({
                type: 'dacn2:studio-delete',
                blockId: block.id,
              })
            }
          >
            <Trash size={13} weight="bold" color="#fda4af" />
          </button>
        </div>
        {content}
      </div>
    );
  };

  const renderTopHero = (heroBlock: PublicStorefrontBlockDto) => {
    const slides = heroBlock.slides ?? [];
    const currentIndex = slides.length > 0 ? heroSlideIdx % slides.length : 0;
    const currentSlide = slides[currentIndex] ?? slides[0];
    const heroPhoto =
      (currentIndex === 0 && shop.coverUrl ? shop.coverUrl : currentSlide?.imageUrl) ||
      shop.coverUrl ||
      (shop.products[0] ? getProductImageUrl(shop.products[0]) : '');

    const rawHeadline = cleanViText(currentSlide?.headline || shop.shopName);
    const displayHeadline =
      isTetTheme && /gợi ý\s*thiết kế|xu hướng\s*thương mại|landing\s*page/i.test(rawHeadline)
        ? `Đón Xuân Đinh Mùi 2027 Cùng ${shop.shopName}`
        : rawHeadline;

    // Gentle Poetic Centered Tết Hero + Frosted Glass Frame (Inspired by Kinh Đô Reference!)
    if (isTetTheme && !darkMode) {
      const shortBrand = shop.shopName.split('-')[0].trim();
      const firstVoucher = shop.vouchers?.[0];

      return (
        <section className="sf26-tet-poetic-hero">
          <TetHeritageHeroBackdrop />

          <div className="sf26-container">
            <div className="sf26-tet-glass-hero-card">
              <div className="sf26-tet-cloud-badge">
                <Sparkle size={13} weight="fill" />
                <span>Thấy {shortBrand} Là Thấy Tết · Xuân Đinh Mùi 2027</span>
              </div>

              <h1 className="sf26-tet-poetic-title">{displayHeadline}</h1>

              <p className="sf26-tet-poetic-sub">
                {cleanViText(currentSlide?.caption) ||
                  `Gói trọn tâm ý đầu xuân cùng bộ sưu tập chính hãng từ ${shop.shopName}. Trao quà tinh tế, an tâm mua sắm với đánh giá xác thực từ người mua.`}
              </p>

              {/* 4 Classic Festive Red & Gold Countdown Boxes */}
              <TetLunarCountdownRow />

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                  marginBottom: 26,
                }}
              >
                <Button
                  variant="primary"
                  size="lg"
                  label="Khám Phá Quà & Sản Phẩm Tết"
                  onClick={() => {
                    if (!designMode) setActiveTab('products');
                  }}
                />
                <Button
                  variant="secondary"
                  size="lg"
                  label="Nhờ AI Chọn Quà Hợp Ý"
                  icon={<Sparkle size={15} weight="fill" />}
                  onClick={() => {
                    if (designMode) return;
                    setAiPrompt(
                      `Chào ${shop.shopName}, gợi ý giúp mình set quà hoặc sản phẩm mặc Tết đẹp nhất kèm mã lì xì hôm nay!`,
                    );
                    setAiDrawerOpen(true);
                  }}
                />
              </div>

              {/* Twin Frosted-Glass Cards inside Hero (Inspired by Kinh Đô Twin Bottom Cards) */}
              <div className="sf26-tet-twin-cards">
                <div className="sf26-tet-mini-glass">
                  <div>
                    <span className="sf26-sec-kicker" style={{ marginBottom: 4 }}>
                      Lộc Xuân Mở Hàng
                    </span>
                    <h4>
                      {firstVoucher
                        ? `Bao Lì Xì ${
                            firstVoucher.discountType === 'PERCENT'
                              ? `Giảm ${firstVoucher.discountValue}%`
                              : `Giảm ${formatVnd(firstVoucher.discountValue)}`
                          } · Mã ${firstVoucher.code}`
                        : 'Ưu Đãi Giao Nhanh Hỏa Tốc Mùa Tết'}
                    </h4>
                    <p>
                      {firstVoucher
                        ? `Áp dụng cho đơn từ ${formatVnd(firstVoucher.minOrderValue)} tại gian hàng chính thức.`
                        : 'Đổi trả miễn phí linh hoạt · Cam kết hàng chuẩn chính hãng 100%.'}
                    </p>
                  </div>
                  {firstVoucher && (
                    <div>
                      <Button
                        variant={savedVouchers[firstVoucher.code] ? 'secondary' : 'primary'}
                        size="sm"
                        label={
                          savedVouchers[firstVoucher.code]
                            ? 'Đã Nhận Lộc Xuân'
                            : `Nhận Lì Xì ${firstVoucher.code}`
                        }
                        onClick={() => handleSaveVoucher(firstVoucher.code)}
                      />
                    </div>
                  )}
                </div>

                <div className="sf26-tet-mini-glass">
                  <div>
                    <span className="sf26-sec-kicker" style={{ marginBottom: 4 }}>
                      Bảo Chứng Gian Hàng Mall
                    </span>
                    <h4>
                      ★{' '}
                      {shop.shopStats?.avgTrustRating
                        ? shop.shopStats.avgTrustRating.toFixed(2)
                        : '4.88'}{' '}
                      Sao Thực · {shop.shopStats?.avgTrustScorePercent ?? 96}% Đánh giá thật
                    </h4>
                    <p>
                      {shop.productCount} thiết kế tuyển chọn đang mở bán · Hỗ trợ tư vấn AI &
                      CSKH 24/7 xuyên Tết.
                    </p>
                  </div>
                  <div>
                    <Button
                      variant="ghost"
                      size="sm"
                      label="Xem chính sách bảo hành & đổi trả →"
                      onClick={() => setActiveTab('policy')}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 2026 Parisian Midnight Noel Editorial Hero when Shop is in Noel (`SNOW`) Mode
    if (isSnowTheme && !darkMode) {
      const noelHeroBg = heroPhoto || '/campaigns/laroche-noel-2026-hero.jpg';
      const firstVoucher = shop.vouchers?.[0];
      return (
        <section className="sf26-hero-band sf26-noel-hero-band">
          <NoelParisianHeroBackdrop />
          <div className="sf26-container">
            <div
              className="sf26-noel-hero-card"
              style={{ backgroundImage: `url("${noelHeroBg}")` }}
            >
              <div className="sf26-noel-hero-scrim" aria-hidden="true" />
              <div className="sf26-noel-hero-inner">
                <div className="sf26-noel-hero-copy">
                  <div className="sf26-noel-kicker">
                    <Snowflake size={14} weight="bold" color="#f5d896" />
                    <span>PARISIAN NOEL 2026 · {shop.shopName}</span>
                  </div>

                  <h1 className="sf26-noel-title">{displayHeadline}</h1>

                  <p className="sf26-noel-sub">
                    {cleanViText(currentSlide?.caption) ||
                      `Tuyển tập liệu trình phục hồi & dưỡng ẩm chuyên sâu mùa đông từ ${shop.shopName}. Hộp quà bạc phiên bản Giáng Sinh 2026, giao nhanh kịp đêm Noel.`}
                  </p>

                  <NoelWinterCountdownRow />

                  <div className="sf26-noel-cta-row">
                    <button
                      type="button"
                      className="sf26-noel-btn-primary"
                      onClick={() => {
                        if (designMode) return;
                        if (activeCampaignShowcase) {
                          setActiveTab('campaign');
                        } else if (currentSlide?.targetProductId) {
                          navigate(`/products/${currentSlide.targetProductId}`);
                        } else {
                          setActiveTab('products');
                        }
                      }}
                    >
                      <Gift size={16} weight="bold" />
                      <span>{cleanViText(currentSlide?.ctaLabel) || 'Khám Phá Quà Tặng Noel'}</span>
                    </button>

                    <button
                      type="button"
                      className="sf26-noel-btn-glass"
                      onClick={() => {
                        if (designMode) return;
                        setAiPrompt(
                          `Chào ${shop.shopName}, hãy tư vấn giúp mình bộ quà tặng hoặc liệu trình dưỡng ẩm phục hồi da mùa đông Noel 2026 phù hợp nhất kèm mã ưu đãi!`,
                        );
                        setAiDrawerOpen(true);
                      }}
                    >
                      <Sparkle size={15} weight="fill" />
                      <span>AI Tư Vấn Quà Noel</span>
                    </button>

                    {slides.length > 1 && (
                      <div className="sf26-noel-slide-nav">
                        <button
                          type="button"
                          aria-label="Slide trước"
                          onClick={(e) => {
                            e.stopPropagation();
                            setHeroSlideIdx((i) => (i - 1 + slides.length) % slides.length);
                          }}
                        >
                          <CaretLeft size={14} weight="bold" />
                        </button>
                        <span>
                          {currentIndex + 1} / {slides.length}
                        </span>
                        <button
                          type="button"
                          aria-label="Slide kế tiếp"
                          onClick={(e) => {
                            e.stopPropagation();
                            setHeroSlideIdx((i) => (i + 1) % slides.length);
                          }}
                        >
                          <CaretRight size={14} weight="bold" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Liquid Glass Trust & Holiday Perk Bar */}
              <div className="sf26-noel-glass-footer" aria-label="Đặc quyền Giáng Sinh 2026">
                <div className="sf26-noel-perk">
                  <Star size={16} weight="fill" color="#f5d896" />
                  <div>
                      <strong>
                        {shop.shopStats?.avgTrustRating
                          ? `${shop.shopStats.avgTrustRating.toFixed(2)}★`
                          : '4.9★'}{' '}
                        · {shop.shopStats?.avgTrustScorePercent ?? 96}% Đánh giá thật
                      </strong>
                      <span>Bảo chứng minh bạch</span>
                  </div>
                </div>
                <div className="sf26-noel-perk">
                  <Gift size={16} weight="duotone" color="#f5d896" />
                  <div>
                    <strong>
                      {firstVoucher
                        ? `Mã ${firstVoucher.code} · Giảm ${
                            firstVoucher.discountType === 'PERCENT'
                              ? `${firstVoucher.discountValue}%`
                              : formatVnd(firstVoucher.discountValue)
                          }`
                        : 'Hộp Quà Giáng Sinh Phiên Bản Pháp'}
                    </strong>
                    <span>
                      {firstVoucher
                        ? `Đơn từ ${formatVnd(firstVoucher.minOrderValue)} · Bấm lưu ngay bên dưới`
                        : 'Tặng kèm thiệp chúc mừng Giáng Sinh'}
                    </span>
                  </div>
                </div>
                <div className="sf26-noel-perk">
                  <ShieldCheck size={16} weight="fill" color="#f5d896" />
                  <div>
                    <strong>{shop.productCount} Liệu Trình Chính Hãng</strong>
                    <span>Chuẩn khoa học da liễu · Giao nhanh trước 24/12</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      );
    }

    // 2026 Awwwards Asymmetric Swiss-Bento Streetwear Hero (`Ader Error × Musinsa × Gentle Monster`)
    if (isSummerTheme && !darkMode) {
      const summerHeroBg = heroPhoto || '/campaigns/teelab-ss26-editorial-hero.jpg';
      const firstVoucher = shop.vouchers?.[0];
      const featuredProd =
        (currentSlide?.targetProductId
          ? shop.products.find((p) => p.id === currentSlide.targetProductId)
          : undefined) ??
        shop.products.find((p) => getTotalStock(p) > 0) ??
        shop.products[0];
      const featuredPrice = featuredProd ? getMinPrice(featuredProd) : 0;
      const featuredRating =
        featuredProd?.reviewSummary?.trustWeightedRating ??
        featuredProd?.reviewSummary?.avgRating ??
        4.1;

      return (
        <section className="sf26-ss26-hero-band">
          <div className="sf26-container">
            <div className="sf26-ss26-bento-frame">
              {/* LEFT 62%: Full-Bleed Unobstructed 35mm Sunlit Editorial Lookbook */}
              <div className="sf26-ss26-media-pane">
                <img
                  src={summerHeroBg}
                  alt={displayHeadline}
                  className="sf26-ss26-media-img"
                />
                <div className="sf26-ss26-media-top">
                  <span className="sf26-ss26-coord-tag">
                    <Sun size={12} weight="fill" />
                    <span>Summer Edit 2026 · Look 0{currentIndex + 1}</span>
                  </span>
                </div>
                <div className="sf26-ss26-media-bottom">
                  <span className="sf26-ss26-media-meta">
                    {shop.shopName} · Bộ sưu tập Mùa Hè 2026
                  </span>
                  {slides.length > 1 && (
                    <div className="sf26-ss26-slide-ctrl">
                      <button
                        type="button"
                        aria-label="Slide trước"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHeroSlideIdx((i) => (i - 1 + slides.length) % slides.length);
                        }}
                      >
                        <CaretLeft size={13} weight="bold" />
                      </button>
                      <span>
                        0{currentIndex + 1} / 0{slides.length}
                      </span>
                      <button
                        type="button"
                        aria-label="Slide kế tiếp"
                        onClick={(e) => {
                          e.stopPropagation();
                          setHeroSlideIdx((i) => (i + 1) % slides.length);
                        }}
                      >
                        <CaretRight size={13} weight="bold" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* RIGHT 38%: Soft Sun-Washed Bento Stack (Editorial Intro + Featured Piece) */}
              <div className="sf26-ss26-bento-col">
                <div className="sf26-ss26-manifesto-cell">
                  <div className="sf26-ss26-cell-head">
                    <span className="sf26-ss26-mono-index">Summer Collection 2026</span>
                    <SummerDropMonoClock endsAt={activeCampaignShowcase?.countdownEndsAt} />
                  </div>

                  <h1 className="sf26-ss26-title">{displayHeadline}</h1>

                  <p className="sf26-ss26-sub">
                    {cleanViText(currentSlide?.caption) ||
                      `Phom rộng thoáng nhẹ, chất liệu bền dáng chuẩn tinh thần streetwear tự do 2026 từ ${shop.shopName}.`}
                  </p>

                  <div className="sf26-ss26-cta-row">
                    <button
                      type="button"
                      className="sf26-ss26-btn-carbon"
                      onClick={() => {
                        if (designMode) return;
                        const el = document.getElementById('sf26-seasonal-campaign-stage');
                        if (el) {
                          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        } else {
                          setActiveTab('products');
                        }
                      }}
                    >
                      <span>{cleanViText(currentSlide?.ctaLabel) || 'Khám phá Bộ sưu tập'}</span>
                      <ArrowUpRight size={15} weight="bold" />
                    </button>

                    <button
                      type="button"
                      className="sf26-ss26-btn-outline"
                      onClick={() => {
                        if (designMode) return;
                        setAiPrompt(
                          `Chào ${shop.shopName}, phối giúp mình 1 outfit Streetwear mùa hè 2026 form rộng đi phố hoặc đi biển kèm mã ưu đãi tốt nhất!`,
                        );
                        setAiDrawerOpen(true);
                      }}
                    >
                      <Sparkle size={14} weight="fill" />
                      <span>AI Phối Đồ Hè</span>
                    </button>
                  </div>
                </div>

                {/* Bottom Bento Cell: Live Featured Piece Micro-Card */}
                {featuredProd && (
                  <Link
                    to={`/products/${featuredProd.id}`}
                    className="sf26-ss26-featured-cell"
                    onClick={(e) => {
                      if (designMode) e.preventDefault();
                    }}
                  >
                    <div className="sf26-ss26-feat-thumb">
                      <img src={getProductImageUrl(featuredProd)} alt={featuredProd.name} />
                    </div>
                    <div className="sf26-ss26-feat-info">
                      <div className="sf26-ss26-feat-kicker">
                        <span>Thiết kế nổi bật trong ảnh</span>
                        <ArrowUpRight size={14} weight="bold" />
                      </div>
                      <strong>{featuredProd.name}</strong>
                      <div className="sf26-ss26-feat-meta">
                        <span className="sf26-ss26-feat-price">{formatVnd(featuredPrice)}</span>
                        <span className="sf26-ss26-feat-trust">
                          ★ {featuredRating.toFixed(1)} · Khiên Xanh
                        </span>
                      </div>
                    </div>
                  </Link>
                )}
              </div>
            </div>

            {/* Bottom 4-Column Soft Spec Strip */}
            <div className="sf26-ss26-spec-strip" aria-label="Thông số gian hàng Mùa Hè 2026">
              <div className="sf26-ss26-spec-item">
                <span>Đánh giá xác thực</span>
                <strong>
                  {shop.shopStats?.avgTrustRating
                    ? `${shop.shopStats.avgTrustRating.toFixed(2)}★`
                    : '4.13★'}{' '}
                  · {shop.shopStats?.avgTrustScorePercent ?? 81}% tin cậy
                </strong>
              </div>
              <button
                type="button"
                className="sf26-ss26-spec-item is-clickable"
                onClick={() => {
                  if (firstVoucher) handleSaveVoucher(firstVoucher.code);
                }}
              >
                <span>Ưu đãi Mùa Hè 2026</span>
                <strong>
                  {firstVoucher
                    ? `Mã ${firstVoucher.code} · Giảm ${
                        firstVoucher.discountType === 'PERCENT'
                          ? `${firstVoucher.discountValue}%`
                          : formatVnd(firstVoucher.discountValue)
                      }${savedVouchers[firstVoucher.code] ? ' (Đã lưu)' : ' →'}`
                    : 'Đặc quyền Summer 2026'}
                </strong>
              </button>
              <div className="sf26-ss26-spec-item">
                <span>Chính sách đổi size</span>
                <strong>Miễn phí trong 7 ngày</strong>
              </div>
              <div className="sf26-ss26-spec-item">
                <span>Gian hàng chính hãng</span>
                <strong>{shop.productCount} thiết kế Local Brand</strong>
              </div>
            </div>
          </div>
        </section>
      );
    }

    // Standard Frosted-Glass Split Hero for Editorial / Dark / Winter Themes
    return (
      <section className="sf26-hero-band">
        <div className="sf26-container">
          <div className="sf26-hero-split">
            <div>
              <div className="sf26-hero-kicker">
                <Sparkle size={13} weight="fill" />
                <span>
                  {isSnowTheme
                    ? `Mùa Lễ Hội Thu Đông · ${shop.shopName}`
                    : `${shop.shopName} · Gian Hàng Chính Hãng`}
                </span>
              </div>

              <h1 className="sf26-hero-headline">{displayHeadline}</h1>

              {currentSlide?.caption && (
                <p className="sf26-hero-caption">{cleanViText(currentSlide.caption)}</p>
              )}

              <div className="sf26-hero-cta-row">
                <Button
                  variant="primary"
                  size="lg"
                  label={cleanViText(currentSlide?.ctaLabel) || 'Khám phá Bộ sưu tập'}
                  onClick={() => {
                    if (designMode) return;
                    if (currentSlide?.targetProductId) {
                      navigate(`/products/${currentSlide.targetProductId}`);
                    } else if (currentSlide?.targetSubCategory) {
                      setSelectedSubCat(currentSlide.targetSubCategory);
                      setActiveTab('products');
                    } else {
                      setActiveTab('products');
                    }
                  }}
                />

                <Button
                  variant="secondary"
                  size="lg"
                  label="Tư vấn AI Stylist"
                  icon={<Sparkle size={15} weight="fill" />}
                  onClick={() => {
                    if (designMode) return;
                    setAiPrompt(
                      `Chào ${shop.shopName}, hãy tư vấn cho mình món đồ đáng mua nhất và mã ưu đãi hôm nay!`,
                    );
                    setAiDrawerOpen(true);
                  }}
                />

                {slides.length > 1 && (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Button
                      variant="ghost"
                      size="sm"
                      isIconOnly
                      label="Slide trước"
                      icon={<CaretLeft size={15} weight="bold" />}
                      onClick={(e) => {
                        e.stopPropagation();
                        setHeroSlideIdx((i) => (i - 1 + slides.length) % slides.length);
                      }}
                    />
                    <Text size="sm" color="secondary" hasTabularNumbers>
                      {currentIndex + 1} / {slides.length}
                    </Text>
                    <Button
                      variant="ghost"
                      size="sm"
                      isIconOnly
                      label="Slide kế tiếp"
                      icon={<CaretRight size={15} weight="bold" />}
                      onClick={(e) => {
                        e.stopPropagation();
                        setHeroSlideIdx((i) => (i + 1) % slides.length);
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="sf26-trust-strip" aria-label="Chỉ số Bảo chứng Gian hàng AI">
                <div className="sf26-trust-metric">
                  <span>Sao Thực AI</span>
                  <strong>
                    <Star size={15} weight="fill" color="#d97706" />
                    {shop.shopStats?.avgTrustRating
                      ? shop.shopStats.avgTrustRating.toFixed(2)
                      : '4.88'}
                  </strong>
                </div>
                <div className="sf26-trust-metric">
                  <span>Độ tin cậy</span>
                  <strong>{shop.shopStats?.avgTrustScorePercent ?? 96}% thật</strong>
                </div>
                <div className="sf26-trust-metric">
                  <span>Sản phẩm</span>
                  <strong>{shop.productCount} mẫu</strong>
                </div>
                <div className="sf26-trust-metric">
                  <span>Phản hồi CSKH</span>
                  <strong>{shop.shopStats?.replyRatePercent ?? 98}% (24/7)</strong>
                </div>
              </div>
            </div>

            <div className="sf26-hero-media-frame">
              {heroPhoto && <img src={heroPhoto} alt={displayHeadline} />}
            </div>
          </div>
        </div>
      </section>
    );
  };

  const astryxSlug = resolveAstryxStorefrontSlug(ps, darkMode);

  return (
    <Theme theme={themes[astryxSlug]} mode={darkMode ? 'dark' : 'light'}>
      <div
        ref={rootRef}
        className="sf26-root"
        style={shellVars}
        data-astryx-slug={astryxSlug}
        data-color-mode={darkMode ? 'dark' : 'light'}
        data-atmosphere={ps?.atmosphereEffect ?? 'NONE'}
        data-season-theme={
          isTetTheme ? 'TET' : isSnowTheme ? 'NOEL' : isSummerTheme ? 'SUMMER' : 'DEFAULT'
        }
        data-content-width={ps?.contentWidth ?? 'STANDARD'}
        data-font={ps?.fontPreset ?? 'MODERN'}
      >
        {safeCustomCss && <style>{safeCustomCss}</style>}
        {isTetTheme && !darkMode && <div className="sf26-tet-paper-backdrop" aria-hidden="true" />}
        {isSnowTheme && !darkMode && <WinterFrostAtmosphere />}

        {/* 1. WARM GOLDEN-APRICOT / FROSTED GLASS STICKY HEADER (Inspired by Kinh Đô Top Bar!) */}
        <header className="sf26-sticky-header">
          <div className="sf26-container sf26-header-inner">
            <div className="sf26-header-left">
              {!designMode && (
                <Button
                  variant="ghost"
                  size="sm"
                  label="Sàn"
                  icon={<ArrowLeft size={14} weight="bold" />}
                  onClick={() => navigate('/')}
                />
              )}

              <div
                className="sf26-brand-chip"
                onClick={() => {
                  if (designMode) {
                    emitStudioAction({ type: 'dacn2:studio-select', region: 'cover' });
                  } else {
                    setActiveTab('home');
                  }
                }}
              >
                {shop.logoUrl ? (
                  <img
                    src={shop.logoUrl}
                    alt={shop.shopName}
                    className="sf26-brand-avatar"
                  />
                ) : (
                  <span className="sf26-brand-avatar">
                    <Storefront size={16} weight="duotone" />
                  </span>
                )}
                <span className="sf26-brand-name">{shop.shopName}</span>
                <Badge variant="success" label="Mall" />
              </div>
            </div>

            <nav className="sf26-header-center" aria-label="Danh mục gian hàng">
              {activeCampaignShowcase && (
                <button
                  type="button"
                  className={`sf26-nav-link sf26-nav-campaign ${activeTab === 'campaign' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('campaign')}
                >
                  {activeCampaignShowcase.navTabBadge && (
                    <span
                      className="sf26-nav-campaign-badge"
                      style={{
                        background: activeCampaignShowcase.brandHarmonyPalette.accentColor,
                        color: activeCampaignShowcase.brandHarmonyPalette.textOnAccent,
                      }}
                    >
                      {activeCampaignShowcase.navTabBadge}
                    </span>
                  )}
                  <span>{activeCampaignShowcase.navTabLabel || activeCampaignShowcase.seasonKey}</span>
                </button>
              )}
              <button
                type="button"
                className={`sf26-nav-link ${activeTab === 'home' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('home')}
              >
                {isTetTheme
                  ? 'Đón Tết'
                  : isSnowTheme
                    ? 'Giáng Sinh'
                    : isSummerTheme
                      ? 'Mùa Hè'
                      : 'Trang chủ'}
              </button>
              <button
                type="button"
                className={`sf26-nav-link ${
                  activeTab === 'products' && selectedSubCat === 'ALL' ? 'is-active' : ''
                }`}
                onClick={() => {
                  setSelectedSubCat('ALL');
                  setActiveTab('products');
                }}
              >
                {isTetTheme ? `Sản Phẩm (${shop.productCount})` : `Tất cả (${shop.productCount})`}
              </button>
              {subCategories.slice(0, 2).map((sub) => (
                <button
                  key={sub}
                  type="button"
                  className={`sf26-nav-link sf26-nav-subcat ${
                    activeTab === 'products' && selectedSubCat === sub ? 'is-active' : ''
                  }`}
                  onClick={() => {
                    setSelectedSubCat(sub);
                    setActiveTab('products');
                  }}
                >
                  {sub}
                </button>
              ))}
              <button
                type="button"
                className={`sf26-nav-link ${activeTab === 'policy' ? 'is-active' : ''}`}
                onClick={() => setActiveTab('policy')}
              >
                Hồ sơ
              </button>
            </nav>

            <div className="sf26-header-right">
              <label className="sf26-search-box">
                <MagnifyingGlass size={14} />
                <input
                  type="search"
                  value={searchText}
                  placeholder="Tìm sản phẩm..."
                  onChange={(e) => {
                    setSearchText(e.target.value);
                    if (activeTab !== 'products') setActiveTab('products');
                  }}
                />
              </label>

              {!designMode && (
                <>
                  <button
                    type="button"
                    className="sf26-cart-trigger"
                    aria-label="Giỏ hàng"
                    onClick={() => navigate('/cart')}
                  >
                    <ShoppingCartSimple size={17} weight="bold" />
                    {totalCartQty > 0 && (
                      <span
                        style={{
                          position: 'absolute',
                          top: -4,
                          right: -4,
                          minWidth: 18,
                          height: 18,
                          padding: '0 4px',
                          borderRadius: 999,
                          background: accentColor,
                          color: '#fff',
                          fontSize: 10.5,
                          fontWeight: 800,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {totalCartQty}
                      </span>
                    )}
                  </button>

                  <Button
                    variant="primary"
                    size="sm"
                    label="AI Stylist"
                    icon={<Sparkle size={14} weight="fill" />}
                    onClick={() => {
                      setAiPrompt(
                        `Chào ${shop.shopName}, gợi ý giúp mình các sản phẩm nổi bật nhất và mã giảm giá hôm nay!`,
                      );
                      setAiDrawerOpen(true);
                    }}
                  />
                </>
              )}
            </div>
          </div>
        </header>

        {/* TẦNG 1B (DAC-46): TOP ANNOUNCEMENT RIBBON FOR ACTIVE SEASONAL CAMPAIGN */}
        {activeCampaignShowcase && (
          <SeasonalCampaignRibbon
            showcase={activeCampaignShowcase}
            onJumpToCampaign={() => {
              if (designMode) return;
              if (activeTab === 'home') {
                const el = document.getElementById('sf26-seasonal-campaign-stage');
                if (el) {
                  el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  return;
                }
              }
              setActiveTab('campaign');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
        {isSnowTheme && !darkMode && <NoelFairyLightsGarland />}

        {/* 2. TOP HERO STAGE (Preserved 100% on Home Tab!) */}
        {activeTab === 'home' &&
          hasTopHero &&
          wrapWithStudioControls(activeBlocks[0], 0, renderTopHero(activeBlocks[0]))}

        {/* TAB 0 (DAC-46): DEDICATED CAMPAIGN COLLECTION TAB */}
        {activeTab === 'campaign' && activeCampaignShowcase && (
          <main className="sf26-container sf26-stage-stack" style={{ paddingTop: 22 }}>
            <SeasonalCampaignStage
              shop={shop}
              showcase={activeCampaignShowcase}
              savedVouchers={savedVouchers}
              designMode={designMode}
              onSaveVoucher={handleSaveVoucher}
              onQuickAddVariant={handleCampaignQuickAdd}
              onQuickAddPair={handleCampaignAddPair}
            />
          </main>
        )}

        {/* TAB 1: TRANG CHỦ GIAN HÀNG (Clean Frosted Glass Frames — `.sf26-glass-section`) */}
        {activeTab === 'home' && (
          <main className="sf26-container sf26-stage-stack">
            {activeBlocks.map((block, bIndex) => {
              if (bIndex === 0 && hasTopHero) return null;

              let innerSection: ReactElement | null = null;

              if (block.type === 'HERO_BANNER') {
                const slides = block.slides ?? [];
                if (slides.length > 0) {
                  const s = slides[heroSlideIdx % slides.length] ?? slides[0];
                  innerSection = (
                    <section className="sf26-glass-section">
                      <div className="sf26-spotlight-runway">
                        <div>
                          <span className="sf26-sec-kicker">{shop.shopName}</span>
                          <h2 className="sf26-hero-headline" style={{ fontSize: '2rem' }}>
                            {cleanViText(s.headline)}
                          </h2>
                          <p className="sf26-hero-caption">{cleanViText(s.caption)}</p>
                          <Button
                            variant="primary"
                            label={cleanViText(s.ctaLabel) || 'Khám phá ngay'}
                            onClick={() => setActiveTab('products')}
                          />
                        </div>
                        <div className="sf26-spotlight-frame">
                          <img src={s.imageUrl} alt={cleanViText(s.headline)} />
                        </div>
                      </div>
                    </section>
                  );
                }
              } else if (block.type === 'PROMO_HIGHLIGHT') {
                const vouchers = shop.vouchers ?? [];
                innerSection = (
                  <section className="sf26-glass-section">
                    <div className="sf26-sec-header">
                      <div>
                        <span className="sf26-sec-kicker">
                          {isTetTheme
                            ? 'Lộc Xuân Đinh Mùi 2027 · Bao Lì Xì Gian Hàng'
                            : isSnowTheme
                              ? 'Winter Frost 2026 · Đặc Quyền Quà Tặng Giáng Sinh'
                              : 'Đặc Quyền Khách Hàng · Mã Giảm Giá'}
                        </span>
                        <h3>
                          {isTetTheme
                            ? 'Trao Lộc Đầu Năm · Mở Phong Bao Lì Xì'
                            : isSnowTheme
                              ? 'Quà Tặng Mùa Đông · Lưu Mã Ưu Đãi Noel 2026'
                              : cleanViText(block.title) || 'Mã Ưu Đãi Độc Quyền Của Gian Hàng'}
                        </h3>
                        {block.subtitle && <p>{cleanViText(block.subtitle)}</p>}
                      </div>
                    </div>

                    {vouchers.length > 0 ? (
                      <div className="sf26-voucher-grid">
                        {vouchers.map((v) => {
                          const isSaved = Boolean(savedVouchers[v.code]);
                          const labelMain =
                            v.discountType === 'PERCENT'
                              ? `${isTetTheme ? 'Lì xì' : 'Giảm'} ${v.discountValue}%`
                              : `${isTetTheme ? 'Lì xì' : 'Giảm'} ${formatVnd(v.discountValue)}`;
                          return (
                            <div
                              key={v.code}
                              className={`sf26-voucher-ticket ${
                                isTetTheme ? 'is-tet-lixi' : isSnowTheme ? 'is-noel-frost' : ''
                              }`}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                                {isTetTheme && (
                                  <div className="sf26-lixi-coin" aria-hidden="true">
                                    LỘC
                                  </div>
                                )}
                                {isSnowTheme && !isTetTheme && (
                                  <div className="sf26-noel-gift-coin" aria-hidden="true">
                                    <Gift size={18} weight="duotone" />
                                  </div>
                                )}
                                <div>
                                  <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.25 }}>
                                    {labelMain}
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 13,
                                      color: 'var(--sf26-text-muted)',
                                      marginTop: 4,
                                      lineHeight: 1.4,
                                    }}
                                  >
                                    Đơn từ {formatVnd(v.minOrderValue)}
                                    {v.maxDiscount
                                      ? ` · Tối đa ${formatVnd(v.maxDiscount)}`
                                      : ''}{' '}
                                    · Mã: <strong>{v.code}</strong>
                                  </div>
                                </div>
                              </div>

                              <Button
                                variant={isSaved ? 'secondary' : 'primary'}
                                size="sm"
                                label={
                                  isSaved
                                    ? isTetTheme
                                      ? 'Đã nhận lộc'
                                      : 'Đã lưu mã'
                                    : isTetTheme
                                      ? 'Mở Lì Xì'
                                      : 'Lưu mã'
                                }
                                icon={
                                  isSaved ? (
                                    <Check size={13} weight="bold" />
                                  ) : undefined
                                }
                                onClick={() => handleSaveVoucher(v.code)}
                              />
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <Text color="secondary">{cleanViText(shop.policyAndPromotions)}</Text>
                    )}
                  </section>
                );
              } else if (block.type === 'FLASH_DEAL') {
                const items = selectCollectionProducts(shop.products, block);
                if (items.length > 0) {
                  innerSection = (
                    <section className="sf26-glass-section">
                      <div className="sf26-sec-header">
                        <div>
                          <span className="sf26-sec-kicker">
                            {isTetTheme ? 'Giờ Vàng Đón Xuân' : 'Ưu Đãi Giới Hạn · Giờ Vàng'}
                          </span>
                          <h3>{cleanViText(block.title) || 'Ưu Đãi Giới Hạn Trong Ngày'}</h3>
                          {(block.discountHeadline || block.subtitle) && (
                            <p>{cleanViText(block.discountHeadline || block.subtitle)}</p>
                          )}
                        </div>
                        <FlashCountdownClock endsAt={block.endsAt} />
                      </div>
                      <div className={`sf26-prod-grid cols-${block.columns ?? 4}`}>
                        {items.map((p) => renderProductCard(p))}
                      </div>
                    </section>
                  );
                }
              } else if (block.type === 'PRODUCT_SPOTLIGHT') {
                const spotProd =
                  shop.products.find((p) => p.id === block.spotlightProductId) ??
                  shop.products[0];
                if (spotProd) {
                  const minPrice = getMinPrice(spotProd);
                  const rating =
                    spotProd.reviewSummary?.trustWeightedRating ??
                    spotProd.reviewSummary?.avgRating ??
                    4.9;
                  innerSection = (
                    <section className="sf26-glass-section">
                      <div className="sf26-spotlight-runway">
                        <div className="sf26-spotlight-frame">
                          <img src={getProductImageUrl(spotProd)} alt={spotProd.name} />
                        </div>
                        <div>
                          <span className="sf26-sec-kicker">
                            {cleanViText(block.badgeText) || 'Thiết Kế Tâm Điểm'}
                          </span>
                          <h3
                            className="sf26-spotlight-title"
                            style={{
                              margin: '0 0 12px',
                              fontFamily: "var(--sf26-heading-font, 'Playfair Display', serif)",
                              fontSize: 'clamp(1.55rem, 2.5vw, 2.25rem)',
                              lineHeight: 1.18,
                              letterSpacing: '-0.02em',
                              color: 'var(--sf26-text)',
                            }}
                          >
                            {cleanViText(block.title) || spotProd.name}
                          </h3>
                          <p
                            style={{
                              margin: '0 0 22px',
                              fontSize: 15,
                              lineHeight: 1.65,
                              color: 'var(--sf26-text-muted)',
                            }}
                          >
                            {cleanViText(
                              block.customNote ||
                                block.subtitle ||
                                spotProd.description.slice(0, 220),
                            )}
                          </p>
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 16,
                              marginBottom: 22,
                            }}
                          >
                            <strong style={{ fontSize: 24, fontWeight: 800, color: accentColor }}>
                              {formatVnd(minPrice)}
                            </strong>
                            <Badge
                              variant="warning"
                              label={`${rating.toFixed(1)} Sao Thực AI`}
                            />
                          </div>
                          <Button
                            variant="primary"
                            size="lg"
                            label={cleanViText(block.ctaLabel) || 'Xem chi tiết sản phẩm'}
                            onClick={() => {
                              if (!designMode) navigate(`/products/${spotProd.id}`);
                            }}
                          />
                        </div>
                      </div>
                    </section>
                  );
                }
              } else if (block.type === 'SHOP_THE_LOOK') {
                const lookImg =
                  block.lookImageUrl ||
                  shop.coverUrl ||
                  (shop.products[0] ? getProductImageUrl(shop.products[0]) : '');
                const pins = block.hotspots ?? [];
                const activePinId = activeHotspotMap[block.id] ?? pins[0]?.id ?? '';
                const isPlacingHere = designMode && placingPinBlockId === block.id;

                const handleCanvasClick = (e: MouseEvent<HTMLDivElement>) => {
                  if (!isPlacingHere) return;
                  e.stopPropagation();
                  const rect = e.currentTarget.getBoundingClientRect();
                  const xPercent = Math.round(((e.clientX - rect.left) / rect.width) * 100);
                  const yPercent = Math.round(((e.clientY - rect.top) / rect.height) * 100);
                  emitStudioAction({
                    type: 'dacn2:studio-place-pin',
                    blockId: block.id,
                    xPercent: Math.max(6, Math.min(94, xPercent)),
                    yPercent: Math.max(6, Math.min(94, yPercent)),
                  });
                };

                innerSection = (
                  <section className="sf26-glass-section">
                    <div className="sf26-sec-header">
                      <div>
                        <span className="sf26-sec-kicker">
                          {isTetTheme ? 'Phối Đồ Du Xuân · Shop The Look' : 'Gợi Ý Phối Đồ · Shop The Look'}
                        </span>
                        <h3>{cleanViText(block.title) || 'Phối Đồ Trực Quan Trên Ảnh'}</h3>
                        <p>
                          {isPlacingHere
                            ? 'Đang ở chế độ gắn điểm chạm: Bấm vào vị trí bất kỳ trên ảnh để đặt thẻ sản phẩm.'
                            : cleanViText(block.subtitle) ||
                              'Chạm vào các điểm số trên bức ảnh để xem thiết kế tương ứng'}
                        </p>
                      </div>
                    </div>

                    <div className="sf26-look-stage">
                      <div
                        className={`sf26-look-photo-wrap ${isPlacingHere ? 'is-placing' : ''}`}
                        onClick={handleCanvasClick}
                      >
                        {lookImg && <img src={lookImg} alt={block.title || 'Shop the look'} />}
                        {pins.map((pin, pIdx) => (
                          <button
                            key={pin.id}
                            type="button"
                            className={`sf26-look-dot ${
                              activePinId === pin.id ? 'is-active' : ''
                            }`}
                            style={{ left: `${pin.xPercent}%`, top: `${pin.yPercent}%` }}
                            onMouseEnter={() =>
                              setActiveHotspotMap((m) => ({ ...m, [block.id]: pin.id }))
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveHotspotMap((m) => ({ ...m, [block.id]: pin.id }));
                            }}
                            title={pin.label || `Sản phẩm ${pIdx + 1}`}
                          >
                            {pIdx + 1}
                          </button>
                        ))}
                      </div>

                      <div className="sf26-look-rail">
                        {pins.length === 0 ? (
                          <Text color="secondary">
                            Chưa gắn điểm chạm sản phẩm nào trên bức ảnh này.
                          </Text>
                        ) : (
                          pins.map((pin, pIdx) => {
                            const prod = shop.products.find((p) => p.id === pin.productId);
                            if (!prod) return null;
                            const isAct = activePinId === pin.id;
                            return (
                              <Link
                                key={pin.id}
                                to={`/products/${prod.id}`}
                                className={`sf26-look-card ${isAct ? 'is-active' : ''}`}
                                onMouseEnter={() =>
                                  setActiveHotspotMap((m) => ({ ...m, [block.id]: pin.id }))
                                }
                                onClick={(e) => {
                                  if (designMode) e.preventDefault();
                                }}
                              >
                                <span
                                  style={{
                                    width: 26,
                                    height: 26,
                                    borderRadius: 999,
                                    background: isAct ? accentColor : 'rgba(127,127,127,0.14)',
                                    color: isAct ? '#fff' : 'var(--sf26-text)',
                                    fontSize: 12,
                                    fontWeight: 800,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                  }}
                                >
                                  {pIdx + 1}
                                </span>
                                <img src={getProductImageUrl(prod)} alt={prod.name} />
                                <div style={{ flex: 1, minWidth: 0 }}>
                                  <div
                                    style={{
                                      fontSize: 11,
                                      color: 'var(--sf26-text-muted)',
                                      textTransform: 'uppercase',
                                      fontWeight: 700,
                                    }}
                                  >
                                    {pin.label || prod.subCategory || 'Thiết kế trong ảnh'}
                                  </div>
                                  <strong
                                    style={{
                                      display: 'block',
                                      fontSize: 14,
                                      lineHeight: 1.35,
                                      marginTop: 2,
                                    }}
                                  >
                                    {prod.name}
                                  </strong>
                                  <span
                                    style={{
                                      display: 'block',
                                      marginTop: 4,
                                      fontWeight: 800,
                                      fontSize: 15,
                                      color: accentColor,
                                    }}
                                  >
                                    {formatVnd(getMinPrice(prod))}
                                  </span>
                                </div>
                                <ArrowUpRight size={16} weight="bold" />
                              </Link>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </section>
                );
              } else if (block.type === 'LOOKBOOK_GRID') {
                const tiles = block.tiles ?? [];
                if (tiles.length > 0) {
                  innerSection = (
                    <section className="sf26-glass-section">
                      <div className="sf26-sec-header">
                        <div>
                          <span className="sf26-sec-kicker">Danh Mục Tuyển Chọn</span>
                          <h3>{cleanViText(block.title) || 'Khám Phá Theo Dòng Thiết Kế'}</h3>
                          {block.subtitle && <p>{cleanViText(block.subtitle)}</p>}
                        </div>
                      </div>
                      <div
                        className="sf26-bento-lookbook"
                        style={
                          tiles.length === 2
                            ? { gridTemplateColumns: '1fr 1fr', gridAutoRows: '270px' }
                            : undefined
                        }
                      >
                        {tiles.map((tile, idx) => (
                          <button
                            key={`${tile.label}-${idx}`}
                            type="button"
                            className="sf26-bento-cell"
                            style={tiles.length === 2 ? { gridRow: 'span 1' } : undefined}
                            onClick={() => {
                              if (designMode) return;
                              setSelectedSubCat(tile.targetSubCategory || 'ALL');
                              setActiveTab('products');
                            }}
                          >
                            <img src={tile.imageUrl} alt={tile.label} loading="lazy" />
                            <div className="sf26-bento-pill">
                              <span>{cleanViText(tile.label)}</span>
                              <ArrowUpRight size={16} weight="bold" />
                            </div>
                          </button>
                        ))}
                      </div>
                    </section>
                  );
                }
              } else if (block.type === 'PRODUCT_COLLECTION') {
                const items = selectCollectionProducts(shop.products, block);
                if (items.length > 0) {
                  const isCarousel = block.displayStyle === 'CAROUSEL';
                  const cols = block.columns ?? 4;
                  innerSection = (
                    <section className="sf26-glass-section">
                      <div className="sf26-sec-header">
                        <div>
                          <span className="sf26-sec-kicker">Bộ Sưu Tập Chính Hãng</span>
                          <h3>{cleanViText(block.title) || 'Tuyển Tập Đề Xuất'}</h3>
                          {block.subtitle && <p>{cleanViText(block.subtitle)}</p>}
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          label={`Xem tất cả (${shop.productCount})`}
                          onClick={() => setActiveTab('products')}
                        />
                      </div>
                      {isCarousel ? (
                        <Carousel
                          gap={3}
                          hasButtons
                          hasEdgeFade
                          hasSnap
                          aria-label={block.title || 'Tuyển tập đề xuất'}
                        >
                          {items.map((p) => (
                            <div key={p.id} style={{ width: 272, flexShrink: 0 }}>
                              {renderProductCard(p)}
                            </div>
                          ))}
                        </Carousel>
                      ) : (
                        <div className={`sf26-prod-grid cols-${cols}`}>
                          {items.map((p) => renderProductCard(p))}
                        </div>
                      )}
                    </section>
                  );
                }
              } else if (block.type === 'BRAND_STORY') {
                innerSection = (
                  <section className="sf26-glass-section">
                    <div className={block.storyImageUrl ? 'sf26-story-grid' : undefined}>
                      {block.storyImageUrl && (
                        <div className="sf26-story-media">
                          <img src={block.storyImageUrl} alt={block.title || shop.shopName} />
                        </div>
                      )}
                      <VStack gap={3}>
                        <span className="sf26-sec-kicker">Câu Chuyện Thương Hiệu</span>
                        <h3
                          className="sf26-story-title"
                          style={{
                            margin: 0,
                            fontFamily: "var(--sf26-heading-font, 'Playfair Display', serif)",
                            fontSize: 'clamp(1.45rem, 2.2vw, 2rem)',
                            lineHeight: 1.2,
                            letterSpacing: '-0.02em',
                            color: 'var(--sf26-text)',
                          }}
                        >
                          {cleanViText(block.title) || shop.shopName}
                        </h3>
                        <Text color="secondary">
                          {cleanViText(
                            block.storyBody || shop.description || shop.policyAndPromotions,
                          )}
                        </Text>
                        {block.highlights && block.highlights.length > 0 && (
                          <ul className="sf26-story-checks">
                            {block.highlights.map((hl, i) => (
                              <li key={i}>
                                <CheckCircle size={17} weight="fill" color="#10b981" />
                                <span>{cleanViText(hl)}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </VStack>
                    </div>
                  </section>
                );
              } else if (block.type === 'SEASONAL_CAMPAIGN') {
                const showcase =
                  block.seasonalShowcase ?? buildFallbackSeasonalShowcase(shop, 'BLACK_FRIDAY');
                innerSection = (
                  <SeasonalCampaignStage
                    shop={shop}
                    showcase={showcase}
                    savedVouchers={savedVouchers}
                    designMode={designMode}
                    onSaveVoucher={handleSaveVoucher}
                    onQuickAddVariant={handleCampaignQuickAdd}
                    onQuickAddPair={handleCampaignAddPair}
                  />
                );
              } else if (block.type === 'CUSTOM_HTML') {
                const safeHtml = sanitizeHtmlFragmentClient(block.htmlContent ?? '');
                innerSection = (
                  <section
                    className="sf26-glass-section"
                    dangerouslySetInnerHTML={{ __html: safeHtml }}
                  />
                );
              }

              if (!innerSection) return null;
              return wrapWithStudioControls(block, bIndex, innerSection);
            })}
          </main>
        )}

        {/* TAB 2: TẤT CẢ SẢN PHẨM */}
        {activeTab === 'products' && (
          <main className="sf26-container sf26-stage-stack" style={{ paddingTop: 28 }}>
            <section className="sf26-glass-section">
              <div className="sf26-catalog-bar">
                <div className="sf26-chip-row">
                  <button
                    type="button"
                    className={`sf26-chip ${selectedSubCat === 'ALL' ? 'is-active' : ''}`}
                    onClick={() => setSelectedSubCat('ALL')}
                  >
                    Tất cả ({shop.products.length})
                  </button>
                  {subCategories.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      className={`sf26-chip ${selectedSubCat === sub ? 'is-active' : ''}`}
                      onClick={() => setSelectedSubCat(sub)}
                    >
                      {sub}
                    </button>
                  ))}
                </div>

                <SegmentedControl
                  label="Sắp xếp sản phẩm"
                  size="sm"
                  value={sortMode}
                  onChange={(val) => setSortMode(val as ProductSortMode)}
                >
                  <SegmentedControlItem value="trusted" label="Sao Thực AI" />
                  <SegmentedControlItem value="price_asc" label="Giá tăng dần" />
                  <SegmentedControlItem value="price_desc" label="Giá giảm dần" />
                </SegmentedControl>
              </div>

              {filteredProducts.length === 0 ? (
                <div
                  style={{
                    padding: '44px 16px',
                    textAlign: 'center',
                    color: 'var(--sf26-text-muted)',
                  }}
                >
                  Không tìm thấy sản phẩm phù hợp với bộ lọc đang chọn.
                </div>
              ) : (
                <div className="sf26-prod-grid">
                  {filteredProducts.map((p) => renderProductCard(p))}
                </div>
              )}
            </section>
          </main>
        )}

        {/* TAB 3: HỒ SƠ & CHÍNH SÁCH */}
        {activeTab === 'policy' && (
          <main className="sf26-container sf26-stage-stack" style={{ paddingTop: 28 }}>
            <section className="sf26-glass-section" style={{ maxWidth: 880, margin: '0 auto' }}>
              <VStack gap={3}>
                <span className="sf26-sec-kicker">Hồ Sơ Gian Hàng Chính Hãng</span>
                <Heading level={2}>Giới Thiệu Về {shop.shopName}</Heading>
                <Text color="secondary">
                  {cleanViText(shop.description) ||
                    `${shop.shopName} là gian hàng chính thức hoạt động trên sàn mua sắm Zendo.`}
                </Text>
                <Divider />
                <Heading level={3}>Chính Sách Đổi Trả & Cam Kết Chính Hãng</Heading>
                <Text color="secondary">{cleanViText(shop.policyAndPromotions)}</Text>
              </VStack>
            </section>
          </main>
        )}

        {toastMsg && (
          <div className="sf26-toast" role="status">
            <CheckCircle size={17} weight="fill" color="#34d399" />
            <span>{toastMsg}</span>
          </div>
        )}

        {!designMode && (
          <>
            <BuyerAiDrawer
              open={aiDrawerOpen}
              onOpen={() => setAiDrawerOpen(true)}
              onClose={() => setAiDrawerOpen(false)}
              activeShop={shop}
              focusedProduct={null}
              initialPrompt={aiPrompt}
              onQuickAddToCart={async (card) => {
                if (!card.defaultVariantId) {
                  setAiDrawerOpen(false);
                  navigate(`/products/${card.id}`);
                  return false;
                }
                if (!buyerSession?.accessToken) {
                  setAiDrawerOpen(false);
                  navigate(
                    `/login?redirect=${encodeURIComponent(`/products/${card.id}`)}&reason=${encodeURIComponent('Đăng nhập tài khoản Người mua để thêm sản phẩm vào giỏ hàng.')}`,
                  );
                  return false;
                }
                const updatedCart = await addCartItem(buyerSession.accessToken, {
                  productId: card.id,
                  variantId: card.defaultVariantId,
                  quantity: 1,
                });
                setCart(updatedCart);
                showToast(`Đã thêm "${card.name}" vào giỏ hàng!`);
                return true;
              }}
            />

            <BuyerCartDrawer
              open={cartDrawerOpen}
              token={buyerSession?.accessToken ?? null}
              cart={cart}
              loading={cartLoading}
              onClose={() => setCartDrawerOpen(false)}
              onCartChange={setCart}
              onProceedCheckout={() => {
                setCartDrawerOpen(false);
                navigate('/checkout');
              }}
              onRequestAuth={() => {
                setCartDrawerOpen(false);
                navigate(
                  `/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}&reason=${encodeURIComponent('Đăng nhập tài khoản Người mua để mở giỏ hàng.')}`,
                );
              }}
            />

            <BuyerAuthModal
              open={authModalOpen}
              reason={authReason}
              onClose={() => setAuthModalOpen(false)}
              onSuccess={(session) => {
                setBuyerSession(session);
                setAuthModalOpen(false);
                setAuthReason(null);
              }}
            />

            <CompareFloatingBar
              notice={compareNotice}
              onDismissNotice={() => setCompareNotice(null)}
            />
          </>
        )}
      </div>
    </Theme>
  );
}
