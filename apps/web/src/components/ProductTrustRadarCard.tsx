import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { InternationalizationProvider } from '@astryxdesign/core/i18n';
import viVN from '@astryxdesign/core/locales/vi-VN.generated.js';
import { Pagination } from '@astryxdesign/core/Pagination';
import {
  ArrowRight,
  CalendarBlank,
  CaretDown,
  CaretUp,
  ChatCircleDots,
  Check,
  CheckCircle,
  Compass,
  MagnifyingGlass,
  Minus,
  ShieldCheck,
  ShieldWarning,
  SlidersHorizontal,
  Sparkle,
  Star,
  Storefront,
  Tag,
  ThumbsUp,
  User,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  fetchProductReviewAiDigest,
  fetchProductReviews,
  ProductCategory,
  ProductReviewAiDigestDto,
  ProductReviewSummaryDto,
  PublicReviewItemDto,
  ReviewAiDigestPointDto,
  toggleReviewHelpful,
  WilsonAspectScoreDto,
} from '../services/catalogApi';
import '../styles/pdp-reviews.css';

const REVIEWS_PER_PAGE = 10;
const reviewPaginationMessages = { 'vi-VN': viVN };

/**
 * Vietnamese display labels for all 17 BamiBERT v3 aspects (`D-038`).
 */
export const ASPECT_LABELS_VI: Record<string, string> = {
  fabric: 'Chất vải',
  fashion_style: 'Kiểu dáng',
  fashion_design: 'Thiết kế',
  size_fit: 'Chuẩn size',
  lipstick_colour: 'Màu son',
  lipstick_texture: 'Chất son',
  staying_power: 'Độ bám màu',
  smell: 'Mùi hương',
  skincare_texture: 'Kết cấu',
  skincare_effectiveness: 'Hiệu quả da',
  skin_suitability: 'Độ hợp da',
  skin_reaction: 'Phản ứng da',
  price: 'Giá bán',
  service_combined: 'Tư vấn shop',
  general_product: 'Tổng thể',
  shipping: 'Giao hàng',
  packing: 'Đóng gói',
};

const CATEGORY_RADAR_AXES: Record<ProductCategory, string[]> = {
  FASHION: [
    'fabric',
    'size_fit',
    'fashion_design',
    'fashion_style',
    'price',
    'shipping',
    'packing',
  ],
  LIPSTICK: [
    'lipstick_colour',
    'lipstick_texture',
    'staying_power',
    'smell',
    'price',
    'shipping',
    'packing',
  ],
  SKINCARE: [
    'skincare_effectiveness',
    'skincare_texture',
    'skin_suitability',
    'skin_reaction',
    'smell',
    'price',
    'packing',
  ],
};

const RATING_SENTIMENT_LABELS: Record<number, string> = {
  5: 'Cực kỳ hài lòng',
  4: 'Hài lòng',
  3: 'Bình thường',
  2: 'Chưa hài lòng',
  1: 'Rất không hài lòng',
};

const AVATAR_TONES = [
  'blue',
  'emerald',
  'amber',
  'violet',
  'teal',
  'rose',
  'indigo',
  'orange',
] as const;

type AvatarTone = (typeof AVATAR_TONES)[number];
type ReviewSortMode = 'newest' | 'helpful' | 'rating_desc' | 'rating_asc';

interface FilterMenuOption {
  value: string;
  label: string;
}

function ReviewFilterMenu({
  ariaLabel,
  value,
  options,
  onChange,
}: {
  ariaLabel: string;
  value: string;
  options: FilterMenuOption[];
  onChange: (next: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  return (
    <div className={`pdp-rv-menu ${open ? 'is-open' : ''}`} ref={wrapRef}>
      <button
        type="button"
        className="pdp-rv-menu-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className="pdp-rv-menu-label">{selected?.label ?? ''}</span>
        <CaretDown size={13} weight="bold" className="pdp-rv-menu-caret" aria-hidden="true" />
      </button>

      {open && (
        <ul className="pdp-rv-menu-list" role="listbox" aria-label={ariaLabel}>
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  className={`pdp-rv-menu-item ${isSelected ? 'is-selected' : ''}`}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                >
                  <span>{opt.label}</span>
                  {isSelected && <Check size={13} weight="bold" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

interface ProductTrustRadarCardProps {
  productId: string;
  productName?: string;
  shopName?: string;
  category: ProductCategory;
  initialSummary?: ProductReviewSummaryDto;
  onReviewTotal: (result: { productId: string; total: number }) => void;
  onAskAiAboutReviews?: (prompt: string) => void;
}

function getTrustTone(percent: number): 'high' | 'warn' | 'low' {
  if (percent >= 80) return 'high';
  if (percent >= 60) return 'warn';
  return 'low';
}

function formatReviewDateVi(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatReviewDateTimeVi(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min} · ${dd}/${mm}/${yyyy}`;
}

function formatSkuLabel(sku?: string): string {
  if (!sku) return '';
  return sku
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' · ');
}

function getAvatarTone(seed: string): AvatarTone {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return AVATAR_TONES[(hash >>> 0) % AVATAR_TONES.length];
}

function getAvatarDisplay(name?: string): { isAnonymous: boolean; initials: string } {
  const clean = (name || '').trim();
  if (!clean || /^khach(?:[_\-\s]?\d+)?$/i.test(clean)) {
    return { isAnonymous: true, initials: '' };
  }
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const first = parts[0]?.[0] || '';
    const last = parts[parts.length - 1]?.[0] || '';
    return { isAnonymous: false, initials: `${first}${last}`.toUpperCase() };
  }
  return { isAnonymous: false, initials: clean.slice(0, 2).toUpperCase() };
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedText(text: string, query: string) {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const regex = new RegExp(`(${escapeRegExp(trimmed)})`, 'gi');
  const parts = text.split(regex);
  if (parts.length === 1) return text;
  const lowerQuery = trimmed.toLowerCase();
  return parts.map((part, idx) =>
    part.toLowerCase() === lowerQuery ? (
      <mark key={idx} className="pdp-rv-mark">
        {part}
      </mark>
    ) : (
      <Fragment key={idx}>{part}</Fragment>
    ),
  );
}

function WilsonRadarSvg({
  axes,
  scores,
}: {
  axes: string[];
  scores: Record<string, WilsonAspectScoreDto>;
}) {
  const size = 290;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 94;
  const levels = [25, 50, 75, 100];
  const n = axes.length;

  const pointAt = (index: number, pct: number) => {
    const angle = (Math.PI * 2 * index) / n - Math.PI / 2;
    const r = (Math.max(0, Math.min(100, pct)) / 100) * radius;
    return {
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    };
  };

  const dataPoints = axes.map((asp, i) => {
    const val = scores[asp]?.wilsonScore ?? 0;
    return { asp, val, ...pointAt(i, val) };
  });

  const polygonPoints = dataPoints
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="pdp-rv-radar-svg"
      role="img"
      aria-label="Biểu đồ điểm hài lòng theo 7 tiêu chí"
    >
      {levels.map((lvl) => {
        const ring = axes
          .map((_, i) => {
            const pt = pointAt(i, lvl);
            return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
          })
          .join(' ');
        return <polygon key={lvl} points={ring} className="pdp-rv-radar-ring" />;
      })}

      {axes.map((asp, i) => {
        const edge = pointAt(i, 100);
        const labelPt = pointAt(i, 126);
        const label = ASPECT_LABELS_VI[asp] ?? asp;
        return (
          <g key={asp}>
            <line
              x1={cx}
              y1={cy}
              x2={edge.x}
              y2={edge.y}
              className="pdp-rv-radar-axis"
            />
            <text
              x={labelPt.x}
              y={labelPt.y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="pdp-rv-radar-label"
            >
              {label}
            </text>
          </g>
        );
      })}

      <polygon points={polygonPoints} className="pdp-rv-radar-polygon" />

      {dataPoints.map((pt) => (
        <circle
          key={pt.asp}
          cx={pt.x}
          cy={pt.y}
          r={4}
          className="pdp-rv-radar-dot"
        >
          <title>{`${ASPECT_LABELS_VI[pt.asp] ?? pt.asp}: Điểm hài lòng ${pt.val}%`}</title>
        </circle>
      ))}
    </svg>
  );
}

export function ProductTrustRadarCard({
  productId,
  productName,
  shopName,
  category,
  initialSummary,
  onReviewTotal,
  onAskAiAboutReviews,
}: ProductTrustRadarCardProps) {
  const [summary, setSummary] = useState<ProductReviewSummaryDto | undefined>(
    initialSummary,
  );
  const [allReviews, setAllReviews] = useState<PublicReviewItemDto[]>([]);
  const [filter, setFilter] = useState<'all' | 'verified' | 'suspicious'>('all');
  const [starFilter, setStarFilter] = useState<number | null>(null);
  const [aspectFilter, setAspectFilter] = useState<string | null>(null);
  const [aspectSentimentFilter, setAspectSentimentFilter] = useState<'POSITIVE' | 'NEGATIVE' | null>(null);
  const [activeAiPointTitle, setActiveAiPointTitle] = useState<string | null>(null);
  const [skuFilter, setSkuFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sort, setSort] = useState<ReviewSortMode>('newest');
  const [reviewPage, setReviewPage] = useState(1);
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const reviewResultsRef = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(true);
  const [aiDigest, setAiDigest] = useState<ProductReviewAiDigestDto | null>(
    initialSummary?.aiDigest ?? null,
  );
  const [aiDigestLoading, setAiDigestLoading] = useState(false);
  const [voteNotice, setVoteNotice] = useState<string | null>(null);
  const [showAiPanel, setShowAiPanel] = useState(false);

  const apiSort: 'newest' | 'helpful' = sort === 'helpful' ? 'helpful' : 'newest';

  useEffect(() => {
    setSummary(initialSummary);
    setAiDigest(initialSummary?.aiDigest ?? null);
    setAiDigestLoading(false);
    setStarFilter(null);
    setAspectFilter(null);
    setAspectSentimentFilter(null);
    setActiveAiPointTitle(null);
    setSkuFilter('all');
    setSearchQuery('');
    setFilter('all');
    setShowAiPanel(false);
    setReviewPage(1);
    setExpandedIds({});
  }, [initialSummary, productId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetchProductReviews(productId, { filter: 'all', sort: apiSort }).then((res) => {
      if (cancelled) return;
      if (res) {
        setSummary(res.productSummary);
        setAllReviews(res.items);
        onReviewTotal({ productId, total: res.total });
        const cached = res.productSummary?.aiDigest ?? null;
        if (cached) {
          setAiDigest(cached);
        }
        if (res.total > 0 && res.aiDigestStatus !== 'fresh') {
          setAiDigestLoading(true);
          void fetchProductReviewAiDigest(productId).then((digestRes) => {
            if (cancelled) return;
            if (digestRes?.aiDigest) {
              setAiDigest(digestRes.aiDigest);
            }
            setAiDigestLoading(false);
          });
        } else {
          setAiDigestLoading(false);
        }
      } else {
        setAllReviews([]);
        setAiDigestLoading(false);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [onReviewTotal, productId, apiSort]);

  const radarAxes = CATEGORY_RADAR_AXES[category];

  const wilsonMap = useMemo<Record<string, WilsonAspectScoreDto>>(() => {
    if (
      summary?.wilsonAspectScores &&
      Object.keys(summary.wilsonAspectScores).length > 0
    ) {
      return summary.wilsonAspectScores;
    }
    const fallback: Record<string, WilsonAspectScoreDto> = {};
    for (const [asp, counts] of Object.entries(summary?.aspectScores ?? {})) {
      const total = counts.positive + counts.neutral + counts.negative;
      fallback[asp] = {
        wilsonScore:
          total > 0 ? Math.round((counts.positive / total) * 1000) / 10 : 0,
        positive: counts.positive,
        neutral: counts.neutral,
        negative: counts.negative,
      };
    }
    return fallback;
  }, [summary]);

  const starCounts = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    for (const r of allReviews) {
      const s = Math.max(1, Math.min(5, Math.round(r.rating)));
      counts[s] = (counts[s] ?? 0) + 1;
    }
    return counts;
  }, [allReviews]);

  const topicChips = useMemo(() => {
    const map = new Map<
      string,
      { aspect: string; label: string; total: number; positive: number; negative: number }
    >();
    for (const rev of allReviews) {
      const seen = new Set<string>();
      for (const tag of rev.aiSummary?.aspects ?? []) {
        if (seen.has(tag.aspect)) continue;
        seen.add(tag.aspect);
        const cur = map.get(tag.aspect) ?? {
          aspect: tag.aspect,
          label: ASPECT_LABELS_VI[tag.aspect] ?? tag.aspect,
          total: 0,
          positive: 0,
          negative: 0,
        };
        cur.total += 1;
        if (tag.sentiment === 'POSITIVE') cur.positive += 1;
        if (tag.sentiment === 'NEGATIVE') cur.negative += 1;
        map.set(tag.aspect, cur);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total || b.positive - a.positive)
      .slice(0, 8);
  }, [allReviews]);

  const skuOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const rev of allReviews) {
      const sku = (rev.skuCode || '').trim();
      if (!sku) continue;
      counts.set(sku, (counts.get(sku) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([raw, count]) => ({ raw, label: formatSkuLabel(raw), count }))
      .sort((a, b) => b.count - a.count);
  }, [allReviews]);

  const matchingReviews = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();
    const filtered = allReviews.filter((rev) => {
      const isSusp = Boolean(rev.aiSummary?.isSuspicious);
      if (filter === 'verified' && (!rev.isVerifiedPurchase || isSusp)) return false;
      if (filter === 'suspicious' && (!rev.isVerifiedPurchase || !isSusp)) return false;
      if (starFilter !== null && Math.round(rev.rating) !== starFilter) {
        return false;
      }
      if (aspectFilter !== null) {
        const hasAspect = (rev.aiSummary?.aspects ?? []).some(
          (tag) =>
            tag.aspect === aspectFilter &&
            (aspectSentimentFilter === null || tag.sentiment === aspectSentimentFilter),
        );
        if (!hasAspect) return false;
      }
      if (skuFilter !== 'all' && (rev.skuCode || '').trim() !== skuFilter) {
        return false;
      }
      if (normalizedQuery) {
        const haystack = `${rev.content} ${rev.skuCode || ''} ${rev.buyerDisplayName} ${rev.sellerReply?.publishedText || ''}`.toLowerCase();
        if (!haystack.includes(normalizedQuery)) return false;
      }
      return true;
    });

    if (sort === 'rating_desc') {
      return [...filtered].sort((a, b) => b.rating - a.rating || b.helpfulCount - a.helpfulCount);
    }
    if (sort === 'rating_asc') {
      return [...filtered].sort((a, b) => a.rating - b.rating || b.helpfulCount - a.helpfulCount);
    }
    return filtered;
  }, [allReviews, filter, starFilter, aspectFilter, aspectSentimentFilter, skuFilter, searchQuery, sort]);

  const totalReviewPages = Math.max(1, Math.ceil(matchingReviews.length / REVIEWS_PER_PAGE));
  const currentReviewPage = Math.min(reviewPage, totalReviewPages);
  const reviewStart = (currentReviewPage - 1) * REVIEWS_PER_PAGE;
  const visibleReviews = matchingReviews.slice(reviewStart, reviewStart + REVIEWS_PER_PAGE);

  const reviewCount = summary?.reviewCount ?? allReviews.length;
  const totalLoaded = allReviews.length || reviewCount;
  const trustPercent = summary?.trustScorePercent ?? 100;
  const trustRating = summary?.trustWeightedRating ?? summary?.avgRating ?? 0;
  const rawRating = summary?.rawAvgRating ?? summary?.avgRating ?? 0;
  const verifiedCount = summary?.verifiedReviewCount ?? reviewCount;
  const suspiciousCount = summary?.suspiciousReviewCount ?? 0;
  const tone = getTrustTone(trustPercent);

  const aspectStats = useMemo(() => {
    return radarAxes.map((aspect) => {
      const counts = wilsonMap[aspect] ?? {
        wilsonScore: 0,
        positive: 0,
        neutral: 0,
        negative: 0,
      };
      const total = counts.positive + counts.neutral + counts.negative;
      return {
        aspect,
        label: ASPECT_LABELS_VI[aspect] ?? aspect,
        positive: counts.positive,
        neutral: counts.neutral,
        negative: counts.negative,
        total,
        wilsonScore: counts.wilsonScore,
      };
    });
  }, [radarAxes, wilsonMap]);

  const topPraised = useMemo(
    () =>
      aspectStats
        .filter((item) => item.positive > item.negative && item.positive > 0)
        .sort((a, b) => b.positive - a.positive || b.wilsonScore - a.wilsonScore)
        .slice(0, 2),
    [aspectStats],
  );

  const topConcerns = useMemo(
    () =>
      aspectStats
        .filter((item) => item.negative > 0 && (item.negative > item.positive || item.negative >= 2))
        .sort((a, b) => b.negative - a.negative || b.total - a.total)
        .slice(0, 2),
    [aspectStats],
  );

  const hasWeightedDiff =
    reviewCount > 0 &&
    summary?.trustWeightedRating != null &&
    summary?.rawAvgRating != null &&
    Math.abs(trustRating - rawRating) >= 0.15;

  const displayStarValue = reviewCount > 0 ? trustRating : 0;
  const displayStarLabel = displayStarValue.toLocaleString('vi-VN', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const filledStars = Math.round(displayStarValue);

  const hasActiveFilters =
    filter !== 'all' ||
    starFilter !== null ||
    aspectFilter !== null ||
    aspectSentimentFilter !== null ||
    activeAiPointTitle !== null ||
    skuFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const resetAllFilters = () => {
    setFilter('all');
    setStarFilter(null);
    setAspectFilter(null);
    setAspectSentimentFilter(null);
    setActiveAiPointTitle(null);
    setSkuFilter('all');
    setSearchQuery('');
    setReviewPage(1);
  };

  const handleSelectAspect = (aspect: string) => {
    setActiveAiPointTitle(null);
    setAspectSentimentFilter(null);
    setAspectFilter((prev) => (prev === aspect ? null : aspect));
    setReviewPage(1);
  };

  const handleInspectAiPoint = (
    point: ReviewAiDigestPointDto,
    toneKind: 'pos' | 'warn',
  ) => {
    if (activeAiPointTitle === point.title) {
      resetAllFilters();
      return;
    }

    const desiredSentiment: 'POSITIVE' | 'NEGATIVE' =
      toneKind === 'pos' ? 'POSITIVE' : 'NEGATIVE';
    const kw = (point.filterKeyword || '').trim().toLowerCase();
    const asp = point.aspect || null;

    let nextAspect: string | null = null;
    let nextAspectSentiment: 'POSITIVE' | 'NEGATIVE' | null = null;
    let nextQuery = '';
    let nextStar: number | null = null;

    // 1. Prefer exact aspect + polarity match if reviews exist
    if (asp) {
      const exactPolarityCount = allReviews.filter((r) =>
        (r.aiSummary?.aspects ?? []).some(
          (t) => t.aspect === asp && t.sentiment === desiredSentiment,
        ),
      ).length;
      if (exactPolarityCount > 0) {
        nextAspect = asp;
        nextAspectSentiment = desiredSentiment;
      } else {
        const anyAspectCount = allReviews.filter((r) =>
          (r.aiSummary?.aspects ?? []).some((t) => t.aspect === asp),
        ).length;
        if (anyAspectCount > 0) {
          nextAspect = asp;
        }
      }
    }

    // 2. If keyword exists and narrows cleanly without hitting 0 (or no aspect matched), apply keyword
    if (kw) {
      const kwMatches = allReviews.filter((r) => {
        if (nextAspect) {
          const okAspect = (r.aiSummary?.aspects ?? []).some(
            (t) =>
              t.aspect === nextAspect &&
              (nextAspectSentiment === null || t.sentiment === nextAspectSentiment),
          );
          if (!okAspect) return false;
        }
        return `${r.content} ${r.skuCode || ''}`.toLowerCase().includes(kw);
      }).length;
      if (kwMatches > 0 && (!nextAspect || kwMatches >= 2)) {
        nextQuery = kw;
      } else if (!nextAspect) {
        const plainKwMatches = allReviews.filter((r) =>
          `${r.content} ${r.skuCode || ''}`.toLowerCase().includes(kw),
        ).length;
        if (plainKwMatches > 0) {
          nextQuery = kw;
        }
      }
    }

    // 3. Final fallback by star tier so the user always sees relevant real reviews
    if (!nextAspect && !nextQuery) {
      const preferredStar = toneKind === 'pos' ? 5 : 1;
      if ((starCounts[preferredStar] ?? 0) > 0) {
        nextStar = preferredStar;
      } else if (toneKind === 'warn') {
        const fallbackLow = [2, 3, 4].find((s) => (starCounts[s] ?? 0) > 0) ?? null;
        nextStar = fallbackLow;
      }
    }

    setFilter('all');
    setSkuFilter('all');
    setStarFilter(nextStar);
    setAspectFilter(nextAspect);
    setAspectSentimentFilter(nextAspectSentiment);
    setSearchQuery(nextQuery);
    setActiveAiPointTitle(point.title);
    setReviewPage(1);

    requestAnimationFrame(() => {
      reviewResultsRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    });
  };

  const positiveSharePercent =
    totalLoaded > 0
      ? Math.round((((starCounts[5] ?? 0) + (starCounts[4] ?? 0)) / totalLoaded) * 100)
      : 0;

  const handleToggleHelpful = async (reviewId: string) => {
    setVoteNotice(null);
    const token =
      localStorage.getItem('dacn2_access_token') ||
      localStorage.getItem('dacn2_seller_token');
    if (!token) {
      setVoteNotice('Vui lòng đăng nhập tài khoản để đánh dấu Hữu ích.');
      return;
    }
    const res = await toggleReviewHelpful(reviewId, token);
    if (!res) {
      setVoteNotice('Không thể cập nhật lượt Hữu ích lúc này.');
      return;
    }
    setAllReviews((prev) =>
      prev.map((item) =>
        item.id === reviewId || item._id === reviewId
          ? {
              ...item,
              helpfulCount: res.helpfulCount,
              viewerHasVoted: res.viewerHasVoted,
            }
          : item,
      ),
    );
  };

  return (
    <section
      className="pdp-rv-section"
      aria-label="Đánh giá sản phẩm và phân tích uy tín AI"
    >
      {/* Top Heading + Single Action Controls (no duplicate Radar buttons) */}
      <header className="pdp-rv-header">
        <div className="pdp-rv-title-group">
          <Heading level={2} className="pdp-content-title pdp-rv-title">
            <ChatCircleDots weight="duotone" aria-hidden="true" />
            <span>Đánh giá sản phẩm</span>
          </Heading>
          {reviewCount > 0 && (
            <span className="pdp-rv-count-pill">{reviewCount} nhận xét</span>
          )}
        </div>

        <div className="pdp-rv-header-actions">
          {onAskAiAboutReviews && reviewCount > 0 && (
            <button
              type="button"
              className="pdp-rv-ask-btn"
              onClick={() =>
                onAskAiAboutReviews(
                  `Phân tích chi tiết ưu và nhược điểm từ các đánh giá thật của "${productName || 'sản phẩm này'}", cho mình biết điểm nào khách chê nhiều nhất và cần lưu ý gì trước khi đặt?`,
                )
              }
            >
              <Sparkle size={14} weight="fill" aria-hidden="true" />
              <span>Hỏi AI về đánh giá</span>
            </button>
          )}

          {reviewCount > 0 && (
            <button
              type="button"
              className={`pdp-rv-radar-toggle ${showAiPanel ? 'is-open' : ''}`}
              aria-expanded={showAiPanel}
              onClick={() => setShowAiPanel((prev) => !prev)}
            >
              <ShieldCheck size={15} weight="duotone" aria-hidden="true" />
              <span>{showAiPanel ? 'Thu gọn Radar 7 trục' : 'Radar 7 trục BamiBERT'}</span>
              {showAiPanel ? (
                <CaretUp size={14} weight="bold" aria-hidden="true" />
              ) : (
                <CaretDown size={14} weight="bold" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </header>

      {/* Unified Score Strip: Trust-Weighted Score + Interactive 5→1 Bars */}
      <div className="pdp-rv-overview is-score-strip">
        {/* Zone 1: Trust-Weighted Score */}
        <div className="pdp-rv-score-pillar">
          <div className="pdp-rv-score-value">
            <strong>{displayStarLabel}</strong>
            <span>/ 5</span>
          </div>
          <div
            className="pdp-rv-stars is-lg"
            aria-label={`${displayStarLabel} trên 5 sao`}
          >
            {[1, 2, 3, 4, 5].map((i) => (
              <Star
                key={i}
                size={18}
                weight={i <= filledStars ? 'fill' : 'regular'}
                aria-hidden="true"
              />
            ))}
          </div>
          <p className="pdp-rv-score-sub">
            {reviewCount > 0
              ? `${verifiedCount} đánh giá đáng tin cậy`
              : 'Chưa có đánh giá'}
          </p>
          {reviewCount > 0 && (
            <span className={`pdp-rv-trust-pill is-${tone}`}>
              {tone === 'high' ? (
                <ShieldCheck size={14} weight="fill" aria-hidden="true" />
              ) : (
                <ShieldWarning size={14} weight="fill" aria-hidden="true" />
              )}
              <span>Độ tin cậy {trustPercent}%</span>
            </span>
          )}
          {hasWeightedDiff && (
            <span
              className="pdp-rv-weighted-note"
              title="AI ưu tiên nhận xét đã xác thực đơn hàng và giảm trọng số đánh giá nghi vấn"
            >
              Sao lọc ảo · Gốc {rawRating.toFixed(1)}
            </span>
          )}
        </div>

        {/* Zone 2: Clickable 5→1 Star Distribution Bars + Consensus Strip */}
        <div className="pdp-rv-bars-wrap">
          <div
            className="pdp-rv-bars-col"
            role="group"
            aria-label="Phân bổ đánh giá theo số sao"
          >
            {[5, 4, 3, 2, 1].map((star) => {
              const count = starCounts[star] ?? 0;
              const pct = totalLoaded > 0 ? Math.round((count / totalLoaded) * 100) : 0;
              const active = starFilter === star;
              return (
                <button
                  key={star}
                  type="button"
                  className={`pdp-rv-bar-row ${active ? 'is-active' : ''}`}
                  aria-pressed={active}
                  onClick={() => {
                    setActiveAiPointTitle(null);
                    setAspectSentimentFilter(null);
                    setStarFilter((prev) => (prev === star ? null : star));
                    setReviewPage(1);
                  }}
                >
                  <span className="pdp-rv-bar-label">
                    <span>{star}</span>
                    <Star size={12} weight="fill" aria-hidden="true" />
                  </span>
                  <span className="pdp-rv-bar-track" aria-hidden="true">
                    <span
                      className="pdp-rv-bar-fill"
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                  <span className="pdp-rv-bar-count">{count}</span>
                </button>
              );
            })}
          </div>

          {reviewCount > 0 && (
            <div className="pdp-rv-consensus-meta">
              <span className="pdp-rv-consensus-stat">
                <strong>{positiveSharePercent}%</strong> hài lòng (4–5 sao)
              </span>
              <span className="pdp-rv-consensus-sep" aria-hidden="true">·</span>
              <span className="pdp-rv-consensus-stat">
                <strong>{verifiedCount}</strong> nhận xét đáng tin cậy
              </span>
              {suspiciousCount > 0 && (
                <>
                  <span className="pdp-rv-consensus-sep" aria-hidden="true">·</span>
                  <span className="pdp-rv-consensus-stat is-muted">
                    Đã lọc giảm trọng số <strong>{suspiciousCount}</strong> đánh giá nghi ảo
                  </span>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Flat Single-Frame Compact AI Review Digest — Read Once & Decide */}
      {reviewCount > 0 && (
        <section
          className="pdp-rv-ai-card"
          aria-label="AI tóm tắt chi tiết từ đánh giá thật"
        >
          <div className="pdp-rv-ai-card-head">
            <div className="pdp-rv-ai-card-title-row">
              <Sparkle size={16} weight="fill" className="pdp-rv-ai-sparkle" aria-hidden="true" />
              <h3>
                AI tóm tắt từ {aiDigest?.sourceReviewCount || reviewCount} đánh giá thật
              </h3>
            </div>

            <div className="pdp-rv-ai-card-badges">
              <span className="pdp-rv-ai-hint">Bấm vào từng ý để lọc đánh giá</span>
              {aiDigest?.isLowSample ? (
                <span className="pdp-rv-ai-meta-badge is-warn">
                  <WarningCircle size={12} weight="fill" aria-hidden="true" />
                  <span>Dữ liệu ban đầu</span>
                </span>
              ) : (
                <span className="pdp-rv-ai-meta-badge is-verified">
                  <ShieldCheck size={12} weight="fill" aria-hidden="true" />
                  <span>Đã lọc nghi ảo</span>
                </span>
              )}
              {aiDigestLoading && aiDigest && (
                <span className="pdp-rv-ai-refreshing">Đang cập nhật...</span>
              )}
            </div>
          </div>

          {!aiDigest && aiDigestLoading ? (
            <div className="pdp-rv-ai-skeleton" aria-busy="true" aria-label="AI đang tổng hợp đánh giá">
              <div className="pdp-rv-ai-sk-banner">
                <span className="pdp-rv-sk-line is-full" />
                <span className="pdp-rv-sk-line is-lg" />
              </div>
              <div className="pdp-rv-ai-sk-grid">
                <div className="pdp-rv-ai-sk-box">
                  <span className="pdp-rv-sk-line is-md" />
                  <span className="pdp-rv-sk-line is-full" />
                  <span className="pdp-rv-sk-line is-lg" />
                </div>
                <div className="pdp-rv-ai-sk-box">
                  <span className="pdp-rv-sk-line is-md" />
                  <span className="pdp-rv-sk-line is-full" />
                  <span className="pdp-rv-sk-line is-lg" />
                </div>
              </div>
            </div>
          ) : aiDigest ? (
            <div className="pdp-rv-ai-card-body">
              {/* 1. Crisp Editorial Lead (Flat Left Accent Rule, Zero Box Nesting) */}
              <p className="pdp-rv-ai-lead">{aiDigest.overview}</p>

              {/* 2. Flat 2-Column Pros & Cons (Hairline Divider, Hover Arrow Only) */}
              <div className="pdp-rv-ai-split">
                <div className="pdp-rv-ai-col is-pos">
                  <div className="pdp-rv-ai-col-head">
                    <ThumbsUp size={14} weight="fill" aria-hidden="true" />
                    <span>Điểm được khen</span>
                  </div>
                  <div className="pdp-rv-ai-row-list">
                    {aiDigest.pros.map((point, idx) => {
                      const isActive = activeAiPointTitle === point.title;
                      return (
                        <button
                          key={`pro-${idx}-${point.title}`}
                          type="button"
                          className={`pdp-rv-ai-row is-pos ${isActive ? 'is-active' : ''}`}
                          aria-pressed={isActive}
                          title="Bấm để lọc xem đánh giá gốc chứng minh ý này"
                          onClick={() => handleInspectAiPoint(point, 'pos')}
                        >
                          <div className="pdp-rv-ai-row-top">
                            <i className="pdp-rv-ai-dot" aria-hidden="true" />
                            <strong className="pdp-rv-ai-row-title">{point.title}</strong>
                            <span className="pdp-rv-ai-row-count">{point.mentionCount}</span>
                            <ArrowRight
                              size={13}
                              weight="bold"
                              className="pdp-rv-ai-row-arrow"
                              aria-hidden="true"
                            />
                          </div>
                          <p className="pdp-rv-ai-row-detail">{point.detail}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pdp-rv-ai-col is-warn">
                  <div className="pdp-rv-ai-col-head">
                    <WarningCircle size={14} weight="fill" aria-hidden="true" />
                    <span>Điểm cần lưu ý</span>
                  </div>
                  {aiDigest.cons.length > 0 ? (
                    <div className="pdp-rv-ai-row-list">
                      {aiDigest.cons.map((point, idx) => {
                        const isActive = activeAiPointTitle === point.title;
                        return (
                          <button
                            key={`con-${idx}-${point.title}`}
                            type="button"
                            className={`pdp-rv-ai-row is-warn ${isActive ? 'is-active' : ''}`}
                            aria-pressed={isActive}
                            title="Bấm để lọc xem đánh giá gốc chứng minh ý này"
                            onClick={() => handleInspectAiPoint(point, 'warn')}
                          >
                            <div className="pdp-rv-ai-row-top">
                              <i className="pdp-rv-ai-dot" aria-hidden="true" />
                              <strong className="pdp-rv-ai-row-title">{point.title}</strong>
                              <span className="pdp-rv-ai-row-count">{point.mentionCount}</span>
                              <ArrowRight
                                size={13}
                                weight="bold"
                                className="pdp-rv-ai-row-arrow"
                                aria-hidden="true"
                              />
                            </div>
                            <p className="pdp-rv-ai-row-detail">{point.detail}</p>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="pdp-rv-ai-cons-clean">
                      <CheckCircle size={15} weight="fill" aria-hidden="true" />
                      <span>Chưa ghi nhận nhược điểm lặp lại đáng lo ngại từ người mua thật.</span>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Flat Bottom Strip: Selection Advice + Quick Verdict */}
              <div className="pdp-rv-ai-footer">
                <div className="pdp-rv-ai-advice">
                  <div className="pdp-rv-ai-subhead">
                    <SlidersHorizontal size={14} weight="duotone" aria-hidden="true" />
                    <span>{aiDigest.selectionAdvice.label}</span>
                  </div>
                  <p className="pdp-rv-ai-advice-headline">
                    {aiDigest.selectionAdvice.headline}
                  </p>
                  {aiDigest.selectionAdvice.tips.length > 0 && (
                    <ul className="pdp-rv-ai-tips">
                      {aiDigest.selectionAdvice.tips.map((tip, i) => (
                        <li key={i}>{tip}</li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="pdp-rv-ai-verdict">
                  <div className="pdp-rv-ai-subhead">
                    <Compass size={14} weight="duotone" aria-hidden="true" />
                    <span>Chốt nhanh</span>
                  </div>
                  <div className="pdp-rv-ai-verdict-list">
                    {aiDigest.verdict.buyIf.map((line, i) => (
                      <div key={`buy-${i}`} className="pdp-rv-ai-verdict-row is-buy">
                        <CheckCircle size={14} weight="fill" aria-hidden="true" />
                        <span>
                          {i === 0 && <em>Hợp với: </em>}
                          {line}
                        </span>
                      </div>
                    ))}
                    {aiDigest.verdict.considerIf.map((line, i) => (
                      <div key={`con-${i}`} className="pdp-rv-ai-verdict-row is-consider">
                        <WarningCircle size={14} weight="fill" aria-hidden="true" />
                        <span>
                          {i === 0 && <em>Cân nhắc: </em>}
                          {line}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* Graceful Fallback if digest API is temporarily unreachable */
            <div className="pdp-rv-ai-card-body">
              <p className="pdp-rv-ai-lead">
                {topPraised.length >= 2 ? (
                  <>
                    Khách hài lòng nhất về <strong>{topPraised[0].label}</strong> (
                    {topPraised[0].positive}/{topPraised[0].total} khen) và{' '}
                    <strong>{topPraised[1].label}</strong> ({topPraised[1].positive}/
                    {topPraised[1].total}).
                  </>
                ) : topPraised.length === 1 ? (
                  <>
                    Điểm được khen nhiều nhất là <strong>{topPraised[0].label}</strong> (
                    {topPraised[0].positive}/{topPraised[0].total} lượt khen).
                  </>
                ) : (
                  <>Nhận xét của người mua phân bổ đều ở các tiêu chí chính.</>
                )}{' '}
                {topConcerns.length > 0 ? (
                  <>
                    Cần chú ý thêm về <strong>{topConcerns[0].label}</strong> (
                    {topConcerns[0].negative} góp ý chưa hài lòng).
                  </>
                ) : (
                  <>Chưa ghi nhận nhược điểm lặp lại đáng lo ngại.</>
                )}
              </p>
            </div>
          )}
        </section>
      )}

      {/* Collapsible BamiBERT 7-Axis Radar & Aspect Breakdown */}
      {showAiPanel && (
        <div className="pdp-rv-radar-panel">
          <div className="pdp-rv-radar-panel-head">
            <div>
              <h4>Phân tích chi tiết 7 tiêu chí theo BamiBERT v3</h4>
              <p className="pdp-rv-radar-sub">
                Tổng hợp tự động từ {reviewCount} nhận xét ({verifiedCount} đáng tin cậy
                {suspiciousCount > 0 ? `, ${suspiciousCount} nghi vấn đã giảm trọng số` : ''})
              </p>
            </div>

            <div className="pdp-rv-radar-kpis">
              <div className="pdp-rv-radar-kpi">
                <span>Sao lọc ảo</span>
                <strong>{reviewCount > 0 ? trustRating.toFixed(2) : '—'}</strong>
              </div>
              <div className="pdp-rv-radar-kpi">
                <span>Sao gốc</span>
                <strong>{reviewCount > 0 ? rawRating.toFixed(2) : '—'}</strong>
              </div>
              <div className="pdp-rv-radar-kpi">
                <span>Đáng tin cậy</span>
                <strong className="is-emerald">{verifiedCount}</strong>
              </div>
              <div className="pdp-rv-radar-kpi">
                <span>Nghi ảo</span>
                <strong className={suspiciousCount > 0 ? 'is-danger' : ''}>
                  {suspiciousCount}
                </strong>
              </div>
            </div>
          </div>

          <div className="pdp-rv-radar-grid">
            <div className="pdp-rv-radar-col">
              <div className="pdp-rv-radar-col-title">
                Biểu đồ điểm hài lòng theo tiêu chí
              </div>
              <WilsonRadarSvg axes={radarAxes} scores={wilsonMap} />
              <p className="pdp-rv-radar-footnote">
                Vùng tô xanh càng rộng ở tiêu chí nào thì khách mua thật càng hài lòng.
                Tiêu chí ít lượt nhắc được chấm thận trọng hơn theo điểm Wilson.
              </p>
            </div>

            <div className="pdp-rv-radar-col">
              <div className="pdp-rv-radar-col-head">
                <div className="pdp-rv-radar-col-title">
                  Khách hàng khen &amp; chê điều gì?
                </div>
                <div className="pdp-rv-legend">
                  <span>
                    <i className="is-pos" /> Khen
                  </span>
                  <span>
                    <i className="is-neu" /> Bình thường
                  </span>
                  <span>
                    <i className="is-neg" /> Chê
                  </span>
                </div>
              </div>

              <div className="pdp-rv-aspect-bars">
                {radarAxes.map((asp) => {
                  const item = wilsonMap[asp] ?? {
                    wilsonScore: 0,
                    positive: 0,
                    neutral: 0,
                    negative: 0,
                  };
                  const total = item.positive + item.neutral + item.negative;
                  const posPct = total > 0 ? (item.positive / total) * 100 : 0;
                  const neuPct = total > 0 ? (item.neutral / total) * 100 : 0;
                  const negPct = total > 0 ? (item.negative / total) * 100 : 0;
                  const active = aspectFilter === asp;
                  return (
                    <button
                      key={asp}
                      type="button"
                      className={`pdp-rv-aspect-bar-item ${active ? 'is-active' : ''}`}
                      disabled={total === 0}
                      onClick={() => handleSelectAspect(asp)}
                    >
                      <div className="pdp-rv-aspect-bar-meta">
                        <span className="pdp-rv-aspect-bar-name">
                          {ASPECT_LABELS_VI[asp] ?? asp}
                        </span>
                        <span className="pdp-rv-aspect-bar-stats">
                          {total > 0 ? (
                            <>
                              <strong>{Math.round(item.wilsonScore)}/100</strong>
                              <span>
                                ({item.positive} khen · {item.neutral} trung lập · {item.negative} chê)
                              </span>
                            </>
                          ) : (
                            <span>Chưa có nhận xét</span>
                          )}
                        </span>
                      </div>
                      <div className="pdp-rv-stacked-track" aria-hidden="true">
                        {total > 0 ? (
                          <>
                            <span className="is-pos" style={{ width: `${posPct}%` }} />
                            <span className="is-neu" style={{ width: `${neuPct}%` }} />
                            <span className="is-neg" style={{ width: `${negPct}%` }} />
                          </>
                        ) : (
                          <span className="is-empty" />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Smart Filter & Discovery Dock */}
      <div className="pdp-rv-filter-dock">
        {topicChips.length > 0 && (
          <div className="pdp-rv-topic-row" role="group" aria-label="Lọc theo khía cạnh khách nhắc">
            <span className="pdp-rv-topic-label">Khách nhắc nhiều:</span>
            <div className="pdp-rv-topic-chips">
              {topicChips.map((chip) => {
                const active = aspectFilter === chip.aspect;
                const mostlyPositive = chip.positive >= chip.negative;
                return (
                  <button
                    key={chip.aspect}
                    type="button"
                    className={`pdp-rv-topic-chip ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => handleSelectAspect(chip.aspect)}
                  >
                    <i
                      className={`pdp-rv-topic-dot ${mostlyPositive ? 'is-pos' : 'is-warn'}`}
                      aria-hidden="true"
                    />
                    <span>{chip.label}</span>
                    <span className="pdp-rv-topic-count">{chip.total}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="pdp-rv-controls-row">
          <div className="pdp-rv-trust-tabs" role="group" aria-label="Lọc theo độ tin cậy">
            <button
              type="button"
              className={`pdp-rv-filter-pill ${filter === 'all' && starFilter === null ? 'is-active' : ''}`}
              aria-pressed={filter === 'all' && starFilter === null}
              onClick={() => {
                setFilter('all');
                setStarFilter(null);
                setReviewPage(1);
              }}
            >
              Tất cả ({loading ? reviewCount : allReviews.length})
            </button>
            <button
              type="button"
              className={`pdp-rv-filter-pill ${filter === 'verified' ? 'is-active' : ''}`}
              aria-pressed={filter === 'verified'}
              onClick={() => {
                setFilter((prev) => (prev === 'verified' ? 'all' : 'verified'));
                setReviewPage(1);
              }}
            >
              <CheckCircle size={14} weight="fill" aria-hidden="true" />
              <span>Đáng tin cậy ({verifiedCount})</span>
            </button>
            {suspiciousCount > 0 && (
              <button
                type="button"
                className={`pdp-rv-filter-pill is-warn ${filter === 'suspicious' ? 'is-active' : ''}`}
                aria-pressed={filter === 'suspicious'}
                onClick={() => {
                  setFilter((prev) => (prev === 'suspicious' ? 'all' : 'suspicious'));
                  setReviewPage(1);
                }}
              >
                <ShieldWarning size={14} weight="fill" aria-hidden="true" />
                <span>Nghi ảo ({suspiciousCount})</span>
              </button>
            )}
          </div>

          <div className="pdp-rv-tools">
            <label className="pdp-rv-search-box">
              <MagnifyingGlass size={15} weight="bold" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setActiveAiPointTitle(null);
                  setSearchQuery(e.target.value);
                  setReviewPage(1);
                }}
                placeholder="Tìm từ khóa (vải, form, màu...)"
                aria-label="Tìm kiếm trong nội dung đánh giá"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="pdp-rv-search-clear"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => {
                    setSearchQuery('');
                    setReviewPage(1);
                  }}
                >
                  <X size={13} weight="bold" aria-hidden="true" />
                </button>
              )}
            </label>

            {skuOptions.length > 1 && (
              <ReviewFilterMenu
                ariaLabel="Lọc theo phân loại hàng"
                value={skuFilter}
                options={[
                  { value: 'all', label: `Tất cả phân loại (${skuOptions.length})` },
                  ...skuOptions.map((opt) => ({
                    value: opt.raw,
                    label: `${opt.label} (${opt.count})`,
                  })),
                ]}
                onChange={(next) => {
                  setSkuFilter(next);
                  setReviewPage(1);
                }}
              />
            )}

            <ReviewFilterMenu
              ariaLabel="Sắp xếp đánh giá"
              value={sort}
              options={[
                { value: 'newest', label: 'Mới nhất' },
                { value: 'helpful', label: 'Hữu ích nhất' },
                { value: 'rating_desc', label: 'Sao cao → thấp' },
                { value: 'rating_asc', label: 'Sao thấp → cao' },
              ]}
              onChange={(next) => {
                setSort(next as ReviewSortMode);
                setReviewPage(1);
              }}
            />
          </div>
        </div>
      </div>

      {/* Active Result Meta & Clear Filters Bar */}
      {!loading && (matchingReviews.length > 0 || hasActiveFilters) && (
        <div
          className="pdp-rv-results-bar"
          ref={reviewResultsRef}
          tabIndex={-1}
          aria-live="polite"
        >
          <span className="pdp-rv-results-count">
            {matchingReviews.length > 0
              ? `Hiển thị ${reviewStart + 1}–${reviewStart + visibleReviews.length} trong ${matchingReviews.length} đánh giá`
              : 'Không tìm thấy đánh giá khớp bộ lọc'}
          </span>

          {hasActiveFilters && (
            <div className="pdp-rv-active-chips">
              {activeAiPointTitle !== null && (
                <button
                  type="button"
                  className="pdp-rv-active-chip is-ai-proof"
                  onClick={resetAllFilters}
                >
                  <Sparkle size={12} weight="fill" aria-hidden="true" />
                  <span>Kiểm chứng ý AI: {activeAiPointTitle}</span>
                  <X size={12} weight="bold" aria-hidden="true" />
                </button>
              )}
              {starFilter !== null && (
                <button
                  type="button"
                  className="pdp-rv-active-chip"
                  onClick={() => {
                    setStarFilter(null);
                    setReviewPage(1);
                  }}
                >
                  <span>{starFilter} sao</span>
                  <X size={12} weight="bold" aria-hidden="true" />
                </button>
              )}
              {aspectFilter !== null && (
                <button
                  type="button"
                  className="pdp-rv-active-chip"
                  onClick={() => {
                    setAspectFilter(null);
                    setAspectSentimentFilter(null);
                    setActiveAiPointTitle(null);
                    setReviewPage(1);
                  }}
                >
                  <span>{ASPECT_LABELS_VI[aspectFilter] ?? aspectFilter}</span>
                  <X size={12} weight="bold" aria-hidden="true" />
                </button>
              )}
              {skuFilter !== 'all' && (
                <button
                  type="button"
                  className="pdp-rv-active-chip"
                  onClick={() => {
                    setSkuFilter('all');
                    setReviewPage(1);
                  }}
                >
                  <span>Phân loại: {formatSkuLabel(skuFilter)}</span>
                  <X size={12} weight="bold" aria-hidden="true" />
                </button>
              )}
              {searchQuery.trim() && (
                <button
                  type="button"
                  className="pdp-rv-active-chip"
                  onClick={() => {
                    setSearchQuery('');
                    setReviewPage(1);
                  }}
                >
                  <span>&ldquo;{searchQuery.trim()}&rdquo;</span>
                  <X size={12} weight="bold" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                className="pdp-rv-clear-all"
                onClick={resetAllFilters}
              >
                Xóa bộ lọc
              </button>
            </div>
          )}
        </div>
      )}

      {voteNotice && (
        <div className="pdp-rv-notice" role="status">
          <WarningCircle size={15} weight="fill" aria-hidden="true" />
          <span>{voteNotice}</span>
        </div>
      )}

      {/* 2-Column Tiki / Coolmate / Uniqlo Review List */}
      <div className="pdp-rv-list" key={currentReviewPage} aria-busy={loading}>
        {loading ? (
          <div className="pdp-rv-skeleton-list" aria-label="Đang tải đánh giá">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="pdp-rv-skeleton-row">
                <div className="pdp-rv-skeleton-left">
                  <span className="pdp-rv-sk-avatar" />
                  <div className="pdp-rv-sk-meta">
                    <span className="pdp-rv-sk-line is-sm" />
                    <span className="pdp-rv-sk-line is-xs" />
                  </div>
                </div>
                <div className="pdp-rv-skeleton-right">
                  <span className="pdp-rv-sk-line is-md" />
                  <span className="pdp-rv-sk-line is-full" />
                  <span className="pdp-rv-sk-line is-lg" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleReviews.length === 0 ? (
          <div className="pdp-rv-empty">
            <ChatCircleDots size={28} weight="duotone" aria-hidden="true" />
            <p>
              {hasActiveFilters
                ? 'Chưa có đánh giá nào khớp với điều kiện lọc bạn đang chọn.'
                : 'Sản phẩm này chưa có đánh giá nào từ người mua.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                className="pdp-rv-empty-reset"
                onClick={resetAllFilters}
              >
                Xem lại tất cả đánh giá
              </button>
            )}
          </div>
        ) : (
          visibleReviews.map((rev) => {
            const revId = rev.id || rev._id || '';
            const ai = rev.aiSummary;
            const isSuspicious = Boolean(ai?.isSuspicious);
            const avatarTone = getAvatarTone(`${rev.buyerDisplayName}-${revId}`);
            const avatarInfo = getAvatarDisplay(rev.buyerDisplayName);
            const skuLabel = formatSkuLabel(rev.skuCode);
            const ratingRounded = Math.max(1, Math.min(5, Math.round(rev.rating)));
            const ratingCaption = RATING_SENTIMENT_LABELS[ratingRounded] ?? 'Đã đánh giá';
            const isLong = rev.content.length > 440;
            const isExpanded = Boolean(expandedIds[revId]);
            const displayedContent =
              isLong && !isExpanded ? `${rev.content.slice(0, 420).trimEnd()}…` : rev.content;

            return (
              <article
                key={revId}
                className={`pdp-rv-item ${isSuspicious ? 'is-suspicious' : ''}`}
              >
                {/* Left Column: Buyer Profile & Purchase Metadata */}
                <aside className="pdp-rv-author-col">
                  <div className="pdp-rv-author-head">
                    <div
                      className={`pdp-rv-avatar is-${avatarTone}`}
                      aria-hidden="true"
                    >
                      {avatarInfo.isAnonymous ? (
                        <User size={18} weight="duotone" />
                      ) : (
                        <span>{avatarInfo.initials}</span>
                      )}
                    </div>
                    <div className="pdp-rv-author-identity">
                      <span className="pdp-rv-author-name">
                        {rev.buyerDisplayName}
                      </span>
                      {isSuspicious ? (
                        <span className="pdp-rv-badge is-warn">
                          <ShieldWarning size={12} weight="fill" aria-hidden="true" />
                          <span>
                            Nghi ảo · {Math.round((ai?.credibilityWeight ?? 0) * 100)}%
                          </span>
                        </span>
                      ) : rev.isVerifiedPurchase ? (
                        <span className="pdp-rv-badge is-verified">
                          <CheckCircle size={12} weight="fill" aria-hidden="true" />
                          <span>Đã mua hàng</span>
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="pdp-rv-buyer-meta">
                    {skuLabel && (
                      <button
                        type="button"
                        className={`pdp-rv-sku-pill ${skuFilter === (rev.skuCode || '').trim() ? 'is-active' : ''}`}
                        title={`Lọc đánh giá phân loại ${skuLabel}`}
                        onClick={() => {
                          const raw = (rev.skuCode || '').trim();
                          setSkuFilter((prev) => (prev === raw ? 'all' : raw));
                          setReviewPage(1);
                        }}
                      >
                        <Tag size={12} weight="duotone" aria-hidden="true" />
                        <span>{skuLabel}</span>
                      </button>
                    )}

                    {rev.createdAt && (
                      <span
                        className="pdp-rv-date"
                        title={formatReviewDateTimeVi(rev.createdAt)}
                      >
                        <CalendarBlank size={12} weight="regular" aria-hidden="true" />
                        <span>{formatReviewDateVi(rev.createdAt)}</span>
                      </span>
                    )}

                    {rev.editCount > 0 && (
                      <span className="pdp-rv-edited">Đã chỉnh sửa</span>
                    )}
                  </div>
                </aside>

                {/* Right Column: Rating, Content, Interactive Aspects, Shop Reply, Helpful */}
                <div className="pdp-rv-body-col">
                  <div className="pdp-rv-rating-row">
                    <div
                      className="pdp-rv-stars"
                      aria-label={`${rev.rating} trên 5 sao`}
                    >
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star
                          key={i}
                          size={15}
                          weight={i <= rev.rating ? 'fill' : 'regular'}
                          aria-hidden="true"
                        />
                      ))}
                    </div>
                    <strong className="pdp-rv-rating-caption">
                      {ratingCaption}
                    </strong>
                  </div>

                  <p className="pdp-rv-content">
                    {renderHighlightedText(displayedContent, searchQuery)}
                    {isLong && (
                      <button
                        type="button"
                        className="pdp-rv-more-btn"
                        onClick={() =>
                          setExpandedIds((prev) => ({
                            ...prev,
                            [revId]: !prev[revId],
                          }))
                        }
                      >
                        {isExpanded ? 'Thu gọn' : 'Xem thêm'}
                      </button>
                    )}
                  </p>

                  {ai && ai.aspects.length > 0 && (
                    <div
                      className="pdp-rv-aspects"
                      aria-label="Khía cạnh nổi bật trong đánh giá"
                    >
                      {ai.aspects.map((a, idx) => {
                        const sentimentKey = a.sentiment.toLowerCase();
                        const isSelected = aspectFilter === a.aspect;
                        const label = ASPECT_LABELS_VI[a.aspect] ?? a.aspect;
                        return (
                          <button
                            key={`${a.aspect}-${idx}`}
                            type="button"
                            className={`pdp-rv-aspect-chip is-${sentimentKey} ${isSelected ? 'is-selected' : ''}`}
                            title={`Lọc các đánh giá nhắc đến ${label}`}
                            onClick={() => handleSelectAspect(a.aspect)}
                          >
                            {a.sentiment === 'POSITIVE' ? (
                              <Check size={12} weight="bold" aria-hidden="true" />
                            ) : a.sentiment === 'NEGATIVE' ? (
                              <WarningCircle size={12} weight="fill" aria-hidden="true" />
                            ) : (
                              <Minus size={12} weight="bold" aria-hidden="true" />
                            )}
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {isSuspicious &&
                    ai?.suspicionReasons &&
                    ai.suspicionReasons.length > 0 && (
                      <div className="pdp-rv-suspicion-box">
                        <ShieldWarning size={16} weight="fill" aria-hidden="true" />
                        <div>
                          <strong>
                            AI đã giảm trọng số đánh giá này khi tính điểm sao thực:
                          </strong>
                          <ul>
                            {ai.suspicionReasons.map((reason, idx) => (
                              <li key={idx}>{reason}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}

                  {rev.sellerReply?.publishedText && (
                    <div className="pdp-rv-seller-reply">
                      <div className="pdp-rv-seller-reply-head">
                        <span className="pdp-rv-seller-reply-title">
                          <Storefront size={14} weight="duotone" aria-hidden="true" />
                          <strong>
                            {shopName
                              ? `${shopName} · Phản hồi chính thức`
                              : 'Phản hồi chính thức từ Gian hàng'}
                          </strong>
                        </span>
                        {rev.sellerReply.repliedAt && (
                          <span className="pdp-rv-seller-reply-date">
                            {formatReviewDateVi(rev.sellerReply.repliedAt)}
                          </span>
                        )}
                      </div>
                      <p className="pdp-rv-seller-reply-text">
                        {renderHighlightedText(rev.sellerReply.publishedText, searchQuery)}
                      </p>
                    </div>
                  )}

                  <div className="pdp-rv-footer">
                    <button
                      type="button"
                      className={`pdp-rv-helpful-btn ${rev.viewerHasVoted ? 'is-voted' : ''}`}
                      aria-pressed={Boolean(rev.viewerHasVoted)}
                      onClick={() => void handleToggleHelpful(revId)}
                    >
                      <ThumbsUp
                        size={14}
                        weight={rev.viewerHasVoted ? 'fill' : 'regular'}
                        aria-hidden="true"
                      />
                      <span>
                        {rev.helpfulCount > 0
                          ? `Hữu ích (${rev.helpfulCount})`
                          : 'Hữu ích'}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {!loading && totalReviewPages > 1 && (
        <footer className="pdp-rv-pagination">
          <InternationalizationProvider locale="vi-VN" messages={reviewPaginationMessages}>
            <Pagination
              label="Phân trang đánh giá"
              page={currentReviewPage}
              pageSize={REVIEWS_PER_PAGE}
              totalItems={matchingReviews.length}
              size="sm"
              siblingCount={0}
              onChange={(page) => {
                setReviewPage(page);
                reviewResultsRef.current?.focus({ preventScroll: true });
                reviewResultsRef.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
              }}
            />
          </InternationalizationProvider>
        </footer>
      )}
    </section>
  );
}
