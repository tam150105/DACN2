import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Heading } from '@astryxdesign/core/Heading';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CaretRight,
  Check,
  Heart,
  Minus,
  Package,
  Plus,
  Scales,
  ShareNetwork,
  ShieldCheck,
  ImageSquare,
  ShoppingCartSimple,
  Sparkle,
  SquaresFour,
  Star,
  Storefront,
  Truck,
  TShirt,
} from '@phosphor-icons/react';
import { ZendoLogo } from '../../components/ZendoLogo';
import { ThemeToggleButton } from '../../components/ThemeToggleButton';
import {
  buildShopPath,
  fetchPublicCatalog,
  fetchPublicProductById,
  fetchPublicShops,
  getProductImageUrl,
  ProductCategory,
  PublicProductDto,
  PublicShopDto,
  resolveRootCategorySlug,
} from '../../services/catalogApi';
import { BuyerAiDrawer } from '../../components/BuyerAiDrawer';
import { BuyerAuthModal } from '../../components/BuyerAuthModal';
import { BuyerCartDrawer } from '../../components/BuyerCartDrawer';
import { CompareFloatingBar } from '../../components/CompareFloatingBar';
import { ProductEditorialDetails } from '../../components/ProductEditorialDetails';
import { ProductTrustRadarCard } from '../../components/ProductTrustRadarCard';
import { SkuShieldCard } from '../../components/SkuShieldCard';
import { useCompareSelection } from '../../utils/compareStore';
import {
  addCartItem,
  BuyerAuthSession,
  BuyerCartResponseDto,
  fetchCart,
  loadBuyerSession,
} from '../../services/orderApi';
import '../../styles/buyer.css';
import '../../styles/product-detail.css';

const CATEGORY_LABELS: Record<ProductCategory, string> = {
  FASHION: 'Thời trang',
  LIPSTICK: 'Son môi',
  SKINCARE: 'Chăm sóc da (Skincare)',
};

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)}₫`;
}

function formatAttributes(attributes: Record<string, string>): string {
  const entries = Object.entries(attributes);
  if (entries.length === 0) return 'Tiêu chuẩn';
  return entries.map(([, v]) => v).join(' · ');
}

function resolveColorSwatch(attributes: Record<string, string>): string | null {
  const raw = Object.values(attributes).join(' ').toLowerCase();
  if (raw.includes('trắng')) return '#f4f4f5';
  if (raw.includes('đen')) return '#18181b';
  if (raw.includes('đỏ đất') || raw.includes('đỏ gạch')) return '#a83232';
  if (raw.includes('đỏ')) return '#dc2626';
  if (raw.includes('cam')) return '#ea580c';
  if (raw.includes('hồng')) return '#ec4899';
  if (raw.includes('nâu')) return '#92400e';
  if (raw.includes('xanh')) return '#2563eb';
  if (raw.includes('xám')) return '#71717a';
  if (raw.includes('be')) return '#d6c7b2';
  return null;
}

export function ProductDetailPage() {
  const { productId = '' } = useParams<{ productId: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const stateProduct = (
    location.state as { product?: PublicProductDto; selectedSkuId?: string } | null
  )?.product;
  const stateSkuId = (
    location.state as { product?: PublicProductDto; selectedSkuId?: string } | null
  )?.selectedSkuId;

  const [product, setProduct] = useState<PublicProductDto | null>(
    stateProduct && stateProduct.id === productId ? stateProduct : null,
  );
  const [relatedProducts, setRelatedProducts] = useState<PublicProductDto[]>([]);
  const [shopInfo, setShopInfo] = useState<PublicShopDto | null>(null);
  const [loading, setLoading] = useState(!product);
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const [selectedSkuId, setSelectedSkuId] = useState(stateSkuId ?? '');
  const [quantity, setQuantity] = useState(1);
  const [isFavorite, setIsFavorite] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState<string | undefined>(undefined);
  const [aiAutoPrompt, setAiAutoPrompt] = useState<{ id: number; text: string } | null>(null);

  const [buyerSession, setBuyerSession] = useState<BuyerAuthSession | null>(() =>
    loadBuyerSession(),
  );
  const [cart, setCart] = useState<BuyerCartResponseDto | null>(null);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authReason, setAuthReason] = useState<string | null>(null);
  const [addingToCart, setAddingToCart] = useState(false);
  const [pendingBuyNow, setPendingBuyNow] = useState<boolean | null>(null);
  const [compareNotice, setCompareNotice] = useState<string | null>(null);
  const { isSelected: isCompared, toggle: toggleCompare } = useCompareSelection();

  const reviewsAnchorRef = useRef<HTMLDivElement>(null);
  const pdpRootRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !product) return;
      gsap.from('.pdp-hero-grid', {
        y: 14,
        opacity: 0,
        duration: 0.48,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
    },
    { scope: pdpRootRef, dependencies: [product?.id] },
  );
  const [loadedReviewTotal, setLoadedReviewTotal] = useState<{
    productId: string;
    total: number;
  } | null>(null);

  useEffect(() => {
    if (!compareNotice) return;
    const t = setTimeout(() => setCompareNotice(null), 4500);
    return () => clearTimeout(t);
  }, [compareNotice]);

  useEffect(() => {
    if (!buyerSession?.accessToken) {
      setCart(null);
      return;
    }
    let cancelled = false;
    setCartLoading(true);
    void fetchCart(buyerSession.accessToken)
      .then((res) => {
        if (!cancelled) setCart(res);
      })
      .catch(() => {
        if (!cancelled) setCart(null);
      })
      .finally(() => {
        if (!cancelled) setCartLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [buyerSession?.accessToken]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    setActiveImgIdx(0);
    setFailedImages([]);
    setQuantity(1);
    setActionNotice(null);
  }, [productId]);

  useEffect(() => {
    let cancelled = false;
    setLoading((prev) => (product?.id === productId ? prev : true));

    void fetchPublicProductById(productId).then((fetched) => {
      if (cancelled) return;
      setProduct(fetched);
      if (fetched) {
        setSelectedSkuId((curr) => {
          if (curr && fetched.variants.some((v) => v.id === curr)) return curr;
          return fetched.variants.find((v) => v.stock > 0)?.id ?? fetched.variants[0]?.id ?? '';
        });
      } else {
        setProduct(null);
        setRelatedProducts([]);
        setShopInfo(null);
      }
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [productId]);

  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    void Promise.all([
      fetchPublicCatalog({ category: product.category }),
      fetchPublicShops(),
    ]).then(([catRes, shops]) => {
      if (cancelled) return;
      setRelatedProducts(
        catRes.products.filter((p) => p.id !== product.id).slice(0, 4),
      );
      setShopInfo(shops.find((s) => s.shopId === product.shopId) ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [product?.id, product?.category, product?.shopId]);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    return [...new Set((product.images ?? []).filter((img) => img.trim().length > 0))];
  }, [product]);

  const selectedSku = useMemo(() => {
    if (!product) return null;
    return (
      product.variants.find((v) => v.id === selectedSkuId) ??
      product.variants[0] ??
      null
    );
  }, [product, selectedSkuId]);

  const priceRange = useMemo(() => {
    if (!product || product.variants.length === 0) return { min: 0, max: 0 };
    const prices = product.variants.map((v) => v.sellingPrice);
    return { min: Math.min(...prices), max: Math.max(...prices) };
  }, [product]);

  const verifiedReviewCount = product?.reviewSummary?.reviewCount ?? 0;
  const reviewCount = loadedReviewTotal?.productId === product?.id
    ? (loadedReviewTotal?.total ?? verifiedReviewCount)
    : verifiedReviewCount;
  const trustRating =
    product?.reviewSummary?.trustWeightedRating ??
    product?.reviewSummary?.avgRating ??
    0;
  const maxStock = selectedSku?.stock ?? 0;
  const productPrice = selectedSku?.sellingPrice ?? 0;
  const canPurchase = productPrice > 0 && maxStock > 0;

  const quickAskChips = useMemo(() => {
    if (!product) return [];
    const name = product.name;
    if (product.category === 'FASHION') {
      return [
        {
          label: '1m72 65kg mặc size nào?',
          prompt: `Mình cao 1m72 nặng 65kg thì "${name}" nên chọn size nào để mặc chuẩn dáng nhất?`,
        },
        {
          label: 'Khách chê điểm gì nhiều nhất?',
          prompt: `Tổng hợp giúp mình khách mua "${name}" khen gì và chê điểm gì nhiều nhất, có đánh giá nghi ảo không?`,
        },
        {
          label: 'Phối đồ gì hợp mẫu này?',
          prompt: `Gợi ý cách phối đồ đẹp với "${name}" cùng các sản phẩm đang bán trên MIXI giúp mình.`,
        },
      ];
    }
    if (product.category === 'SKINCARE') {
      return [
        {
          label: 'Da nhạy cảm dùng được không?',
          prompt: `"${name}" có dùng được cho da nhạy cảm hoặc da dầu mụn không, khách mua thật có ai bị kích ứng không?`,
        },
        {
          label: 'Khách khen & chê điểm gì nhất?',
          prompt: `Tổng hợp giúp mình khách mua "${name}" khen và chê điểm gì nhiều nhất, độ tin cậy đánh giá thế nào?`,
        },
        {
          label: 'Kết hợp routine thế nào?',
          prompt: `Gợi ý chu trình skincare kết hợp cùng "${name}" với các sản phẩm chính hãng trên MIXI.`,
        },
      ];
    }
    return [
      {
        label: 'Màu này có kén da không?',
        prompt: `"${name}" lên môi thực tế có kén tông da hay làm khô môi không?`,
      },
      {
        label: 'Độ bám màu & chất son sao?',
        prompt: `Khách mua thật đánh giá độ bám màu, chất son và mùi hương của "${name}" như thế nào?`,
      },
      {
        label: 'So sánh với mẫu son tương tự',
        prompt: `So sánh "${name}" với 2 mẫu son tương tự đang bán chạy trên MIXI giúp mình.`,
      },
    ];
  }, [product]);

  const askAiDirectly = (prompt: string) => {
    setAiPrompt(undefined);
    setAiAutoPrompt({ id: Date.now(), text: prompt });
    setAiDrawerOpen(true);
  };

  const executeAddToCart = async (
    token: string,
    buyNow: boolean,
  ) => {
    if (!product || !selectedSku || !canPurchase) return;
    if (buyNow) {
      const search = new URLSearchParams({ product: product.id, variant: selectedSku.id, quantity: String(quantity) });
      navigate('/checkout?' + search);
      return;
    }
    setAddingToCart(true);
    setActionNotice(null);
    try {
      const updatedCart = await addCartItem(token, {
        productId: product.id,
        variantId: selectedSku.id,
        quantity,
      });
      setCart(updatedCart);
      setActionNotice(
        `Đã thêm ${quantity}x "${product.name}" (${selectedSku.skuCode}) vào giỏ hàng!`,
      );
      setCartDrawerOpen(true);
    } catch (err) {
      setActionNotice(
        err instanceof Error ? err.message : 'Không thêm được vào giỏ hàng.',
      );
    } finally {
      setAddingToCart(false);
    }
  };

  const handleAddToCart = (buyNow = false) => {
    if (!product || !selectedSku || !canPurchase) return;
    if (!buyerSession?.accessToken) {
      const targetUrl = buyNow
        ? `/checkout?${new URLSearchParams({
            product: product.id,
            variant: selectedSku.id,
            quantity: String(quantity),
          }).toString()}`
        : `${location.pathname}${location.search}`;
      navigate(
        `/login?redirect=${encodeURIComponent(targetUrl)}&reason=${encodeURIComponent(
          'Đăng nhập tài khoản Người mua để thêm sản phẩm vào giỏ hàng và thanh toán.',
        )}`,
      );
      return;
    }
    void executeAddToCart(buyerSession.accessToken, buyNow);
  };

  const handleShare = () => {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(window.location.href);
      setActionNotice('Đã sao chép liên kết sản phẩm!');
    }
  };

  if (loading && !product) {
    return (
      <div className="pdp-shell">
        <div className="container pdp-loading-box">
          Đang tải chi tiết sản phẩm...
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="pdp-shell">
        <div className="container pdp-not-found">
          <h2>Sản phẩm hiện không còn khả dụng</h2>
          <p>
            Sản phẩm này hoặc gian hàng có thể đã bị tạm gỡ, hạn chế bán hoặc
            ngừng kinh doanh. Các đơn hàng bạn đã đặt trước đó vẫn xem và xử lý
            bình thường trong mục Đơn mua.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/" className="pdp-back-btn">
              <ArrowLeft size={16} weight="bold" />
              <span>Quay lại MIXI</span>
            </Link>
            <Link to="/orders" className="pdp-back-btn">
              <Package size={16} weight="bold" />
              <span>Xem Đơn mua của tôi</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const activePhoto = galleryImages[activeImgIdx];
  const shopPath = buildShopPath(shopInfo ?? product);
  const shopPolicy = (shopInfo?.policyAndPromotions || product.policyAndPromotions)?.trim();

  return (
    <div className="pdp-shell pdp-shopper" ref={pdpRootRef}>
      <header className="pdp-store-header">
        <div className="container pdp-store-header-inner">
          <Link to="/" className="brand-logo-btn" aria-label="MIXI, trang chủ">
            <ZendoLogo size="md" />
          </Link>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <ThemeToggleButton compact />
            <Link to="/cart" className="pdp-header-cart">
              <ShoppingCartSimple size={20} aria-hidden="true" />
              Giỏ hàng{cart?.totalItems ? ` (${cart.totalItems})` : ''}
            </Link>
          </div>
        </div>
      </header>

      <main className="container pdp-main">
        <nav className="pdp-breadcrumb" aria-label="Đường dẫn danh mục">
          <Link to="/">Trang chủ</Link>
          {product.categoryPath && product.categoryPath.length > 0 ? (
            <>
              {product.categoryPath.slice(0, 2).map((crumb, idx) => {
                const search = new URLSearchParams({ categorySlug: resolveRootCategorySlug(product) });
                if (idx !== 0) search.set('subCategory', product.subCategory || crumb);
                return (
                  <span key={crumb} className="pdp-breadcrumb-seg">
                    <CaretRight size={13} aria-hidden="true" />
                    <Link to={'/?' + search}>{crumb}</Link>
                  </span>
                );
              })}
            </>
          ) : (
            <>
              <CaretRight size={13} aria-hidden="true" />
              <Link to={`/?category=${product.category}`}>
                {CATEGORY_LABELS[product.category]}
              </Link>
            </>
          )}
        </nav>

        <section className="pdp-card pdp-hero-grid">
          <div className="pdp-gallery-col">
            <div className="pdp-main-photo-wrap">
              {activePhoto && !failedImages.includes(activePhoto) ? (
                <img src={activePhoto} alt={product.name} className="pdp-main-photo"
                  onError={() => setFailedImages((failed) => [...failed, activePhoto])} />
              ) : (
                <div className="pdp-no-photo"><ImageSquare size={32} aria-hidden="true" /> Ảnh chưa khả dụng</div>
              )}
            </div>

            {galleryImages.length > 1 && <div className="pdp-thumbs-row">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  className={`pdp-thumb-btn ${idx === activeImgIdx ? 'is-active' : ''}`}
                  onClick={() => setActiveImgIdx(idx)}
                  aria-label={`Xem ảnh ${idx + 1}`}
                  aria-pressed={idx === activeImgIdx}
                >
                  <img src={imgUrl} alt="" />
                </button>
              ))}
            </div>}

            <div className="pdp-social-row">
              <button type="button" className="pdp-social-btn" onClick={handleShare}>
                <ShareNetwork size={17} weight="duotone" aria-hidden="true" />
                <span>Chia sẻ</span>
              </button>
              <span className="pdp-social-divider" aria-hidden="true" />
              <button
                type="button"
                className={`pdp-social-btn ${isFavorite ? 'is-liked' : ''}`}
                onClick={() => setIsFavorite((prev) => !prev)}
              >
                <Heart
                  size={18}
                  weight={isFavorite ? 'fill' : 'regular'}
                  aria-hidden="true"
                />
                <span>{isFavorite ? 'Đã thích' : 'Yêu thích'}</span>
              </button>
              <span className="pdp-social-divider" aria-hidden="true" />
              <button
                type="button"
                className={`pdp-social-btn ${isCompared(product.id) ? 'is-liked' : ''}`}
                onClick={() => {
                  const res = toggleCompare(product);
                  setCompareNotice(res.message);
                }}
              >
                <Scales
                  size={17}
                  weight={isCompared(product.id) ? 'fill' : 'duotone'}
                  aria-hidden="true"
                />
                <span>{isCompared(product.id) ? 'Đã chọn so sánh' : '+ So sánh'}</span>
              </button>
            </div>
          </div>

          <div className="pdp-info-col">
            <div className="pdp-title-wrap">
              <Heading level={1} className="pdp-title">{product.name}</Heading>
            </div>

            <div className="pdp-stats-bar">
              <Link to={shopPath} className="pdp-shop-link">{product.shopName}</Link>
              {reviewCount > 0 && (
                <button type="button" className="pdp-stat-link" onClick={() =>
                  reviewsAnchorRef.current?.scrollIntoView({ behavior: 'smooth' })
                }>
                  {trustRating > 0 && (
                    <>
                      <Star size={15} weight="fill" className="pdp-rating-icon" aria-hidden="true" />
                      <strong>{trustRating.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} sao</strong>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span>{reviewCount} đánh giá</span>
                </button>
              )}
            </div>

            {product.activeCampaignDeal && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  flexWrap: 'wrap',
                  padding: '9px 14px',
                  borderRadius: 10,
                  background: 'linear-gradient(90deg, #1e3a8a 0%, #2563eb 100%)',
                  color: '#fff',
                  fontSize: 12.5,
                  marginBottom: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ padding: '2px 8px', borderRadius: 999, background: '#dbeafe', color: '#1e3a8a', fontWeight: 800, fontSize: 11 }}>
                    {product.activeCampaignDeal.campaignBadge}
                  </span>
                  <strong>{product.activeCampaignDeal.slotLabel}</strong>
                  <span style={{ opacity: 0.88 }}>
                    · Đã bán {product.activeCampaignDeal.soldCount}/{product.activeCampaignDeal.quotaLimit} suất
                  </span>
                </div>
                <Link
                  to={`/campaigns/${encodeURIComponent(product.activeCampaignDeal.campaignSlug)}`}
                  style={{ color: '#dbeafe', fontWeight: 700, textDecoration: 'underline', fontSize: 12 }}
                >
                  Xem trang chiến dịch →
                </Link>
              </div>
            )}

            <div className="pdp-price-box" aria-live="polite">
              <div className="pdp-price-amount" style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                {product.activeCampaignDeal ? (
                  <>
                    <span>{formatVnd(product.activeCampaignDeal.campaignPrice)}</span>
                    <s style={{ fontSize: '0.92rem', color: '#64748b', fontWeight: 500 }}>
                      {formatVnd(product.activeCampaignDeal.originalPrice)}
                    </s>
                    <span
                      style={{
                        fontSize: '0.78rem',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: 6,
                        background: '#eff6ff',
                        color: '#1d4ed8',
                      }}
                    >
                      -{product.activeCampaignDeal.discountPct}%
                    </span>
                  </>
                ) : productPrice > 0 ? (
                  formatVnd(productPrice)
                ) : (
                  'Chưa có giá'
                )}
              </div>
            </div>

            <div className="pdp-meta-rows">
              <div className="pdp-meta-row is-align-top">
                <span className="pdp-meta-label">Phân loại</span>
                <div className="pdp-variants-wrap">
                  {product.variants.map((variant) => {
                    const isSelected = selectedSku?.id === variant.id;
                    const swatch = resolveColorSwatch(variant.attributes);
                    const outOfStock = variant.stock <= 0;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        disabled={outOfStock}
                        aria-pressed={isSelected}
                        className={`pdp-variant-btn ${isSelected ? 'is-selected' : ''} ${outOfStock ? 'is-disabled' : ''}`}
                        onClick={() => {
                          setSelectedSkuId(variant.id);
                          setQuantity(1);
                        }}
                      >
                        {swatch && (
                          <span
                            className="pdp-swatch-dot"
                            style={{ backgroundColor: swatch }}
                            aria-hidden="true"
                          />
                        )}
                        <span>{formatAttributes(variant.attributes)}</span>
                        {isSelected && (
                          <span className="pdp-variant-tick" aria-hidden="true">
                            <Check size={10} weight="bold" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sprint 3 DAC-29 (`D-044`): 2-State Smart Fit / Skin Shield */}
              <div className="pdp-shield-slot">
                <SkuShieldCard product={product} />
              </div>

              {/* Quick-Ask AI Chips (1-Click Contextual Inquiry) */}
              {quickAskChips.length > 0 && (
                <div className="pdp-quick-ask" role="group" aria-label="Hỏi nhanh Trợ lý AI về sản phẩm này">
                  <span className="pdp-quick-ask-label">
                    <Sparkle size={13} weight="fill" aria-hidden="true" />
                    <span>Hỏi nhanh AI:</span>
                  </span>
                  <div className="pdp-quick-ask-chips">
                    {quickAskChips.map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        className="pdp-quick-ask-chip"
                        onClick={() => askAiDirectly(chip.prompt)}
                      >
                        <span>{chip.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quantity Stepper */}
              <div className="pdp-meta-row">
                <span className="pdp-meta-label">Số lượng</span>
                <div className="pdp-qty-wrap">
                  <div className="pdp-qty-stepper">
                    <button
                      type="button"
                      aria-label="Giảm số lượng"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      disabled={quantity <= 1}
                    >
                      <Minus size={14} weight="bold" />
                    </button>
                    <input
                      type="text"
                      readOnly
                      value={quantity}
                      aria-label="Số lượng mua"
                    />
                    <button
                      type="button"
                      aria-label="Tăng số lượng"
                      onClick={() =>
                        setQuantity((q) => Math.min(Math.max(1, maxStock), q + 1))
                      }
                      disabled={quantity >= maxStock}
                    >
                      <Plus size={14} weight="bold" />
                    </button>
                  </div>
                  <span className="pdp-stock-hint">
                    {maxStock > 0
                      ? `${maxStock} sản phẩm có sẵn`
                      : 'Tạm hết hàng'}
                  </span>
                </div>
              </div>
            </div>

            <div className="pdp-purchase-actions">
              {actionNotice && <div className="pdp-action-toast" role="status">{actionNotice}</div>}
              <p className="pdp-purchase-summary">
                {productPrice > 0 && <strong>{formatVnd(productPrice)}</strong>}
                <span>{canPurchase && selectedSku ? formatAttributes(selectedSku.attributes) :
                  maxStock > 0 ? 'Chưa có giá' : 'Tạm hết hàng'}</span>
              </p>
              <div className="pdp-cta-row">
              <button
                type="button"
                className="pdp-btn-cart"
                disabled={addingToCart || !canPurchase}
                onClick={() => handleAddToCart(false)}
              >
                <ShoppingCartSimple size={20} weight="duotone" aria-hidden="true" />
                <span>{addingToCart ? 'Đang thêm...' : 'Thêm vào giỏ'}</span>
              </button>

              <button
                type="button"
                className="pdp-btn-buy"
                disabled={addingToCart || !canPurchase}
                onClick={() => handleAddToCart(true)}
              >
                <span>Mua ngay</span>
              </button>

              </div>
            </div>

            <div className="pdp-assisted-actions">
              <button
                type="button"
                className="pdp-btn-ai"
                onClick={() => {
                  setAiPrompt(
                    `Hãy tư vấn giúp mình về "${product.name}" (chọn phân loại phù hợp, đánh giá thực tế và khuyến mãi)?`,
                  );
                  setAiDrawerOpen(true);
                }}
              >
                <Sparkle size={18} weight="fill" aria-hidden="true" />
                <span>Tư vấn sản phẩm</span>
              </button>

              {product.category === 'FASHION' && galleryImages.length > 0 && (
                <button
                  type="button"
                  className="pdp-tryon-btn"
                  onClick={() => navigate(`/try-on?productId=${encodeURIComponent(product.id)}`)}
                >
                  <TShirt size={18} weight="duotone" aria-hidden="true" />
                  <span>Mặc thử AI</span>
                </button>
              )}
            </div>
          </div>
        </section>

        <ProductEditorialDetails
          product={product}
          selectedSku={selectedSku}
          galleryImages={galleryImages}
          onAskAi={askAiDirectly}
        />

        <section className="pdp-card pdp-delivery" aria-labelledby="pdp-delivery-title">
          <Heading level={2} id="pdp-delivery-title" className="pdp-content-title">
            <Truck weight="duotone" aria-hidden="true" />
            Giao hàng và đổi trả
          </Heading>
          <ul className="pdp-delivery-grid" role="list">
            <li>
              <h3>Vận chuyển</h3>
              <p>Phí vận chuyển được tính theo địa chỉ khi thanh toán.</p>
            </li>
            {shopPolicy && (
              <li>
                <h3><ShieldCheck weight="duotone" aria-hidden="true" /> Chính sách của gian hàng</h3>
                <p>{shopPolicy}</p>
              </li>
            )}
          </ul>
          <Link to={shopPath} className="pdp-shop-link">
            <Storefront size="1.1em" weight="duotone" aria-hidden="true" />
            Xem gian hàng
            <ArrowRight size="1em" aria-hidden="true" />
          </Link>
        </section>

        <section className="pdp-card pdp-reviews-card" ref={reviewsAnchorRef}>
          <ProductTrustRadarCard
            productId={product.id}
            productName={product.name}
            shopName={product.shopName}
            category={product.category}
            initialSummary={product.reviewSummary}
            onReviewTotal={setLoadedReviewTotal}
            onAskAiAboutReviews={askAiDirectly}
          />
        </section>

        {relatedProducts.length > 0 && (
          <section className="pdp-related-section" aria-labelledby="pdp-related-title">
            <Heading level={2} id="pdp-related-title" className="pdp-content-title pdp-related-title">
              <SquaresFour weight="duotone" aria-hidden="true" />
              Sản phẩm tương tự
            </Heading>
            <div className="pdp-related-grid">
              {relatedProducts.map((item) => {
                const minPrice =
                  item.variants.length > 0
                    ? Math.min(...item.variants.map((v) => v.sellingPrice))
                    : 0;
                const itemTrust = item.reviewSummary?.trustScorePercent;
                return (
                  <Link
                    key={item.id}
                    to={`/products/${item.id}`}
                    state={{ product: item }}
                    className="pdp-related-card"
                  >
                    <div className="pdp-related-img-wrap">
                      <img src={getProductImageUrl(item)} alt={item.name} loading="lazy" decoding="async" />
                    </div>
                    <div className="pdp-related-body">
                      <div className="pdp-related-name">{item.name}</div>
                      <div className="pdp-related-footer">
                        <strong className="pdp-related-price">
                          {formatVnd(minPrice)}
                        </strong>
                        {typeof itemTrust === 'number' && (
                          <span className="pdp-related-trust" aria-label={`Điểm tin cậy ${itemTrust}%`}>
                            <ShieldCheck size="1.1em" weight="duotone" aria-hidden="true" /> {itemTrust}%
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </main>

      <BuyerAiDrawer
        open={aiDrawerOpen}
        onClose={() => setAiDrawerOpen(false)}
        activeShop={shopInfo}
        focusedProduct={product}
        initialPrompt={aiPrompt}
        autoSendPrompt={aiAutoPrompt}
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
          setActionNotice(`Đã thêm "${card.name}" vào giỏ hàng từ Trợ lý MIXI!`);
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
          navigate(
            `/login?redirect=${encodeURIComponent(`${location.pathname}${location.search}`)}&reason=${encodeURIComponent('Đăng nhập tài khoản Người mua để mở giỏ hàng của bạn.')}`,
          );
        }}
      />

      <BuyerAuthModal
        open={authModalOpen}
        showDemoLogin={false}
        reason={authReason}
        onClose={() => {
          setAuthModalOpen(false);
          setPendingBuyNow(null);
        }}
        onSuccess={(session) => {
          setBuyerSession(session);
          setAuthModalOpen(false);
          setAuthReason(null);
          if (pendingBuyNow !== null) {
            const flag = pendingBuyNow;
            setPendingBuyNow(null);
            void executeAddToCart(session.accessToken, flag);
          }
        }}
      />

      <CompareFloatingBar
        notice={compareNotice}
        onDismissNotice={() => setCompareNotice(null)}
      />
    </div>
  );
}
