import { FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUp,
  ArrowsCounterClockwise,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  Clock,
  Crown,
  Flame,
  Heart,
  House,
  Image as ImageIcon,
  Lightning,
  MagnifyingGlass,
  MapPin,
  Package,
  ShareNetwork,
  ShieldCheck,
  ShoppingCart,
  Sparkle,
  Storefront,
  Tag,
  Ticket,
  Truck,
  UserCircle,
  X,
} from '@phosphor-icons/react';
import { BuyerAiDrawer } from '../../components/BuyerAiDrawer';
import { BuyerAuthModal } from '../../components/BuyerAuthModal';
import { CampaignSectionRibbon } from '../../components/CampaignSectionRibbon';
import { ThemeToggleButton } from '../../components/ThemeToggleButton';
import { ZendoLogo } from '../../components/ZendoLogo';
import { useSeasonalPack } from '../../context/SeasonalPackContext';
import {
  buildClientPresetVisualPack,
  CAMPAIGN_STATUS_LABELS_VI,
  CampaignBannerPlacement,
  CampaignHeroSlideDto,
  CampaignSectionBannerDto,
  claimPlatformVoucher,
  fetchActivePlatformVouchers,
  fetchPublicCampaignBySlug,
  formatCountdownParts,
  isFullArtCampaignBannerUrl,
  loadLocalClaimedPlatformVouchers,
  PlatformCampaignTheme,
  PlatformVoucherDto,
  PublicCampaignDealCardDto,
  PublicCampaignLandingDto,
  PublicCampaignShopSpotlightDto,
  saveLocalClaimedPlatformVoucher,
} from '../../services/campaignApi';
import { buildShopPath, formatVnd, ProductCategory } from '../../services/catalogApi';
import { fetchCart, loadBuyerSession } from '../../services/orderApi';
import '../../styles/tiki-storefront.css';
import '../../styles/campaigns.css';

type PriceFilterKey = 'ALL' | 'UNDER_200K' | '200K_400K' | 'OVER_400K' | 'DEEP_25';

const VALID_SKINS = new Set<PlatformCampaignTheme>([
  'ATELIER_PLUM',
  'MEGA_CRIMSON',
  'MIDNIGHT_GOLD',
  'TIKI_CYBER_BLUE',
  'TIKI_WARM_MARKET',
  'NOEL_FESTIVE',
]);

const QUICK_SEARCH_KEYWORDS = [
  'áo thun nam',
  'váy đầm nữ',
  'son môi chính hãng',
  'serum skincare',
  'áo khoác',
  'quần jeans',
];

function formatShortExpiry(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: '2-digit' });
}

function voucherDiscountHeadline(v: PlatformVoucherDto): { main: string; sub: string } {
  if (v.discountType === 'PERCENT') {
    return {
      main: `-${v.discountValue}%`,
      sub: v.maxDiscount ? `Tối đa ${Math.round(v.maxDiscount / 1000)}K` : 'Toàn đơn',
    };
  }
  const k = Math.round(v.discountValue / 1000);
  return {
    main: k >= 1 ? `-${k}K` : formatVnd(v.discountValue),
    sub: 'Trừ thẳng',
  };
}

function DealCard({
  item,
  slotState,
  slotLabel,
}: {
  item: PublicCampaignDealCardDto;
  slotState?: 'ACTIVE' | 'UPCOMING' | 'ENDED';
  slotLabel?: string;
}) {
  const pctSold = Math.min(100, Math.round((item.soldCount / Math.max(1, item.quotaLimit)) * 100));
  const isUpcoming = slotState === 'UPCOMING';
  const isSoldOut = !isUpcoming && item.remainingQuota <= 0;

  const progressText = isUpcoming
    ? `Sắp mở lúc ${slotLabel || item.slotId} · ${item.quotaLimit} suất`
    : isSoldOut
      ? `Đã hết ${item.quotaLimit} suất`
      : pctSold >= 75
        ? `Sắp hết · ${item.soldCount}/${item.quotaLimit}`
        : `Đã bán ${item.soldCount}/${item.quotaLimit}`;

  return (
    <Link
      to={`/products/${encodeURIComponent(item.productId)}`}
      className={`camp26-deal-card ${isSoldOut ? 'is-soldout' : ''}`}
    >
      <div className="camp26-deal-media">
        {item.productImage ? (
          <img src={item.productImage} alt={item.productName} loading="lazy" />
        ) : (
          <div className="camp26-deal-placeholder">
            <Package size={32} aria-hidden="true" />
          </div>
        )}
        <span className="camp26-deal-discount">-{item.discountPct}%</span>
        <span className="camp26-deal-trust">
          <ShieldCheck size={11} weight="fill" aria-hidden="true" /> AI {item.trustScorePct}%
        </span>
      </div>

      <div className="camp26-deal-body">
        <div className="camp26-deal-shop">
          {item.shopBadge === 'MALL' && (
            <span className="market-shop-badge market-shop-badge--mall">CHÍNH HÃNG</span>
          )}
          {item.shopBadge === 'PREFERRED' && (
            <span className="market-shop-badge market-shop-badge--preferred">Yêu thích</span>
          )}
          <span>{item.shopName}</span>
        </div>

        <h3 className="camp26-deal-name">{item.productName}</h3>

        <div className="camp26-deal-prices">
          <strong>{formatVnd(item.campaignPrice)}</strong>
          <s>{formatVnd(item.originalPrice)}</s>
        </div>

        <div className="camp26-deal-eta">
          <Truck size={12} weight="fill" aria-hidden="true" />
          <span>Giao nhanh 2h · Đổi trả 30 ngày</span>
        </div>

        <div className={`camp26-deal-bar ${isUpcoming ? 'is-upcoming' : pctSold >= 75 ? 'is-hot' : ''}`}>
          <div
            className="camp26-deal-bar-fill"
            style={{ width: isUpcoming ? '18%' : `${Math.max(14, pctSold)}%` }}
          />
          <span>{progressText}</span>
        </div>

        <span className="camp26-deal-cta">
          {isUpcoming ? 'Xem trước Deal' : isSoldOut ? 'Xem sản phẩm' : 'Mua ngay'}
          <ArrowRight size={13} weight="bold" aria-hidden="true" />
        </span>
      </div>
    </Link>
  );
}

function PromoBannerCard({
  banner,
  variant,
  onNavigate,
}: {
  banner: CampaignSectionBannerDto;
  variant: 'full' | 'grid';
  onNavigate: (url?: string) => void;
}) {
  const isFullArt = Boolean(banner.isFullArt) || isFullArtCampaignBannerUrl(banner.imageUrl);
  const hasCopy = !isFullArt && Boolean(banner.title?.trim() || banner.subtitle?.trim());
  const clickable = Boolean(banner.linkUrl?.trim());
  const content = (
    <div className={`camp26-promo-card is-${variant} ${isFullArt ? 'is-fullart' : ''} ${clickable ? 'is-clickable' : ''}`}>
      <img src={banner.imageUrl} alt={banner.title || 'Banner chiến dịch MIXI'} loading="lazy" />
      {hasCopy && (
        <>
          <div className="camp26-promo-scrim" aria-hidden="true" />
          <div className="camp26-promo-copy">
            {banner.title && <h3>{banner.title}</h3>}
            {banner.subtitle && <p>{banner.subtitle}</p>}
            {clickable && (
              <span className="camp26-promo-pill">
                Khám phá ngay <ArrowRight size={13} weight="bold" aria-hidden="true" />
              </span>
            )}
          </div>
        </>
      )}
    </div>
  );

  if (!clickable) return content;
  return (
    <button
      type="button"
      className="camp26-promo-btn"
      onClick={() => onNavigate(banner.linkUrl)}
    >
      {content}
    </button>
  );
}

export function CampaignLandingPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { isChristmas } = useSeasonalPack();

  const [buyer, setBuyer] = useState(loadBuyerSession);
  const [authOpen, setAuthOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [cartCount, setCartCount] = useState(0);
  const [searchText, setSearchText] = useState('');

  const [data, setData] = useState<PublicCampaignLandingDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [activeSlotId, setActiveSlotId] = useState<string>('');
  const [activeWaypoint, setActiveWaypoint] = useState<string>('camp-vouchers');

  const [catFilter, setCatFilter] = useState<'ALL' | ProductCategory>('ALL');
  const [priceFilter, setPriceFilter] = useState<PriceFilterKey>('ALL');
  const [shopFilterId, setShopFilterId] = useState<string>('');
  const [mallOnly, setMallOnly] = useState(false);

  const [localClaimed, setLocalClaimed] = useState<string[]>(loadLocalClaimedPlatformVouchers);
  const [claimBusyId, setClaimBusyId] = useState<string | null>(null);
  const [claimingAll, setClaimingAll] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [showBackTop, setShowBackTop] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    const onScroll = () => setShowBackTop(window.scrollY > 420);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!buyer?.accessToken) {
      setCartCount(0);
      return;
    }
    let alive = true;
    void fetchCart(buyer.accessToken)
      .then((cart) => {
        if (alive) setCartCount(cart.totalItems ?? 0);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [buyer?.accessToken]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    setActiveSlideIdx(0);
    setCatFilter('ALL');
    setPriceFilter('ALL');
    setShopFilterId('');
    setMallOnly(false);

    void fetchPublicCampaignBySlug(slug, buyer?.accessToken)
      .then(async (res) => {
        if (!active) return;
        let enriched = res;
        if (res.vouchers.length < 2) {
          const globalVouchers = await fetchActivePlatformVouchers(buyer?.accessToken);
          const seen = new Set(res.vouchers.map((v) => v.id));
          enriched = {
            ...res,
            vouchers: [...res.vouchers, ...globalVouchers.filter((v) => !seen.has(v.id))],
          };
        }
        if (!active) return;
        setData(enriched);
        // Smart default slot: prefer ACTIVE slot WITH items, then any slot WITH items, then slot 0
        const bestSlot =
          enriched.flashSlots.find((s) => s.state === 'ACTIVE' && s.itemCount > 0) ??
          enriched.flashSlots.find((s) => s.itemCount > 0) ??
          enriched.flashSlots.find((s) => s.state === 'ACTIVE') ??
          enriched.flashSlots[0];
        setActiveSlotId(bestSlot?.slotId ?? '');
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Không tải được chiến dịch.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug, buyer?.accessToken]);

  // Optional `?skin=...` preview query param so Admin/user can preview any of the 6 skins live
  const skinOverrideParam = (searchParams.get('skin') || '').trim().toUpperCase() as PlatformCampaignTheme;
  const skin: PlatformCampaignTheme = VALID_SKINS.has(skinOverrideParam)
    ? skinOverrideParam
    : data?.campaign.theme && VALID_SKINS.has(data.campaign.theme)
      ? data.campaign.theme
      : 'MIDNIGHT_GOLD';

  // Resolve Hero Slides & Section Banners (use backend payload or auto-hydrate preset for `?skin=` preview / older API)
  const { heroSlides, sectionBanners } = useMemo(() => {
    if (!data) return { heroSlides: [] as CampaignHeroSlideDto[], sectionBanners: [] as CampaignSectionBannerDto[] };
    const preset = buildClientPresetVisualPack(skin, data.campaign.badgeText);

    // If URL explicitly overrides `?skin=...`, preview that skin's default visual pack
    if (VALID_SKINS.has(skinOverrideParam)) {
      return { heroSlides: preset.heroBanners, sectionBanners: preset.sectionBanners };
    }

    const rawSlides =
      data.campaign.heroBanners && data.campaign.heroBanners.length > 0
        ? data.campaign.heroBanners
        : preset.heroBanners;
    const isAutoSlides = rawSlides.every((s) => s.id.startsWith('auto-hero-') || s.id.startsWith('preset-hero-'));
    const hasNoelSlide = rawSlides.some((s) => s.imageUrl.includes('noel-squad') || s.imageUrl.includes('laroche-noel'));
    const slides =
      isAutoSlides && !hasNoelSlide
        ? [
            rawSlides[0],
            {
              id: 'auto-hero-noel-2026',
              imageUrl: '/tiki-ui/banner-real-noel-squad.jpg',
              alt: 'MIXI NOEL 2026 — Tiệc Sale Giáng Sinh cùng Độ Mixi, Thầy Giáo Ba & Refund Gaming',
              linkUrl: '#camp-vouchers',
              isFullArt: true,
            },
            ...rawSlides.slice(1),
          ]
        : rawSlides;
    const sections =
      data.campaign.sectionBanners !== undefined
        ? data.campaign.sectionBanners
        : preset.sectionBanners;
    return { heroSlides: slides, sectionBanners: sections };
  }, [data, skin, skinOverrideParam]);

  // Auto-advance Hero Carousel when multiple slides exist
  useEffect(() => {
    if (heroSlides.length <= 1 || heroPaused) return;
    const id = window.setInterval(() => {
      setActiveSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [heroSlides.length, heroPaused]);

  const bannersByPlacement = useMemo(() => {
    const map: Record<CampaignBannerPlacement, CampaignSectionBannerDto[]> = {
      VOUCHER_HEADER: [],
      FLASH_HEADER: [],
      BRANDS_HEADER: [],
      DEALS_HEADER: [],
      PROMO_FULL_TOP: [],
      PROMO_FULL_MID: [],
      PROMO_GRID_2: [],
      PROMO_GRID_3: [],
    };
    for (const b of sectionBanners) {
      if (map[b.placement]) map[b.placement].push(b);
    }
    return map;
  }, [sectionBanners]);

  // Participating shops (from backend or derived cleanly from deals)
  const participatingShops = useMemo<PublicCampaignShopSpotlightDto[]>(() => {
    if (data?.participatingShops && data.participatingShops.length > 0) {
      return data.participatingShops;
    }
    const deals = data?.deals ?? [];
    const map = new Map<
      string,
      {
        shopId: string;
        shopName: string;
        shopSlug: string;
        shopBadge: 'NONE' | 'MALL' | 'PREFERRED';
        avatarUrl: string | null;
        dealCount: number;
        maxDiscountPct: number;
        trustSum: number;
      }
    >();
    for (const d of deals) {
      const cur = map.get(d.shopId) ?? {
        shopId: d.shopId,
        shopName: d.shopName,
        shopSlug: d.shopId,
        shopBadge: d.shopBadge,
        avatarUrl: d.productImage,
        dealCount: 0,
        maxDiscountPct: 0,
        trustSum: 0,
      };
      cur.dealCount += 1;
      cur.maxDiscountPct = Math.max(cur.maxDiscountPct, d.discountPct);
      cur.trustSum += d.trustScorePct;
      map.set(d.shopId, cur);
    }
    return [...map.values()].map((s) => ({
      shopId: s.shopId,
      shopName: s.shopName,
      shopSlug: s.shopSlug,
      shopBadge: s.shopBadge,
      avatarUrl: s.avatarUrl,
      dealCount: s.dealCount,
      maxDiscountPct: s.maxDiscountPct,
      avgTrustScorePct: Math.round(s.trustSum / Math.max(1, s.dealCount)),
    }));
  }, [data]);

  const activeSlot = useMemo(
    () => data?.flashSlots.find((s) => s.slotId === activeSlotId) ?? data?.flashSlots[0] ?? null,
    [data, activeSlotId],
  );

  // Category counts for honest filter badges
  const categoryCounts = useMemo(() => {
    const deals = data?.deals ?? [];
    return {
      ALL: deals.length,
      FASHION: deals.filter((d) => d.category === 'FASHION').length,
      LIPSTICK: deals.filter((d) => d.category === 'LIPSTICK').length,
      SKINCARE: deals.filter((d) => d.category === 'SKINCARE').length,
    };
  }, [data]);

  const filteredDeals = useMemo(() => {
    const list = data?.deals ?? [];
    return list.filter((d) => {
      if (catFilter !== 'ALL' && d.category !== catFilter) return false;
      if (mallOnly && d.shopBadge !== 'MALL') return false;
      if (shopFilterId && d.shopId !== shopFilterId) return false;
      if (priceFilter === 'UNDER_200K' && d.campaignPrice >= 200000) return false;
      if (priceFilter === '200K_400K' && (d.campaignPrice < 200000 || d.campaignPrice > 400000)) return false;
      if (priceFilter === 'OVER_400K' && d.campaignPrice <= 400000) return false;
      if (priceFilter === 'DEEP_25' && d.discountPct < 25) return false;
      return true;
    });
  }, [data, catFilter, mallOnly, shopFilterId, priceFilter]);

  const hasPromoBlocks =
    bannersByPlacement.PROMO_FULL_TOP.length > 0 ||
    bannersByPlacement.PROMO_FULL_MID.length > 0 ||
    bannersByPlacement.PROMO_GRID_2.length > 0 ||
    bannersByPlacement.PROMO_GRID_3.length > 0;

  const waypoints = useMemo(() => {
    const items: Array<{ id: string; label: string; icon: 'voucher' | 'flash' | 'promo' | 'brand' | 'deals' }> = [];
    if ((data?.vouchers.length ?? 0) > 0) {
      items.push({ id: 'camp-vouchers', label: 'Kho Voucher', icon: 'voucher' });
    }
    if ((data?.flashSlots.length ?? 0) > 0) {
      items.push({ id: 'camp-flash', label: 'Flash Sale', icon: 'flash' });
    }
    if (hasPromoBlocks) {
      items.push({ id: 'camp-promos', label: 'Ưu đãi nổi bật', icon: 'promo' });
    }
    if (participatingShops.length > 0) {
      items.push({ id: 'camp-brands', label: 'Gian hàng Mall', icon: 'brand' });
    }
    items.push({ id: 'camp-deals', label: 'Toàn bộ Deal', icon: 'deals' });
    return items;
  }, [data?.vouchers.length, data?.flashSlots.length, hasPromoBlocks, participatingShops.length]);

  // IntersectionObserver to highlight active section in Sticky Waypoint Bar (Shopee standard)
  useEffect(() => {
    if (!data || waypoints.length === 0) return;
    const els = waypoints
      .map((w) => document.getElementById(w.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (els.length === 0) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveWaypoint(visible[0].target.id);
        }
      },
      { rootMargin: '-90px 0px -55% 0px', threshold: 0.05 },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [data, waypoints]);

  function scrollToSection(sectionId: string) {
    setActiveWaypoint(sectionId);
    const el = document.getElementById(sectionId);
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 78;
      window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
    }
  }

  function handlePromoNavigate(url?: string) {
    const clean = (url || '').trim();
    if (!clean) return;
    if (clean.startsWith('#')) {
      scrollToSection(clean.slice(1));
      return;
    }
    if (clean.startsWith('/')) {
      navigate(clean);
      return;
    }
    window.open(clean, '_blank', 'noopener,noreferrer');
  }

  function handleHeaderSearch(e: FormEvent) {
    e.preventDefault();
    const q = searchText.trim();
    navigate(q ? `/?q=${encodeURIComponent(q)}` : '/');
  }

  async function handleClaimVoucher(voucherId: string, code: string) {
    if (!buyer) {
      setLocalClaimed(saveLocalClaimedPlatformVoucher(code));
      navigate(
        `/login?redirect=${encodeURIComponent(location.pathname + location.search)}&reason=${encodeURIComponent(`Đã lưu mã "${code}" tạm thời. Đăng nhập để áp dụng cộng dồn tại bước thanh toán.`)}`,
      );
      return;
    }
    setClaimBusyId(voucherId);
    try {
      await claimPlatformVoucher(buyer.accessToken, voucherId);
      setLocalClaimed(saveLocalClaimedPlatformVoucher(code));
      setData((prev) =>
        prev
          ? {
              ...prev,
              vouchers: prev.vouchers.map((v) =>
                v.id === voucherId ? { ...v, isClaimed: true, claimedCount: v.claimedCount + 1 } : v,
              ),
            }
          : prev,
      );
      setNotice(`Đã lưu Voucher Toàn Sàn "${code}" — áp dụng cộng dồn cùng Voucher Shop tại Checkout!`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Không thể lưu voucher.');
    } finally {
      setClaimBusyId(null);
    }
  }

  async function handleClaimAllVouchers() {
    if (!data || data.vouchers.length === 0) return;
    const unclaimed = data.vouchers.filter(
      (v) => !v.isClaimed && !localClaimed.includes(v.code.toUpperCase()) && v.remainingUses > 0,
    );
    if (unclaimed.length === 0) {
      setNotice('Bạn đã lưu tất cả mã Voucher của chiến dịch này rồi!');
      return;
    }
    if (!buyer) {
      let nextCodes = localClaimed;
      for (const v of unclaimed) nextCodes = saveLocalClaimedPlatformVoucher(v.code);
      setLocalClaimed(nextCodes);
      navigate(
        `/login?redirect=${encodeURIComponent(location.pathname + location.search)}&reason=${encodeURIComponent(`Đã lưu tạm ${unclaimed.length} mã ưu đãi. Đăng nhập để dùng ngay tại bước thanh toán.`)}`,
      );
      return;
    }
    setClaimingAll(true);
    let okCount = 0;
    for (const v of unclaimed) {
      try {
        await claimPlatformVoucher(buyer.accessToken, v.id);
        setLocalClaimed(saveLocalClaimedPlatformVoucher(v.code));
        okCount += 1;
      } catch {
        // continue claiming remaining codes
      }
    }
    if (okCount > 0) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              vouchers: prev.vouchers.map((v) =>
                unclaimed.some((u) => u.id === v.id) ? { ...v, isClaimed: true } : v,
              ),
            }
          : prev,
      );
      setNotice(`Đã lưu thành công ${okCount} Voucher Toàn Sàn — sẵn sàng cộng dồn tại Giỏ hàng!`);
    }
    setClaimingAll(false);
  }

  async function handleShareCampaign() {
    const shareUrl = window.location.href;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setNotice('Đã sao chép liên kết trang chiến dịch MIXI! Chia sẻ ngay cho bạn bè cùng săn Deal.');
    } catch {
      setNotice(`Liên kết chiến dịch: ${shareUrl}`);
    }
  }

  // Hero countdown: use campaign end/start, OR fall back to active/next flash slot boundary if endsAt expired on LIVE campaign
  const heroCountdown = useMemo(() => {
    if (!data) return null;
    const primaryTarget =
      data.campaign.status === 'UPCOMING' ? data.campaign.startsAt : data.campaign.endsAt;
    const mainCd = formatCountdownParts(primaryTarget, nowMs);
    if (!mainCd.expired) {
      return {
        ...mainCd,
        label: data.campaign.status === 'UPCOMING' ? 'Mở bán sau' : 'Kết thúc sau',
      };
    }
    if (data.campaign.status === 'LIVE' && activeSlot?.countdownTargetAt) {
      const slotCd = formatCountdownParts(activeSlot.countdownTargetAt, nowMs);
      if (!slotCd.expired) {
        return {
          ...slotCd,
          label: activeSlot.state === 'UPCOMING' ? `Mở khung ${activeSlot.slotId} sau` : 'Khung giờ kết thúc sau',
        };
      }
    }
    return null;
  }, [data, activeSlot, nowMs]);

  const activeSlotCountdown = useMemo(() => {
    if (!activeSlot?.countdownTargetAt) return null;
    const cd = formatCountdownParts(activeSlot.countdownTargetAt, nowMs);
    return cd.expired ? null : cd;
  }, [activeSlot, nowMs]);

  const currentSlide = heroSlides[activeSlideIdx] ?? heroSlides[0] ?? null;
  const activeShopFilterObj = participatingShops.find((s) => s.shopId === shopFilterId) ?? null;
  const allVouchersClaimed =
    (data?.vouchers.length ?? 0) > 0 &&
    (data?.vouchers ?? []).every((v) => v.isClaimed || localClaimed.includes(v.code.toUpperCase()));

  const hasActiveDealFilters =
    catFilter !== 'ALL' || priceFilter !== 'ALL' || Boolean(shopFilterId) || mallOnly;

  const loginUrl = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;

  return (
    <div className="camp-page camp26-page" data-campaign-skin={skin}>
      {/* ================================================================= */}
      {/* FULL MIXI TIKI-CALIBRATED HEADER + CAM KẾT TRUST BAR              */}
      {/* ================================================================= */}
      <header className="tiki-header camp26-site-header">
        <div className="tiki-wrap tiki-header-grid">
          <Link to="/" className="tiki-brand" aria-label="MIXI, về trang chủ">
            <ZendoLogo size="lg" tagline="Chuẩn & Nhanh" />
          </Link>

          <div className="tiki-header-center">
            <form className="tiki-search-form" role="search" onSubmit={handleHeaderSearch}>
              <span className="tiki-search-lead-ico" aria-hidden="true">
                <MagnifyingGlass size={19} />
              </span>
              <input
                type="search"
                value={searchText}
                placeholder="Freeship 100K cho đơn từ 99K · Tìm sản phẩm hoặc gian hàng"
                aria-label="Tìm sản phẩm hoặc gian hàng trên MIXI"
                onChange={(e) => setSearchText(e.target.value)}
              />
              {searchText && (
                <button
                  type="button"
                  className="tiki-search-clear"
                  aria-label="Xóa từ khóa"
                  onClick={() => setSearchText('')}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
              <span className="tiki-search-sep" aria-hidden="true" />
              <button className="tiki-search-submit" type="submit">
                Tìm kiếm
              </button>
            </form>

            <div className="tiki-quick-keywords" aria-label="Từ khóa phổ biến">
              {QUICK_SEARCH_KEYWORDS.map((kw) => (
                <button
                  key={kw}
                  type="button"
                  className="tiki-keyword-link"
                  onClick={() => navigate(`/?q=${encodeURIComponent(kw)}`)}
                >
                  {kw}
                </button>
              ))}
            </div>
          </div>

          <div className="tiki-header-right">
            <div className="tiki-header-actions" role="group" aria-label="Điều hướng tài khoản và giỏ hàng">
              <Link to="/" className="tiki-nav-util">
                <House size={20} aria-hidden="true" />
                <span>Trang chủ</span>
              </Link>
              <Link to="/?saved=1" className="tiki-nav-util">
                <Heart size={20} aria-hidden="true" />
                <span className="tiki-util-hide-md">Đã lưu</span>
              </Link>
              <Link to="/orders" className="tiki-nav-util">
                <Package size={20} aria-hidden="true" />
                <span className="tiki-util-hide-md">Đơn mua</span>
              </Link>
              {buyer ? (
                <Link to="/account" className="tiki-nav-util" title={buyer.user.fullName}>
                  <UserCircle size={20} aria-hidden="true" />
                  <span>{buyer.user.fullName.split(' ').slice(-1)[0]}</span>
                </Link>
              ) : (
                <Link to={loginUrl} className="tiki-nav-util">
                  <UserCircle size={20} aria-hidden="true" />
                  <span>Tài khoản</span>
                </Link>
              )}

              <ThemeToggleButton compact />

              <span className="tiki-actions-sep" aria-hidden="true" />

              <Link to="/cart" className="tiki-cart-btn" aria-label="Giỏ hàng" title="Giỏ hàng">
                <ShoppingCart size={22} weight="bold" aria-hidden="true" />
                <span className="tiki-cart-badge">{cartCount}</span>
              </Link>
            </div>

            <div className="tiki-deliver-row">
              <MapPin size={15} weight="duotone" aria-hidden="true" />
              <span>Giao đến:</span>
              <Link to={buyer ? '/account?tab=addresses' : loginUrl}>
                Q. Hải Châu, P. Hải Châu I, Đà Nẵng
              </Link>
            </div>
          </div>
        </div>

        <div className="tiki-commit-bar">
          <div className="tiki-wrap tiki-commit-inner">
            <strong className="tiki-commit-title">Cam kết</strong>
            <div className="tiki-commit-items">
              <span className="tiki-commit-item">
                <CheckCircle size={16} weight="fill" aria-hidden="true" />
                <span>100% hàng thật</span>
              </span>
              <span className="tiki-commit-item">
                <Sparkle size={16} weight="fill" aria-hidden="true" />
                <span>Lọc đánh giá AI</span>
              </span>
              <span className="tiki-commit-item">
                <Truck size={16} weight="fill" aria-hidden="true" />
                <span>Freeship mọi đơn</span>
              </span>
              <span className="tiki-commit-item">
                <ArrowsCounterClockwise size={16} weight="bold" aria-hidden="true" />
                <span>Hoàn 200% nếu hàng giả</span>
              </span>
              <span className="tiki-commit-item">
                <Package size={16} weight="fill" aria-hidden="true" />
                <span>30 ngày đổi trả</span>
              </span>
              <span className="tiki-commit-item">
                <Lightning size={16} weight="fill" aria-hidden="true" />
                <span>Giao nhanh 2h</span>
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* ================================================================= */}
      {/* LOADING / ERROR STATES                                            */}
      {/* ================================================================= */}
      {loading ? (
        <main className="camp26-wrap camp26-state-box">
          <div className="camp26-loading-card">
            <Sparkle size={28} weight="duotone" aria-hidden="true" />
            <p>Đang tải trang sự kiện chiến dịch MIXI...</p>
          </div>
        </main>
      ) : error || !data ? (
        <main className="camp26-wrap camp26-state-box">
          <div className="camp26-loading-card">
            <h2>{error || 'Không tìm thấy chiến dịch này'}</h2>
            <p>Chiến dịch có thể đã kết thúc hoặc đường dẫn chưa chính xác.</p>
            <Link to="/" className="camp26-primary-btn">
              Quay về Trang chủ MIXI
            </Link>
          </div>
        </main>
      ) : (
        <>
          {/* =============================================================== */}
          {/* FULL-BLEED THEMED HERO CAROUSEL STAGE                           */}
          {/* =============================================================== */}
          <section
            className="camp26-hero-band"
            onMouseEnter={() => setHeroPaused(true)}
            onMouseLeave={() => setHeroPaused(false)}
          >
            <div className="camp26-wrap">
              <div className="camp26-hero-shell">
                {currentSlide?.isFullArt || isFullArtCampaignBannerUrl(currentSlide?.imageUrl) ? (
                  <div className="camp26-hero-poster-block">
                    <div className="camp26-hero-poster-stage">
                      <img
                        key={currentSlide.id}
                        src={currentSlide.imageUrl}
                        alt={currentSlide.alt || data.campaign.name}
                        className="camp26-hero-poster-img"
                      />
                    </div>
                    <div className="camp26-poster-infobar">
                      <div className="camp26-poster-infobar-left">
                        {data.campaign.status === 'LIVE' && (
                          <span className="home-camp-live-pill is-solid">
                            <i className="home-camp-live-dot" aria-hidden="true" />
                            <span>LIVE</span>
                          </span>
                        )}
                        <strong className="camp26-poster-infobar-name">{data.campaign.name}</strong>
                        {heroCountdown && (
                          <span className="home-camp-poster-cd-pill">
                            <Clock size={13} weight="fill" color="#fde68a" aria-hidden="true" />
                            <span>{heroCountdown.label}</span>
                            <strong>
                              {heroCountdown.days > 0 ? `${heroCountdown.days}N ` : ''}
                              {heroCountdown.hours}:{heroCountdown.minutes}:{heroCountdown.seconds}
                            </strong>
                          </span>
                        )}
                      </div>
                      <div className="camp26-poster-infobar-right">
                        <span className="camp26-poster-stat-chip">
                          <strong>{data.campaign.participatingShopsCount}</strong> gian hàng ·{' '}
                          <strong>{data.campaign.approvedDealsCount}</strong> deal ·{' '}
                          <strong>{data.campaign.totalSoldUnits}</strong> suất đã bán
                        </span>
                        {data.vouchers.length > 0 && (
                          <button
                            type="button"
                            className="camp26-poster-cta"
                            onClick={() => scrollToSection('camp-vouchers')}
                          >
                            <Ticket size={14} weight="fill" aria-hidden="true" />
                            <span>Săn Voucher ({data.vouchers.length})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="camp26-poster-cta is-ghost"
                          onClick={() => scrollToSection('camp-flash')}
                        >
                          <Lightning size={14} weight="fill" aria-hidden="true" />
                          <span>Flash Sale</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="camp26-hero-editorial">
                    {currentSlide?.imageUrl && (
                      <img
                        key={currentSlide.id}
                        src={currentSlide.imageUrl}
                        alt={currentSlide.alt || data.campaign.name}
                        className="camp26-hero-bg-img"
                      />
                    )}
                    <div className="camp26-hero-scrim" aria-hidden="true" />
                    <div className="home-camp-hero-shimmer" aria-hidden="true" />
                    <div className="home-camp-bokeh" aria-hidden="true">
                      <span /><span /><span /><span />
                    </div>

                    <div className="camp26-hero-body">
                      <div className="home-camp-hero-eyebrow">
                        {data.campaign.status === 'LIVE' && (
                          <span className="home-camp-live-pill">
                            <i className="home-camp-live-dot" aria-hidden="true" />
                            <span>LIVE</span>
                          </span>
                        )}
                        <span className="camp26-hero-badge">{data.campaign.badgeText}</span>
                        <span className="home-camp-trust-pill">
                          <ShieldCheck size={14} weight="fill" aria-hidden="true" />
                          100% sản phẩm đạt độ tin cậy AI ≥ {data.campaign.rules.minTrustScorePct}%
                        </span>
                        {data.campaign.status !== 'LIVE' && (
                          <span className="home-camp-trust-pill">
                            {CAMPAIGN_STATUS_LABELS_VI[data.campaign.status]}
                          </span>
                        )}
                      </div>

                      <h1 className="camp26-hero-title">{data.campaign.name}</h1>
                      <p className="camp26-hero-subtitle">
                        {data.campaign.subtitle || data.campaign.description}
                      </p>

                      {heroCountdown && (
                        <div className="camp26-hero-countdown">
                          <Clock size={16} weight="fill" aria-hidden="true" />
                          <span>{heroCountdown.label}</span>
                          {heroCountdown.days > 0 && (
                            <span className="camp26-cd-box">{heroCountdown.days}N</span>
                          )}
                          <span className="camp26-cd-box">{heroCountdown.hours}</span>
                          <em>:</em>
                          <span className="camp26-cd-box">{heroCountdown.minutes}</span>
                          <em>:</em>
                          <span className="camp26-cd-box is-sec">{heroCountdown.seconds}</span>
                        </div>
                      )}

                      <div className="camp26-hero-actions">
                        {data.vouchers.length > 0 && (
                          <button
                            type="button"
                            className="camp26-hero-cta-primary"
                            onClick={() => scrollToSection('camp-vouchers')}
                          >
                            <Ticket size={17} weight="fill" aria-hidden="true" />
                            <span>Săn Kho Voucher ({data.vouchers.length} mã)</span>
                          </button>
                        )}
                        <button
                          type="button"
                          className="camp26-hero-cta-ghost"
                          onClick={() => scrollToSection('camp-flash')}
                        >
                          <Lightning size={16} weight="fill" aria-hidden="true" />
                          <span>Vào Flash Sale Khung Giờ</span>
                        </button>
                      </div>

                      <div className="camp26-hero-stats">
                        <span>
                          <strong>{data.campaign.participatingShopsCount}</strong> gian hàng tham gia
                        </span>
                        <span>
                          <strong>{data.campaign.approvedDealsCount}</strong> siêu deal đã duyệt
                        </span>
                        <span>
                          <strong>{data.campaign.totalSoldUnits}</strong> suất đã bán
                        </span>
                        <span>
                          Giảm tối thiểu <strong>{data.campaign.rules.minDiscountPct}%</strong>
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {heroSlides.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="camp26-hero-nav is-prev"
                      aria-label="Ảnh bìa trước"
                      onClick={() =>
                        setActiveSlideIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length)
                      }
                    >
                      <CaretLeft size={20} weight="bold" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="camp26-hero-nav is-next"
                      aria-label="Ảnh bìa tiếp theo"
                      onClick={() => setActiveSlideIdx((prev) => (prev + 1) % heroSlides.length)}
                    >
                      <CaretRight size={20} weight="bold" aria-hidden="true" />
                    </button>
                    <div className="camp26-hero-dots" role="tablist" aria-label="Chọn ảnh bìa chiến dịch">
                      {heroSlides.map((slide, idx) => (
                        <button
                          key={slide.id}
                          type="button"
                          role="tab"
                          aria-selected={idx === activeSlideIdx}
                          aria-label={`Ảnh bìa ${idx + 1}`}
                          className={`camp26-hero-dot ${idx === activeSlideIdx ? 'is-active' : ''}`}
                          onClick={() => setActiveSlideIdx(idx)}
                        />
                      ))}
                    </div>
                  </>
                )}

                {/* Integrated 60fps Marquee Ticker */}
                <div className="camp-marquee-bar" aria-label="Thông báo chiến dịch">
                  <div className="camp-marquee-track">
                    {[0, 1].map((dup) => (
                      <div key={dup} className="camp-marquee-group" aria-hidden={dup === 1}>
                        <span className="camp-marquee-item">
                          <Sparkle size={12} weight="fill" color="#fde68a" aria-hidden="true" />
                          <strong>{data.campaign.badgeText}</strong>
                          <span>
                            {data.campaign.approvedDealsCount} siêu deal từ {data.campaign.participatingShopsCount} gian hàng chính hãng
                          </span>
                          <span className="camp-marquee-sep">✦</span>
                        </span>
                        <span className="camp-marquee-item">
                          <Sparkle size={12} weight="fill" color="#fde68a" aria-hidden="true" />
                          <strong>KHÓA GIÁ T-{data.campaign.lockPriceBeforeHours}H</strong>
                          <span>Cam kết giá giảm thật · Không nâng giá ảo trước chiến dịch</span>
                          <span className="camp-marquee-sep">✦</span>
                        </span>
                        <span className="camp-marquee-item">
                          <Sparkle size={12} weight="fill" color="#fde68a" aria-hidden="true" />
                          <strong>VOUCHER CỘNG DỒN</strong>
                          <span>Lưu Voucher Toàn Sàn dùng chồng cùng Voucher Shop tại Checkout</span>
                          <span className="camp-marquee-sep">✦</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* =============================================================== */}
          {/* SHOPEE-STYLE STICKY WAYPOINT ICON ANCHOR BAR                    */}
          {/* =============================================================== */}
          <nav className="camp26-waypoint-sticky" aria-label="Nhảy nhanh tới các khu vực chiến dịch">
            <div className="camp26-wrap camp26-waypoint-row">
              {waypoints.map((wp) => {
                const isActive = activeWaypoint === wp.id;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    className={`camp26-waypoint-btn ${isActive ? 'is-active' : ''}`}
                    onClick={() => scrollToSection(wp.id)}
                  >
                    <span className="camp26-waypoint-ico">
                      {wp.icon === 'voucher' && <Ticket size={18} weight={isActive ? 'fill' : 'duotone'} aria-hidden="true" />}
                      {wp.icon === 'flash' && <Lightning size={18} weight={isActive ? 'fill' : 'duotone'} aria-hidden="true" />}
                      {wp.icon === 'promo' && <ImageIcon size={18} weight={isActive ? 'fill' : 'duotone'} aria-hidden="true" />}
                      {wp.icon === 'brand' && <Storefront size={18} weight={isActive ? 'fill' : 'duotone'} aria-hidden="true" />}
                      {wp.icon === 'deals' && <Flame size={18} weight={isActive ? 'fill' : 'duotone'} aria-hidden="true" />}
                    </span>
                    <span>{wp.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          {/* =============================================================== */}
          {/* MAIN CAMPAIGN CONTENT CANVAS                                    */}
          {/* =============================================================== */}
          <main className="camp26-wrap camp26-main">
            {notice && (
              <div className="camp26-notice" role="status">
                <span className="camp26-notice-copy">
                  <CheckCircle size={18} weight="fill" aria-hidden="true" />
                  <span>{notice}</span>
                </span>
                <div className="camp26-notice-actions">
                  <Link to="/cart" className="camp26-notice-link">
                    Tới Giỏ hàng &amp; Checkout →
                  </Link>
                  <button
                    type="button"
                    className="camp26-notice-close"
                    aria-label="Đóng thông báo"
                    onClick={() => setNotice(null)}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* ------------------------------------------------------------- */}
            {/* SECTION 1: KHO VOUCHER TOÀN SÀN & ĐỒNG TÀI TRỢ                */}
            {/* ------------------------------------------------------------- */}
            {data.vouchers.length > 0 && (
              <section id="camp-vouchers" className="camp26-section" aria-label="Kho Voucher Chiến dịch">
                <CampaignSectionRibbon
                  banner={bannersByPlacement.VOUCHER_HEADER[0]}
                  fallbackTitle="KHO VOUCHER TOÀN SÀN & ĐỒNG TÀI TRỢ"
                  fallbackSubtitle="Lưu 1 chạm · Dùng cộng dồn cùng Voucher của Shop tại Checkout"
                  placement="VOUCHER_HEADER"
                  skin={skin}
                />

                <div className="camp26-panel">
                  <div className="camp26-panel-head">
                    <div className="camp26-panel-lead">
                      <Ticket size={18} weight="fill" aria-hidden="true" />
                      <span>
                        <strong>{data.vouchers.length} mã ưu đãi</strong> đang mở lưu · Tự động cộng dồn với Voucher Gian hàng
                      </span>
                    </div>
                    <button
                      type="button"
                      className={`camp26-save-all-btn ${allVouchersClaimed ? 'is-claimed' : ''}`}
                      disabled={claimingAll}
                      onClick={() => void handleClaimAllVouchers()}
                    >
                      {allVouchersClaimed ? (
                        <Check size={15} weight="bold" aria-hidden="true" />
                      ) : (
                        <Lightning size={15} weight="fill" aria-hidden="true" />
                      )}
                      <span>
                        {allVouchersClaimed
                          ? 'Đã lưu tất cả mã'
                          : claimingAll
                            ? 'Đang lưu...'
                            : 'Lưu tất cả mã'}
                      </span>
                    </button>
                  </div>

                  <div className="camp26-voucher-grid">
                    {data.vouchers.map((v) => {
                      const claimed = v.isClaimed || localClaimed.includes(v.code.toUpperCase());
                      const headline = voucherDiscountHeadline(v);
                      const pctUsed = Math.min(
                        100,
                        Math.round(((v.usageLimit - v.remainingUses) / Math.max(1, v.usageLimit)) * 100),
                      );
                      return (
                        <div
                          key={v.id}
                          className={`camp26-ticket ${v.fundingType === 'CO_FUNDED' ? 'is-cofund' : ''}`}
                        >
                          <div className="camp26-ticket-stub">
                            <span className="camp26-ticket-tag">
                              {v.fundingType === 'PLATFORM_100'
                                ? 'MIXI 100%'
                                : `CO-FUND ${v.platformSharePct}/${v.sellerSharePct}`}
                            </span>
                            <strong>{headline.main}</strong>
                            <em>{headline.sub}</em>
                          </div>

                          <div className="camp26-ticket-seam" aria-hidden="true" />

                          <div className="camp26-ticket-body">
                            <div className="camp26-ticket-top">
                              <code className="camp26-ticket-code">{v.code}</code>
                              <span className="camp26-ticket-exp">HSD: {formatShortExpiry(v.endsAt)}</span>
                            </div>
                            <div className="camp26-ticket-title">{v.title}</div>
                            <div className="camp26-ticket-meta">
                              Đơn từ {formatVnd(v.minOrderValue)} · Còn <b>{v.remainingUses}</b>/{v.usageLimit} lượt
                            </div>
                            <div className="camp26-ticket-bar" aria-hidden="true">
                              <i style={{ width: `${Math.max(10, 100 - pctUsed)}%` }} />
                            </div>
                          </div>

                          <div className="camp26-ticket-act">
                            <button
                              type="button"
                              className={`camp26-ticket-btn ${claimed ? 'is-claimed' : ''}`}
                              disabled={claimBusyId === v.id || v.remainingUses <= 0}
                              onClick={() => void handleClaimVoucher(v.id, v.code)}
                            >
                              {v.remainingUses <= 0
                                ? 'Hết lượt'
                                : claimed
                                  ? 'Đã lưu ✓'
                                  : claimBusyId === v.id
                                    ? '...'
                                    : 'Lưu mã'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* MULTI-IMAGE PROMO TOP (AFTER VOUCHERS)                        */}
            {/* ------------------------------------------------------------- */}
            {bannersByPlacement.PROMO_FULL_TOP.length > 0 && (
              <section id="camp-promos" className="camp26-promo-stack" aria-label="Poster khuyến mãi nổi bật">
                {bannersByPlacement.PROMO_FULL_TOP.map((b) => (
                  <PromoBannerCard key={b.id} banner={b} variant="full" onNavigate={handlePromoNavigate} />
                ))}
              </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* SECTION 2: FLASH SALE KHUNG GIỜ (TIKI + SHOPEE HYBRID)        */}
            {/* ------------------------------------------------------------- */}
            {data.flashSlots.length > 0 && (
              <section id="camp-flash" className="camp26-section" aria-label="Flash Sale theo khung giờ">
                <CampaignSectionRibbon
                  banner={bannersByPlacement.FLASH_HEADER[0]}
                  fallbackTitle="FLASH SALE CHỚP NHOÁNG"
                  fallbackSubtitle="Giá sốc giới hạn theo khung giờ vàng · Khóa giá thật T-24h"
                  placement="FLASH_HEADER"
                  skin={skin}
                />

                <div className="camp26-panel">
                  <div className="camp26-flash-head">
                    <div className="camp26-flash-meta">
                      <span className="camp26-flash-status-pill">
                        <Lightning size={15} weight="fill" aria-hidden="true" />
                        <span>
                          {activeSlot?.state === 'ACTIVE'
                            ? 'Đang mở bán giá sốc'
                            : activeSlot?.state === 'UPCOMING'
                              ? `Sắp mở bán khung ${activeSlot.slotId}`
                              : `Khung ${activeSlot?.slotId ?? ''} đã khép lại`}
                        </span>
                      </span>

                      {activeSlotCountdown && activeSlot && activeSlot.state !== 'ENDED' && (
                        <div className="camp26-flash-cd">
                          <span>{activeSlot.state === 'ACTIVE' ? 'Kết thúc sau' : 'Mở bán sau'}</span>
                          <b>{activeSlotCountdown.hours}</b>
                          <i>:</i>
                          <b>{activeSlotCountdown.minutes}</b>
                          <i>:</i>
                          <b>{activeSlotCountdown.seconds}</b>
                        </div>
                      )}
                    </div>

                    <div className="camp26-slot-tabs" role="tablist" aria-label="Chọn khung giờ Flash Sale">
                      {data.flashSlots.map((slot) => (
                        <button
                          key={slot.slotId}
                          type="button"
                          role="tab"
                          aria-selected={activeSlot?.slotId === slot.slotId}
                          className={`camp26-slot-btn ${activeSlot?.slotId === slot.slotId ? 'is-active' : ''} ${slot.itemCount === 0 ? 'is-empty' : ''}`}
                          onClick={() => setActiveSlotId(slot.slotId)}
                        >
                          <strong>{slot.slotId}</strong>
                          <span>
                            {slot.state === 'ACTIVE'
                              ? 'Đang diễn ra'
                              : slot.state === 'UPCOMING'
                                ? 'Sắp mở'
                                : 'Đã qua'}{' '}
                            · {slot.itemCount} deal
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {activeSlot && activeSlot.items.length > 0 ? (
                    <div className="camp26-deals-grid" key={activeSlot.slotId}>
                      {activeSlot.items.map((item) => (
                        <DealCard
                          key={item.id}
                          item={item}
                          slotState={activeSlot.state}
                          slotLabel={activeSlot.slotId}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="camp26-empty-box">
                      <Clock size={28} weight="duotone" aria-hidden="true" />
                      <h4>Chưa có sản phẩm nào trong khung giờ {activeSlot?.slotId}</h4>
                      <p>Các khung giờ vàng khác trong chiến dịch vẫn đang có Deal hấp dẫn đang chờ bạn.</p>
                      {data.flashSlots.some((s) => s.itemCount > 0) && (
                        <button
                          type="button"
                          className="camp26-primary-btn"
                          onClick={() => {
                            const populated = data.flashSlots.find((s) => s.itemCount > 0);
                            if (populated) setActiveSlotId(populated.slotId);
                          }}
                        >
                          Xem ngay khung giờ có Deal
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* MULTI-IMAGE PROMO MID & 2-COL / 3-COL VISUAL GRIDS            */}
            {/* ------------------------------------------------------------- */}
            {(bannersByPlacement.PROMO_FULL_MID.length > 0 ||
              bannersByPlacement.PROMO_GRID_2.length > 0 ||
              bannersByPlacement.PROMO_GRID_3.length > 0) && (
              <section
                id={bannersByPlacement.PROMO_FULL_TOP.length === 0 ? 'camp-promos' : undefined}
                className="camp26-promo-stack"
                aria-label="Bộ sưu tập & Poster ưu đãi"
              >
                {bannersByPlacement.PROMO_FULL_MID.map((b) => (
                  <PromoBannerCard key={b.id} banner={b} variant="full" onNavigate={handlePromoNavigate} />
                ))}
                {bannersByPlacement.PROMO_GRID_2.length > 0 && (
                  <div className="camp26-promo-grid is-cols-2">
                    {bannersByPlacement.PROMO_GRID_2.map((b) => (
                      <PromoBannerCard key={b.id} banner={b} variant="grid" onNavigate={handlePromoNavigate} />
                    ))}
                  </div>
                )}
                {bannersByPlacement.PROMO_GRID_3.length > 0 && (
                  <div className="camp26-promo-grid is-cols-3">
                    {bannersByPlacement.PROMO_GRID_3.map((b) => (
                      <PromoBannerCard key={b.id} banner={b} variant="grid" onNavigate={handlePromoNavigate} />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* SECTION 3: GIAN HÀNG CHÍNH HÃNG ĐỒNG HÀNH (TIKTOK + TIKI)     */}
            {/* ------------------------------------------------------------- */}
            {participatingShops.length > 0 && (
              <section id="camp-brands" className="camp26-section" aria-label="Gian hàng chính hãng đồng hành">
                <CampaignSectionRibbon
                  banner={bannersByPlacement.BRANDS_HEADER[0]}
                  fallbackTitle="GIAN HÀNG CHÍNH HÃNG ĐỒNG HÀNH"
                  fallbackSubtitle="Thương hiệu tuyển chọn đạt chuẩn đánh giá thật AI trên MIXI"
                  placement="BRANDS_HEADER"
                  skin={skin}
                />

                <div className="camp26-brands-grid">
                  {participatingShops.map((shop) => {
                    const isFiltered = shopFilterId === shop.shopId;
                    return (
                      <article
                        key={shop.shopId}
                        className={`camp26-brand-card ${isFiltered ? 'is-selected' : ''}`}
                      >
                        <div className="camp26-brand-head">
                          <div className="camp26-brand-avatar">
                            {shop.avatarUrl ? (
                              <img src={shop.avatarUrl} alt={shop.shopName} loading="lazy" />
                            ) : (
                              <Storefront size={24} weight="duotone" aria-hidden="true" />
                            )}
                          </div>
                          <div className="camp26-brand-info">
                            <div className="camp26-brand-badges">
                              {shop.shopBadge === 'MALL' && (
                                <span className="market-shop-badge market-shop-badge--mall">CHÍNH HÃNG</span>
                              )}
                              {shop.shopBadge === 'PREFERRED' && (
                                <span className="market-shop-badge market-shop-badge--preferred">Yêu thích</span>
                              )}
                              <span className="camp26-brand-ai">
                                <ShieldCheck size={11} weight="fill" aria-hidden="true" /> AI {shop.avgTrustScorePct}%
                              </span>
                            </div>
                            <h3>{shop.shopName}</h3>
                            <p>
                              <strong>{shop.dealCount}</strong> siêu deal · Giảm đến <strong>-{shop.maxDiscountPct}%</strong>
                            </p>
                          </div>
                        </div>

                        <div className="camp26-brand-actions">
                          <button
                            type="button"
                            className={`camp26-brand-filter-btn ${isFiltered ? 'is-active' : ''}`}
                            onClick={() => {
                              setShopFilterId(isFiltered ? '' : shop.shopId);
                              scrollToSection('camp-deals');
                            }}
                          >
                            {isFiltered ? 'Đang lọc Shop này ✓' : 'Lọc Deal của Shop'}
                          </button>
                          <Link
                            to={buildShopPath({ shopId: shop.shopId, shopName: shop.shopName })}
                            className="camp26-brand-visit-link"
                          >
                            Ghé Gian hàng <ArrowRight size={13} weight="bold" aria-hidden="true" />
                          </Link>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* ------------------------------------------------------------- */}
            {/* SECTION 4: TOÀN BỘ SIÊU DEAL + LỌC NGÀNH & MỨC GIÁ            */}
            {/* ------------------------------------------------------------- */}
            <section id="camp-deals" className="camp26-section" aria-label="Toàn bộ Siêu Deal Chiến dịch">
              <CampaignSectionRibbon
                banner={bannersByPlacement.DEALS_HEADER[0]}
                fallbackTitle={`TOÀN BỘ SIÊU DEAL ${data.campaign.badgeText.toUpperCase()}`}
                fallbackSubtitle="Lọc nhanh theo ngành hàng, mức giá săn sale và Gian hàng Mall"
                placement="DEALS_HEADER"
                skin={skin}
              />

              <div className="camp26-panel">
                <div className="camp26-filter-toolbar">
                  <div className="camp26-filter-row">
                    <div className="camp26-filter-title">
                      <Flame size={20} weight="fill" aria-hidden="true" />
                      <span>
                        Hiển thị <strong>{filteredDeals.length}</strong> / {data.deals.length} siêu deal
                      </span>
                    </div>

                    <div className="camp26-filter-pills" role="group" aria-label="Lọc theo ngành hàng">
                      {(
                        [
                          { id: 'ALL', label: `Tất cả (${categoryCounts.ALL})` },
                          { id: 'FASHION', label: `Thời trang (${categoryCounts.FASHION})` },
                          { id: 'LIPSTICK', label: `Son môi (${categoryCounts.LIPSTICK})` },
                          { id: 'SKINCARE', label: `Skincare (${categoryCounts.SKINCARE})` },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`camp26-filter-pill ${catFilter === opt.id ? 'is-active' : ''}`}
                          onClick={() => setCatFilter(opt.id)}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <label className="camp26-mall-check">
                      <input
                        type="checkbox"
                        checked={mallOnly}
                        onChange={(e) => setMallOnly(e.target.checked)}
                      />
                      <Crown size={15} weight="fill" aria-hidden="true" />
                      <span>Chỉ Gian hàng Mall</span>
                    </label>
                  </div>

                  {/* Price-Tier & Deep Discount Quick Filters (TikTok Shop / Shopee pattern) */}
                  <div className="camp26-price-row">
                    <span className="camp26-price-label">
                      <Tag size={14} weight="duotone" aria-hidden="true" /> Mức giá săn sale:
                    </span>
                    <div className="camp26-price-pills">
                      {(
                        [
                          { id: 'ALL', label: 'Mọi mức giá' },
                          { id: 'UNDER_200K', label: 'Dưới 200K' },
                          { id: '200K_400K', label: '200K – 400K' },
                          { id: 'OVER_400K', label: 'Trên 400K' },
                          { id: 'DEEP_25', label: 'Giảm sâu ≥ 25%' },
                        ] as const
                      ).map((tier) => (
                        <button
                          key={tier.id}
                          type="button"
                          className={`camp26-price-pill ${priceFilter === tier.id ? 'is-active' : ''}`}
                          onClick={() => setPriceFilter(tier.id)}
                        >
                          {tier.label}
                        </button>
                      ))}
                    </div>

                    {activeShopFilterObj && (
                      <button
                        type="button"
                        className="camp26-active-shop-chip"
                        onClick={() => setShopFilterId('')}
                      >
                        <Storefront size={13} weight="fill" aria-hidden="true" />
                        <span>Shop: {activeShopFilterObj.shopName}</span>
                        <X size={13} weight="bold" aria-hidden="true" />
                      </button>
                    )}

                    {hasActiveDealFilters && (
                      <button
                        type="button"
                        className="camp26-clear-filters"
                        onClick={() => {
                          setCatFilter('ALL');
                          setPriceFilter('ALL');
                          setShopFilterId('');
                          setMallOnly(false);
                        }}
                      >
                        Xóa bộ lọc
                      </button>
                    )}
                  </div>
                </div>

                {filteredDeals.length > 0 ? (
                  <div className="camp26-deals-grid">
                    {filteredDeals.map((item) => {
                      const matchedSlot = data.flashSlots.find((s) => s.slotId === item.slotId);
                      return (
                        <DealCard
                          key={item.id}
                          item={item}
                          slotState={matchedSlot?.state}
                          slotLabel={matchedSlot?.slotId}
                        />
                      );
                    })}
                  </div>
                ) : (
                  <div className="camp26-empty-box">
                    <Package size={32} weight="duotone" aria-hidden="true" />
                    <h4>Chưa có sản phẩm phù hợp với bộ lọc hiện tại</h4>
                    <p>
                      {mallOnly
                        ? 'Các sản phẩm trong chiến dịch này hiện đến từ gian hàng Official Store / Yêu thích chưa gắn nhãn Mall.'
                        : catFilter !== 'ALL'
                          ? `Hiện chiến dịch này chưa có deal được duyệt trong ngành ${catFilter === 'SKINCARE' ? 'Skincare' : catFilter === 'LIPSTICK' ? 'Son môi' : 'Thời trang'}.`
                          : 'Hãy thử nới rộng khoảng giá hoặc xem toàn bộ siêu deal đang diễn ra.'}
                    </p>
                    <div className="camp26-empty-actions">
                      <button
                        type="button"
                        className="camp26-primary-btn"
                        onClick={() => {
                          setCatFilter('ALL');
                          setPriceFilter('ALL');
                          setShopFilterId('');
                          setMallOnly(false);
                        }}
                      >
                        Xem lại tất cả {data.deals.length} Siêu Deal
                      </button>
                      <Link to="/" className="camp26-secondary-btn">
                        Khám phá thêm toàn sàn MIXI
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </main>
        </>
      )}

      {/* ================================================================= */}
      {/* FULL MIXI FOOTER (COMPLETE SITE EXPERIENCE)                       */}
      {/* ================================================================= */}
      <footer className="camp26-footer">
        <div className="camp26-wrap camp26-footer-grid">
          <div className="camp26-footer-brand">
            <Link to="/" aria-label="MIXI, trang chủ">
              <ZendoLogo size="md" tagline="Chuẩn & Nhanh" />
            </Link>
            <p>
              Sàn thương mại điện tử thời trang &amp; mỹ phẩm chính hãng ứng dụng AI kiểm định đánh giá thật,
              thử đồ ảo và trợ lý mua sắm thông minh.
            </p>
            <div className="camp26-footer-trust">
              <span><ShieldCheck size={14} weight="fill" aria-hidden="true" /> 100% Chính hãng</span>
              <span><Truck size={14} weight="fill" aria-hidden="true" /> Giao nhanh 2h</span>
              <span><ArrowsCounterClockwise size={14} weight="bold" aria-hidden="true" /> Đổi trả 30 ngày</span>
            </div>
          </div>

          <div className="camp26-footer-col">
            <h4>Hỗ trợ mua sắm</h4>
            <Link to="/account?tab=vouchers">Kho Voucher của tôi</Link>
            <Link to="/orders">Tra cứu đơn mua</Link>
            <Link to="/compare">Bàn cân so sánh AI</Link>
            <Link to="/cart">Giỏ hàng &amp; Thanh toán</Link>
          </div>

          <div className="camp26-footer-col">
            <h4>Danh mục nổi bật</h4>
            <Link to="/?categorySlug=thoi-trang-nam">Thời trang nam</Link>
            <Link to="/?categorySlug=thoi-trang-nu">Thời trang nữ</Link>
            <Link to="/?categorySlug=sac-dep">Sắc đẹp &amp; Skincare</Link>
            <Link to="/?category=LIPSTICK">Son môi chính hãng</Link>
          </div>

          <div className="camp26-footer-col">
            <h4>Hệ sinh thái MIXI</h4>
            <Link to="/seller">Kênh Người Bán (Seller Center)</Link>
            <Link to="/admin">Trung tâm Điều hành Admin</Link>
            <Link to="/">Trang chủ Mua sắm MIXI</Link>
          </div>
        </div>
        <div className="camp26-footer-bottom">
          <div className="camp26-wrap">
            <span>© 2026 MIXI — Mua Sắm Thời Trang &amp; Mỹ Phẩm Thông Minh.</span>
            <span>Giá chiến dịch khóa T-{data?.campaign.lockPriceBeforeHours ?? 24}h · Minh bạch bằng AI.</span>
          </div>
        </div>
      </footer>

      {/* ================================================================= */}
      {/* FLOATING RIGHT UTILITY STACK (AI + SHARE + BACK TO TOP)           */}
      {/* ================================================================= */}
      <aside className="camp26-float-stack" aria-label="Công cụ nhanh trang chiến dịch">
        <button
          type="button"
          className="camp26-float-btn is-ai"
          title="Mở Trợ lý AI MIXI"
          onClick={() => setAiOpen(true)}
        >
          <img
            src={isChristmas ? '/tiki-ui/noel-mascot-santa.png' : '/tiki-ui/meta-shortcut-ai.png'}
            alt=""
            aria-hidden="true"
          />
          <span>Trợ lý AI</span>
        </button>

        <button
          type="button"
          className="camp26-float-btn"
          title="Chia sẻ liên kết chiến dịch"
          onClick={() => void handleShareCampaign()}
        >
          <ShareNetwork size={19} weight="bold" aria-hidden="true" />
          <span>Chia sẻ</span>
        </button>

        {showBackTop && (
          <button
            type="button"
            className="camp26-float-btn is-top"
            title="Lên đầu trang"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          >
            <ArrowUp size={19} weight="bold" aria-hidden="true" />
            <span>Đầu trang</span>
          </button>
        )}
      </aside>

      <BuyerAiDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        activeShop={null}
        focusedProduct={null}
      />

      <BuyerAuthModal
        open={authOpen}
        reason="Đăng nhập tài khoản Người mua để lưu Voucher Toàn Sàn và thanh toán ưu đãi."
        onClose={() => setAuthOpen(false)}
        onSuccess={(next) => {
          setBuyer(next);
          setAuthOpen(false);
        }}
      />
    </div>
  );
}
