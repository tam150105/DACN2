export type ProductCategory = 'FASHION' | 'LIPSTICK' | 'SKINCARE';
export type TargetGender = 'MALE' | 'FEMALE' | 'UNISEX';

export interface CategorySubItemDto {
  slug: string;
  name: string;
  productCount?: number;
}

export interface CategoryTreeNodeDto {
  slug: string;
  name: string;
  aiCategory: ProductCategory;
  aiCategories?: ProductCategory[];
  targetGender: TargetGender;
  order: number;
  productCount?: number;
  subCategories: CategorySubItemDto[];
}

export interface WilsonAspectScoreDto {
  wilsonScore: number;
  positive: number;
  neutral: number;
  negative: number;
}

export type SkuShieldStatus = 'SAFE' | 'WARNING';

export interface SkuShieldDto {
  status: SkuShieldStatus;
  title: string;
  message: string;
  affectedAspect: string;
  negativeCount: number;
  positiveCount: number;
}

export interface ReviewAiDigestPointDto {
  title: string;
  detail: string;
  mentionCount: number;
  aspect?: string | null;
  filterKeyword?: string | null;
}

export interface ReviewSelectionAdviceDto {
  label: string;
  headline: string;
  tips: string[];
}

export interface ReviewBuyVerdictDto {
  buyIf: string[];
  considerIf: string[];
}

export interface ProductReviewAiDigestDto {
  version: number;
  fingerprint: string;
  sourceReviewCount: number;
  isLowSample: boolean;
  overview: string;
  pros: ReviewAiDigestPointDto[];
  cons: ReviewAiDigestPointDto[];
  selectionAdvice: ReviewSelectionAdviceDto;
  verdict: ReviewBuyVerdictDto;
  modelUsed: string;
  generatedAt: string;
}

export interface ProductReviewSummaryDto {
  reviewCount: number;
  avgRating: number;
  aspectScores: Record<
    string,
    { positive: number; neutral: number; negative: number }
  >;
  verifiedReviewCount?: number;
  suspiciousReviewCount?: number;
  rawAvgRating?: number;
  trustWeightedRating?: number;
  trustScorePercent?: number;
  wilsonAspectScores?: Record<string, WilsonAspectScoreDto>;
  skuShieldHint?: string | null;
  skuShield?: SkuShieldDto | null;
  aiDigest?: ProductReviewAiDigestDto | null;
  updatedAt?: string | null;
}

export interface VisualDetectionDto {
  cropMode: 'YOLO_BBOX' | 'FULL_IMAGE_FALLBACK';
  detectedLabel: string | null;
  confidence: number | null;
  bbox: [number, number, number, number];
}

export interface VisualSearchItemDto {
  similarityPercent: number;
  product: PublicProductDto;
}

export interface VisualSearchResponseDto {
  detection: VisualDetectionDto;
  latencyMs: number;
  items: VisualSearchItemDto[];
}

export interface CompareProductColumnDto {
  product: PublicProductDto;
  minPrice: number;
  maxPrice: number;
  totalStock: number;
  trustScorePercent: number;
  trustWeightedRating: number;
  reviewCount: number;
  wilsonAspectScores: Record<string, WilsonAspectScoreDto>;
  skuShield: SkuShieldDto;
}

export interface ProductCompareResponseDto {
  category: ProductCategory;
  radarAxes: string[];
  products: CompareProductColumnDto[];
  aiVerdict: string;
  aiHighlights: string[];
  source: 'api' | 'preview';
}

export interface PublicReviewAspectTag {
  aspect: string;
  sentiment: 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
}

export interface PublicReviewItemDto {
  id: string;
  _id?: string;
  productId: string;
  shopId: string;
  skuCode?: string;
  buyerDisplayName: string;
  isVerifiedPurchase?: boolean;
  rating: number;
  content: string;
  editCount: number;
  revision: number;
  helpfulCount: number;
  viewerHasVoted?: boolean;
  createdAt?: string;
  aiSummary?: {
    analysisId: string | null;
    status: 'PENDING' | 'COMPLETED' | 'FAILED';
    modelVersion: string | null;
    aspects: PublicReviewAspectTag[];
    credibilityWeight: number;
    isSuspicious: boolean;
    suspicionReasons: string[];
  };
  sellerReply?: {
    draftText?: string | null;
    publishedText?: string | null;
    repliedAt?: string | null;
  };
}

export interface ProductReviewsResponseDto {
  productId: string;
  productName: string;
  category: ProductCategory;
  productSummary: ProductReviewSummaryDto;
  aiDigestStatus?: 'fresh' | 'stale' | 'empty';
  total: number;
  items: PublicReviewItemDto[];
}

export interface PublicSkuDto {
  id: string;
  skuCode: string;
  attributes: Record<string, string>;
  sellingPrice: number;
  stock: number;
}

export interface ActiveCampaignDealDto {
  campaignId: string;
  campaignSlug: string;
  campaignName: string;
  campaignBadge: string;
  campaignItemId: string;
  slotId: string;
  slotLabel: string;
  originalPrice: number;
  campaignPrice: number;
  discountPct: number;
  quotaLimit: number;
  soldCount: number;
  remainingQuota: number;
  endsAt: string;
}

export interface ProductSpecificationDto {
  name: string;
  value: string;
}

export interface PublicProductDto {
  id: string;
  shopId: string;
  shopName: string;
  category: ProductCategory;
  targetGender?: TargetGender;
  subCategory?: string;
  categoryPath?: string[];
  brand?: string | null;
  name: string;
  description: string;
  specifications?: ProductSpecificationDto[];
  images?: string[];
  weightGrams?: number;
  policyAndPromotions: string;
  reviewSummary?: ProductReviewSummaryDto;
  activeCampaignDeal?: ActiveCampaignDealDto | null;
  variants: PublicSkuDto[];
}

export interface PublicShopVoucherDto {
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  maxDiscount?: number | null;
  minOrderValue: number;
  expiresAt?: string | null;
  isActive: boolean;
}

export interface PublicStorefrontHeroSlideDto {
  imageUrl: string;
  headline: string;
  caption: string;
  ctaLabel: string;
  targetProductId?: string | null;
  targetSubCategory?: string | null;
}

export interface PublicStorefrontLookbookTileDto {
  imageUrl: string;
  label: string;
  targetSubCategory?: string | null;
}

export type PublicStorefrontBlockDto = import('./sellerApi').StorefrontBlockDto;

export interface PublicShopDto {
  shopId: string;
  shopSlug?: string;
  shopName: string;
  policyAndPromotions: string;
  logoUrl?: string | null;
  badge?: 'NONE' | 'MALL' | 'PREFERRED';
  vouchers?: PublicShopVoucherDto[];
  categories: ProductCategory[];
  productCount: number;
  products: PublicProductDto[];
}

export interface PublicPlatformCampaignBannerDto {
  enabled: boolean;
  badgeText: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaUrl: string;
  startsAt?: string | null;
  endsAt?: string | null;
}

export interface PublicPlatformTopSloganDto {
  enabled: boolean;
  text: string;
  linkUrl: string;
  bgColor: string;
  textColor: string;
  speedSeconds: number;
}

export type UiThemePackMode = 'META_2026' | 'CHRISTMAS_2026';

export interface PublicPlatformUiThemePackDto {
  pack: UiThemePackMode;
  snowfallEnabled: boolean;
}

export interface PublicPlatformConfigDto {
  campaignBanner: PublicPlatformCampaignBannerDto;
  topSlogan?: PublicPlatformTopSloganDto;
  uiThemePack?: PublicPlatformUiThemePackDto;
}

export interface PublicShopStorefrontDto extends PublicShopDto {
  description?: string | null;
  logoUrl?: string | null;
  coverUrl?: string | null;
  themeColor?: string;
  vouchers?: PublicShopVoucherDto[];
  storefrontLayout?: {
    version: number;
    publishedAt?: string | null;
    blocks: PublicStorefrontBlockDto[];
    pageStyle?: import('./sellerApi').StorefrontPageStyleDto;
    customCss?: string;
    composition?: import('./sellerApi').StorefrontCompositionNode[];
  } | null;
  shopStats?: {
    avgTrustRating: number;
    avgTrustScorePercent: number;
    totalReviews: number;
    replyRatePercent: number;
  };
}

export interface CatalogFetchResult {
  products: PublicProductDto[];
  source: 'api' | 'fallback';
}

export type HarnessContextScope = 'SHOP_SCOPED' | 'PLATFORM_WIDE';

export interface CardVariantOptionDto {
  id: string;
  skuCode: string;
  label: string;
  sellingPrice: number;
  stock: number;
}

export interface RecommendedProductCardDto {
  id: string;
  name: string;
  shopId: string;
  shopName: string;
  category: ProductCategory | string;
  imageUrl?: string | null;
  minPrice: number;
  totalStock: number;
  defaultVariantId?: string | null;
  defaultSkuCode?: string | null;
  variants?: CardVariantOptionDto[];
  trustWeightedRating: number;
  trustScorePercent: number;
  reviewCount: number;
  similarityPercent?: number | null;
  skuShield?: SkuShieldDto | null;
}

export interface WebSourceDto {
  title: string;
  url: string;
}

export type VirtualTryOnMode = 'OUTFIT' | 'COMPARE_AB' | 'PERSONAL';
export type VirtualTryOnScene =
  | 'STUDIO'
  | 'STREET'
  | 'BEACH'
  | 'CAFE'
  | 'OFFICE'
  | 'PARTY';
export type VirtualTryOnGender = 'MALE' | 'FEMALE' | 'UNISEX';

export interface VirtualTryOnResultDto {
  imageDataUrl: string;
  mode: VirtualTryOnMode | string;
  scene: VirtualTryOnScene | string;
  gender: VirtualTryOnGender | string;
  heightCm: number;
  weightKg: number;
  usedPersonalPhoto: boolean;
  stylistNote: string;
  sizeRecommendation?: string | null;
  disclaimer: string;
  modelUsed: string;
  latencyMs: number;
  cacheHit: boolean;
  products: RecommendedProductCardDto[];
}

export interface TryOnRackItem {
  id: string;
  name: string;
  imageUrl?: string | null;
  minPrice?: number;
  shopName?: string;
  category?: string;
}

export const OPEN_TRYON_EVENT = 'dacn2:open-tryon';

export interface OpenTryOnEventDetail {
  mode?: VirtualTryOnMode;
  products: TryOnRackItem[];
  autoRun?: boolean;
}

export function dispatchOpenTryOnEvent(detail: OpenTryOnEventDetail): void {
  window.dispatchEvent(
    new CustomEvent<OpenTryOnEventDetail>(OPEN_TRYON_EVENT, { detail }),
  );
}

export interface HarnessChatReply {
  traceId: string;
  reply: string;
  blockedByGuardrail: boolean;
  guardrailReason: string | null;
  activeLayers: string[];
  citations: string[];
  cacheHit?: boolean;
  latencyMs?: number;
  llmUsed?: string;
  recommendedProducts?: RecommendedProductCardDto[];
  followUpPrompts?: string[];
  visualDetection?: VisualDetectionDto | null;
  virtualTryOn?: VirtualTryOnResultDto | null;
  compareHighlights?: string[];
  webSources?: WebSourceDto[];
  webSearchQueries?: string[];
}

export const CATEGORY_LABELS: Record<ProductCategory | 'ALL', string> = {
  ALL: 'Tất cả',
  FASHION: 'Thời trang',
  LIPSTICK: 'Trang điểm & Son',
  SKINCARE: 'Chăm sóc da',
};

export const GENDER_LABELS: Record<TargetGender, string> = {
  MALE: 'Nam',
  FEMALE: 'Nữ',
  UNISEX: 'Unisex (Nam & Nữ)',
};

export function resolveRootCategorySlug(product: PublicProductDto): string {
  if (product.category === 'LIPSTICK' || product.category === 'SKINCARE') {
    return 'sac-dep';
  }
  return product.targetGender === 'FEMALE' ? 'thoi-trang-nu' : 'thoi-trang-nam';
}

export const CATEGORY_FALLBACK_IMAGES: Record<ProductCategory, string> = {
  FASHION:
    'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800',
  LIPSTICK:
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=800',
  SKINCARE:
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=800',
};

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api/v1';

const AI_BASE_URL =
  import.meta.env.VITE_AI_BASE_URL?.replace(/\/+$/, '') ||
  `${API_BASE_URL}/ai`;

/**
 * Fallback public catalog data matching Sprint 1 seed.
 */
const FALLBACK_PUBLIC_PRODUCTS: PublicProductDto[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    shopId: 'aaaa1111-1111-4111-8111-111111111111',
    shopName: 'Shop Thời Trang A (Việt Hàn Style)',
    category: 'FASHION',
    name: 'Áo Thun Cotton Compact Form Rộng',
    description:
      'Áo thun 100% cotton thoáng mát, giữ form tốt sau nhiều lần giặt.',
    images: [
      'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800',
    ],
    weightGrams: 250,
    policyAndPromotions:
      'Giảm 10% cho đơn từ 300.000đ. Đổi size miễn phí trong 7 ngày nếu còn nguyên tem mác. Không có chương trình đồng giá 1.000đ.',
    reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
    variants: [
      {
        id: '22222222-1111-4111-8111-111111111101',
        skuCode: 'AO-COTTON-TRANG-M',
        attributes: { color: 'Trắng', size: 'M' },
        sellingPrice: 199000,
        stock: 25,
      },
      {
        id: '22222222-1111-4111-8111-111111111102',
        skuCode: 'AO-COTTON-DEN-L',
        attributes: { color: 'Đen', size: 'L' },
        sellingPrice: 199000,
        stock: 18,
      },
    ],
  },
  {
    id: '11111111-2222-4222-8222-222222222201',
    shopId: 'bbbb2222-2222-4222-8222-222222222222',
    shopName: 'Shop Mỹ Phẩm B (Glow Beauty)',
    category: 'LIPSTICK',
    name: 'Son Kem Lì Nhung Mịn Velvet Tint',
    description:
      'Son kem lì lên màu chuẩn, lâu trôi 6-8 tiếng, không gây khô môi.',
    images: [
      'https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=800',
    ],
    weightGrams: 80,
    policyAndPromotions:
      'Tặng kèm 1 bông tẩy trang mini cho đơn từ 250.000đ. Cam kết hàng chính hãng 100%.',
    reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
    variants: [
      {
        id: '22222222-2222-4222-8222-222222222201',
        skuCode: 'SON-VELVET-01-DO-DAT',
        attributes: { shade: '#01 Đỏ Đất', weight: '4.5g' },
        sellingPrice: 245000,
        stock: 40,
      },
    ],
  },
  {
    id: '11111111-3333-4333-8333-333333333301',
    shopId: 'bbbb2222-2222-4222-8222-222222222222',
    shopName: 'Shop Mỹ Phẩm B (Glow Beauty)',
    category: 'SKINCARE',
    name: 'Serum Cấp Ẩm Phục Hồi Da B5 + HA',
    description:
      'Tinh chất cấp ẩm sâu, làm dịu da nhạy cảm, thấm nhanh không nhờn rít.',
    images: [
      'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=800',
    ],
    weightGrams: 150,
    policyAndPromotions:
      'Giảm 15.000đ khi mua kèm kem dưỡng. Hỗ trợ tư vấn loại da miễn phí.',
    reviewSummary: { reviewCount: 0, avgRating: 0, aspectScores: {} },
    variants: [
      {
        id: '22222222-3333-4333-8333-333333333301',
        skuCode: 'SERUM-B5-30ML',
        attributes: { volume: '30ml', skinType: 'Mọi loại da' },
        sellingPrice: 320000,
        stock: 15,
      },
    ],
  },
];

function sanitizePublicSku(raw: PublicSkuDto): PublicSkuDto {
  return {
    id: raw.id,
    skuCode: raw.skuCode,
    attributes: raw.attributes ?? {},
    sellingPrice: Number(raw.sellingPrice),
    stock: Number(raw.stock),
  };
}

function sanitizePublicProduct(raw: PublicProductDto): PublicProductDto {
  const images = Array.isArray(raw.images)
    ? raw.images.filter(
        (img): img is string =>
          typeof img === 'string' && img.trim().length > 0,
      )
    : [];

  const specifications = Array.isArray(raw.specifications)
    ? raw.specifications
        .filter(
          (spec): spec is ProductSpecificationDto =>
            Boolean(spec) &&
            typeof spec.name === 'string' &&
            spec.name.trim().length > 0 &&
            typeof spec.value === 'string' &&
            spec.value.trim().length > 0,
        )
        .map((spec) => ({
          name: spec.name.trim(),
          value: spec.value.trim(),
        }))
    : [];

  return {
    id: raw.id,
    shopId: raw.shopId,
    shopName: raw.shopName,
    category: raw.category,
    targetGender: raw.targetGender,
    subCategory: raw.subCategory,
    categoryPath: Array.isArray(raw.categoryPath) ? raw.categoryPath : undefined,
    brand:
      typeof raw.brand === 'string' && raw.brand.trim().length > 0
        ? raw.brand.trim()
        : null,
    name: raw.name,
    description: raw.description,
    specifications,
    images,
    weightGrams:
      typeof raw.weightGrams === 'number' ? raw.weightGrams : undefined,
    policyAndPromotions: raw.policyAndPromotions,
    reviewSummary: raw.reviewSummary,
    activeCampaignDeal: raw.activeCampaignDeal ?? null,
    variants: Array.isArray(raw.variants)
      ? raw.variants.map(sanitizePublicSku)
      : [],
  };
}

export function getProductImageUrl(product: PublicProductDto): string {
  const firstImage = product.images?.find(
    (img) => typeof img === 'string' && img.trim().length > 0,
  );
  return firstImage ?? CATEGORY_FALLBACK_IMAGES[product.category];
}

function filterFallbackProducts(params?: {
  q?: string;
  category?: ProductCategory | 'ALL';
  shopId?: string;
}): PublicProductDto[] {
  const keyword = params?.q?.trim().toLowerCase() ?? '';
  const category =
    params?.category && params.category !== 'ALL' ? params.category : undefined;
  const shopId = params?.shopId?.trim() ?? '';

  return FALLBACK_PUBLIC_PRODUCTS.filter((item) => {
    if (category && item.category !== category) return false;
    if (shopId && item.shopId !== shopId) return false;
    if (!keyword) return true;
    return (
      item.name.toLowerCase().includes(keyword) ||
      item.description.toLowerCase().includes(keyword) ||
      item.shopName.toLowerCase().includes(keyword) ||
      item.variants.some((v) => v.skuCode.toLowerCase().includes(keyword))
    );
  }).map(sanitizePublicProduct);
}

export async function fetchPublicCategories(): Promise<CategoryTreeNodeDto[]> {
  try {
    const response = await fetch(`${API_BASE_URL}/catalog/categories`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    return (await response.json()) as CategoryTreeNodeDto[];
  } catch {
    return [
      {
        slug: 'thoi-trang-nam',
        name: 'Thời Trang Nam',
        aiCategory: 'FASHION',
        targetGender: 'MALE',
        order: 1,
        subCategories: [],
      },
      {
        slug: 'thoi-trang-nu',
        name: 'Thời Trang Nữ',
        aiCategory: 'FASHION',
        targetGender: 'FEMALE',
        order: 2,
        subCategories: [],
      },
      {
        slug: 'sac-dep',
        name: 'Sắc Đẹp',
        aiCategory: 'SKINCARE',
        aiCategories: ['LIPSTICK', 'SKINCARE'],
        targetGender: 'UNISEX',
        order: 3,
        subCategories: [],
      },
    ];
  }
}

export async function fetchPublicCatalog(params?: {
  q?: string;
  category?: ProductCategory | 'ALL';
  categorySlug?: string;
  gender?: TargetGender;
  subCategory?: string;
  shopId?: string;
}): Promise<CatalogFetchResult> {
  const search = new URLSearchParams();
  if (params?.q?.trim()) search.set('q', params.q.trim());
  if (params?.category && params.category !== 'ALL') {
    search.set('category', params.category);
  }
  if (params?.categorySlug?.trim()) {
    search.set('categorySlug', params.categorySlug.trim());
  }
  if (params?.gender) {
    search.set('gender', params.gender);
  }
  if (params?.subCategory?.trim()) {
    search.set('subCategory', params.subCategory.trim());
  }
  if (params?.shopId?.trim()) search.set('shopId', params.shopId.trim());

  const queryString = search.toString();
  const url = `${API_BASE_URL}/catalog/products${queryString ? `?${queryString}` : ''}`;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as PublicProductDto[];
    return {
      products: data.map(sanitizePublicProduct),
      source: 'api',
    };
  } catch {
    return {
      products: filterFallbackProducts(params),
      source: 'fallback',
    };
  }
}

export async function fetchPublicProductById(
  productId: string,
): Promise<PublicProductDto | null> {
  try {
    const response = await fetch(
      `${API_BASE_URL}/catalog/products/${encodeURIComponent(productId)}`,
    );
    if (response.status === 404 || response.status === 403) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as PublicProductDto;
    return sanitizePublicProduct(data);
  } catch {
    const fallback = FALLBACK_PUBLIC_PRODUCTS.find((p) => p.id === productId);
    return fallback ? sanitizePublicProduct(fallback) : null;
  }
}

export function toShopSlug(shopName?: string | null, fallbackId = ''): string {
  const normalized = (shopName || '')
    .replace(/rom&nd/gi, 'romand')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || fallbackId;
}

export function buildShopPath(
  shop: {
    id?: string | null;
    shopId?: string | null;
    name?: string | null;
    shopName?: string | null;
    shopSlug?: string | null;
  },
  query = '',
): string {
  const fallbackId = (shop.shopId || shop.id || '').trim();
  const slug =
    shop.shopSlug?.trim() ||
    toShopSlug(shop.shopName || shop.name, fallbackId);
  const qs = query ? (query.startsWith('?') ? query : `?${query}`) : '';
  return `/shops/${encodeURIComponent(slug || fallbackId)}${qs}`;
}

export async function fetchPublicShopStorefront(
  shopId: string,
): Promise<PublicShopStorefrontDto | null> {
  try {
    const response = await fetch(
      `${API_BASE_URL}/catalog/shops/${encodeURIComponent(shopId)}`,
    );
    if (response.status === 404 || response.status === 403) {
      return null;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as PublicShopStorefrontDto;
    return {
      ...data,
      shopSlug: data.shopSlug || toShopSlug(data.shopName, data.shopId),
      products: (data.products ?? []).map(sanitizePublicProduct),
    };
  } catch {
    const all = await fetchPublicShops();
    const key = shopId.trim().toLowerCase();
    const found = all.find(
      (s) =>
        s.shopId === shopId ||
        (s.shopSlug && s.shopSlug.toLowerCase() === key) ||
        toShopSlug(s.shopName, s.shopId) === key,
    );
    return found
      ? {
          ...found,
          shopSlug: found.shopSlug || toShopSlug(found.shopName, found.shopId),
          themeColor: '#111827',
          vouchers: [],
        }
      : null;
  }
}

export async function fetchPublicShops(): Promise<PublicShopDto[]> {
  try {
    const response = await fetch(`${API_BASE_URL}/catalog/shops`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const data = (await response.json()) as PublicShopDto[];
    return data.map((shop) => ({
      ...shop,
      products: shop.products.map(sanitizePublicProduct),
    }));
  } catch {
    const shopMap = new Map<string, PublicShopDto>();
    for (const product of FALLBACK_PUBLIC_PRODUCTS) {
      const existing = shopMap.get(product.shopId);
      if (!existing) {
        shopMap.set(product.shopId, {
          shopId: product.shopId,
          shopName: product.shopName,
          policyAndPromotions: product.policyAndPromotions,
          categories: [product.category],
          productCount: 1,
          products: [sanitizePublicProduct(product)],
        });
      } else {
        if (!existing.categories.includes(product.category)) {
          existing.categories.push(product.category);
        }
        existing.products.push(sanitizePublicProduct(product));
        existing.productCount = existing.products.length;
      }
    }
    return Array.from(shopMap.values());
  }
}

export async function sendBuyerHarnessChat(params: {
  message: string;
  contextScope: HarnessContextScope;
  shopId?: string | null;
  productId?: string | null;
  sessionId?: string;
}): Promise<{ ok: true; data: HarnessChatReply } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);

  try {
    const response = await fetch(`${AI_BASE_URL}/harness/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        message: params.message,
        contextScope: params.contextScope,
        shopId: params.contextScope === 'SHOP_SCOPED' ? params.shopId ?? null : null,
        productId: params.productId ?? null,
        role: 'BUYER',
        sessionId: params.sessionId ?? 'web-buyer-session',
      }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as HarnessChatReply;
    return { ok: true, data };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? 'Trợ lý AI phản hồi quá thời gian chờ (20s). Vui lòng thử lại.'
        : 'Dịch vụ AI Harness (FastAPI cổng 8000) hiện chưa bật hoặc không thể kết nối.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function streamBuyerHarnessChat(
  params: {
    message: string;
    contextScope: HarnessContextScope;
    shopId?: string | null;
    productId?: string | null;
    sessionId?: string;
  },
  callbacks: {
    onStatus?: (step: string, label: string) => void;
    onMeta?: (meta: Omit<HarnessChatReply, 'reply'>) => void;
    onDelta?: (chunk: string) => void;
    onDone?: () => void;
  },
): Promise<{ ok: true; data: HarnessChatReply } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 80000);

  try {
    const response = await fetch(`${AI_BASE_URL}/harness/chat/stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      signal: controller.signal,
      body: JSON.stringify({
        message: params.message,
        contextScope: params.contextScope,
        shopId: params.contextScope === 'SHOP_SCOPED' ? params.shopId ?? null : null,
        productId: params.productId ?? null,
        role: 'BUYER',
        sessionId: params.sessionId ?? 'web-buyer-session',
      }),
    });

    if (!response.ok || !response.body) {
      return sendBuyerHarnessChat(params);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';
    let collectedMeta: Omit<HarnessChatReply, 'reply'> | null = null;
    let fullText = '';
    let streamError: string | null = null;

    const processBlock = (rawBlock: string) => {
      const lines = rawBlock.split(/\r?\n/);
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (!dataLines.length) return;
      const rawJson = dataLines.join('\n');
      try {
        const parsed = JSON.parse(rawJson) as Record<string, unknown>;
        if (eventName === 'status') {
          callbacks.onStatus?.(
            String(parsed.step ?? ''),
            String(parsed.label ?? ''),
          );
        } else if (eventName === 'meta') {
          collectedMeta = parsed as unknown as Omit<HarnessChatReply, 'reply'>;
          callbacks.onMeta?.(collectedMeta);
        } else if (eventName === 'delta') {
          const piece = String(parsed.text ?? '');
          if (piece) {
            fullText += piece;
            callbacks.onDelta?.(piece);
          }
        } else if (eventName === 'error') {
          streamError = String(
            parsed.detail ?? 'Trợ lý AI gặp lỗi khi xử lý yêu cầu.',
          );
        } else if (eventName === 'done') {
          callbacks.onDone?.();
        }
      } catch {
        // Ignore malformed partial JSON frames
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';
      for (const blk of blocks) {
        if (blk.trim()) processBlock(blk);
      }
    }
    if (buffer.trim()) {
      processBlock(buffer);
    }

    if (streamError) {
      return { ok: false, error: streamError };
    }
    if (!collectedMeta) {
      return sendBuyerHarnessChat(params);
    }
    const finalReply: HarnessChatReply = {
      ...(collectedMeta as Omit<HarnessChatReply, 'reply'>),
      reply: fullText,
    };
    return { ok: true, data: finalReply };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? 'Trợ lý AI phản hồi quá thời gian chờ (80s). Vui lòng thử lại.'
        : 'Dịch vụ AI Harness (FastAPI cổng 8000) hiện chưa bật hoặc không thể kết nối.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function sendBuyerVisualHarnessChat(params: {
  imageFile: File;
  message?: string;
  contextScope: HarnessContextScope;
  shopId?: string | null;
  productId?: string | null;
  sessionId?: string;
}): Promise<{ ok: true; data: HarnessChatReply } | { ok: false; error: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 80000);

  try {
    const form = new FormData();
    form.append('image', params.imageFile);
    form.append(
      'message',
      params.message?.trim() || 'Tìm giúp mình sản phẩm giống ảnh này',
    );
    form.append('contextScope', params.contextScope);
    if (params.contextScope === 'SHOP_SCOPED' && params.shopId) {
      form.append('shopId', params.shopId);
    }
    if (params.productId) {
      form.append('productId', params.productId);
    }
    if (params.sessionId) {
      form.append('sessionId', params.sessionId);
    }

    const response = await fetch(`${AI_BASE_URL}/harness/visual-chat`, {
      method: 'POST',
      signal: controller.signal,
      body: form,
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = (await response.json()) as HarnessChatReply;
    return { ok: true, data };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? 'Quá trình phân tích & tạo ảnh mất quá thời gian chờ (80s). Vui lòng thử lại.'
        : 'Không thể gửi ảnh tới dịch vụ AI Visual Search (:8000).',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function requestBuyerVirtualTryOn(params: {
  productIds: string[];
  mode: VirtualTryOnMode;
  gender: VirtualTryOnGender;
  heightCm: number;
  weightKg: number;
  scene: VirtualTryOnScene;
  customNote?: string;
  personImageFile?: File | null;
}): Promise<
  { ok: true; data: VirtualTryOnResultDto } | { ok: false; error: string }
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 85000);

  try {
    const form = new FormData();
    form.append('productIds', JSON.stringify(params.productIds.slice(0, 3)));
    form.append('mode', params.mode);
    form.append('gender', params.gender);
    form.append('heightCm', String(params.heightCm));
    form.append('weightKg', String(params.weightKg));
    form.append('scene', params.scene);
    if (params.customNote?.trim()) {
      form.append('customNote', params.customNote.trim());
    }
    if (params.personImageFile) {
      form.append('personImage', params.personImageFile);
    }

    const response = await fetch(`${AI_BASE_URL}/harness/try-on`, {
      method: 'POST',
      signal: controller.signal,
      body: form,
    });

    if (!response.ok) {
      const errBody = (await response.json().catch(() => null)) as {
        detail?: string;
        message?: string;
      } | null;
      return {
        ok: false,
        error:
          errBody?.detail ||
          errBody?.message ||
          `Không thể tạo ảnh mặc thử (HTTP ${response.status}).`,
      };
    }

    const data = (await response.json()) as VirtualTryOnResultDto;
    return { ok: true, data };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      error: isAbort
        ? 'Phòng Thử Đồ AI mất quá thời gian chờ (85s). Vui lòng thử lại.'
        : 'Không thể kết nối dịch vụ Phòng Thử Đồ AI (:8000).',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchProductReviews(
  productId: string,
  options?: {
    filter?: 'all' | 'verified' | 'suspicious';
    sort?: 'newest' | 'helpful';
  },
): Promise<ProductReviewsResponseDto | null> {
  const search = new URLSearchParams();
  if (options?.filter) search.set('filter', options.filter);
  if (options?.sort) search.set('sort', options.sort);
  const qs = search.toString();
  try {
    const response = await fetch(
      `${API_BASE_URL}/catalog/products/${encodeURIComponent(productId)}/reviews${qs ? `?${qs}` : ''}`,
    );
    if (!response.ok) return null;
    return (await response.json()) as ProductReviewsResponseDto;
  } catch {
    return null;
  }
}

export async function fetchProductReviewAiDigest(
  productId: string,
  force = false,
): Promise<{
  productId: string;
  cached: boolean;
  aiDigest: ProductReviewAiDigestDto | null;
} | null> {
  try {
    const qs = force ? '?force=true' : '';
    const response = await fetch(
      `${API_BASE_URL}/catalog/products/${encodeURIComponent(productId)}/reviews/ai-digest${qs}`,
    );
    if (!response.ok) return null;
    return (await response.json()) as {
      productId: string;
      cached: boolean;
      aiDigest: ProductReviewAiDigestDto | null;
    };
  } catch {
    return null;
  }
}

export async function toggleReviewHelpful(
  reviewId: string,
  accessToken: string,
): Promise<{ reviewId: string; helpfulCount: number; viewerHasVoted: boolean } | null> {
  try {
    const response = await fetch(
      `${API_BASE_URL}/reviews/${encodeURIComponent(reviewId)}/helpful`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    );
    if (!response.ok) return null;
    return (await response.json()) as {
      reviewId: string;
      helpfulCount: number;
      viewerHasVoted: boolean;
    };
  } catch {
    return null;
  }
}

export function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)}₫`;
}

export const SPRINT3_ASPECT_LABELS_VI: Record<string, string> = {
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

export const SPRINT3_CATEGORY_RADAR_AXES: Record<ProductCategory, string[]> = {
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

const SENSITIVE_SHIELD_ASPECTS: Record<ProductCategory, string[]> = {
  FASHION: ['size_fit', 'fabric'],
  LIPSTICK: ['lipstick_texture', 'staying_power', 'lipstick_colour'],
  SKINCARE: ['skin_reaction', 'skin_suitability', 'skincare_effectiveness'],
};

const ASPECT_WARNING_TIPS_VI: Record<string, { title: string; advice: string }> = {
  size_fit: {
    title: 'Lưu ý chọn size từ khách mua trước',
    advice: 'bạn nên đối chiếu kỹ bảng số đo hoặc cân nhắc tăng 1 size nếu thích mặc thoải mái.',
  },
  fabric: {
    title: 'Lưu ý chất liệu vải',
    advice: 'một số khách phản ánh độ dày/mịn của chất vải, nên xem kỹ ảnh cận chất liệu trước khi chọn.',
  },
  lipstick_texture: {
    title: 'Lưu ý chất son & độ ẩm môi',
    advice: 'nên dưỡng ẩm môi trước khi tô nếu bạn có môi khô hoặc chọn tông lì nhẹ.',
  },
  staying_power: {
    title: 'Lưu ý độ bám màu son',
    advice: 'son có thể trôi nhẹ khi ăn uống nhiều dầu mỡ, cân nhắc mang theo dặm lại.',
  },
  lipstick_colour: {
    title: 'Lưu ý sắc độ màu son thực tế',
    advice: 'màu son lên môi phụ thuộc sắc tố nền môi, hãy kiểm tra swatch thực tế trong đánh giá.',
  },
  skin_reaction: {
    title: 'Cảnh báo phản ứng da nhạy cảm',
    advice: 'bạn có làn da dễ kích ứng nên test thử ở vùng nhỏ (cổ tay/quai hàm) 24h trước khi thoa toàn mặt.',
  },
  skin_suitability: {
    title: 'Lưu ý độ hợp từng loại da',
    advice: 'kiểm tra kỹ phân loại cho da dầu, da khô hoặc da nhạy cảm phù hợp với bạn.',
  },
  skincare_effectiveness: {
    title: 'Lưu ý tốc độ hiệu quả dưỡng da',
    advice: 'hiệu quả phụ thuộc cơ địa và chu trình dưỡng da, cần kiên trì sử dụng đều đặn.',
  },
};

/**
 * Resolves the 2-state Smart Fit / Skin Shield (`D-044`).
 * Uses authoritative Backend `reviewSummary.skuShield` when present;
 * deterministically derives from `BamiBERT` aspect counts otherwise.
 */
export function resolveProductSkuShield(product: PublicProductDto): SkuShieldDto {
  const serverShield = product.reviewSummary?.skuShield;
  if (serverShield && (serverShield.status === 'SAFE' || serverShield.status === 'WARNING')) {
    return serverShield;
  }

  const summary = product.reviewSummary;
  const sensitiveAxes = SENSITIVE_SHIELD_ASPECTS[product.category];
  const primaryAspect = sensitiveAxes[0];

  if (!summary || summary.reviewCount === 0) {
    return {
      status: 'SAFE',
      title: 'Khiên chọn phân loại · Trạng thái An toàn',
      message:
        'Chưa ghi nhận phản ánh tiêu cực về size hay kích ứng. Bạn có thể tự tin chọn đúng phân loại theo thông số shop cung cấp.',
      affectedAspect: primaryAspect,
      negativeCount: 0,
      positiveCount: 0,
    };
  }

  let worstAspect = primaryAspect;
  let maxNegative = -1;
  let worstPositive = 0;

  let bestPositive = 0;
  let bestAspect = primaryAspect;
  let bestAspectNegative = 0;

  for (const asp of sensitiveAxes) {
    const wilson = summary.wilsonAspectScores?.[asp];
    const counts = wilson ?? summary.aspectScores?.[asp];
    const neg = counts?.negative ?? 0;
    const pos = counts?.positive ?? 0;

    if (neg > maxNegative) {
      maxNegative = neg;
      worstAspect = asp;
      worstPositive = pos;
    }
    if (pos >= bestPositive) {
      bestPositive = pos;
      bestAspect = asp;
      bestAspectNegative = neg;
    }
  }

  if (maxNegative >= 2) {
    const tip = ASPECT_WARNING_TIPS_VI[worstAspect];
    const label = SPRINT3_ASPECT_LABELS_VI[worstAspect] ?? worstAspect;
    return {
      status: 'WARNING',
      title: tip?.title ?? `Lưu ý khía cạnh ${label} từ khách đã mua`,
      message: `Có ${maxNegative} khách mua trước phản ánh về ${label.toLowerCase()} — ${
        tip?.advice ?? 'hãy đọc kỹ review chi tiết trước khi đặt hàng.'
      }`,
      affectedAspect: worstAspect,
      negativeCount: maxNegative,
      positiveCount: Math.max(0, worstPositive),
    };
  }

  const aspectLabel = SPRINT3_ASPECT_LABELS_VI[bestAspect] ?? bestAspect;
  return {
    status: 'SAFE',
    title: `Khiên Chọn SKU An Toàn (${aspectLabel})`,
    message:
      bestPositive > 0
        ? `${bestPositive} đánh giá thực tế khen ngợi ${aspectLabel.toLowerCase()} chuẩn mô tả (chỉ ${bestAspectNegative} phản ánh nhỏ). Bạn có thể yên tâm chọn phân loại.`
        : 'Đa số đánh giá tích cực và chưa vượt ngưỡng cảnh báo rủi ro chọn nhầm phân loại.',
    affectedAspect: bestAspect,
    negativeCount: bestAspectNegative,
    positiveCount: bestPositive,
  };
}

export async function visualSearchCatalog(params: {
  imageFile: File;
  category?: ProductCategory | 'ALL';
  maxPrice?: number;
  q?: string;
  limit?: number;
}): Promise<
  | { ok: true; data: VisualSearchResponseDto }
  | { ok: false; status: number; message: string; endpointUnavailable: boolean }
> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (
    params.imageFile.type &&
    !allowedTypes.includes(params.imageFile.type.toLowerCase())
  ) {
    return {
      ok: false,
      status: 400,
      message: 'Chỉ hỗ trợ ảnh JPG, PNG hoặc WebP.',
      endpointUnavailable: false,
    };
  }
  if (params.imageFile.size > 5 * 1024 * 1024) {
    return {
      ok: false,
      status: 400,
      message: 'Dung lượng ảnh vượt quá giới hạn 5MB.',
      endpointUnavailable: false,
    };
  }

  const formData = new FormData();
  formData.append('image', params.imageFile);
  if (params.category && params.category !== 'ALL') {
    formData.append('category', params.category);
  }
  if (typeof params.maxPrice === 'number' && params.maxPrice > 0) {
    formData.append('maxPrice', String(params.maxPrice));
  }
  if (params.q?.trim()) {
    formData.append('q', params.q.trim());
  }
  formData.append('limit', String(params.limit ?? 10));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);

  try {
    const response = await fetch(`${API_BASE_URL}/catalog/visual-search`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        message?: string | string[];
      } | null;
      const errMsg = Array.isArray(payload?.message)
        ? payload.message.join(', ')
        : payload?.message;

      const unavailable =
        response.status === 404 ||
        response.status === 501 ||
        response.status === 502 ||
        response.status === 503;

      return {
        ok: false,
        status: response.status,
        message:
          errMsg ||
          (unavailable
            ? 'Endpoint Visual Search (POST /api/v1/catalog/visual-search) chưa sẵn sàng trên Backend/AI.'
            : `Lỗi tìm kiếm hình ảnh (HTTP ${response.status}).`),
        endpointUnavailable: unavailable,
      };
    }

    const raw = (await response.json()) as {
      detection?: VisualDetectionDto;
      latencyMs?: number;
      items?: Array<{ similarityPercent: number; product: PublicProductDto }>;
    };

    const detection: VisualDetectionDto = raw.detection ?? {
      cropMode: 'FULL_IMAGE_FALLBACK',
      detectedLabel: null,
      confidence: null,
      bbox: [0.08, 0.08, 0.92, 0.92],
    };

    const items: VisualSearchItemDto[] = (raw.items ?? [])
      .filter((item) => item?.product)
      .map((item) => ({
        similarityPercent: Math.max(
          0,
          Math.min(100, Number(item.similarityPercent) || 0),
        ),
        product: sanitizePublicProduct(item.product),
      }));

    return {
      ok: true,
      data: {
        detection,
        latencyMs: Number(raw.latencyMs) || 0,
        items,
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      message: isAbort
        ? 'Visual Search phản hồi quá 18s (YOLOv8n + CLIP đang khởi tạo).'
        : 'Không thể kết nối Backend Visual Search tại cổng 3000.',
      endpointUnavailable: !isAbort,
    };
  } finally {
    clearTimeout(timer);
  }
}

function buildCompareWilsonMap(
  product: PublicProductDto,
): Record<string, WilsonAspectScoreDto> {
  const axes = SPRINT3_CATEGORY_RADAR_AXES[product.category];
  const existing = product.reviewSummary?.wilsonAspectScores;
  const countsMap = product.reviewSummary?.aspectScores;
  const result: Record<string, WilsonAspectScoreDto> = {};

  for (const axis of axes) {
    if (existing?.[axis]) {
      result[axis] = existing[axis];
      continue;
    }
    const c = countsMap?.[axis] ?? { positive: 0, neutral: 0, negative: 0 };
    const total = c.positive + c.neutral + c.negative;
    if (total <= 0) {
      result[axis] = { wilsonScore: 0, positive: 0, neutral: 0, negative: 0 };
    } else {
      const p = c.positive / total;
      const z = 1.96;
      const z2 = z * z;
      const num = p + z2 / (2 * total) - z * Math.sqrt((p * (1 - p)) / total + z2 / (4 * total * total));
      const den = 1 + z2 / total;
      result[axis] = {
        wilsonScore: Math.round(Math.max(0, Math.min(1, num / den)) * 1000) / 10,
        positive: c.positive,
        neutral: c.neutral,
        negative: c.negative,
      };
    }
  }
  return result;
}

function buildClientPreviewCompare(
  rawProducts: PublicProductDto[],
): { ok: true; data: ProductCompareResponseDto } | { ok: false; status: number; message: string } {
  if (rawProducts.length < 2 || rawProducts.length > 3) {
    return {
      ok: false,
      status: 400,
      message: 'Bàn cân AI Đối Đầu yêu cầu chọn từ 2 đến 3 sản phẩm.',
    };
  }

  const category = rawProducts[0].category;
  const hasMismatch = rawProducts.some((p) => p.category !== category);
  if (hasMismatch) {
    return {
      ok: false,
      status: 400,
      message: `Chỉ được so sánh các sản phẩm CÙNG NGÀNH hàng (${CATEGORY_LABELS[category]}).`,
    };
  }

  const radarAxes = SPRINT3_CATEGORY_RADAR_AXES[category];
  const columns: CompareProductColumnDto[] = rawProducts.map((product) => {
    const prices = product.variants.map((v) => v.sellingPrice);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
    const totalStock = product.variants.reduce((sum, v) => sum + v.stock, 0);
    const reviewCount = product.reviewSummary?.reviewCount ?? 0;
    const trustScorePercent = product.reviewSummary?.trustScorePercent ?? 100;
    const trustWeightedRating =
      product.reviewSummary?.trustWeightedRating ??
      product.reviewSummary?.avgRating ??
      0;

    return {
      product,
      minPrice,
      maxPrice,
      totalStock,
      trustScorePercent,
      trustWeightedRating,
      reviewCount,
      wilsonAspectScores: buildCompareWilsonMap(product),
      skuShield: resolveProductSkuShield(product),
    };
  });

  const bestTrust = [...columns].sort(
    (a, b) =>
      b.trustWeightedRating - a.trustWeightedRating ||
      b.trustScorePercent - a.trustScorePercent,
  )[0];
  const bestPrice = [...columns].sort((a, b) => a.minPrice - b.minPrice)[0];

  const aiVerdict =
    bestTrust.product.id === bestPrice.product.id
      ? `${bestTrust.product.name} nổi bật toàn diện nhất cả về giá mở bán (${formatVnd(bestPrice.minPrice)}) lẫn điểm sao thực tế (${bestTrust.trustWeightedRating.toFixed(1)}★ · AI Trust ${bestTrust.trustScorePercent}%).`
      : `Nếu ưu tiên độ hài lòng & uy tín đánh giá thực tế, ${bestTrust.product.name} dẫn đầu với ${bestTrust.trustWeightedRating.toFixed(1)}★ (Trust ${bestTrust.trustScorePercent}%). Nếu tối ưu ngân sách, ${bestPrice.product.name} tiết kiệm hơn từ ${formatVnd(bestPrice.minPrice)}.`;

  const aiHighlights = columns.map((col) => {
    const shieldText =
      col.skuShield.status === 'WARNING'
        ? `Lưu ý SKU (${col.skuShield.negativeCount} góp ý)`
        : 'Khiên SKU An toàn';
    return `${col.product.name}: Giá từ ${formatVnd(col.minPrice)} · Còn ${col.totalStock} sp · Trust ${col.trustScorePercent}% · ${shieldText}.`;
  });

  return {
    ok: true,
    data: {
      category,
      radarAxes,
      products: columns,
      aiVerdict,
      aiHighlights,
      source: 'preview',
    },
  };
}

async function resolveComparePreviewFallback(
  productIds: string[],
  fallbackProducts?: PublicProductDto[],
): Promise<
  | { ok: true; data: ProductCompareResponseDto }
  | { ok: false; status: number; message: string }
> {
  const resolved = await Promise.all(
    productIds.map(async (id) => {
      const fetched = await fetchPublicProductById(id);
      if (fetched) return fetched;
      return fallbackProducts?.find((p) => p.id === id) ?? null;
    }),
  );
  const valid = resolved.filter((p): p is PublicProductDto => p !== null);
  return buildClientPreviewCompare(valid);
}

export async function compareCatalogProducts(
  productIds: string[],
  fallbackProducts?: PublicProductDto[],
): Promise<
  | { ok: true; data: ProductCompareResponseDto }
  | { ok: false; status: number; message: string }
> {
  if (productIds.length < 2 || productIds.length > 3) {
    return {
      ok: false,
      status: 400,
      message: 'Vui lòng chọn 2 hoặc 3 sản phẩm cùng ngành để so sánh.',
    };
  }

  try {
    const response = await fetch(`${API_BASE_URL}/catalog/compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productIds }),
    });

    if (response.ok) {
      const raw = (await response.json()) as {
        category: ProductCategory;
        radarAxes?: string[];
        products: Array<Record<string, unknown>>;
        aiVerdict?: string;
        aiHighlights?: string[];
      };

      const radarAxes =
        Array.isArray(raw.radarAxes) && raw.radarAxes.length > 0
          ? raw.radarAxes
          : SPRINT3_CATEGORY_RADAR_AXES[raw.category];

      const columns: CompareProductColumnDto[] = (raw.products ?? []).map(
        (entry) => {
          const rawProd = (entry.product ?? entry) as PublicProductDto;
          const product = sanitizePublicProduct(rawProd);
          const prices = product.variants.map((v) => v.sellingPrice);
          const fallbackMin = prices.length > 0 ? Math.min(...prices) : 0;
          const fallbackMax = prices.length > 0 ? Math.max(...prices) : 0;
          const fallbackStock = product.variants.reduce((s, v) => s + v.stock, 0);

          const serverShield =
            (entry.skuShield as SkuShieldDto | undefined) ??
            product.reviewSummary?.skuShield ??
            undefined;

          return {
            product,
            minPrice:
              typeof entry.minPrice === 'number' ? entry.minPrice : fallbackMin,
            maxPrice:
              typeof entry.maxPrice === 'number' ? entry.maxPrice : fallbackMax,
            totalStock:
              typeof entry.totalStock === 'number'
                ? entry.totalStock
                : fallbackStock,
            trustScorePercent:
              typeof entry.trustScorePercent === 'number'
                ? entry.trustScorePercent
                : (product.reviewSummary?.trustScorePercent ?? 100),
            trustWeightedRating:
              typeof entry.trustWeightedRating === 'number'
                ? entry.trustWeightedRating
                : (product.reviewSummary?.trustWeightedRating ??
                  product.reviewSummary?.avgRating ??
                  0),
            reviewCount:
              typeof entry.reviewCount === 'number'
                ? entry.reviewCount
                : (product.reviewSummary?.reviewCount ?? 0),
            wilsonAspectScores:
              (entry.wilsonAspectScores as Record<string, WilsonAspectScoreDto> | undefined) ??
              buildCompareWilsonMap(product),
            skuShield: serverShield ?? resolveProductSkuShield(product),
          };
        },
      );

      return {
        ok: true,
        data: {
          category: raw.category,
          radarAxes,
          products: columns,
          aiVerdict: raw.aiVerdict ?? '',
          aiHighlights: Array.isArray(raw.aiHighlights) ? raw.aiHighlights : [],
          source: 'api',
        },
      };
    }

    if (response.status === 400) {
      const errBody = (await response.json().catch(() => null)) as {
        message?: string | string[];
      } | null;
      const msg = Array.isArray(errBody?.message)
        ? errBody.message.join(', ')
        : errBody?.message;
      return {
        ok: false,
        status: 400,
        message:
          msg ||
          'Chỉ được so sánh 2–3 sản phẩm tồn tại, đang hoạt động và CÙNG NGÀNH hàng.',
      };
    }

    return resolveComparePreviewFallback(productIds, fallbackProducts);
  } catch {
    return resolveComparePreviewFallback(productIds, fallbackProducts);
  }
}

export async function fetchPublicPlatformConfig(): Promise<PublicPlatformConfigDto | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/catalog/platform-config`);
    if (!response.ok) return null;
    return (await response.json()) as PublicPlatformConfigDto;
  } catch {
    return null;
  }
}
