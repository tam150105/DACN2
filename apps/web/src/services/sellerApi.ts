import {
  ProductCategory,
  ProductReviewSummaryDto,
  SPRINT3_ASPECT_LABELS_VI,
  TargetGender,
} from './catalogApi';
import { SellerOrderDto } from './sellerOrderApi';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api/v1';

const AI_BASE_URL =
  import.meta.env.VITE_AI_BASE_URL?.replace(/\/+$/, '') ||
  `${API_BASE_URL}/ai`;

export interface AuthUserDto {
  id: string;
  email: string;
  fullName: string;
  role: 'BUYER' | 'SELLER' | 'ADMIN';
  shopId: string | null;
}

export interface AuthSession {
  accessToken: string;
  user: AuthUserDto;
}

export interface ShopVoucherDto {
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  maxDiscount?: number | null;
  minOrderValue: number;
  expiresAt?: string | null;
  isActive: boolean;
}

export type StorefrontBlockType =
  | 'HERO_BANNER'
  | 'PRODUCT_COLLECTION'
  | 'LOOKBOOK_GRID'
  | 'PROMO_HIGHLIGHT'
  | 'BRAND_STORY'
  | 'PRODUCT_SPOTLIGHT'
  | 'SHOP_THE_LOOK'
  | 'FLASH_DEAL'
  | 'SEASONAL_CAMPAIGN'
  | 'CUSTOM_HTML';

export type SeasonKey =
  | 'NOEL'
  | 'TET'
  | 'HALLOWEEN'
  | 'SUMMER'
  | 'BLACK_FRIDAY'
  | 'CUSTOM';

export interface CampaignVoucherTicketDto {
  code: string;
  title: string;
  discountLabel: string;
  conditionLabel: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  minOrderValue: number;
  maxDiscountVnd?: number | null;
}

export interface BrandHarmonyPaletteDto {
  accentColor: string;
  surfaceTint?: string;
  borderTone?: string;
  badgeLabel: string;
  ornamentStyle:
    | 'NORDIC_PINE'
    | 'CLINICAL_FROST'
    | 'VELVET_HOLIDAY'
    | 'TET_BLOSSOM'
    | 'HALLOWEEN_AMBER'
    | 'SUMMER_BREEZE'
    | 'MINIMAL_DROP'
    | 'CYBER_STAGE';
  stageBgFrom?: string;
  stageBgTo?: string;
  spotlightGlow?: string;
  textOnStage?: string;
  textOnAccent?: string;
  contrastRatioNote?: string;
}

export interface SeasonalCampaignShowcaseDto {
  seasonKey: SeasonKey;
  customSeasonLabel?: string | null;
  campaignTitle: string;
  campaignSubtitle: string;
  heroBannerImageUrl?: string | null;
  heroBannerOverlayText?: boolean;
  brandHarmonyPalette: BrandHarmonyPaletteDto;
  countdownEndsAt?: string | null;
  dateRangeLabel?: string;
  ribbonText?: string;
  navTabLabel?: string;
  navTabBadge?: string;
  couponStripTitle?: string;
  voucherTickets?: CampaignVoucherTicketDto[];
  marqueeItems?: string[];
  dealGridHeadline?: string;
  aovPairingHint?: string;
  voucherCode: string;
  voucherTitle?: string;
  voucherDiscountLabel?: string;
  voucherMinOrderVnd?: number;
  topPodiumProductIds?: string[];
  mainProductIds: string[];
  boosterProductIds: string[];
  stopLossMinStock?: number;
  eligibleSkuCodes?: Record<string, string[]>;
}

export interface StorefrontHeroSlideDto {
  imageUrl: string;
  headline: string;
  caption: string;
  ctaLabel: string;
  targetProductId?: string | null;
  targetSubCategory?: string | null;
}

export interface StorefrontLookbookTileDto {
  imageUrl: string;
  label: string;
  targetSubCategory?: string | null;
}

export interface StorefrontLookHotspotDto {
  id: string;
  xPercent: number;
  yPercent: number;
  productId: string;
  label?: string | null;
}

export interface StorefrontBlockDto {
  id: string;
  type: StorefrontBlockType;
  enabled: boolean;
  title?: string | null;
  subtitle?: string | null;
  width?: 'CONTENT' | 'FULL';
  slides?: StorefrontHeroSlideDto[];
  selectionMode?: 'MANUAL' | 'TOP_TRUSTED' | 'BEST_PRICE' | 'NEWEST';
  productIds?: string[];
  limit?: number;
  columns?: 2 | 3 | 4;
  displayStyle?: 'GRID' | 'CAROUSEL';
  cardStyle?: 'ELEVATED' | 'GLASS' | 'MINIMAL';
  tiles?: StorefrontLookbookTileDto[];
  storyImageUrl?: string | null;
  storyBody?: string | null;
  highlights?: string[];
  spotlightProductId?: string | null;
  badgeText?: string | null;
  ctaLabel?: string | null;
  customNote?: string | null;
  lookImageUrl?: string | null;
  hotspots?: StorefrontLookHotspotDto[];
  endsAt?: string | null;
  discountHeadline?: string | null;
  seasonalShowcase?: SeasonalCampaignShowcaseDto | null;
  htmlContent?: string | null;
}

export type StorefrontAtmosphereEffect =
  | 'NONE'
  | 'SNOW'
  | 'SAKURA_TET'
  | 'SPARKLE'
  | 'AURORA';

export type StorefrontMotionPreset =
  | 'NONE'
  | 'REVEAL_FLOAT'
  | 'SHIMMER_GLOW';

export type StorefrontFontPreset =
  | 'MODERN'
  | 'LUXURY_SERIF'
  | 'STREETWEAR'
  | 'SOFT_BEAUTY';

export interface StorefrontPageStyleDto {
  contentWidth: 'COMPACT' | 'STANDARD' | 'WIDE' | 'FULL';
  backgroundColor: string;
  backgroundGradient?: string;
  backgroundImageUrl?: string;
  backgroundFit?: 'COVER' | 'CONTAIN';
  backgroundOverlayOpacity?: number;
  backgroundParallax?: boolean;
  surfaceColor: string;
  glassmorphism?: boolean;
  fontPreset?: StorefrontFontPreset;
  patternPreset?: 'NONE' | 'DOTS' | 'GRID';
  effectPreset?: 'NONE' | 'FADE' | 'FLOAT' | 'GLOW';
  atmosphereEffect?: StorefrontAtmosphereEffect;
  motionPreset?: StorefrontMotionPreset;
  marqueeEnabled?: boolean;
  marqueeText?: string;
  marqueeBgColor?: string;
  sectionGap: number;
  sidePadding: number;
  cornerRadius: number;
  coverHeight: number;
}

export type StorefrontCompositionNode =
  | { type: 'BLOCK'; blockId: string; variant?: 'PLAIN' | 'CARD' | 'SPLIT' }
  | { type: 'ROW'; columns: 2 | 3; children: StorefrontCompositionNode[] }
  | { type: 'EDITORIAL'; eyebrow?: string; title: string; body?: string; align?: 'LEFT' | 'CENTER' };

export interface StorefrontLayoutDto {
  version: number;
  publishedAt?: string | null;
  blocks: StorefrontBlockDto[];
  pageStyle?: StorefrontPageStyleDto;
  customCss?: string;
  composition?: StorefrontCompositionNode[];
}

export interface SellerShippingChannelsDto {
  standardEnabled: boolean;
  expressEnabled: boolean;
}

export interface SellerPickupAddressDto {
  fullName?: string;
  phone?: string;
  addressLine: string;
  province: string;
  district?: string;
  ward?: string;
  lat?: number | null;
  lng?: number | null;
}

export interface SellerShopDto {
  id: string;
  ownerId?: string;
  name: string;
  description: string | null;
  policyAndPromotions: string;
  logoUrl?: string | null;
  coverUrl?: string | null;
  themeColor?: string;
  contactPhone?: string | null;
  shippingChannels?: SellerShippingChannelsDto;
  pickupAddress?: SellerPickupAddressDto | null;
  vouchers?: ShopVoucherDto[];
  storefrontLayout?: StorefrontLayoutDto | null;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';
}

export interface SellerSkuDto {
  id?: string;
  skuCode: string;
  attributes: Record<string, string>;
  sellingPrice: number;
  stock: number;
  version?: number;
}

export interface SellerPackageDimensionsDto {
  lengthCm: number;
  widthCm: number;
  heightCm: number;
}

export interface SellerProductDto {
  id: string;
  shopId: string;
  shopName: string;
  category: ProductCategory;
  targetGender?: TargetGender;
  subCategory?: string | null;
  categoryPath?: string[];
  name: string;
  description: string;
  images?: string[];
  weightGrams?: number;
  packageDimensions?: SellerPackageDimensionsDto | null;
  policyAndPromotions: string;
  reviewSummary?: ProductReviewSummaryDto;
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
  variants: SellerSkuDto[];
}

export interface SellerMediaUploadResponseDto {
  url: string;
  key: string;
  contentType: string;
  sizeBytes: number;
}

export interface SellerDashboardOverviewDto {
  shopId: string;
  shopName: string;
  days: number;
  todoCounts: {
    pendingConfirmOrders: number;
    readyToShipOrders: number;
    shippingOrders: number;
    cancelledOrders: number;
    outOfStockProducts: number;
    lowStockProducts: number;
    warningShieldProducts: number;
    unrepliedReviews: number;
  };
  kpis: {
    grossRevenueVnd: number;
    totalOrders: number;
    completedOrders: number;
    avgOrderValueVnd: number;
    completionRatePercent: number;
    avgTrustRating: number;
    avgTrustScorePercent: number;
    activeProducts: number;
  };
  finance: {
    settledRevenueVnd: number;
    pendingSettlementVnd: number;
    codRevenueVnd: number;
    vnpayRevenueVnd: number;
    recentTransactions: Array<{
      orderId: string;
      orderCode: string;
      createdAt: string;
      paymentMethod: string;
      paymentStatus: string;
      orderStatus: string;
      goodsSubtotal: number;
      shippingFee: number;
      grandTotal: number;
      settlementState: 'SETTLED' | 'PENDING' | 'CANCELLED';
    }>;
  };
  operationalHealth: {
    grade: 'EXCELLENT' | 'GOOD' | 'NEEDS_ATTENTION';
    cancelRatePercent: number;
    replyRatePercent: number;
    warningShieldCount: number;
    avgTrustScorePercent: number;
    notes: string[];
  };
  dailySeries: Array<{
    date: string;
    revenueVnd: number;
    orderCount: number;
  }>;
  topProducts: Array<{
    productId: string;
    name: string;
    imageUrl: string | null;
    soldQty: number;
    revenueVnd: number;
    totalStock: number;
    trustRating: number;
  }>;
  source: 'api' | 'computed';
}

export interface SellerReviewAspectDto {
  aspect: string;
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
}

export interface SellerReviewItemDto {
  id: string;
  productId: string;
  productName: string;
  productImageUrl: string | null;
  category: ProductCategory;
  skuCode: string;
  buyerDisplayName: string;
  rating: number;
  content: string;
  createdAt: string;
  aiSummary?: {
    aspects: SellerReviewAspectDto[];
    credibilityWeight: number;
    isSuspicious: boolean;
    suspicionReasons?: string[];
  };
  sellerReply?: {
    draftText?: string | null;
    publishedText?: string | null;
    repliedAt?: string | null;
  };
}

export interface SellerReviewListResponseDto {
  total: number;
  unrepliedCount: number;
  suspiciousCount: number;
  items: SellerReviewItemDto[];
  source?: 'api' | 'fallback';
}

export interface SellerReviewReplyDraftResponseDto {
  reviewId: string;
  draftText: string;
  modelUsed: string;
  detectedAspects: SellerReviewAspectDto[];
}

export interface ShopDecorationResponseDto {
  shopId: string;
  themeColor: string;
  logoUrl: string | null;
  coverUrl: string | null;
  storefrontLayout: StorefrontLayoutDto;
}

const STORAGE_KEY = 'dacn2_seller_session';

export function loadSavedSession(): AuthSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthSession) : null;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession | null): void {
  if (!session) {
    localStorage.removeItem(STORAGE_KEY);
    return;
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

async function requestJson<T>(
  path: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (Array.isArray(body?.message) ? body.message.join(', ') : body?.message) ||
      `Lỗi HTTP ${res.status}`;
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return body as T;
}

export function isEndpointUnavailableError(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status;
  return (
    status === 404 ||
    status === 501 ||
    status === 502 ||
    status === 503 ||
    (err instanceof TypeError && /fetch/i.test(err.message))
  );
}

export function loginAccount(email: string, password: string): Promise<AuthSession> {
  return requestJson<AuthSession>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function registerSellerAccount(payload: {
  email: string;
  password: string;
  fullName: string;
  shopName: string;
}): Promise<AuthSession> {
  return requestJson<AuthSession>('/auth/register', {
    method: 'POST',
    body: JSON.stringify({ ...payload, role: 'SELLER' }),
  });
}

export function fetchMyShop(token: string): Promise<SellerShopDto | null> {
  return requestJson<SellerShopDto | null>('/seller/shops/me', { method: 'GET' }, token);
}

export function updateMyShop(
  token: string,
  payload: {
    name?: string;
    description?: string | null;
    policyAndPromotions?: string;
    logoUrl?: string | null;
    coverUrl?: string | null;
    themeColor?: string;
    contactPhone?: string | null;
    shippingChannels?: SellerShippingChannelsDto;
    pickupAddress?: SellerPickupAddressDto | null;
  },
): Promise<SellerShopDto> {
  return requestJson<SellerShopDto>(
    '/seller/shops/me',
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

export function fetchMyProducts(token: string): Promise<SellerProductDto[]> {
  return requestJson<SellerProductDto[]>('/seller/products', { method: 'GET' }, token);
}

export function createSellerProduct(
  token: string,
  payload: {
    category: ProductCategory;
    targetGender?: TargetGender;
    subCategory?: string;
    categoryPath?: string[];
    name: string;
    description: string;
    images?: string[];
    weightGrams?: number;
    packageDimensions?: SellerPackageDimensionsDto;
    status: 'ACTIVE' | 'INACTIVE';
    variants: SellerSkuDto[];
  },
): Promise<SellerProductDto> {
  return requestJson<SellerProductDto>(
    '/seller/products',
    { method: 'POST', body: JSON.stringify(payload) },
    token,
  );
}

export function updateSellerProduct(
  token: string,
  productId: string,
  payload: {
    category: ProductCategory;
    targetGender?: TargetGender;
    subCategory?: string;
    categoryPath?: string[];
    name: string;
    description: string;
    images?: string[];
    weightGrams?: number;
    packageDimensions?: SellerPackageDimensionsDto;
    status: 'ACTIVE' | 'INACTIVE';
    version: number;
    variants: SellerSkuDto[];
  },
): Promise<SellerProductDto> {
  return requestJson<SellerProductDto>(
    `/seller/products/${encodeURIComponent(productId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

/**
 * Sửa nhanh trạng thái / giá / tồn kho SKU (`DAC-39`), tự fallback sang `PUT /seller/products/:id` nếu Backend chưa bật patch endpoint.
 */
export async function quickUpdateSellerProduct(
  token: string,
  productId: string,
  payload: {
    status?: 'ACTIVE' | 'INACTIVE';
    variants?: Array<{ id: string; sellingPrice: number; stock: number }>;
  },
  fallbackProduct: SellerProductDto,
): Promise<SellerProductDto> {
  try {
    return await requestJson<SellerProductDto>(
      `/seller/products/${encodeURIComponent(productId)}/quick-update`,
      { method: 'PATCH', body: JSON.stringify(payload) },
      token,
    );
  } catch (err) {
    if (!isEndpointUnavailableError(err)) throw err;
    const nextVariants = fallbackProduct.variants.map((v) => {
      const patched = payload.variants?.find((item) => item.id === v.id);
      return patched
        ? { ...v, sellingPrice: patched.sellingPrice, stock: patched.stock }
        : v;
    });
    return updateSellerProduct(token, productId, {
      category: fallbackProduct.category,
      targetGender: fallbackProduct.targetGender,
      subCategory: fallbackProduct.subCategory ?? undefined,
      categoryPath: fallbackProduct.categoryPath,
      name: fallbackProduct.name,
      description: fallbackProduct.description,
      images: fallbackProduct.images,
      weightGrams: fallbackProduct.weightGrams,
      packageDimensions: fallbackProduct.packageDimensions ?? undefined,
      status: payload.status ?? fallbackProduct.status,
      version: fallbackProduct.version,
      variants: nextVariants,
    });
  }
}

/**
 * Upload ảnh trực tiếp lên Cloudflare R2 (`D-046`).
 */
export async function uploadSellerMedia(
  token: string,
  file: File,
  folder: 'products' | 'shops' | 'banners' = 'products',
): Promise<SellerMediaUploadResponseDto> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (file.type && !allowed.includes(file.type.toLowerCase())) {
    throw new Error('Chỉ hỗ trợ ảnh định dạng JPG, PNG hoặc WebP.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Kích thước ảnh vượt quá giới hạn tối đa 5MB.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('folder', folder);

  const res = await fetch(`${API_BASE_URL}/seller/media/upload`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      (Array.isArray(body?.message) ? body.message.join(', ') : body?.message) ||
      (res.status === 404
        ? 'API Upload R2 (/api/v1/seller/media/upload) chưa sẵn sàng trên Backend (DAC-31).'
        : `Upload ảnh thất bại (HTTP ${res.status})`);
    throw new Error(msg);
  }
  return body as SellerMediaUploadResponseDto;
}

export function publishShopDecoration(
  token: string,
  payload: {
    themeColor: string;
    logoUrl?: string | null;
    coverUrl?: string | null;
    blocks: StorefrontBlockDto[];
    pageStyle?: StorefrontPageStyleDto;
    customCss?: string;
    composition?: StorefrontCompositionNode[];
  },
): Promise<ShopDecorationResponseDto> {
  return requestJson<ShopDecorationResponseDto>(
    '/seller/shops/me/decoration',
    { method: 'PUT', body: JSON.stringify(payload) },
    token,
  );
}

export function buildVoucherPolicySummary(vouchers: ShopVoucherDto[]): string {
  const active = vouchers.filter((v) => v.isActive);
  if (active.length === 0) {
    return 'Shop hiện áp dụng chính sách đổi trả 7 ngày & miễn phí tư vấn sản phẩm chính hãng.';
  }
  const parts = active.map((v) => {
    const disc =
      v.discountType === 'PERCENT'
        ? `giảm ${v.discountValue}%${v.maxDiscount ? ` (tối đa ${new Intl.NumberFormat('vi-VN').format(v.maxDiscount)}đ)` : ''}`
        : `giảm ${new Intl.NumberFormat('vi-VN').format(v.discountValue)}đ`;
    const minOrd =
      v.minOrderValue > 0
        ? ` cho đơn từ ${new Intl.NumberFormat('vi-VN').format(v.minOrderValue)}đ`
        : '';
    return `Mã ${v.code} (${disc}${minOrd})`;
  });
  return `Ưu đãi Voucher đang áp dụng: ${parts.join('; ')}.`;
}

export function saveShopVouchers(
  token: string,
  vouchers: ShopVoucherDto[],
): Promise<{ vouchers: ShopVoucherDto[]; policyAndPromotions: string }> {
  return requestJson<{ vouchers: ShopVoucherDto[]; policyAndPromotions: string }>(
    '/seller/shops/me/vouchers',
    { method: 'PUT', body: JSON.stringify({ vouchers }) },
    token,
  );
}

/**
 * Lấy Tổng quan & Tài chính Kênh Người Bán (`DAC-38`).
 * Ưu tiên API `/seller/dashboard/overview`, fallback tổng hợp từ danh sách đơn & sản phẩm thật của shop nếu DAC-32 chưa bật.
 */
export async function fetchSellerDashboardOverview(
  token: string,
  days: 7 | 30,
  context: {
    shop: SellerShopDto | null;
    products: SellerProductDto[];
    orders: Array<{
      id: string;
      orderCode: string;
      createdAt: string;
      paymentMethod: string;
      paymentStatus: string;
      orderStatus: string;
      goodsSubtotal: number;
      shippingFee: number;
      grandTotal: number;
      items: Array<{
        productId: string;
        productName: string;
        imageUrl: string | null;
        quantity: number;
        unitSellingPrice: number;
      }>;
    }>;
    unrepliedReviewsCount?: number;
  },
): Promise<SellerDashboardOverviewDto> {
  try {
    const res = await requestJson<SellerDashboardOverviewDto>(
      `/seller/dashboard/overview?days=${days}`,
      { method: 'GET' },
      token,
    );
    return { ...res, source: 'api' };
  } catch (err) {
    if (!isEndpointUnavailableError(err)) throw err;

    const { shop, products, orders, unrepliedReviewsCount = 0 } = context;
    const now = new Date();
    const startMs = now.getTime() - (days - 1) * 24 * 60 * 60 * 1000;

    let pendingConfirmOrders = 0;
    let readyToShipOrders = 0;
    let shippingOrders = 0;
    let cancelledOrders = 0;
    let completedOrders = 0;

    let grossRevenueVnd = 0;
    let settledRevenueVnd = 0;
    let pendingSettlementVnd = 0;
    let codRevenueVnd = 0;
    let vnpayRevenueVnd = 0;

    const dayBuckets = new Map<string, { revenueVnd: number; orderCount: number }>();
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const key = d.toISOString().slice(0, 10);
      dayBuckets.set(key, { revenueVnd: 0, orderCount: 0 });
    }

    const soldMap = new Map<
      string,
      { name: string; imageUrl: string | null; soldQty: number; revenueVnd: number }
    >();

    for (const o of orders) {
      if (o.orderStatus === 'PENDING_CONFIRM') pendingConfirmOrders += 1;
      else if (o.orderStatus === 'CONFIRMED') readyToShipOrders += 1;
      else if (o.orderStatus === 'SHIPPING') shippingOrders += 1;
      else if (o.orderStatus === 'CANCELLED') cancelledOrders += 1;
      else if (o.orderStatus === 'COMPLETED') completedOrders += 1;

      const isNotCancelled = o.orderStatus !== 'CANCELLED';
      const createdMs = Date.parse(o.createdAt);
      const inRange = !Number.isNaN(createdMs) && createdMs >= startMs;

      if (isNotCancelled) {
        if (o.orderStatus === 'COMPLETED' || o.paymentStatus === 'PAID') {
          settledRevenueVnd += o.goodsSubtotal;
        } else {
          pendingSettlementVnd += o.goodsSubtotal;
        }
        if (o.paymentMethod === 'COD') {
          codRevenueVnd += o.goodsSubtotal;
        } else {
          vnpayRevenueVnd += o.goodsSubtotal;
        }
      }

      if (inRange && isNotCancelled) {
        grossRevenueVnd += o.goodsSubtotal;
        const dayKey = o.createdAt.slice(0, 10);
        const bucket = dayBuckets.get(dayKey);
        if (bucket) {
          bucket.revenueVnd += o.goodsSubtotal;
          bucket.orderCount += 1;
        }
        for (const item of o.items) {
          const prev = soldMap.get(item.productId) ?? {
            name: item.productName,
            imageUrl: item.imageUrl,
            soldQty: 0,
            revenueVnd: 0,
          };
          prev.soldQty += item.quantity;
          prev.revenueVnd += item.unitSellingPrice * item.quantity;
          soldMap.set(item.productId, prev);
        }
      }
    }

    let outOfStockProducts = 0;
    let lowStockProducts = 0;
    let warningShieldProducts = 0;
    let activeProducts = 0;
    let trustSum = 0;
    let trustCount = 0;
    let scoreSum = 0;
    let scoreCount = 0;

    for (const p of products) {
      if (p.status === 'ACTIVE') activeProducts += 1;
      const totalStock = p.variants.reduce((s, v) => s + v.stock, 0);
      if (totalStock === 0) outOfStockProducts += 1;
      else if (totalStock <= 5) lowStockProducts += 1;

      if (p.reviewSummary?.skuShield?.status === 'WARNING') {
        warningShieldProducts += 1;
      }
      if ((p.reviewSummary?.reviewCount ?? 0) > 0) {
        trustSum +=
          p.reviewSummary?.trustWeightedRating ?? p.reviewSummary?.avgRating ?? 0;
        trustCount += 1;
      }
      if (typeof p.reviewSummary?.trustScorePercent === 'number') {
        scoreSum += p.reviewSummary.trustScorePercent;
        scoreCount += 1;
      }
    }

    const totalOrders = orders.length;
    const validOrders = orders.filter((o) => o.orderStatus !== 'CANCELLED').length;
    const avgOrderValueVnd = validOrders > 0 ? Math.round(grossRevenueVnd / validOrders) : 0;
    const completionRatePercent =
      totalOrders > 0 ? Math.round((completedOrders / totalOrders) * 100) : 100;
    const cancelRatePercent =
      totalOrders > 0 ? Math.round((cancelledOrders / totalOrders) * 100) : 0;

    const avgTrustRating =
      trustCount > 0 ? Math.round((trustSum / trustCount) * 100) / 100 : 4.8;
    const avgTrustScorePercent =
      scoreCount > 0 ? Math.round(scoreSum / scoreCount) : 100;

    const topProducts = products
      .map((p) => {
        const sold = soldMap.get(p.id);
        return {
          productId: p.id,
          name: p.name,
          imageUrl: p.images?.[0] ?? sold?.imageUrl ?? null,
          soldQty: sold?.soldQty ?? 0,
          revenueVnd: sold?.revenueVnd ?? 0,
          totalStock: p.variants.reduce((s, v) => s + v.stock, 0),
          trustRating:
            p.reviewSummary?.trustWeightedRating ??
            p.reviewSummary?.avgRating ??
            0,
        };
      })
      .sort((a, b) => b.soldQty - a.soldQty || b.revenueVnd - a.revenueVnd)
      .slice(0, 5);

    const recentTransactions = orders.slice(0, 12).map((o) => ({
      orderId: o.id,
      orderCode: o.orderCode,
      createdAt: o.createdAt,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      orderStatus: o.orderStatus,
      goodsSubtotal: o.goodsSubtotal,
      shippingFee: o.shippingFee,
      grandTotal: o.grandTotal,
      settlementState: (o.orderStatus === 'CANCELLED'
        ? 'CANCELLED'
        : o.orderStatus === 'COMPLETED' || o.paymentStatus === 'PAID'
          ? 'SETTLED'
          : 'PENDING') as 'SETTLED' | 'PENDING' | 'CANCELLED',
    }));

    const grade: 'EXCELLENT' | 'GOOD' | 'NEEDS_ATTENTION' =
      cancelRatePercent <= 10 && warningShieldProducts === 0
        ? 'EXCELLENT'
        : cancelRatePercent <= 25
          ? 'GOOD'
          : 'NEEDS_ATTENTION';

    const notes: string[] = [];
    if (pendingConfirmOrders > 0) {
      notes.push(`Có ${pendingConfirmOrders} đơn đang chờ xác nhận trong khung xử lý nhanh.`);
    }
    if (outOfStockProducts > 0 || lowStockProducts > 0) {
      notes.push(
        `Lưu ý ${outOfStockProducts} SP hết hàng & ${lowStockProducts} SP tồn thấp (<=5).`,
      );
    }
    if (warningShieldProducts > 0) {
      notes.push(`Có ${warningShieldProducts} SP đang bật Khiên Vàng — nên phản hồi góp ý size/da.`);
    }
    if (notes.length === 0) {
      notes.push('Chỉ số vận hành & uy tín BamiBERT đang ở mức ổn định.');
    }

    return {
      shopId: shop?.id ?? '',
      shopName: shop?.name ?? 'Gian hàng của bạn',
      days,
      todoCounts: {
        pendingConfirmOrders,
        readyToShipOrders,
        shippingOrders,
        cancelledOrders,
        outOfStockProducts,
        lowStockProducts,
        warningShieldProducts,
        unrepliedReviews: unrepliedReviewsCount,
      },
      kpis: {
        grossRevenueVnd,
        totalOrders,
        completedOrders,
        avgOrderValueVnd,
        completionRatePercent,
        avgTrustRating,
        avgTrustScorePercent,
        activeProducts,
      },
      finance: {
        settledRevenueVnd,
        pendingSettlementVnd,
        codRevenueVnd,
        vnpayRevenueVnd,
        recentTransactions,
      },
      operationalHealth: {
        grade,
        cancelRatePercent,
        replyRatePercent: unrepliedReviewsCount === 0 ? 100 : 75,
        warningShieldCount: warningShieldProducts,
        avgTrustScorePercent,
        notes,
      },
      dailySeries: Array.from(dayBuckets.entries()).map(([date, vals]) => ({
        date,
        revenueVnd: vals.revenueVnd,
        orderCount: vals.orderCount,
      })),
      topProducts,
      source: 'computed',
    };
  }
}

export async function fetchSellerReviews(
  token: string,
  filters: {
    replyStatus?: 'all' | 'unreplied' | 'replied';
    rating?: number | null;
    suspiciousOnly?: boolean;
    productId?: string;
  },
  fallbackProducts: SellerProductDto[] = [],
): Promise<SellerReviewListResponseDto> {
  const qs = new URLSearchParams();
  if (filters.replyStatus) qs.set('replyStatus', filters.replyStatus);
  if (typeof filters.rating === 'number' && filters.rating > 0) {
    qs.set('rating', String(filters.rating));
  }
  if (filters.suspiciousOnly) qs.set('suspiciousOnly', 'true');
  if (filters.productId) qs.set('productId', filters.productId);
  const queryStr = qs.toString();

  try {
    const data = await requestJson<SellerReviewListResponseDto>(
      `/seller/reviews${queryStr ? `?${queryStr}` : ''}`,
      { method: 'GET' },
      token,
    );
    return { ...data, source: 'api' };
  } catch (err) {
    if (!isEndpointUnavailableError(err)) throw err;

    // Graceful fallback: read public reviews per shop product while DAC-33 endpoint is pending
    const aggregated: SellerReviewItemDto[] = [];
    for (const prod of fallbackProducts.slice(0, 10)) {
      if (filters.productId && prod.id !== filters.productId) continue;
      const revRes = await fetch(
        `${API_BASE_URL}/catalog/products/${encodeURIComponent(prod.id)}/reviews`,
      )
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null) as {
        items?: Array<{
          id: string;
          skuCode?: string;
          buyerDisplayName: string;
          rating: number;
          content: string;
          createdAt?: string;
          aiSummary?: SellerReviewItemDto['aiSummary'];
          sellerReply?: SellerReviewItemDto['sellerReply'];
        }>;
      } | null;

      for (const item of revRes?.items ?? []) {
        aggregated.push({
          id: item.id,
          productId: prod.id,
          productName: prod.name,
          productImageUrl: prod.images?.[0] ?? null,
          category: prod.category,
          skuCode: item.skuCode ?? prod.variants[0]?.skuCode ?? 'SKU',
          buyerDisplayName: item.buyerDisplayName,
          rating: item.rating,
          content: item.content,
          createdAt: item.createdAt ?? new Date().toISOString(),
          aiSummary: item.aiSummary,
          sellerReply: item.sellerReply,
        });
      }
    }

    const filtered = aggregated.filter((item) => {
      const hasReply = Boolean(item.sellerReply?.publishedText?.trim());
      if (filters.replyStatus === 'unreplied' && hasReply) return false;
      if (filters.replyStatus === 'replied' && !hasReply) return false;
      if (typeof filters.rating === 'number' && filters.rating > 0 && item.rating !== filters.rating) {
        return false;
      }
      if (filters.suspiciousOnly && !item.aiSummary?.isSuspicious) return false;
      return true;
    });

    return {
      total: filtered.length,
      unrepliedCount: aggregated.filter((i) => !i.sellerReply?.publishedText?.trim()).length,
      suspiciousCount: aggregated.filter((i) => i.aiSummary?.isSuspicious).length,
      items: filtered,
      source: 'fallback',
    };
  }
}

export async function requestSellerReviewReplyDraft(
  token: string,
  reviewId: string,
  fallbackContext?: {
    shopName: string;
    productName: string;
    category: ProductCategory;
    rating: number;
    reviewContent: string;
    buyerDisplayName: string;
    policyAndPromotions: string;
    aspects?: SellerReviewAspectDto[];
  },
): Promise<SellerReviewReplyDraftResponseDto> {
  try {
    return await requestJson<SellerReviewReplyDraftResponseDto>(
      `/seller/reviews/${encodeURIComponent(reviewId)}/reply-draft`,
      { method: 'POST' },
      token,
    );
  } catch (err) {
    if (!isEndpointUnavailableError(err) || !fallbackContext) throw err;

    // Fallback directly to FastAPI `/ai/seller/reply-draft` when Backend route isn't mounted yet
    const aiRes = await fetch(`${AI_BASE_URL}/seller/reply-draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fallbackContext),
    });
    if (aiRes.ok) {
      const body = (await aiRes.json()) as {
        draftText: string;
        modelUsed?: string;
        detectedAspects?: SellerReviewAspectDto[];
      };
      return {
        reviewId,
        draftText: body.draftText,
        modelUsed: body.modelUsed ?? 'ai-draft',
        detectedAspects: body.detectedAspects ?? fallbackContext.aspects ?? [],
      };
    }

    const politeBase =
      fallbackContext.rating >= 4
        ? `Cảm ơn bạn ${fallbackContext.buyerDisplayName} đã tin tưởng ủng hộ "${fallbackContext.productName}" tại ${fallbackContext.shopName}! Rất mong được tiếp tục phục vụ bạn trong những đơn hàng tiếp theo.`
        : `Chào bạn ${fallbackContext.buyerDisplayName}, ${fallbackContext.shopName} chân thành xin lỗi vì trải nghiệm chưa trọn vẹn với "${fallbackContext.productName}". Shop luôn hỗ trợ tư vấn và đổi trả theo chính sách (${fallbackContext.policyAndPromotions.slice(0, 120)}), bạn hãy nhắn shop để được hỗ trợ ngay nhé.`;

    return {
      reviewId,
      draftText: politeBase,
      modelUsed: 'cskh-template-fallback',
      detectedAspects: fallbackContext.aspects ?? [],
    };
  }
}

export function publishSellerReviewReply(
  token: string,
  reviewId: string,
  replyText: string,
): Promise<{ reviewId: string; publishedText: string; repliedAt?: string }> {
  return requestJson<{ reviewId: string; publishedText: string; repliedAt?: string }>(
    `/seller/reviews/${encodeURIComponent(reviewId)}/reply-publish`,
    { method: 'PUT', body: JSON.stringify({ replyText }) },
    token,
  );
}

export async function suggestShopDecoration(payload: {
  shopName: string;
  description: string;
  policyAndPromotions: string;
  products: SellerProductDto[];
  prompt?: string;
  enableWebSearch?: boolean;
}): Promise<{
  themeColor: string;
  blocks: StorefrontBlockDto[];
  composition?: StorefrontCompositionNode[];
  pageStyle?: StorefrontPageStyleDto;
  customCss?: string;
  designRationale?: string;
  source: 'ai' | 'template';
}> {
  try {
    const res = await fetch(`${AI_BASE_URL}/seller/decoration-suggest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        shopName: payload.shopName,
        description: payload.description,
        policyAndPromotions: payload.policyAndPromotions,
        prompt: payload.prompt || undefined,
        enableWebSearch: Boolean(payload.enableWebSearch),
        products: payload.products.slice(0, 12).map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          subCategory: p.subCategory,
          imageUrl: p.images?.[0] ?? null,
        })),
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        themeColor?: string;
        blocks?: StorefrontBlockDto[];
        composition?: StorefrontCompositionNode[];
        pageStyle?: StorefrontPageStyleDto;
        customCss?: string;
        designRationale?: string;
      };
      if (Array.isArray(data.blocks) && data.blocks.length > 0) {
        return {
          themeColor: data.themeColor || '#111827',
          blocks: data.blocks,
          composition: data.composition,
          pageStyle: data.pageStyle,
          customCss: data.customCss,
          designRationale: data.designRationale,
          source: 'ai',
        };
      }
    }
  } catch {
    // Fallback cleanly below
  }

  const heroImage =
    payload.products.find((p) => p.images?.[0])?.images?.[0] ??
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1200';
  const topIds = payload.products.slice(0, 4).map((p) => p.id);

  return {
    themeColor: '#111827',
    source: 'template',
    blocks: [
      {
        id: 'blk-hero-suggest',
        type: 'HERO_BANNER',
        enabled: true,
        title: `Chào mừng đến ${payload.shopName}`,
        slides: [
          {
            imageUrl: heroImage,
            headline: payload.shopName,
            caption: payload.policyAndPromotions.slice(0, 110),
            ctaLabel: 'Khám phá ngay',
            targetProductId: payload.products[0]?.id ?? null,
            targetSubCategory: payload.products[0]?.subCategory ?? null,
          },
        ],
      },
      {
        id: 'blk-promo-suggest',
        type: 'PROMO_HIGHLIGHT',
        enabled: true,
        title: 'Ưu đãi & Mã giảm giá của Shop',
        subtitle: 'Lưu voucher để áp dụng trực tiếp khi thanh toán',
      },
      {
        id: 'blk-col-trusted',
        type: 'PRODUCT_COLLECTION',
        enabled: true,
        title: 'Sản phẩm tin cậy cao nhất',
        subtitle: 'Được chọn lọc theo điểm đánh giá thực tế BamiBERT v3',
        selectionMode: 'TOP_TRUSTED',
        productIds: topIds,
        limit: 4,
      },
      {
        id: 'blk-story-suggest',
        type: 'BRAND_STORY',
        enabled: true,
        title: `Cam kết chính hãng · ${payload.shopName}`,
        storyImageUrl: heroImage,
        storyBody:
          payload.description ||
          `${payload.shopName} cam kết 100% sản phẩm chính hãng, minh bạch đánh giá khách hàng thật.`,
        highlights: ['Chính hãng 100%', 'Đổi trả dễ dàng 7 ngày', 'Tư vấn AI 24/7'],
      },
    ],
  };
}

// ============================================================================
// Sprint 5 — Autonomous Seller Intelligence & Multi-Season Playbooks (D-049..D-052)
// ============================================================================

export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type QuadrantBucket =
  | 'RESTOCK_URGENT'
  | 'QUALITY_FREEZE'
  | 'HIGH_QUALITY_OVERSTOCK'
  | 'EXPIRY_CLEARANCE'
  | 'COLD_START_WATCH'
  | 'STABLE';

export interface InventorySkuForecastDto {
  productId: string;
  productName: string;
  productImageUrl: string | null;
  category: ProductCategory;
  variantId: string;
  skuCode: string;
  attributes: Record<string, string>;
  sellingPrice: number;
  currentStock: number;
  soldCountWindow: number;
  reviewCountWindow: number;
  dailyVelocity: number;
  sentimentDelta: number;
  daysToStockout: number | null;
  quadrant: QuadrantBucket;
  confidenceLevel: ConfidenceLevel;
  coldStartNote: string | null;
  batchCode: string | null;
  expiryDate: string | null;
  daysUntilExpiry: number | null;
  isNearExpiryFefo: boolean;
  recommendedReorderQty: number;
  allocatedUnderBudgetQty: number;
  estimatedReorderCostVnd: number;
  actionSummary: string;
}

export interface SellerAiInventoryResponseDto {
  shopId: string;
  days: 14 | 30 | number;
  leadTimeDays: number;
  budgetVnd: number | null;
  totalSuggestedCapitalVnd: number;
  allocatedCapitalVnd: number;
  summaryCounts: {
    restockUrgent: number;
    qualityFreeze: number;
    highQualityOverstock: number;
    expiryClearance: number;
    coldStartWatch: number;
    stable: number;
  };
  items: InventorySkuForecastDto[];
  source?: 'api' | 'computed';
}

export interface WhatIfSimulationRequestDto {
  shopId?: string;
  productId: string;
  variantId?: string | null;
  discountPercent: number;
  leadTimeDays: number;
  horizonDays?: number;
}

export interface WhatIfSimulationResponseDto {
  productId: string;
  variantId: string | null;
  confidenceLevel: ConfidenceLevel;
  confidenceReason: string;
  elasticityUsed: number;
  projectedVelocityMultiplier: number;
  baselineStockoutDay: number | null;
  simulatedStockoutDayP50: number | null;
  missedRevenueRiskVnd: number;
  eligibleOverstockVariants: string[];
  smartAdvice: string;
  series: Array<{
    dayOffset: number;
    dateLabel: string;
    stockBaseline: number;
    stockP10: number;
    stockP50: number;
    stockP90: number;
  }>;
  source?: 'api' | 'computed';
}

export interface CompetitiveRadarAxisDto {
  aspect: string;
  labelVi: string;
  shopScorePercent: number;
  categoryAvgPercent: number | null;
  deltaPercent: number | null;
}

export interface CompetitiveRadarResponseDto {
  shopId: string;
  category: ProductCategory;
  kAnonymitySatisfied: boolean;
  minRequiredPeers: number;
  activePeerShopCount: number;
  privacyNotice: string | null;
  shopMedianPriceVnd: number;
  categoryMedianPriceVnd: number | null;
  axes: CompetitiveRadarAxisDto[];
  source?: 'api' | 'computed';
}

export interface ListingDoctorItemDto {
  productId: string;
  productName: string;
  imageUrl: string | null;
  skuShieldStatus: 'SAFE' | 'WARNING';
  healthScoreBefore: number;
  healthScoreAfter: number;
  visualAudit: {
    imageCount: number;
    subjectCoveragePercent: number;
    hasVisualReviewMismatch: boolean;
    notes: string[];
  };
  affectedVariants: string[];
  rootCauses: Array<{
    aspect: string;
    negativeCount: number;
    sampleQuotes: string[];
  }>;
  currentDescription: string;
  proposedDescription: string;
  proposedCareOrSizeGuide: string;
  touchesHardSpecs: boolean;
  hardSpecWarning: string | null;
}

export interface SmartBundleSuggestionDto {
  heroProductId: string;
  heroProductName: string;
  heroImageUrl: string | null;
  overstockProductId: string;
  overstockProductName: string;
  overstockImageUrl: string | null;
  overstockQty: number;
  overstockTrustPercent: number;
  similarityScore: number;
  suggestedBundleDiscountVnd: number;
  rationale: string;
}

export interface PrioritizedReviewItemDto {
  reviewId: string;
  productId: string;
  productName: string;
  skuCode: string;
  buyerDisplayName: string;
  rating: number;
  content: string;
  isSuspiciousSpam: boolean;
  credibilityWeight: number;
  priorityScore: number;
  priorityBreakdown: {
    starSeverity: number;
    aspectCriticality: number;
    credibilityFactor: number;
    recencyFactor: number;
  };
  suggestedDraftReply: string | null;
}

export interface SellerListingDoctorResponseDto {
  shopId: string;
  diagnoses: ListingDoctorItemDto[];
  smartBundles: SmartBundleSuggestionDto[];
  prioritizedReviews: PrioritizedReviewItemDto[];
  spamQuarantineCount: number;
  source?: 'api' | 'computed';
}

export interface StopLossRuleDto {
  minRemainingStockThreshold: number;
  maxTotalDiscountBudgetVnd: number;
  currentDiscountSpentVnd: number;
  startsAt?: string | null;
  endsAt?: string | null;
  autoFreezeOnQualitySpike: boolean;
}

export interface PlaybookStrategyOptionDto {
  key: 'OPTION_A_MARGIN' | 'OPTION_B_VELOCITY';
  label: string;
  voucherCode: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  maxDiscountVnd?: number | null;
  minOrderValue: number;
  projectedUnitsCleared: number;
  projectedCashRecoveredVnd: number;
  marginPreservedPercent: number;
}

export interface EvidenceXrayDto {
  ordersAnalyzed: number;
  reviewsAnalyzed: number;
  keyMetrics: string[];
  sampleReviews: Array<{
    reviewId: string;
    rating: number;
    excerpt: string;
  }>;
  webSources: Array<{
    title: string;
    url: string;
  }>;
}

export interface ActionProposalDto {
  id: string;
  shopId: string;
  type:
    | 'SEASONAL_PLAYBOOK'
    | 'LISTING_DOCTOR_PATCH'
    | 'INVENTORY_RESTOCK'
    | 'SMART_BUNDLE'
    | 'CRISIS_REPLY_BATCH';
  status: 'PENDING' | 'APPROVED' | 'ROLLED_BACK' | 'REJECTED' | 'AUTO_STOPPED';
  seasonKey?: SeasonKey;
  title: string;
  summary: string;
  estimatedImpactVnd: number;
  confidenceLevel: ConfidenceLevel;
  touchesHardSpecs: boolean;
  hardSpecWarning?: string | null;
  preFlightConflicts: string[];
  strategyOptions: PlaybookStrategyOptionDto[];
  selectedOptionKey?: string | null;
  targetProducts: Array<{
    productId: string;
    productName: string;
    role: 'MAIN_OVERSTOCK' | 'AOV_BOOSTER';
    eligibleSkus: string[];
    excludedLowStockSkus: string[];
    proposedSeoTitle: string;
    proposedDescriptionPatch: string;
  }>;
  seasonalShowcase?: SeasonalCampaignShowcaseDto;
  stopLossRule?: StopLossRuleDto;
  steps: Array<{
    stepKey: string;
    title: string;
    detail: string;
    enabled: boolean;
  }>;
  evidenceXray: EvidenceXrayDto;
  postActionMetrics?: {
    healthScoreBefore: number;
    healthScoreAfter: number;
    unitsSoldBefore7d: number;
    unitsSoldAfter7d: number;
    negativeRateBeforePercent: number;
    negativeRateAfterPercent: number;
  } | null;
  approvedAt?: string | null;
  rolledBackAt?: string | null;
  createdAt?: string;
}

export interface GeneratePlaybookRequestDto {
  shopId?: string;
  seasonKey: SeasonKey;
  customSeasonLabel?: string | null;
  productIds?: string[];
  enableWebSearch?: boolean;
}

export interface ApproveActionProposalRequestDto {
  selectedOptionKey?: 'OPTION_A_MARGIN' | 'OPTION_B_VELOCITY';
  enabledStepKeys?: string[];
  selectedProductIds?: string[];
  overrideDiscountValue?: number;
  overrideMinOrderValue?: number;
  voucherCode?: string;
  maxDiscountVnd?: number;
  listingEdits?: Array<{ productId: string; title: string; description: string }>;
  productRoles?: Record<string, 'MAIN_OVERSTOCK' | 'AOV_BOOSTER'>;
  showcaseCopy?: { campaignTitle?: string; campaignSubtitle?: string; ribbonText?: string; dealGridHeadline?: string };
  overrideReorderQty?: number;
  pauseConflictingVoucherCodes?: string[];
  stopLossRule?: Partial<StopLossRuleDto>;
  specMutationConfirmed?: boolean;
}

export interface AutopilotConfigDto {
  tier1AutoThankFiveStar: boolean;
  tier2StagingEnabled: boolean;
  maxAutoRepliesPerHour: number;
  autoFreezePromoOnQualitySpike: boolean;
  recentAuditLogs?: Array<{
    timestamp: string;
    action: string;
    reason: string;
  }>;
}

export interface ActionProposalsListResponseDto {
  shopId: string;
  urgentAlertCount: number;
  top3Today: ActionProposalDto[];
  proposals: ActionProposalDto[];
  autopilotConfig: AutopilotConfigDto;
  source?: 'api' | 'computed';
}

export interface SellerSprint5FallbackContext {
  shop: SellerShopDto | null;
  products: SellerProductDto[];
  orders: SellerOrderDto[];
  reviews?: SellerReviewItemDto[];
}

function buildFallbackAiInventory(
  params: { days: 14 | 30; budgetVnd: number | null; leadTimeDays: number },
  ctx: SellerSprint5FallbackContext,
): SellerAiInventoryResponseDto {
  const { shop, products, orders } = ctx;
  const shopId = shop?.id ?? products[0]?.shopId ?? 'shop-fallback';
  const windowDays = params.days || 30;
  const nowMs = Date.now();
  const cutoffMs = nowMs - windowDays * 24 * 60 * 60 * 1000;

  const soldByVariant = new Map<string, number>();
  let totalShopSold = 0;
  for (const ord of orders) {
    if (ord.orderStatus === 'CANCELLED') continue;
    const t = new Date(ord.createdAt).getTime();
    if (Number.isFinite(t) && t < cutoffMs) continue;
    for (const it of ord.items) {
      const qty = Math.max(0, it.quantity);
      soldByVariant.set(it.variantId, (soldByVariant.get(it.variantId) ?? 0) + qty);
      totalShopSold += qty;
    }
  }

  const totalVariants = Math.max(
    1,
    products.reduce((s, p) => s + p.variants.length, 0),
  );
  const shopAvgVelocity = Math.max(0.25, totalShopSold / windowDays / totalVariants);

  const items: InventorySkuForecastDto[] = [];
  for (const prod of products) {
    const revSummary = prod.reviewSummary;
    const reviewCountWindow = revSummary?.reviewCount ?? 0;
    const shieldWarning = revSummary?.skuShield?.status === 'WARNING';

    let posTotal = 0;
    let negTotal = 0;
    for (const sc of Object.values(revSummary?.aspectScores ?? {})) {
      posTotal += sc.positive ?? 0;
      negTotal += sc.negative ?? 0;
    }
    const sentimentBase = posTotal + negTotal > 0 ? (posTotal - negTotal) / (posTotal + negTotal) : 0.15;

    const isCosmetic = prod.category === 'SKINCARE' || prod.category === 'LIPSTICK';

    prod.variants.forEach((v, idx) => {
      const vid = v.id ?? `${prod.id}-v-${idx}`;
      const soldCountWindow = soldByVariant.get(vid) ?? 0;
      const isColdStart = reviewCountWindow < 5 || soldCountWindow < 3;

      // D-050: Cold-Start shrinkage toward shop average velocity
      const rawVelocity = soldCountWindow / windowDays;
      const dailyVelocity = isColdStart
        ? Number(((rawVelocity * 0.35 + shopAvgVelocity * 0.65) || 0.2).toFixed(2))
        : Number(Math.max(0.15, rawVelocity * (1 + sentimentBase * 0.25)).toFixed(2));

      const sentimentDelta = isColdStart ? 0 : Number((sentimentBase * 0.32).toFixed(2));
      const daysToStockout =
        dailyVelocity > 0 ? Number((v.stock / dailyVelocity).toFixed(1)) : null;

      // Deterministic demo near-expiry lot only for cosmetic high-stock tail SKU to showcase FEFO
      const seededNearExpiry = isCosmetic && v.stock >= 15 && idx === prod.variants.length - 1;
      const daysUntilExpiry = seededNearExpiry ? 68 : null;
      const isNearExpiryFefo = daysUntilExpiry !== null && daysUntilExpiry < 90;
      const expiryDate = isNearExpiryFefo
        ? new Date(nowMs + daysUntilExpiry * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
        : null;
      const batchCode = isNearExpiryFefo ? `LOT-${v.skuCode.slice(-4)}-EXP` : null;

      let quadrant: QuadrantBucket = 'STABLE';
      if (isNearExpiryFefo) {
        quadrant = 'EXPIRY_CLEARANCE';
      } else if (shieldWarning || sentimentDelta < -0.15) {
        quadrant = 'QUALITY_FREEZE';
      } else if (isColdStart && v.stock > 0 && v.stock < 40) {
        quadrant = 'COLD_START_WATCH';
      } else if (daysToStockout !== null && daysToStockout <= params.leadTimeDays + 5) {
        quadrant = 'RESTOCK_URGENT';
      } else if (v.stock >= 30 && (daysToStockout === null || daysToStockout >= 28)) {
        quadrant = 'HIGH_QUALITY_OVERSTOCK';
      }

      const confidenceLevel: ConfidenceLevel = isColdStart
        ? 'LOW'
        : soldCountWindow >= 8 && reviewCountWindow >= 8
          ? 'HIGH'
          : 'MEDIUM';

      const targetCoverDays = params.leadTimeDays + 14;
      const rawNeed = Math.max(0, Math.ceil(dailyVelocity * targetCoverDays - v.stock));
      const recommendedReorderQty =
        quadrant === 'QUALITY_FREEZE' || isNearExpiryFefo
          ? 0
          : quadrant === 'RESTOCK_URGENT'
            ? Math.max(10, rawNeed)
            : quadrant === 'COLD_START_WATCH' && v.stock <= 5
              ? Math.min(8, Math.max(4, rawNeed))
              : 0;

      const unitCostVnd = Math.round(v.sellingPrice * 0.58);
      const estimatedReorderCostVnd = recommendedReorderQty * unitCostVnd;

      const actionSummary = isNearExpiryFefo
        ? `Cận Date (< 90 ngày) — Chặn nhập mới & đẩy xả FEFO lô ${batchCode}`
        : quadrant === 'QUALITY_FREEZE'
          ? 'Dừng nhập — Khách chê khía cạnh nhạy cảm, mở Bác sĩ Listing'
          : quadrant === 'RESTOCK_URGENT'
            ? `Nhập gấp ${recommendedReorderQty} sp trước khi đứt kho (~${daysToStockout}N)`
            : quadrant === 'HIGH_QUALITY_OVERSTOCK'
              ? 'Hàng tốt chôn vốn — Gắn vào Playbook chiến dịch để giải phóng dòng tiền'
              : isColdStart
                ? 'Ít dữ liệu — Giữ nhịp nhập thận trọng, đang thu thập thêm tín hiệu'
                : 'Tồn kho cân bằng trong vùng an toàn';

      items.push({
        productId: prod.id,
        productName: prod.name,
        productImageUrl: prod.images?.[0] ?? null,
        category: prod.category,
        variantId: vid,
        skuCode: v.skuCode,
        attributes: v.attributes,
        sellingPrice: v.sellingPrice,
        currentStock: v.stock,
        soldCountWindow,
        reviewCountWindow,
        dailyVelocity,
        sentimentDelta,
        daysToStockout,
        quadrant,
        confidenceLevel,
        coldStartNote: isColdStart
          ? 'Ít dữ liệu (n_review < 5 hoặc n_order < 3) — Co mẫu về trung bình shop'
          : null,
        batchCode,
        expiryDate,
        daysUntilExpiry,
        isNearExpiryFefo,
        recommendedReorderQty,
        allocatedUnderBudgetQty: recommendedReorderQty,
        estimatedReorderCostVnd,
        actionSummary,
      });
    });
  }

  // Sort urgent restocks first, allocate under capital cap (`budgetVnd`)
  const priorityOrder: Record<QuadrantBucket, number> = {
    RESTOCK_URGENT: 0,
    EXPIRY_CLEARANCE: 1,
    QUALITY_FREEZE: 2,
    HIGH_QUALITY_OVERSTOCK: 3,
    COLD_START_WATCH: 4,
    STABLE: 5,
  };
  items.sort((a, b) => priorityOrder[a.quadrant] - priorityOrder[b.quadrant]);

  let remainingBudget = params.budgetVnd !== null ? Math.max(0, params.budgetVnd) : Infinity;
  let totalSuggestedCapitalVnd = 0;
  let allocatedCapitalVnd = 0;

  for (const item of items) {
    totalSuggestedCapitalVnd += item.estimatedReorderCostVnd;
    if (item.recommendedReorderQty <= 0) {
      item.allocatedUnderBudgetQty = 0;
      continue;
    }
    const unitCost = Math.max(1000, Math.round(item.sellingPrice * 0.58));
    if (remainingBudget === Infinity) {
      item.allocatedUnderBudgetQty = item.recommendedReorderQty;
      allocatedCapitalVnd += item.allocatedUnderBudgetQty * unitCost;
    } else {
      const affordable = Math.floor(remainingBudget / unitCost);
      const alloc = Math.min(item.recommendedReorderQty, Math.max(0, affordable));
      item.allocatedUnderBudgetQty = alloc;
      const spent = alloc * unitCost;
      remainingBudget -= spent;
      allocatedCapitalVnd += spent;
    }
  }

  return {
    shopId,
    days: windowDays,
    leadTimeDays: params.leadTimeDays,
    budgetVnd: params.budgetVnd,
    totalSuggestedCapitalVnd,
    allocatedCapitalVnd,
    summaryCounts: {
      restockUrgent: items.filter((i) => i.quadrant === 'RESTOCK_URGENT').length,
      qualityFreeze: items.filter((i) => i.quadrant === 'QUALITY_FREEZE').length,
      highQualityOverstock: items.filter((i) => i.quadrant === 'HIGH_QUALITY_OVERSTOCK').length,
      expiryClearance: items.filter((i) => i.quadrant === 'EXPIRY_CLEARANCE').length,
      coldStartWatch: items.filter((i) => i.quadrant === 'COLD_START_WATCH').length,
      stable: items.filter((i) => i.quadrant === 'STABLE').length,
    },
    items,
    source: 'computed',
  };
}

export async function fetchSellerAiInventory(
  token: string,
  params: { days: 14 | 30; budgetVnd: number | null; leadTimeDays: number },
  fallbackCtx: SellerSprint5FallbackContext,
): Promise<SellerAiInventoryResponseDto> {
  const qs = new URLSearchParams({
    days: String(params.days),
    leadTimeDays: String(params.leadTimeDays),
  });
  if (params.budgetVnd !== null && params.budgetVnd >= 0) {
    qs.set('budgetVnd', String(params.budgetVnd));
  }

  try {
    const res = await requestJson<SellerAiInventoryResponseDto>(
      `/seller/ai-inventory?${qs.toString()}`,
      { method: 'GET' },
      token,
    );
    return { ...res, source: 'api' };
  } catch (err) {
    if (!isEndpointUnavailableError(err)) throw err;
    return buildFallbackAiInventory(params, fallbackCtx);
  }
}

function buildFallbackWhatIf(
  payload: WhatIfSimulationRequestDto,
  ctx: SellerSprint5FallbackContext,
): WhatIfSimulationResponseDto {
  const prod = ctx.products.find((p) => p.id === payload.productId) ?? ctx.products[0];
  const variant =
    prod?.variants.find((v) => v.id === payload.variantId) ?? prod?.variants[0];

  const stockStart = variant?.stock ?? 28;
  const price = variant?.sellingPrice ?? 250000;
  const reviewCnt = prod?.reviewSummary?.reviewCount ?? 0;
  const horizon = payload.horizonDays ?? 21;
  const clampedDisc = Math.min(30, Math.max(0, payload.discountPercent));
  const elasticityUsed = prod?.category === 'FASHION' ? 1.45 : 1.25;
  const multiplier = Number((1 + (clampedDisc / 100) * elasticityUsed).toFixed(2));
  const baseVelocity = Math.max(0.6, stockStart / 20);
  const simVelocity = baseVelocity * multiplier;

  let baselineStockoutDay: number | null = null;
  let simulatedStockoutDayP50: number | null = null;
  const today = new Date();
  const series: WhatIfSimulationResponseDto['series'] = [];

  for (let d = 0; d <= horizon; d++) {
    const dt = new Date(today.getTime() + d * 86400000);
    const dateLabel = `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const stockBaseline = Math.max(0, Math.round(stockStart - baseVelocity * d));
    const stockP50 = Math.max(0, Math.round(stockStart - simVelocity * d));
    // P10 (pessimistic fast drain = lower remaining stock) vs P90 (optimistic slower drain)
    const uncertainty = Math.max(1, Math.round(d * 0.28 + simVelocity * 0.5));
    const stockP10 = Math.max(0, stockP50 - uncertainty);
    const stockP90 = Math.min(stockStart, stockP50 + uncertainty);

    if (baselineStockoutDay === null && stockBaseline === 0) baselineStockoutDay = d;
    if (simulatedStockoutDayP50 === null && stockP50 === 0) simulatedStockoutDayP50 = d;

    series.push({ dayOffset: d, dateLabel, stockBaseline, stockP10, stockP50, stockP90 });
  }

  const eligibleOverstockVariants = (prod?.variants ?? [])
    .filter((v) => v.stock > 5)
    .map((v) => v.skuCode);

  const missedDays =
    simulatedStockoutDayP50 !== null && simulatedStockoutDayP50 < payload.leadTimeDays
      ? payload.leadTimeDays - simulatedStockoutDayP50
      : 0;
  const missedRevenueRiskVnd = Math.round(
    missedDays * simVelocity * price * (1 - clampedDisc / 100),
  );

  const confidenceLevel: ConfidenceLevel =
    reviewCnt >= 5 ? 'HIGH' : reviewCnt >= 2 ? 'MEDIUM' : 'LOW';

  return {
    productId: payload.productId,
    variantId: payload.variantId ?? variant?.id ?? null,
    confidenceLevel,
    confidenceReason:
      reviewCnt >= 5
        ? `Đủ ${reviewCnt} đánh giá xác thực BamiBERT — độ co giãn cầu tin cậy`
        : 'Ít dữ liệu — Dùng hệ số co giãn co mẫu theo trung bình ngành',
    elasticityUsed,
    projectedVelocityMultiplier: multiplier,
    baselineStockoutDay,
    simulatedStockoutDayP50,
    missedRevenueRiskVnd,
    eligibleOverstockVariants,
    smartAdvice:
      missedRevenueRiskVnd > 0
        ? `Cảnh báo: Giảm ${clampedDisc}% khiến hàng cạn ở ngày +${simulatedStockoutDayP50}, sớm hơn lead time ${payload.leadTimeDays}N — rủi ro hụt ${new Intl.NumberFormat('vi-VN').format(missedRevenueRiskVnd)}₫. Nên giới hạn giảm <= ${Math.max(5, clampedDisc - 8)}% hoặc chỉ áp cho SKU tồn > 5.`
        : `Kịch bản an toàn: Tốc độ xả tăng ×${multiplier}, kịp nhịp nhập xưởng ${payload.leadTimeDays} ngày (${eligibleOverstockVariants.length} SKU đủ tồn tham gia).`,
    series,
    source: 'computed',
  };
}

export async function simulateInventoryWhatIf(
  token: string,
  payload: WhatIfSimulationRequestDto,
  fallbackCtx: SellerSprint5FallbackContext,
): Promise<WhatIfSimulationResponseDto> {
  try {
    const res = await requestJson<WhatIfSimulationResponseDto>(
      '/seller/ai-inventory/what-if',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
    return { ...res, source: 'api' };
  } catch (err) {
    if (!isEndpointUnavailableError(err)) throw err;
    return buildFallbackWhatIf(payload, fallbackCtx);
  }
}

async function buildFallbackBenchmarkRadar(
  ctx: SellerSprint5FallbackContext,
): Promise<CompetitiveRadarResponseDto> {
  const { shop, products } = ctx;
  const primaryCategory: ProductCategory = products[0]?.category ?? 'FASHION';
  const shopId = shop?.id ?? products[0]?.shopId ?? 'shop-fallback';

  const aspectKeys = Object.keys(SPRINT3_ASPECT_LABELS_VI);
  const aggPos: Record<string, number> = {};
  const aggTot: Record<string, number> = {};
  const prices: number[] = [];

  for (const p of products) {
    for (const v of p.variants) prices.push(v.sellingPrice);
    for (const [k, s] of Object.entries(p.reviewSummary?.aspectScores ?? {})) {
      const tot = (s.positive ?? 0) + (s.neutral ?? 0) + (s.negative ?? 0);
      aggPos[k] = (aggPos[k] ?? 0) + (s.positive ?? 0) + (s.neutral ?? 0) * 0.5;
      aggTot[k] = (aggTot[k] ?? 0) + tot;
    }
  }

  prices.sort((a, b) => a - b);
  const shopMedianPriceVnd =
    prices.length > 0 ? prices[Math.floor(prices.length / 2)] : 249000;

  const axes: CompetitiveRadarAxisDto[] = aspectKeys.filter((aspect) => aggTot[aspect] > 0).map((aspect) => ({
    aspect,
    labelVi: SPRINT3_ASPECT_LABELS_VI[aspect] ?? aspect,
    shopScorePercent: Math.round((aggPos[aspect] / aggTot[aspect]) * 100),
    categoryAvgPercent: null,
    deltaPercent: null,
  }));

  return {
    shopId,
    category: primaryCategory,
    kAnonymitySatisfied: false,
    minRequiredPeers: 3,
    activePeerShopCount: 0,
    privacyNotice: 'Chưa tải được dữ liệu đối chuẩn ngành.',
    shopMedianPriceVnd,
    categoryMedianPriceVnd: null,
    axes,
    source: 'computed',
  };
}

export async function fetchSellerBenchmarkRadar(
  token: string,
  fallbackCtx: SellerSprint5FallbackContext,
): Promise<CompetitiveRadarResponseDto> {
  try {
    const res = await requestJson<CompetitiveRadarResponseDto>(
      '/seller/ai-optimizer/benchmark',
      { method: 'GET' },
      token,
    );
    return { ...res, source: 'api' };
  } catch (err) {
    if (!isEndpointUnavailableError(err)) throw err;
    return buildFallbackBenchmarkRadar(fallbackCtx);
  }
}

function buildFallbackListingDoctor(
  ctx: SellerSprint5FallbackContext,
): SellerListingDoctorResponseDto {
  const { shop, products, reviews = [] } = ctx;
  const shopId = shop?.id ?? products[0]?.shopId ?? 'shop-fallback';

  const diagnoses: ListingDoctorItemDto[] = products.slice(0, 6).map((p) => {
    const imgs = p.images?.length ?? 0;
    const shieldWarning = p.reviewSummary?.skuShield?.status === 'WARNING';
    const rootCauses: ListingDoctorItemDto['rootCauses'] = [];

    for (const [aspect, score] of Object.entries(p.reviewSummary?.aspectScores ?? {})) {
      if ((score.negative ?? 0) > 0) {
        rootCauses.push({
          aspect: SPRINT3_ASPECT_LABELS_VI[aspect] ?? aspect,
          negativeCount: score.negative,
          sampleQuotes: [
            `Khách phản hồi cần mô tả rõ hơn về ${(SPRINT3_ASPECT_LABELS_VI[aspect] ?? aspect).toLowerCase()}.`,
          ],
        });
      }
    }

    const baseScore = Math.max(
      42,
      Math.min(
        95,
        Math.round(
          (p.reviewSummary?.trustScorePercent ?? 76) * 0.7 +
            Math.min(3, imgs) * 8 +
            (p.description.length > 90 ? 6 : 0) -
            (shieldWarning ? 14 : 0),
        ),
      ),
    );
    const touchesHardSpecs =
      p.category === 'SKINCARE' ||
      /cotton|ml|spf|%|mg|gram/i.test(p.description);

    const isFashion = p.category === 'FASHION';
    const guide = isFashion
      ? 'Hướng dẫn chọn size từ phản hồi thật: Nên đo vòng ngực/vai theo bảng cm; nếu thích mặc rộng hoặc phân vân giữa 2 size, ưu tiên tăng 1 size.'
      : p.category === 'SKINCARE'
        ? 'Hướng dẫn dùng cho da nhạy cảm: Thoa thử 24h ở vùng quai hàm trước khi dùng toàn mặt; kết hợp kem chống nắng vào ban ngày.'
        : 'Gợi ý chọn tông & dưỡng môi: Thoa lớp son dưỡng mỏng trước 5 phút để giữ màu bền suốt 4–6h.';

    return {
      productId: p.id,
      productName: p.name,
      imageUrl: p.images?.[0] ?? null,
      skuShieldStatus: shieldWarning ? 'WARNING' : 'SAFE',
      healthScoreBefore: baseScore,
      healthScoreAfter: Math.min(98, baseScore + (imgs < 3 ? 16 : 11)),
      visualAudit: {
        imageCount: imgs,
        subjectCoveragePercent: imgs > 0 ? 64 : 0,
        hasVisualReviewMismatch: shieldWarning,
        notes: [
          imgs < 3
            ? `Mới có ${imgs} ảnh — YOLOv8n gợi ý bổ sung góc cận chất liệu & ảnh mặc thật để đạt >= 3 ảnh.`
            : `Ảnh bìa đạt tỷ lệ chủ thể 64% (khung ảnh rõ nét).`,
          ...(shieldWarning
            ? ['Phát hiện phản hồi khách chênh lệch kỳ vọng thực tế ở biến thể nổi bật.']
            : []),
        ],
      },
      affectedVariants: p.variants.slice(0, 2).map((v) => v.skuCode),
      rootCauses,
      currentDescription: p.description,
      proposedDescription: `${p.description.trim()}\n\n[Bổ sung chuẩn minh bạch]\n• ${guide}`,
      proposedCareOrSizeGuide: guide,
      touchesHardSpecs,
      hardSpecWarning: touchesHardSpecs
        ? 'Bản vá chạm thông số thành phần / chất liệu cứng (%, ml, vải). Vui lòng đối chiếu tem nhãn gốc và tick xác nhận bên dưới theo D-051.'
        : null,
    };
  });

  const sortedByStock = [...products].sort((a, b) => {
    const sa = a.variants.reduce((sum, v) => sum + v.stock, 0);
    const sb = b.variants.reduce((sum, v) => sum + v.stock, 0);
    return sb - sa;
  });

  const smartBundles: SmartBundleSuggestionDto[] =
    sortedByStock.length >= 2
      ? [
          {
            heroProductId: sortedByStock[sortedByStock.length - 1].id,
            heroProductName: sortedByStock[sortedByStock.length - 1].name,
            heroImageUrl: sortedByStock[sortedByStock.length - 1].images?.[0] ?? null,
            overstockProductId: sortedByStock[0].id,
            overstockProductName: sortedByStock[0].name,
            overstockImageUrl: sortedByStock[0].images?.[0] ?? null,
            overstockQty: sortedByStock[0].variants.reduce((s, v) => s + v.stock, 0),
            overstockTrustPercent: sortedByStock[0].reviewSummary?.trustScorePercent ?? 88,
            similarityScore: 0.87,
            suggestedBundleDiscountVnd: 25000,
            rationale:
              'Tương đồng CLIP 512d cao + cùng nhóm khách hàng — ghép kèm giúp xả hàng tồn chất lượng tốt mà không hạ giá niêm yết.',
          },
        ]
      : [];

  let spamQuarantineCount = 0;
  const prioritizedReviews: PrioritizedReviewItemDto[] = reviews
    .filter((r) => {
      if (r.aiSummary?.isSuspicious) {
        spamQuarantineCount += 1;
        return false;
      }
      return true;
    })
    .map((r) => {
      const starSeverity = Math.max(0, (5 - r.rating) * 14);
      const negAspects = (r.aiSummary?.aspects ?? []).filter(
        (a) => a.sentiment === 'NEGATIVE',
      ).length;
      const aspectCriticality = Math.min(28, negAspects * 14);
      const credibilityWeight = r.aiSummary?.credibilityWeight ?? 0.9;
      const credibilityFactor = Math.round(credibilityWeight * 16);
      const ageDays = Math.max(
        0,
        Math.floor((Date.now() - new Date(r.createdAt).getTime()) / 86400000),
      );
      const recencyFactor = Math.max(2, 16 - Math.min(14, ageDays));
      const priorityScore = Math.min(
        100,
        starSeverity + aspectCriticality + credibilityFactor + recencyFactor,
      );

      return {
        reviewId: r.id,
        productId: r.productId,
        productName: r.productName,
        skuCode: r.skuCode,
        buyerDisplayName: r.buyerDisplayName,
        rating: r.rating,
        content: r.content,
        isSuspiciousSpam: false,
        credibilityWeight,
        priorityScore,
        priorityBreakdown: {
          starSeverity,
          aspectCriticality,
          credibilityFactor,
          recencyFactor,
        },
        suggestedDraftReply:
          r.rating <= 3
            ? `Chào ${r.buyerDisplayName}, ${shop?.name ?? 'Shop'} thành thật xin lỗi về trải nghiệm chưa tốt với ${r.productName}. Shop đã ghi nhận góp ý (SKU ${r.skuCode}) và sẵn sàng hỗ trợ đổi/tư vấn chi tiết ngay ạ.`
            : `Cảm ơn ${r.buyerDisplayName} đã đánh giá ${r.rating}★ cho ${r.productName}!`,
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore);

  return {
    shopId,
    diagnoses,
    smartBundles,
    prioritizedReviews,
    spamQuarantineCount,
    source: 'computed',
  };
}

export async function fetchSellerListingDoctor(
  token: string,
  fallbackCtx: SellerSprint5FallbackContext,
): Promise<SellerListingDoctorResponseDto> {
  try {
    const res = await requestJson<SellerListingDoctorResponseDto>(
      '/seller/ai-optimizer/listing-doctor',
      { method: 'GET' },
      token,
    );
    return { ...res, source: 'api' };
  } catch (err) {
    if (!isEndpointUnavailableError(err)) throw err;
    return buildFallbackListingDoctor(fallbackCtx);
  }
}

const SEASON_DEFAULTS: Record<
  SeasonKey,
  {
    title: string;
    subtitle: string;
    voucherPrefix: string;
    ornamentStyle: SeasonalCampaignShowcaseDto['brandHarmonyPalette']['ornamentStyle'];
    badgeLabel: string;
    surfaceTint: string;
  }
> = {
  NOEL: {
    title: 'Bộ Sưu Tập Giáng Sinh Ấm Áp',
    subtitle: 'Tuyển chọn thiết kế chủ lực phối mùa lễ hội — giữ nguyên bản sắc thương hiệu',
    voucherPrefix: 'NOEL',
    ornamentStyle: 'NORDIC_PINE',
    badgeLabel: 'Mùa Lễ Hội Noel',
    surfaceTint: '#f8fafc',
  },
  TET: {
    title: 'Đón Tết Rạng Rỡ · Sắm Sớm Đủ Đầy',
    subtitle: 'Combo du xuân & làm đẹp đầu năm kèm ưu đãi giới hạn theo tồn kho an toàn',
    voucherPrefix: 'TET',
    ornamentStyle: 'TET_BLOSSOM',
    badgeLabel: 'Chiến Dịch Tết',
    surfaceTint: '#fff7ed',
  },
  HALLOWEEN: {
    title: 'Halloween Midnight Drop',
    subtitle: 'Gam màu cá tính & bộ đôi quà tặng giới hạn theo mùa',
    voucherPrefix: 'HLW',
    ornamentStyle: 'HALLOWEEN_AMBER',
    badgeLabel: 'Halloween Edition',
    surfaceTint: '#fffbeb',
  },
  SUMMER: {
    title: 'Summer Cool & Fresh Edit',
    subtitle: 'Thoáng mát ngày hè & phục hồi chuyên sâu — ưu tiên lô cần xả kho nhanh',
    voucherPrefix: 'SUN',
    ornamentStyle: 'SUMMER_BREEZE',
    badgeLabel: 'Summer Drop',
    surfaceTint: '#f0f9ff',
  },
  BLACK_FRIDAY: {
    title: 'Black Friday Smart Clearance',
    subtitle: 'Thu hồi dòng tiền mặt hàng tồn lành mạnh có khóa cầu chì Stop-Loss',
    voucherPrefix: 'BF',
    ornamentStyle: 'MINIMAL_DROP',
    badgeLabel: 'Black Friday',
    surfaceTint: '#f4f4f5',
  },
  CUSTOM: {
    title: 'Kệ Chiến Dịch Theo Chủ Đề Riêng',
    subtitle: 'Đồng bộ rổ sản phẩm mục tiêu, SEO & Voucher kéo AOV trong 1 Playbook',
    voucherPrefix: 'CAMP',
    ornamentStyle: 'VELVET_HOLIDAY',
    badgeLabel: 'Chiến Dịch Riêng',
    surfaceTint: '#fff1f2',
  },
};

function buildFallbackPlaybook(
  req: GeneratePlaybookRequestDto,
  ctx: SellerSprint5FallbackContext,
): ActionProposalDto {
  const { shop, products, orders, reviews = [] } = ctx;
  const shopId = shop?.id ?? products[0]?.shopId ?? 'shop-fallback';
  const meta = SEASON_DEFAULTS[req.seasonKey] ?? SEASON_DEFAULTS.CUSTOM;
  const customLabel = req.customSeasonLabel?.trim();
  const campaignTitle =
    req.seasonKey === 'CUSTOM' && customLabel ? customLabel : meta.title;

  const chosenProducts =
    req.productIds && req.productIds.length > 0
      ? products.filter((p) => req.productIds!.includes(p.id))
      : products.slice(0, 4);
  const pool = chosenProducts.length > 0 ? chosenProducts : products.slice(0, 4);

  const avgPrice =
    pool.length > 0
      ? Math.round(
          pool.reduce((s, p) => s + (p.variants[0]?.sellingPrice ?? 250000), 0) / pool.length,
        )
      : 250000;

  const targetProducts: ActionProposalDto['targetProducts'] = pool.map((p, idx) => {
    const eligibleSkus = p.variants.filter((v) => v.stock > 5).map((v) => v.skuCode);
    const excludedLowStockSkus = p.variants.filter((v) => v.stock <= 5).map((v) => v.skuCode);
    const seasonSuffix = customLabel || meta.badgeLabel;
    return {
      productId: p.id,
      productName: p.name,
      role: idx < pool.length - 1 || pool.length === 1 ? 'MAIN_OVERSTOCK' : 'AOV_BOOSTER',
      eligibleSkus: eligibleSkus.length > 0 ? eligibleSkus : p.variants.map((v) => v.skuCode),
      excludedLowStockSkus,
      proposedSeoTitle: `${p.name} — Phiên bản ${seasonSuffix} (${shop?.name ?? 'Mall'})`,
      proposedDescriptionPatch: `Phù hợp phối đồ/chu trình dịp ${seasonSuffix}. Đã loại trừ các SKU tồn thấp <= 5 để tránh hụt hàng.`,
    };
  });

  const activeVoucherCodes = (shop?.vouchers ?? [])
    .filter((v) => v.isActive)
    .map((v) => v.code);

  const voucherA = `${meta.voucherPrefix}12`;
  const voucherB = `${meta.voucherPrefix}22`;
  const minOrdA = Math.max(199000, Math.round((avgPrice * 1.4) / 1000) * 1000);
  const minOrdB = Math.max(159000, Math.round((avgPrice * 1.1) / 1000) * 1000);

  return {
    id: `pb-${req.seasonKey.toLowerCase()}-${Date.now().toString().slice(-6)}`,
    shopId,
    type: 'SEASONAL_PLAYBOOK',
    status: 'PENDING',
    seasonKey: req.seasonKey,
    title: `Playbook ${customLabel || meta.badgeLabel}: ${pool.length} SP đa bước`,
    summary: `Gom rổ ${pool.length} sản phẩm chất lượng cao kèm tối ưu SEO, Voucher khóa trần <= 30% + Cầu chì Stop-Loss và xuất bản kệ SEASONAL_CAMPAIGN.`,
    estimatedImpactVnd: Math.max(1850000, pool.length * avgPrice * 6),
    confidenceLevel: reviews.length >= 5 && orders.length >= 3 ? 'HIGH' : 'MEDIUM',
    touchesHardSpecs: false,
    hardSpecWarning: null,
    preFlightConflicts:
      activeVoucherCodes.length > 0
        ? [
            `Shop đang bật voucher ${activeVoucherCodes.slice(0, 2).join(', ')} — kiểm tra tránh cộng dồn vượt biên lợi nhuận.`,
          ]
        : [],
    strategyOptions: [
      {
        key: 'OPTION_A_MARGIN',
        label: 'Phương án A · Giữ biên lợi nhuận',
        voucherCode: voucherA,
        discountType: 'PERCENT',
        discountValue: 12,
        maxDiscountVnd: 45000,
        minOrderValue: minOrdA,
        projectedUnitsCleared: Math.max(12, pool.length * 5),
        projectedCashRecoveredVnd: Math.max(1850000, pool.length * avgPrice * 5),
        marginPreservedPercent: 86,
      },
      {
        key: 'OPTION_B_VELOCITY',
        label: 'Phương án B · Thu hồi vốn nhanh',
        voucherCode: voucherB,
        discountType: 'PERCENT',
        discountValue: 22,
        maxDiscountVnd: 80000,
        minOrderValue: minOrdB,
        projectedUnitsCleared: Math.max(20, pool.length * 8),
        projectedCashRecoveredVnd: Math.max(2750000, pool.length * avgPrice * 7),
        marginPreservedPercent: 72,
      },
    ],
    selectedOptionKey: 'OPTION_A_MARGIN',
    targetProducts,
    seasonalShowcase: {
      seasonKey: req.seasonKey,
      customSeasonLabel: customLabel ?? null,
      campaignTitle,
      campaignSubtitle: meta.subtitle,
      brandHarmonyPalette: {
        accentColor: shop?.themeColor || '#e11d48',
        surfaceTint: meta.surfaceTint,
        borderTone: '#e2e8f0',
        badgeLabel: meta.badgeLabel,
        ornamentStyle: meta.ornamentStyle,
      },
      countdownEndsAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      voucherCode: voucherA,
      mainProductIds: targetProducts
        .filter((t) => t.role === 'MAIN_OVERSTOCK')
        .map((t) => t.productId),
      boosterProductIds: targetProducts
        .filter((t) => t.role === 'AOV_BOOSTER')
        .map((t) => t.productId),
    },
    stopLossRule: {
      minRemainingStockThreshold: 8,
      maxTotalDiscountBudgetVnd: 2000000,
      currentDiscountSpentVnd: 0,
      autoFreezeOnQualitySpike: true,
    },
    steps: [
      {
        stepKey: 'STEP_1_BASKET',
        title: 'Bước 1 · Gom rổ SP & Lọc SKU tồn thấp (<= 5)',
        detail: `Chọn ${pool.length} sản phẩm phù hợp mùa, tự động loại các biến thể khan hàng.`,
        enabled: true,
      },
      {
        stepKey: 'STEP_2_SEO',
        title: 'Bước 2 · Làm mới tiêu đề & ghi chú SEO theo mùa',
        detail: 'Chèn từ khóa tìm kiếm theo mùa không bịa công dụng (D-051).',
        enabled: true,
      },
      {
        stepKey: 'STEP_3_VOUCHER_STOPLOSS',
        title: 'Bước 3 · Mở Voucher kéo AOV + Cài cầu chì Stop-Loss',
        detail: 'Khóa trần giảm <= 30% và tự ngắt khi chạm đáy tồn kho hoặc trần tiền giảm.',
        enabled: true,
      },
      {
        stepKey: 'STEP_4_SHOWCASE',
        title: 'Bước 4 · Xuất bản kệ SEASONAL_CAMPAIGN lên /shops/:shopId',
        detail: 'Không ghi đè trang chủ gốc; lưu snapshot để Hoàn tác 1 chạm.',
        enabled: true,
      },
    ],
    evidenceXray: {
      ordersAnalyzed: orders.length,
      reviewsAnalyzed: reviews.length,
      keyMetrics: [
        `Tổng số đơn lịch sử quét: ${orders.length} đơn`,
        `Số sản phẩm đủ tồn kho an toàn (> 5 sp/SKU): ${targetProducts.length}`,
        `Trung bình giá rổ mục tiêu: ${new Intl.NumberFormat('vi-VN').format(avgPrice)}₫`,
      ],
      sampleReviews: reviews.slice(0, 3).map((r) => ({
        reviewId: r.id,
        rating: r.rating,
        excerpt: r.content.slice(0, 110),
      })),
      webSources: req.enableWebSearch
        ? [
            {
              title: `Xu hướng mua sắm mùa ${customLabel || meta.badgeLabel} TMĐT Việt Nam`,
              url: 'https://trends.google.com/trends/?geo=VN',
            },
          ]
        : [],
    },
    postActionMetrics: null,
    createdAt: new Date().toISOString(),
  };
}

function buildFallbackActionProposalsList(
  ctx: SellerSprint5FallbackContext,
): ActionProposalsListResponseDto {
  const { shop, products, orders, reviews = [] } = ctx;
  const shopId = shop?.id ?? products[0]?.shopId ?? 'shop-fallback';

  const playbookNoel = buildFallbackPlaybook(
    { seasonKey: 'NOEL', enableWebSearch: true },
    ctx,
  );

  const urgentRestockProp: ActionProposalDto = {
    id: 'prop-restock-urgent-1',
    shopId,
    type: 'INVENTORY_RESTOCK',
    status: 'PENDING',
    title: products[0]
      ? `Nhập bổ sung & giữ nhịp bán: ${products[0].name}`
      : 'Rà soát tồn kho SKU bán nhanh',
    summary:
      'Ưu tiên phân bổ vốn nhập lại SKU bán nhanh trước thời gian xưởng giao (lead time), bỏ qua SKU ít dữ liệu hoặc cận hạn.',
    estimatedImpactVnd: 1450000,
    confidenceLevel: orders.length >= 3 ? 'HIGH' : 'LOW',
    touchesHardSpecs: false,
    hardSpecWarning: null,
    preFlightConflicts: [],
    strategyOptions: [],
    targetProducts: products.slice(0, 2).map((p) => ({
      productId: p.id,
      productName: p.name,
      role: 'MAIN_OVERSTOCK',
      eligibleSkus: p.variants.map((v) => v.skuCode),
      excludedLowStockSkus: [],
      proposedSeoTitle: p.name,
      proposedDescriptionPatch: p.description.slice(0, 120),
    })),
    stopLossRule: {
      minRemainingStockThreshold: 5,
      maxTotalDiscountBudgetVnd: 1200000,
      currentDiscountSpentVnd: 0,
      autoFreezeOnQualitySpike: true,
    },
    steps: [
      {
        stepKey: 'STEP_REORDER',
        title: 'Chốt số lượng đặt xưởng dưới trần vốn',
        detail: 'Giữ tồn kho an toàn đủ 14 ngày bán tiếp theo.',
        enabled: true,
      },
    ],
    evidenceXray: {
      ordersAnalyzed: orders.length,
      reviewsAnalyzed: reviews.length,
      keyMetrics: [
        `Đơn hàng đã phân tích: ${orders.length}`,
        `Ngưỡng Cold-Start D-050: n_review >= 5 & n_order >= 3`,
      ],
      sampleReviews: [],
      webSources: [],
    },
    createdAt: new Date().toISOString(),
  };

  const docSpecProp: ActionProposalDto = {
    id: 'prop-doctor-hard-spec-1',
    shopId,
    type: 'LISTING_DOCTOR_PATCH',
    status: 'PENDING',
    title: products[1]
      ? `Bác sĩ Listing: Vá mô tả & bảng size (${products[1].name})`
      : 'Bác sĩ Listing: Bổ sung hướng dẫn chọn phân loại',
    summary:
      'Cập nhật bảng hướng dẫn chọn size / kiểm tra da nhạy cảm dựa trên bình luận thật (chạm thông số kỹ thuật cứng — cần tick xác nhận Đỏ).',
    estimatedImpactVnd: 920000,
    confidenceLevel: 'MEDIUM',
    touchesHardSpecs: true,
    hardSpecWarning:
      'Đề xuất chỉnh sửa nội dung liên quan thông số sản phẩm (thành phần / chất liệu). Chủ shop bắt buộc đối chiếu nhãn gốc & tick xác nhận trước khi Duyệt (D-051).',
    preFlightConflicts: [],
    strategyOptions: [],
    targetProducts: products.slice(1, 2).map((p) => ({
      productId: p.id,
      productName: p.name,
      role: 'MAIN_OVERSTOCK',
      eligibleSkus: p.variants.map((v) => v.skuCode),
      excludedLowStockSkus: [],
      proposedSeoTitle: p.name,
      proposedDescriptionPatch:
        'Bổ sung hướng dẫn chọn size & lưu ý sử dụng từ đánh giá thực tế khách đã mua.',
    })),
    steps: [
      {
        stepKey: 'STEP_DOC_PATCH',
        title: 'Cập nhật hướng dẫn chọn size/da minh bạch cho Buyer & AI Concierge',
        detail: 'Chatbot người mua giữ tư vấn trung lập 100%, không lái mua hàng tồn.',
        enabled: true,
      },
    ],
    evidenceXray: {
      ordersAnalyzed: orders.length,
      reviewsAnalyzed: reviews.length,
      keyMetrics: ['Số đánh giá phân tích BamiBERT: ' + reviews.length],
      sampleReviews: reviews.slice(0, 2).map((r) => ({
        reviewId: r.id,
        rating: r.rating,
        excerpt: r.content.slice(0, 100),
      })),
      webSources: [],
    },
    createdAt: new Date().toISOString(),
  };

  const top3Today = [playbookNoel, urgentRestockProp, docSpecProp].slice(0, 3);
  return {
    shopId,
    urgentAlertCount: top3Today.length,
    top3Today,
    proposals: [playbookNoel, urgentRestockProp, docSpecProp],
    autopilotConfig: {
      tier1AutoThankFiveStar: false,
      tier2StagingEnabled: true,
      maxAutoRepliesPerHour: 10,
      autoFreezePromoOnQualitySpike: true,
      recentAuditLogs: [
        {
          timestamp: new Date().toISOString(),
          action: 'GUARDRAIL_READY',
          reason: 'Bật chế độ Staging chờ Chủ shop phê duyệt thủ công (D-051).',
        },
      ],
    },
    source: 'computed',
  };
}

export async function fetchSellerActionProposals(
  token: string,
  status: 'ALL' | 'PENDING' | 'APPROVED' | 'ROLLED_BACK' | 'REJECTED' | 'AUTO_STOPPED' = 'ALL',
  fallbackCtx?: SellerSprint5FallbackContext,
): Promise<ActionProposalsListResponseDto> {
  try {
    const res = await requestJson<ActionProposalsListResponseDto>(
      `/seller/action-proposals?status=${encodeURIComponent(status)}`,
      { method: 'GET' },
      token,
    );
    return { ...res, source: 'api' };
  } catch (err) {
    if (!isEndpointUnavailableError(err)) throw err;
    if (!fallbackCtx) throw err;
    const base = buildFallbackActionProposalsList(fallbackCtx);
    if (status !== 'ALL') {
      return {
        ...base,
        proposals: base.proposals.filter((p) => p.status === status),
      };
    }
    return base;
  }
}

export async function generateSellerPlaybook(
  token: string,
  payload: GeneratePlaybookRequestDto,
  fallbackCtx?: SellerSprint5FallbackContext,
): Promise<ActionProposalDto> {
  try {
    return await requestJson<ActionProposalDto>(
      '/seller/action-proposals/generate',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
    );
  } catch (err) {
    if (!isEndpointUnavailableError(err)) throw err;
    if (!fallbackCtx) throw err;
    return buildFallbackPlaybook(payload, fallbackCtx);
  }
}

export async function approveSellerActionProposal(
  token: string,
  proposalId: string,
  payload: ApproveActionProposalRequestDto,
): Promise<ActionProposalDto> {
  const safePayload: ApproveActionProposalRequestDto = {
    ...payload,
    overrideDiscountValue:
      typeof payload.overrideDiscountValue === 'number'
        ? Math.min(30, Math.max(0, payload.overrideDiscountValue))
        : undefined,
  };
  return requestJson<ActionProposalDto>(
    `/seller/action-proposals/${encodeURIComponent(proposalId)}/approve`,
    { method: 'POST', body: JSON.stringify(safePayload) },
    token,
  );
}

export async function rollbackSellerActionProposal(
  token: string,
  proposalId: string,
): Promise<ActionProposalDto> {
  return requestJson<ActionProposalDto>(
    `/seller/action-proposals/${encodeURIComponent(proposalId)}/rollback`,
    { method: 'POST' },
    token,
  );
}

export async function updateSellerAutopilotConfig(
  token: string,
  config: AutopilotConfigDto,
): Promise<AutopilotConfigDto> {
  return requestJson<AutopilotConfigDto>(
    '/seller/shops/me/autopilot',
    { method: 'PUT', body: JSON.stringify(config) },
    token,
  );
}

/* ============================================================================
   Sprint 6 (DAC-58): Seller Moderation Notifications & Per-Shop Read State
   ============================================================================ */

export type SellerModerationTargetType = 'SHOP' | 'PRODUCT' | 'REVIEW';
export type SellerModerationStatus = 'OPEN' | 'RESOLVED';
export type SellerModerationAction =
  | 'WARN'
  | 'RESTRICT'
  | 'RESTORE_SALE'
  | 'CLEAR_FLAG'
  | 'HIDE_REVIEW'
  | 'RESTORE_REVIEW';

export interface SellerModerationNotificationDto {
  id: string;
  targetType: SellerModerationTargetType;
  targetId: string;
  status: SellerModerationStatus;
  reasonCode: string;
  action: SellerModerationAction | null;
  updatedAt: string;
}

const SELLER_MOD_READ_PREFIX = 'dacn2_seller_mod_read_v1_';

export async function fetchSellerModerationNotifications(
  token: string,
): Promise<SellerModerationNotificationDto[]> {
  try {
    const res = await requestJson<SellerModerationNotificationDto[]>(
      '/seller/moderation-notifications',
      { method: 'GET' },
      token,
    );
    return Array.isArray(res) ? res : [];
  } catch (err) {
    if (isEndpointUnavailableError(err)) return [];
    throw err;
  }
}

export function loadSellerModerationReadMap(
  shopId: string | null | undefined,
): Record<string, string> {
  if (!shopId) return {};
  try {
    const raw = window.localStorage.getItem(`${SELLER_MOD_READ_PREFIX}${shopId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

export function isSellerModerationUnread(
  notice: SellerModerationNotificationDto,
  readMap: Record<string, string>,
): boolean {
  const seenAt = readMap[notice.id];
  if (!seenAt) return true;
  return new Date(notice.updatedAt).getTime() > new Date(seenAt).getTime();
}

export function markSellerModerationRead(
  shopId: string | null | undefined,
  notice: SellerModerationNotificationDto,
): Record<string, string> {
  if (!shopId) return {};
  const prev = loadSellerModerationReadMap(shopId);
  const next = { ...prev, [notice.id]: notice.updatedAt };
  window.localStorage.setItem(
    `${SELLER_MOD_READ_PREFIX}${shopId}`,
    JSON.stringify(next),
  );
  return next;
}

export function markAllSellerModerationRead(
  shopId: string | null | undefined,
  notices: SellerModerationNotificationDto[],
): Record<string, string> {
  if (!shopId) return {};
  const next = { ...loadSellerModerationReadMap(shopId) };
  for (const n of notices) {
    next[n.id] = n.updatedAt;
  }
  window.localStorage.setItem(
    `${SELLER_MOD_READ_PREFIX}${shopId}`,
    JSON.stringify(next),
  );
  return next;
}

