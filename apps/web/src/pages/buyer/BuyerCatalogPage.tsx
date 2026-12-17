import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { Heading } from '@astryxdesign/core/Heading';
import {
  ArrowRight,
  ArrowsCounterClockwise,
  Camera,
  Check,
  CheckCircle,
  Clock,
  Dress,
  Drop,
  GridFour,
  Heart,
  House,
  Lightning,
  MagnifyingGlass,
  MapPin,
  Package,
  Scales,
  ShieldCheck,
  ShieldWarning,
  ShoppingCart,
  SignOut,
  Sparkle,
  Star,
  TShirt,
  Ticket,
  Truck,
  UserCircle,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BuyerAiDrawer } from '../../components/BuyerAiDrawer';
import { BuyerAiStudioStrip } from '../../components/BuyerAiStudioStrip';
import { BuyerAuthModal } from '../../components/BuyerAuthModal';
import {
  ChristmasHeaderGarland,
  ChristmasSectionFrostCap,
  ChristmasTopRibbon,
} from '../../components/ChristmasHomepageAtmosphere';
import { CompareFloatingBar } from '../../components/CompareFloatingBar';
import {
  DepartmentFilterSidebar,
  DepartmentVisualHeader,
  matchesColorFilter,
  matchesPriceFilter,
  matchesSizeFilter,
} from '../../components/DepartmentDiscoveryView';
import { TikiDualHeroStage } from '../../components/TikiDualHeroStage';
import { TikiFloatingDock } from '../../components/TikiFloatingDock';
import { TikiHomeSidebar } from '../../components/TikiHomeSidebar';
import { VisualSearchModal } from '../../components/VisualSearchModal';
import { ZendoLogo } from '../../components/ZendoLogo';
import { ThemeToggleButton } from '../../components/ThemeToggleButton';
import { useSeasonalPack } from '../../context/SeasonalPackContext';
import {
  buildShopPath,
  fetchPublicCatalog,
  fetchPublicCategories,
  fetchPublicPlatformConfig,
  fetchPublicShops,
  formatVnd,
  getProductImageUrl,
  resolveProductSkuShield,
  type CategoryTreeNodeDto,
  type ProductCategory,
  type PublicPlatformCampaignBannerDto,
  type PublicProductDto,
  type PublicShopDto,
} from '../../services/catalogApi';
import {
  claimPlatformVoucher,
  fetchPublicHomeCampaignShowcase,
  formatCountdownParts,
  loadLocalClaimedPlatformVouchers,
  saveLocalClaimedPlatformVoucher,
  type PlatformVoucherDto,
  type PublicHomeCampaignShowcaseDto,
} from '../../services/campaignApi';
import { addCartItem, fetchCart, loadBuyerSession, saveBuyerSession } from '../../services/orderApi';
import { useCompareSelection } from '../../utils/compareStore';
import '../../styles/buyer-home.css';
import '../../styles/campaigns.css';
import '../../styles/tiki-storefront.css';

const QUICK_SEARCH_TAGS = [
  { label: 'áo thun nam', query: 'áo thun' },
  { label: 'váy đầm nữ', query: 'váy' },
  { label: 'son môi chính hãng', query: 'son' },
  { label: 'serum skincare', query: 'serum' },
  { label: 'áo khoác', query: 'áo khoác' },
  { label: 'quần jeans', query: 'quần' },
  { label: 'phòng thử đồ AI', action: 'tryon' as const },
];

const DEPARTMENTS = [
  { slug: 'all', label: 'Tất cả', icon: GridFour },
  { slug: 'thoi-trang-nam', label: 'Thời trang nam', icon: TShirt },
  { slug: 'thoi-trang-nu', label: 'Thời trang nữ', icon: Dress },
  { slug: 'sac-dep', label: 'Sắc đẹp', icon: Drop },
] as const;
const FAVORITES_KEY = 'dacn2_buyer_favorites_v1';
const PAGE_SIZE = 24;
const VOUCHER_SAVE_LABEL = 'Lưu mã';

type CatalogState = { key: string; products: PublicProductDto[]; failed: boolean };

function readFavorites(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((value): value is string => typeof value === 'string') : [];
  } catch {
    return [];
  }
}

function isAvailable(product: PublicProductDto): boolean {
  return product.variants.some((variant) => variant.stock > 0);
}

function priceRange(product: PublicProductDto) {
  const inStock = product.variants.filter((variant) => variant.stock > 0);
  const prices = (inStock.length ? inStock : product.variants)
    .map((variant) => variant.sellingPrice)
    .filter((price) => Number.isFinite(price) && price > 0);
  return prices.length ? { min: Math.min(...prices), varied: Math.min(...prices) !== Math.max(...prices) } : null;
}

function ProductImage({ product, eager = false, preferredImage = 0 }: {
  product: PublicProductDto;
  eager?: boolean;
  preferredImage?: number;
}) {
  const sources = product.images?.filter(Boolean) ?? [];
  const [index, setIndex] = useState(0);
  const offset = preferredImage < sources.length ? preferredImage : 0;
  const url = index < sources.length ? sources[(offset + index) % sources.length] : undefined;
  return url ? (
    <img src={url} alt="" loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setIndex(index + 1)} />
  ) : (
    <Package size={34} weight="thin" aria-hidden="true" />
  );
}

interface ProductTileProps {
  product: PublicProductDto;
  shop?: PublicShopDto;
  saved: boolean;
  compared: boolean;
  eager: boolean;
  onSave: () => void;
  onCompare: () => void;
  onTryOn?: () => void;
}

function ProductTile({ product, shop, saved, compared, eager, onSave, onCompare, onTryOn }: ProductTileProps) {
  const [animateSave, setAnimateSave] = useState(false);
  const href = '/products/' + encodeURIComponent(product.id);
  const prices = priceRange(product);
  const deal = product.activeCampaignDeal;
  const reviews = product.reviewSummary;
  const rating = reviews?.trustWeightedRating ?? reviews?.avgRating;
  const trustPct = reviews && reviews.reviewCount > 0 ? reviews.trustScorePercent : undefined;
  const shield = reviews && reviews.reviewCount > 0 ? resolveProductSkuShield(product) : null;
  const canTryOn =
    Boolean(onTryOn) &&
    product.category === 'FASHION' &&
    isAvailable(product) &&
    Boolean(product.images?.some(Boolean));
  return (
    <article className="market-tile">
      <div className="market-tile-media">
        <Link to={href} aria-label={'Xem ' + product.name} tabIndex={-1}>
          <ProductImage key={product.id} product={product} eager={eager} />
        </Link>
        {!isAvailable(product) && <span className="market-tile-stock">Hết hàng</span>}
        {deal && isAvailable(product) && (
          <span className="market-tile-deal-tag">-{deal.discountPct}% · {deal.campaignBadge}</span>
        )}
        <button
          type="button"
          className="market-tile-save"
          aria-label={'Lưu ' + product.name}
          aria-pressed={saved}
          data-just-saved={saved && animateSave ? '' : undefined}
          onClick={() => {
            setAnimateSave(!saved);
            onSave();
          }}
        >
          <Heart size={19} weight={saved ? 'fill' : 'regular'} aria-hidden="true" />
        </button>
        {(typeof trustPct === 'number' || canTryOn) && (
          <div className="market-tile-ai-bar">
            {typeof trustPct === 'number' && (
              <span
                className={`market-tile-ai-pill ${shield?.status === 'WARNING' ? 'is-warn' : 'is-safe'}`}
                title={
                  shield
                    ? `Độ tin cậy đánh giá AI ${trustPct}% · ${shield.title}`
                    : `Độ tin cậy đánh giá AI ${trustPct}%`
                }
              >
                {shield?.status === 'WARNING' ? (
                  <ShieldWarning size={12} weight="fill" aria-hidden="true" />
                ) : (
                  <ShieldCheck size={12} weight="fill" aria-hidden="true" />
                )}
                <span>AI {trustPct}%</span>
                {shield && (
                  <em className="market-tile-ai-state">
                    {shield.status === 'WARNING' ? 'Lưu ý' : 'An toàn'}
                  </em>
                )}
              </span>
            )}
            {canTryOn && (
              <button
                type="button"
                className="market-tile-tryon-btn"
                aria-label={'Mặc thử AI ' + product.name}
                title="Mặc thử sản phẩm này bằng AI"
                onClick={(event) => {
                  event.stopPropagation();
                  onTryOn?.();
                }}
              >
                <TShirt size={13} weight="duotone" aria-hidden="true" />
                <span>Mặc thử</span>
              </button>
            )}
          </div>
        )}
      </div>
      <div className="market-tile-body">
        <div className="market-tile-shop-row">
          {shop?.badge === 'MALL' && (
            <span className="market-shop-badge market-shop-badge--mall" title="Gian hàng chính hãng MIXI Mall">
              <CheckCircle size={10} weight="fill" aria-hidden="true" />
              <span>CHÍNH HÃNG</span>
            </span>
          )}
          {shop?.badge === 'PREFERRED' && (
            <span className="market-shop-badge market-shop-badge--preferred" title="Gian hàng Yêu thích">
              Yêu thích
            </span>
          )}
          <Link to={buildShopPath(shop ?? product)} className="market-tile-shop" title={product.shopName}>
            {product.shopName}
          </Link>
        </div>
        <Heading level={3} className="market-tile-title">
          <Link to={href} title={product.name}>{product.name}</Link>
        </Heading>
        <div className="market-tile-price">
          {deal ? (
            <>
              {formatVnd(deal.campaignPrice)}
              <span className="market-tile-price-old">{formatVnd(deal.originalPrice)}</span>
            </>
          ) : prices ? (
            <>{prices.varied && <span>Từ </span>}{formatVnd(prices.min)}</>
          ) : (
            'Chưa có giá'
          )}
        </div>
        <div className="market-tile-meta">
          {reviews && reviews.reviewCount > 0 && typeof rating === 'number' && (
            <span className="market-rating" aria-label={rating.toFixed(1) + ' sao từ ' + reviews.reviewCount + ' đánh giá'}>
              <Star size={13} weight="fill" aria-hidden="true" />
              {rating.toFixed(1)} <span>({reviews.reviewCount})</span>
            </span>
          )}
          <button
            type="button"
            className="market-compare"
            aria-label={'So sánh ' + product.name}
            aria-pressed={compared}
            title="So sánh sản phẩm"
            onClick={onCompare}
          >
            <Scales size={17} weight={compared ? 'fill' : 'regular'} aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}

export function BuyerCatalogPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const homeRootRef = useRef<HTMLDivElement>(null);
  const [params, setParams] = useSearchParams();
  const keyword = params.get('q') ?? '';
  const legacyCategory = params.get('category');
  const category: ProductCategory | undefined =
    legacyCategory === 'FASHION' || legacyCategory === 'LIPSTICK' || legacyCategory === 'SKINCARE' ? legacyCategory : undefined;
  const department = DEPARTMENTS.find((item) => item.slug === params.get('categorySlug')) ??
    (category === 'FASHION' ? DEPARTMENTS[params.get('gender')?.toUpperCase() === 'FEMALE' ? 2 : 1] :
      category ? DEPARTMENTS[3] : DEPARTMENTS[0]);
  const gender = params.get('gender')?.toUpperCase();
  const subCategory = params.get('subCategory') ?? '';
  const shopId = params.get('shopId') ?? '';
  const size = params.get('size') ?? '';
  const color = params.get('color') ?? '';
  const priceBand = params.get('price') ?? '';
  const stockOnly = params.get('stock') === '1';
  const savedOnly = params.get('saved') === '1';
  const sort = params.get('sort') ?? 'available';
  const requestedPage = Number(params.get('page'));
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const filterKey = JSON.stringify([keyword, category, department.slug, gender, subCategory, shopId]);
  const [searchText, setSearchText] = useState(keyword);
  const searchRef = useRef<HTMLInputElement>(null);
  const [catalog, setCatalog] = useState<CatalogState | null>(null);
  const [deptProducts, setDeptProducts] = useState<PublicProductDto[]>([]);
  const [retry, setRetry] = useState(0);
  const [categories, setCategories] = useState<CategoryTreeNodeDto[]>([]);
  const [shops, setShops] = useState<PublicShopDto[]>([]);
  const [campaignBanner, setCampaignBanner] = useState<PublicPlatformCampaignBannerDto | null>(null);
  const [campaignShowcase, setCampaignShowcase] = useState<PublicHomeCampaignShowcaseDto | null>(null);
  const [activeFlashSlotId, setActiveFlashSlotId] = useState<string>('');
  const [claimedPlatformCodes, setClaimedPlatformCodes] = useState<string[]>(loadLocalClaimedPlatformVouchers);
  const [claimBusyId, setClaimBusyId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [favorites, setFavorites] = useState(readFavorites);
  const [buyer, setBuyer] = useState(loadBuyerSession);
  const [cartCount, setCartCount] = useState(0);
  const [authOpen, setAuthOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiAutoPrompt, setAiAutoPrompt] = useState<{ id: number; text: string } | null>(null);
  const [visualOpen, setVisualOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [saveFeedback, setSaveFeedback] = useState<{ message: string; error?: boolean } | null>(null);
  const [compareNotice, setCompareNotice] = useState<string | null>(null);
  const { items: compareItems, isSelected, toggle } = useCompareSelection();
  const { isChristmas, effectsActive } = useSeasonalPack();
  const browseHeadingRef = useRef<HTMLDivElement>(null);
  const previousPage = useRef(page);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let current = true;
    void fetchPublicCategories().then((next) => { if (current) setCategories(next); });
    void fetchPublicShops().then((next) => { if (current) setShops(next); });
    void fetchPublicPlatformConfig().then((cfg) => {
      if (current) setCampaignBanner(cfg?.campaignBanner ?? null);
    });
    void fetchPublicHomeCampaignShowcase(buyer?.accessToken).then((sc) => {
      if (!current || !sc) return;
      setCampaignShowcase(sc);
      const liveSlot =
        sc.featuredCampaign?.flashSlots.find((s) => s.state === 'ACTIVE') ??
        sc.featuredCampaign?.flashSlots[0];
      if (liveSlot) setActiveFlashSlotId(liveSlot.slotId);
    });
    return () => { current = false; };
  }, [retry, buyer?.accessToken]);

  useEffect(() => {
    let current = true;
    void fetchPublicCatalog({
      q: keyword, category,
      categorySlug: department.slug === 'all' ? undefined : department.slug,
      gender: gender === 'MALE' || gender === 'FEMALE' || gender === 'UNISEX' ? gender : undefined,
      subCategory, shopId,
    }).then((result) => {
      if (!current) return;
      setCatalog({ key: filterKey, products: result.source === 'api' ? result.products : [], failed: result.source !== 'api' });
    });
    return () => { current = false; };
  }, [keyword, category, department.slug, gender, subCategory, shopId, retry, filterKey]);

  // Fetch unfiltered department snapshot so subcategory cards, gender-aware shop wall,
  // and size/color facets stay stable even while sub-filters are active.
  useEffect(() => {
    if (department.slug === 'all') {
      setDeptProducts([]);
      return;
    }
    let current = true;
    void fetchPublicCatalog({ categorySlug: department.slug }).then((result) => {
      if (!current) return;
      setDeptProducts(result.source === 'api' ? result.products : []);
    });
    return () => { current = false; };
  }, [department.slug, retry]);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (!accountMenuRef.current?.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [accountMenuOpen]);

  useEffect(() => { setSearchText(keyword); }, [keyword]);
  useEffect(() => {
    if (previousPage.current !== page) {
      previousPage.current = page;
      browseHeadingRef.current?.focus();
    }
  }, [page]);

  useEffect(() => {
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites)); } catch {
      // Keep the current favorites in memory if storage is unavailable.
    }
  }, [favorites]);

  useEffect(() => {
    if (!buyer) { setCartCount(0); return; }
    let current = true;
    void fetchCart(buyer.accessToken).then(
      (cart) => { if (current) setCartCount(cart.totalItems); },
      () => { if (current) setCartCount(0); },
    );
    return () => { current = false; };
  }, [buyer]);

  useEffect(() => {
    if (!notice && !compareNotice) return;
    const timer = window.setTimeout(() => { setNotice(null); setCompareNotice(null); }, 4500);
    return () => window.clearTimeout(timer);
  }, [notice, compareNotice]);

  useEffect(() => {
    if (!saveFeedback) return;
    const timer = window.setTimeout(() => setSaveFeedback(null), 4500);
    return () => window.clearTimeout(timer);
  }, [saveFeedback]);

  function toggleFavorite(productId: string) {
    const alreadySaved = favorites.includes(productId);
    setFavorites((previous) => previous.includes(productId)
      ? previous.filter((id) => id !== productId)
      : [...previous, productId]);
    setSaveFeedback({ message: alreadySaved ? 'Đã bỏ lưu sản phẩm.' : 'Đã lưu sản phẩm vào danh sách yêu thích.' });
  }

  async function saveVoucher(voucher: PlatformVoucherDto) {
    if (claimBusyId !== null || voucher.isClaimed) return;
    if (!buyer) {
      setClaimedPlatformCodes(saveLocalClaimedPlatformVoucher(voucher.code));
      const redirect = encodeURIComponent(location.pathname + location.search);
      const reason = encodeURIComponent(`Đã lưu mã "${voucher.code}" tạm thời. Đăng nhập để áp dụng tại bước thanh toán.`);
      navigate(`/login?redirect=${redirect}&reason=${reason}`);
      return;
    }

    setClaimBusyId(voucher.id);
    setSaveFeedback(null);
    try {
      await claimPlatformVoucher(buyer.accessToken, voucher.id);
      setClaimedPlatformCodes(saveLocalClaimedPlatformVoucher(voucher.code));
      setCampaignShowcase((previous) => previous && ({
        ...previous,
        platformVouchers: previous.platformVouchers.map((item) =>
          item.id === voucher.id ? { ...item, isClaimed: true } : item),
      }));
      setSaveFeedback({ message: `Đã lưu mã ${voucher.code}. Bạn có thể áp dụng mã khi thanh toán.` });
    } catch (error) {
      setSaveFeedback({ message: error instanceof Error ? error.message : 'Không thể lưu mã ưu đãi.', error: true });
    } finally {
      setClaimBusyId(null);
    }
  }

  const updateFilters = (changes: Record<string, string | undefined>) => {
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      next.delete('page');
      for (const [key, value] of Object.entries(changes)) {
        if (value) next.set(key, value);
        else next.delete(key);
      }
      return next;
    });
  };

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    updateFilters({ q: searchText.trim() });
    browseHeadingRef.current?.focus();
  }

  function selectDepartment(slug: string) {
    updateFilters({
      categorySlug: slug === 'all' ? undefined : slug,
      category: undefined,
      gender: undefined,
      subCategory: undefined,
      shopId: undefined,
      size: undefined,
      color: undefined,
      price: undefined,
    });
  }

  const loaded = catalog?.key === filterKey ? catalog : null;
  const products = loaded?.products;
  const visible = useMemo(() => {
    const bookmarked = new Set(favorites);
    const list = (products ?? []).filter((product) =>
      (!stockOnly || isAvailable(product)) &&
      (!savedOnly || bookmarked.has(product.id)) &&
      matchesSizeFilter(product, size) &&
      matchesColorFilter(product, color) &&
      matchesPriceFilter(product, priceBand));
    if (sort === 'price-asc' || sort === 'price-desc') {
      list.sort((a, b) => {
        const priceA = priceRange(a)?.min;
        const priceB = priceRange(b)?.min;
        if (priceA == null) return priceB == null ? 0 : 1;
        if (priceB == null) return -1;
        return sort === 'price-asc' ? priceA - priceB : priceB - priceA;
      });
    } else if (sort !== 'newest') {
      list.sort((a, b) => Number(isAvailable(b)) - Number(isAvailable(a)));
    }
    return list;
  }, [products, favorites, stockOnly, savedOnly, size, color, priceBand, sort]);

  const shopById = useMemo(() => new Map(shops.map((shop) => [shop.shopId, shop])), [shops]);
  const activeShop = shopById.get(shopId) ?? null;
  const activeCategoryNode = categories.find((node) => node.slug === department.slug);
  const subCategories = activeCategoryNode?.subCategories ?? [];
  const totalPages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageProducts = visible.slice(start, start + PAGE_SIZE);
  const hasDeptSubFilter = Boolean(subCategory || shopId || gender || size || color || priceBand || stockOnly || keyword);
  const filtered = Boolean(keyword || category || subCategory || shopId || gender || size || color || priceBand || stockOnly || savedOnly || sort !== 'available' || department.slug !== 'all');
  const isHome = !filtered && page === 1;
  const isDepartmentView = department.slug !== 'all';
  const title = keyword ? 'Kết quả cho “' + keyword + '”' : savedOnly ? 'Sản phẩm đã lưu' :
    subCategory || activeShop?.shopName || (department.slug === 'all' ? 'Gợi ý hôm nay' : department.label);

  const loginUrl = `/login?redirect=${encodeURIComponent(location.pathname + location.search)}`;
  const registerUrl = `/register?redirect=${encodeURIComponent(location.pathname + location.search)}`;

  const jumpToSection = (elementId: string) => {
    const el = document.getElementById(elementId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      navigate('/account?tab=vouchers');
    }
  };

  const openAiChat = (prompt?: string) => {
    if (prompt && prompt.trim()) {
      setAiAutoPrompt({ id: Date.now(), text: prompt.trim() });
    }
    setAiOpen(true);
  };

  const openTryOnForProducts = (targets: PublicProductDto[]) => {
    const ids = targets.slice(0, 3).map((item) => item.id).filter(Boolean);
    navigate(ids.length > 0 ? `/try-on?ids=${encodeURIComponent(ids.join(','))}` : '/try-on');
  };

  const openHomeTryOnStudio = () => {
    navigate('/try-on');
  };

  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      gsap.from('.tiki-hero-card', {
        y: 12,
        opacity: 0,
        duration: 0.45,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.from('.market-tile', {
        y: 12,
        opacity: 0,
        duration: 0.38,
        stagger: { amount: 0.24, from: 'start' },
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    },
    { scope: homeRootRef, dependencies: [currentPage, department.slug, Boolean(products?.length)] },
  );

  return (
    <div
      className={`market-home tiki-home ${isHome && isChristmas && effectsActive ? 'is-xmas-active' : ''}`}
      ref={homeRootRef}
    >
      {isHome && (
        <ChristmasTopRibbon
          onJumpToDeals={() => {
            if (campaignShowcase?.featuredCampaign?.slug) {
              navigate(`/campaigns/${encodeURIComponent(campaignShowcase.featuredCampaign.slug)}`);
            } else {
              jumpToSection('mixi-vouchers');
            }
          }}
        />
      )}
      <header className="market-header tiki-header">
        <div className="tiki-wrap tiki-header-grid">
          {/* Left: Tiki-calibrated MIXI Logo + Tagline */}
          <Link className="tiki-brand" to="/" aria-label="MIXI — Chuẩn & Nhanh, trang chủ">
            <ZendoLogo size="md" tagline="Chuẩn & Nhanh" />
          </Link>

          {/* Center: Tiki Search Bar + Quick Search Keywords */}
          <div className="tiki-header-center">
            <form className="tiki-search-form" role="search" onSubmit={submitSearch}>
              <label className="sr-only" htmlFor="market-search">Tìm sản phẩm hoặc gian hàng</label>
              <span className="tiki-search-lead-ico" aria-hidden="true">
                <MagnifyingGlass size={19} weight="regular" />
              </span>
              <input
                ref={searchRef}
                id="market-search"
                type="search"
                value={searchText}
                placeholder="Freeship 100K cho đơn từ 99K · Tìm sản phẩm hoặc gian hàng"
                onChange={(event) => setSearchText(event.target.value)}
              />
              {searchText && (
                <button
                  type="button"
                  className="tiki-search-clear"
                  aria-label="Xóa từ khóa"
                  onClick={() => {
                    setSearchText('');
                    if (keyword) updateFilters({ q: undefined });
                    searchRef.current?.focus();
                  }}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
              <button
                className="tiki-search-photo"
                type="button"
                aria-label="Tìm bằng hình ảnh"
                title="Tìm đồ bằng ảnh AI"
                onClick={() => setVisualOpen(true)}
              >
                <Camera size={19} aria-hidden="true" />
              </button>
              <span className="tiki-search-sep" aria-hidden="true" />
              <button className="tiki-search-submit" type="submit">
                Tìm kiếm
              </button>
            </form>

            <div className="tiki-quick-keywords" aria-label="Từ khóa tìm kiếm nhanh">
              {QUICK_SEARCH_TAGS.map((tag) => (
                <button
                  key={tag.label}
                  type="button"
                  className="tiki-keyword-link"
                  onClick={() => {
                    if ('action' in tag && tag.action === 'tryon') {
                      openHomeTryOnStudio();
                    } else if ('query' in tag) {
                      setSearchText(tag.query);
                      updateFilters({ q: tag.query, categorySlug: undefined, category: undefined });
                      browseHeadingRef.current?.focus();
                    }
                  }}
                >
                  {tag.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Tiki Utility Actions + Deliver-To Line */}
          <div className="tiki-header-right">
            <div className="tiki-header-actions" role="group" aria-label="Tài khoản và giỏ hàng">
              <button
                type="button"
                className={`tiki-nav-util ${isHome ? 'is-active' : ''}`}
                onClick={() => {
                  setSearchText('');
                  setParams({});
                }}
              >
                <House size={20} weight={isHome ? 'fill' : 'regular'} aria-hidden="true" />
                <span>Trang chủ</span>
              </button>

              <button
                type="button"
                className={`tiki-nav-util ${savedOnly ? 'is-active' : ''}`}
                aria-label="Sản phẩm đã lưu"
                aria-pressed={savedOnly}
                title="Sản phẩm đã lưu"
                onClick={() => setParams(savedOnly ? {} : { saved: '1' })}
              >
                <Heart size={20} weight={savedOnly ? 'fill' : 'regular'} aria-hidden="true" />
                <span className="tiki-util-hide-md">Đã lưu</span>
              </button>

              <Link to="/orders" className="tiki-nav-util" title="Đơn mua">
                <Package size={20} aria-hidden="true" />
                <span className="tiki-util-hide-md">Đơn mua</span>
              </Link>

              {buyer ? (
                <div className="market-account" ref={accountMenuRef}>
                  <button
                    type="button"
                    className="tiki-nav-util"
                    aria-label="Tài khoản"
                    aria-haspopup="menu"
                    aria-expanded={accountMenuOpen}
                    title={buyer.user.fullName}
                    onClick={() => setAccountMenuOpen((open) => !open)}
                  >
                    <UserCircle size={20} aria-hidden="true" />
                    <span>Tài khoản</span>
                  </button>
                  {accountMenuOpen && (
                    <div className="market-account-menu" role="menu">
                      <div className="market-account-head">
                        <strong>{buyer.user.fullName}</strong>
                        <span>{buyer.user.email}</span>
                      </div>
                      <Link className="market-account-link" role="menuitem" to="/account" onClick={() => setAccountMenuOpen(false)}>
                        <UserCircle size={17} aria-hidden="true" />
                        <span>Tài khoản của tôi</span>
                      </Link>
                      <Link className="market-account-link" role="menuitem" to="/account?tab=addresses" onClick={() => setAccountMenuOpen(false)}>
                        <MapPin size={17} aria-hidden="true" />
                        <span>Địa chỉ giao hàng</span>
                      </Link>
                      <Link className="market-account-link" role="menuitem" to="/orders" onClick={() => setAccountMenuOpen(false)}>
                        <Package size={17} aria-hidden="true" />
                        <span>Đơn mua</span>
                      </Link>
                      <Link className="market-account-link" role="menuitem" to="/account?tab=vouchers" onClick={() => setAccountMenuOpen(false)}>
                        <Ticket size={17} aria-hidden="true" />
                        <span>Kho Voucher</span>
                      </Link>
                      <Link className="market-account-link" role="menuitem" to="/account?tab=wishlist" onClick={() => setAccountMenuOpen(false)}>
                        <Heart size={17} aria-hidden="true" />
                        <span>Sản phẩm đã lưu</span>
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        className="market-account-signout"
                        onClick={() => {
                          saveBuyerSession(null);
                          setBuyer(null);
                          setAccountMenuOpen(false);
                        }}
                      >
                        <SignOut size={17} aria-hidden="true" />
                        <span>Đăng xuất</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <Link to={loginUrl} className="tiki-nav-util" title="Đăng nhập hoặc đăng ký tài khoản">
                  <UserCircle size={20} aria-hidden="true" />
                  <span>Tài khoản</span>
                </Link>
              )}

              <ThemeToggleButton compact />

              <span className="tiki-actions-sep" aria-hidden="true" />

              <Link
                className="tiki-cart-btn"
                to="/cart"
                aria-label={cartCount ? 'Giỏ hàng, ' + cartCount + ' sản phẩm' : 'Giỏ hàng'}
                title="Giỏ hàng"
              >
                <ShoppingCart size={22} weight="bold" aria-hidden="true" />
                <span className="tiki-cart-badge">{cartCount}</span>
              </Link>
            </div>

            <div className="tiki-deliver-row">
              <MapPin size={15} weight="duotone" aria-hidden="true" />
              <span>Giao đến:</span>
              <Link to={buyer ? '/account?tab=addresses' : registerUrl}>
                Q. Hải Châu, P. Hải Châu I, Đà Nẵng
              </Link>
            </div>
          </div>
        </div>

        {/* Tiki Signature Commitment Trust Bar */}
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

        {/* Mobile/Tablet Compact Department Nav (visible when left sidebar collapses < 960px) */}
        <div className="tiki-wrap tiki-mobile-dept-bar">
          <nav aria-label="Danh mục sản phẩm" className="market-departments">
            {DEPARTMENTS.map(({ slug, label, icon: Icon }) => (
              <button
                key={slug}
                type="button"
                aria-pressed={department.slug === slug}
                onClick={() => selectDepartment(slug)}
              >
                <Icon size="1.1em" weight="duotone" aria-hidden="true" />
                {label}
              </button>
            ))}
          </nav>
          <button className="market-help" aria-label="Mở Trợ lý AI mua sắm" type="button" onClick={() => openAiChat()}>
            <Sparkle size={15} weight="fill" aria-hidden="true" />
            <span>Trợ lý AI</span>
          </button>
        </div>
        {isHome && <ChristmasHeaderGarland />}
      </header>

      <main className="tiki-wrap tiki-main">
        <div className="tiki-shell-grid">
          <TikiHomeSidebar
            activeDepartmentSlug={department.slug}
            activeSubCategory={subCategory}
            activeCategory={category}
            categories={categories}
            compareCount={compareItems.length}
            onSelectDepartment={selectDepartment}
            onSelectLipstick={() =>
              updateFilters({
                categorySlug: undefined,
                category: 'LIPSTICK',
                subCategory: undefined,
                shopId: undefined,
              })
            }
            onSelectSubCategory={(deptSlug, subName) =>
              updateFilters({
                categorySlug: deptSlug,
                category: undefined,
                subCategory: subName,
              })
            }
            onOpenPromo={() => jumpToSection('mixi-vouchers')}
            onOpenTryOn={openHomeTryOnStudio}
            onOpenVisualSearch={() => setVisualOpen(true)}
            onOpenChat={() => openAiChat()}
            onOpenCompare={() => navigate('/compare')}
          />

          <div className="tiki-main-col">
            {isHome && (
              <TikiDualHeroStage
                featuredCampaignSlug={campaignShowcase?.featuredCampaign?.slug}
                featuredCampaignBadge={campaignShowcase?.featuredCampaign?.badgeText}
                minTrustScorePct={campaignShowcase?.featuredCampaign?.rules.minTrustScorePct ?? 75}
                compareCount={compareItems.length}
                onOpenTryOn={openHomeTryOnStudio}
                onOpenVisualSearch={() => setVisualOpen(true)}
                onOpenChat={openAiChat}
                onSelectDepartment={selectDepartment}
                onJumpToSection={jumpToSection}
              />
            )}

            {isHome && (
              <BuyerAiStudioStrip
                compareCount={compareItems.length}
                onOpenTryOn={openHomeTryOnStudio}
                onOpenVisualSearch={() => setVisualOpen(true)}
                onOpenChat={openAiChat}
                onOpenCompare={() => navigate('/compare')}
              />
            )}

            {isHome && campaignShowcase?.featuredCampaign ? (() => {
              const fc = campaignShowcase.featuredCampaign;
              const activeSlot =
                fc.flashSlots.find((s) => s.slotId === activeFlashSlotId) ?? fc.flashSlots[0] ?? null;
              const slotCd = activeSlot ? formatCountdownParts(activeSlot.countdownTargetAt, nowMs) : null;
              const flashItems = (activeSlot?.items.length ? activeSlot.items : fc.deals).slice(0, 5);
              return (
                <section className="home-camp-stack tiki-camp-stack" aria-label="Ưu đãi & Flash Sale MIXI">
                  {/* Platform & Co-Funded Vouchers 1-Click Strip */}
                  {campaignShowcase.platformVouchers.length > 0 && (
                    <div id="mixi-vouchers" className="home-voucher-strip tiki-section-card xmas-frosted-card">
                      <ChristmasSectionFrostCap variant="section" />
                      <div className="home-voucher-strip-head">
                        <h3>
                          <Ticket size={18} weight="duotone" color="#0a68ff" aria-hidden="true" />
                          <span>Voucher Toàn Sàn MIXI</span>
                        </h3>
                        <span>Áp dụng cộng dồn cùng Voucher của Shop tại bước Thanh toán</span>
                      </div>
                      <div className="home-voucher-grid">
                        {campaignShowcase.platformVouchers.slice(0, 4).map((v) => {
                          const locallySaved = !buyer && claimedPlatformCodes.includes(v.code.toUpperCase());
                          const busy = claimBusyId === v.id;
                          const pctRemain = Math.max(
                            8,
                            Math.min(100, Math.round((v.remainingUses / Math.max(1, v.usageLimit)) * 100)),
                          );
                          return (
                            <div key={v.id} className={`pv-ticket ${v.fundingType === 'CO_FUNDED' ? 'is-cofund' : ''}`}>
                              <div className="pv-ticket-info">
                                <div className="pv-ticket-top">
                                  <span className="pv-ticket-code">{v.code}</span>
                                  <span className="pv-ticket-fund">
                                    {v.fundingType === 'PLATFORM_100'
                                      ? 'Sàn tài trợ 100%'
                                      : `Đồng tài trợ ${v.platformSharePct}/${v.sellerSharePct}`}
                                  </span>
                                </div>
                                <div className="pv-ticket-title">{v.title}</div>
                                <div className="pv-ticket-meta">
                                  Đơn tối thiểu {formatVnd(v.minOrderValue)} · Còn {v.remainingUses}/{v.usageLimit} lượt
                                </div>
                                <div className="pv-ticket-bar" aria-hidden="true">
                                  <i style={{ width: `${pctRemain}%` }} />
                                </div>
                              </div>
                              <button
                                type="button"
                                className={`pv-ticket-btn ${v.isClaimed ? 'is-claimed' : ''}`}
                                aria-disabled={v.isClaimed || claimBusyId !== null}
                                aria-busy={busy}
                                onClick={() => void saveVoucher(v)}
                              >
                                <span className="market-voucher-button-size" aria-hidden="true">{VOUCHER_SAVE_LABEL}</span>
                                <span className="market-voucher-button-label">
                                  {v.isClaimed && <Check size="1em" weight="bold" aria-hidden="true" />}
                                  {v.isClaimed ? 'Đã lưu' : busy ? 'Đang lưu…' : locallySaved ? 'Đăng nhập' : VOUCHER_SAVE_LABEL}
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Flash Sale 3-Slot Showcase */}
                  {flashItems.length > 0 && (
                    <div id="mixi-flash" className="home-flash-section tiki-section-card xmas-frosted-card">
                      <ChristmasSectionFrostCap variant="section" />
                      <div className="home-flash-head">
                        <div className="home-flash-title">
                          <h3>
                            <Lightning size={19} weight="fill" color="#ff424e" className="home-flash-bolt" aria-hidden="true" />
                            <span>Flash Sale Khung Giờ</span>
                          </h3>
                          {slotCd && !slotCd.expired && activeSlot?.state === 'ACTIVE' && (
                            <span className="tiki-flash-cd" title="Thời gian còn lại của khung giờ hiện tại">
                              <Clock size={12} weight="fill" aria-hidden="true" />
                              <b>{slotCd.hours}</b>:<b>{slotCd.minutes}</b>:<b>{slotCd.seconds}</b>
                            </span>
                          )}
                          <div className="home-flash-slot-tabs" role="tablist">
                            {fc.flashSlots.map((slot) => (
                              <button
                                key={slot.slotId}
                                type="button"
                                className={`home-flash-slot-btn ${activeSlot?.slotId === slot.slotId ? 'is-active' : ''}`}
                                onClick={() => setActiveFlashSlotId(slot.slotId)}
                              >
                                <strong>{slot.slotId}</strong>
                                <span>
                                  {slot.state === 'ACTIVE'
                                    ? 'Đang diễn ra'
                                    : slot.state === 'UPCOMING'
                                      ? 'Sắp mở'
                                      : 'Đã qua'}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                        <Link to={`/campaigns/${encodeURIComponent(fc.slug)}`} className="home-flash-more">
                          <span>Xem tất cả {fc.approvedDealsCount} deal</span>
                          <ArrowRight size={14} weight="bold" aria-hidden="true" />
                        </Link>
                      </div>

                      <div className="flash-deals-grid" key={activeSlot?.slotId ?? 'all'}>
                        {flashItems.map((item) => {
                          const pctSold = Math.min(
                            100,
                            Math.round((item.soldCount / Math.max(1, item.quotaLimit)) * 100),
                          );
                          return (
                            <Link
                              key={item.id}
                              to={`/products/${encodeURIComponent(item.productId)}`}
                              className="flash-deal-card"
                            >
                              <div className="flash-deal-media">
                                {item.productImage ? (
                                  <img src={item.productImage} alt={item.productName} loading="lazy" />
                                ) : (
                                  <Package size={30} />
                                )}
                                <span className="flash-deal-discount">-{item.discountPct}%</span>
                                <span className="flash-deal-trust">
                                  <ShieldCheck size={11} weight="fill" aria-hidden="true" /> Tin cậy {item.trustScorePct}%
                                </span>
                              </div>
                              <div className="flash-deal-body">
                                <div className="flash-deal-shop">
                                  {item.shopBadge === 'MALL' && (
                                    <span className="market-shop-badge market-shop-badge--mall">CHÍNH HÃNG</span>
                                  )}
                                  {item.shopBadge === 'PREFERRED' && (
                                    <span className="market-shop-badge market-shop-badge--preferred">Yêu thích</span>
                                  )}
                                  <span>{item.shopName}</span>
                                </div>
                                <div className="flash-deal-name">{item.productName}</div>
                                <div className="flash-deal-prices">
                                  <strong>{formatVnd(item.campaignPrice)}</strong>
                                  <s>{formatVnd(item.originalPrice)}</s>
                                </div>
                                <div className="flash-deal-bar">
                                  <div className="flash-deal-bar-fill" style={{ width: `${Math.max(16, pctSold)}%` }} />
                                  <span>
                                    {pctSold >= 72
                                      ? `Sắp hết · ${item.soldCount}/${item.quotaLimit}`
                                      : `Đã bán ${item.soldCount}/${item.quotaLimit}`}
                                  </span>
                                </div>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              );
            })() : isHome && campaignBanner?.enabled && campaignBanner.title.trim() ? (
              <section id="mixi-vouchers" className="market-campaign-strip" aria-label="Chiến dịch toàn sàn">
                <div className="market-campaign-copy">
                  {campaignBanner.badgeText.trim() && (
                    <span className="market-campaign-badge">{campaignBanner.badgeText}</span>
                  )}
                  <div className="market-campaign-text">
                    <strong>{campaignBanner.title}</strong>
                    {campaignBanner.subtitle.trim() && <span>{campaignBanner.subtitle}</span>}
                  </div>
                </div>
                {campaignBanner.ctaLabel.trim() && (
                  campaignBanner.ctaUrl.startsWith('/') ? (
                    <Link to={campaignBanner.ctaUrl} className="market-campaign-cta">
                      <span>{campaignBanner.ctaLabel}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  ) : (
                    <a href="#market-products" className="market-campaign-cta">
                      <span>{campaignBanner.ctaLabel}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </a>
                  )
                )}
              </section>
            ) : null}

            {isDepartmentView && (
              <DepartmentVisualHeader
            departmentSlug={department.slug}
            departmentLabel={department.label}
            categoryNode={activeCategoryNode}
            deptProducts={deptProducts}
            allShops={shops}
            selectedSubCategory={subCategory}
            selectedShopId={shopId}
            onSelectSubCategory={(nextSub) => updateFilters({ subCategory: nextSub || undefined })}
            onSelectShop={(nextShop) => updateFilters({ shopId: nextShop || undefined })}
          />
        )}

        <section id="market-products" className="market-listing tiki-section-card" aria-labelledby="market-results">
          {!isDepartmentView && (
            <>
              <div className="market-listing-header">
                <div ref={browseHeadingRef} tabIndex={-1}>
                  <Heading level={isHome ? 2 : 1} id="market-results">{title}</Heading>
                  {loaded && !loaded.failed && <p aria-live="polite">{visible.length} sản phẩm</p>}
                </div>
                {activeShop && <Link className="market-inline-link" to={buildShopPath(activeShop)}>Vào gian hàng <ArrowRight size={15} aria-hidden="true" /></Link>}
              </div>

              <div className="market-filters" role="group" aria-label="Bộ lọc sản phẩm">
                {subCategories.length > 0 && (
                  <label><span>Nhóm sản phẩm</span>
                    <select value={subCategory} onChange={(event) => updateFilters({ subCategory: event.target.value })}>
                      <option value="">Tất cả nhóm</option>
                      {subCategory && !subCategories.some((item) => item.name === subCategory) && <option value={subCategory}>{subCategory}</option>}
                      {subCategories.map((item) => <option key={item.slug} value={item.name}>{item.name}</option>)}
                    </select>
                  </label>
                )}
                <label><span>Gian hàng</span>
                  <select value={shopId} onChange={(event) => updateFilters({ shopId: event.target.value })}>
                    <option value="">Tất cả gian hàng</option>
                    {shopId && !activeShop && <option value={shopId}>Gian hàng đã chọn</option>}
                    {shops.map((shop) => (
                      <option key={shop.shopId} value={shop.shopId}>
                        {shop.badge === 'MALL' ? '[Mall] ' : shop.badge === 'PREFERRED' ? '[Yêu thích] ' : ''}
                        {shop.shopName}
                      </option>
                    ))}
                  </select>
                </label>
                <label><span>Sắp xếp</span>
                  <select value={sort} onChange={(event) => updateFilters({ sort: event.target.value === 'available' ? undefined : event.target.value })}>
                    <option value="available">Ưu tiên còn hàng</option>
                    <option value="newest">Mới nhất</option>
                    <option value="price-asc">Giá thấp đến cao</option>
                    <option value="price-desc">Giá cao đến thấp</option>
                  </select>
                </label>
                <label className="market-stock"><input type="checkbox" checked={stockOnly} onChange={(event) => updateFilters({ stock: event.target.checked ? '1' : undefined })} /> Còn hàng</label>
                {filtered && <button type="button" className="market-reset" onClick={() => { setSearchText(''); setParams({}); }}>Xóa bộ lọc</button>}
              </div>
            </>
          )}

          {notice && <div className="market-notice" role="status">{notice}</div>}

          {(() => {
            const productGridContent = !loaded ? (
              <div className="market-grid" aria-busy="true" aria-label="Đang tải sản phẩm">
                {Array.from({ length: 8 }, (_, index) => <div className="market-skeleton" aria-hidden="true" key={index} />)}
              </div>
            ) : loaded.failed ? (
              <div className="market-empty" role="alert">
                <Heading level={2}>Chưa tải được sản phẩm</Heading>
                <button type="button" onClick={() => { setCatalog(null); setRetry((value) => value + 1); }}>Thử lại</button>
              </div>
            ) : !pageProducts.length ? (
              <div className="market-empty">
                <Package size={32} weight="thin" aria-hidden="true" />
                <Heading level={2}>{savedOnly ? 'Chưa có sản phẩm đã lưu' : 'Không tìm thấy sản phẩm phù hợp'}</Heading>
                {filtered && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchText('');
                      if (isDepartmentView) {
                        setParams({ categorySlug: department.slug });
                      } else {
                        setParams({});
                      }
                    }}
                  >
                    {isDepartmentView ? `Xóa bộ lọc trong ${department.label}` : 'Xem tất cả sản phẩm'}
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="market-grid">
                  {pageProducts.map((product, index) => (
                    <ProductTile
                      key={product.id} product={product} shop={shopById.get(product.shopId)}
                      eager={index < 4} saved={favorites.includes(product.id)} compared={isSelected(product.id)}
                      onSave={() => toggleFavorite(product.id)}
                      onCompare={() => { const result = toggle(product); setCompareNotice(result.message ?? null); }}
                      onTryOn={
                        product.category === 'FASHION'
                          ? () => openTryOnForProducts([product])
                          : undefined
                      }
                    />
                  ))}
                </div>
                {totalPages > 1 && (
                  <nav className="market-pagination" aria-label="Phân trang sản phẩm">
                    <button type="button" disabled={currentPage === 1} onClick={() => updateFilters({ page: String(currentPage - 1) })}>Trang trước</button>
                    <span>Trang {currentPage} / {totalPages}</span>
                    <button type="button" disabled={currentPage === totalPages} onClick={() => updateFilters({ page: String(currentPage + 1) })}>Trang sau</button>
                  </nav>
                )}
              </>
            );

            if (!isDepartmentView) return productGridContent;

            return (
              <div className="dept-catalog-layout">
                <DepartmentFilterSidebar
                  departmentSlug={department.slug}
                  categoryNode={activeCategoryNode}
                  deptProducts={deptProducts}
                  allShops={shops}
                  selectedSubCategory={subCategory}
                  selectedShopId={shopId}
                  selectedGender={gender ?? ''}
                  selectedSize={size}
                  selectedColor={color}
                  selectedPriceBand={priceBand}
                  stockOnly={stockOnly}
                  onUpdate={updateFilters}
                  hasAnyFilter={hasDeptSubFilter}
                  onResetAll={() => {
                    setSearchText('');
                    setParams({ categorySlug: department.slug });
                  }}
                />
                <div className="dept-catalog-main">
                  <div className="dept-results-topbar" ref={browseHeadingRef} tabIndex={-1}>
                    <div className="dept-results-title">
                      <Heading level={1} id="market-results">{title}</Heading>
                      {loaded && !loaded.failed && (
                        <span className="dept-results-count" aria-live="polite">{visible.length} sản phẩm</span>
                      )}
                      {activeShop && (
                        <Link className="market-inline-link" to={buildShopPath(activeShop)}>
                          Vào gian hàng <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                    <label className="dept-sort-wrap">
                      <span>Sắp xếp theo</span>
                      <select
                        value={sort}
                        onChange={(event) => updateFilters({ sort: event.target.value === 'available' ? undefined : event.target.value })}
                      >
                        <option value="available">Mặc định</option>
                        <option value="newest">Mới nhất</option>
                        <option value="price-asc">Giá thấp đến cao</option>
                        <option value="price-desc">Giá cao đến thấp</option>
                      </select>
                    </label>
                  </div>
                  {productGridContent}
                </div>
              </div>
            );
          })()}
        </section>
          </div>
        </div>
      </main>

      <TikiFloatingDock
        onOpenPromo={() => jumpToSection('mixi-vouchers')}
        onOpenChat={() => openAiChat()}
        onOpenTryOn={openHomeTryOnStudio}
      />

      <footer className="market-footer">
        <div className="market-wrap">
          <Link to="/" className="market-footer-brand" aria-label="MIXI, trang chủ">
            <ZendoLogo size="sm" />
          </Link>
          <nav aria-label="Liên kết cuối trang">
            <Link to="/orders">Đơn mua</Link>
            <Link to="/compare">So sánh sản phẩm</Link>
            <Link to="/seller">Kênh người bán</Link>
          </nav>
        </div>
      </footer>

      <output className="market-save-feedback" aria-live="polite" aria-atomic="true">
        {saveFeedback && (
          <span className="market-save-message" data-error={saveFeedback.error || undefined}>
            {saveFeedback.error
              ? <WarningCircle size="1.25em" weight="duotone" aria-hidden="true" />
              : <CheckCircle size="1.25em" weight="duotone" aria-hidden="true" />}
            {saveFeedback.message}
          </span>
        )}
      </output>

      <BuyerAiDrawer
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        activeShop={activeShop}
        focusedProduct={null}
        autoSendPrompt={aiAutoPrompt}
        onQuickAddToCart={async (card) => {
          if (!card.defaultVariantId) {
            setAiOpen(false);
            navigate('/products/' + encodeURIComponent(card.id));
            return false;
          }
          if (!buyer) {
            setAiOpen(false);
            navigate(
              `/login?redirect=${encodeURIComponent('/products/' + encodeURIComponent(card.id))}&reason=${encodeURIComponent('Đăng nhập để thêm sản phẩm vào giỏ hàng.')}`,
            );
            return false;
          }
          try {
            const updated = await addCartItem(buyer.accessToken, { productId: card.id, variantId: card.defaultVariantId, quantity: 1 });
            setCartCount(updated.totalItems);
            setNotice('Đã thêm sản phẩm vào giỏ hàng.');
            return true;
          } catch (error) {
            setAiOpen(false);
            setNotice(error instanceof Error ? error.message : 'Chưa thêm được sản phẩm vào giỏ.');
            return false;
          }
        }}
      />
      <VisualSearchModal open={visualOpen} initialCategory={category ?? (department.slug.startsWith('thoi-trang') ? 'FASHION' : 'ALL')}
        catalogProducts={products ?? []} onClose={() => setVisualOpen(false)} onCompareNotice={setCompareNotice}
      />
      <BuyerAuthModal open={authOpen} showDemoLogin={false} onClose={() => setAuthOpen(false)}
        onSuccess={(session) => { setBuyer(session); setAuthOpen(false); }}
      />
      <CompareFloatingBar notice={compareNotice} onDismissNotice={() => setCompareNotice(null)} />
    </div>
  );
}
