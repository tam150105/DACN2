export type ProductCategory = 'FASHION' | 'LIPSTICK' | 'SKINCARE';

export interface PublicSkuDto {
  id: string;
  skuCode: string;
  attributes: Record<string, string>;
  sellingPrice: number;
  stock: number;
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

export interface ProductReviewSummaryDto {
  reviewCount: number;
  avgRating: number;
  aspectScores?: Record<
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

export interface PublicProductDto {
  id: string;
  shopId: string;
  shopName: string;
  category: ProductCategory;
  name: string;
  description: string;
  images?: string[];
  weightGrams?: number;
  policyAndPromotions: string;
  reviewSummary?: ProductReviewSummaryDto;
  variants: PublicSkuDto[];
}

export interface PublicShopDto {
  shopId: string;
  shopName: string;
  policyAndPromotions: string;
  categories: ProductCategory[];
  productCount: number;
  products: PublicProductDto[];
}

export interface CatalogFetchResult {
  products: PublicProductDto[];
  source: 'api' | 'fallback';
}

export const CATEGORY_LABELS: Record<ProductCategory | 'ALL', string> = {
  ALL: 'Tất cả',
  FASHION: 'Thời trang',
  LIPSTICK: 'Son môi',
  SKINCARE: 'Skincare',
};

export const CATEGORY_FALLBACK_IMAGES: Record<ProductCategory, string> = {
  FASHION:
    'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=800',
  LIPSTICK:
    'https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=800',
  SKINCARE:
    'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=800',
};

declare const process:
  | { env?: Record<string, string | undefined> }
  | undefined;

const API_BASE_URL = (
  process?.env?.EXPO_PUBLIC_API_BASE_URL ?? 'http://192.168.1.15:3000/api/v1'
).replace(/\/+$/, '');

async function fetchWithTimeout(
  url: string,
  timeoutMs = 2500,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fallback public seed data for Android/iOS preview when local backend is offline.
 * BR-CAT-02: Strictly contains only public fields for Buyer screens.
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

export function sanitizePublicSku(raw: PublicSkuDto): PublicSkuDto {
  return {
    id: raw.id,
    skuCode: raw.skuCode,
    attributes: raw.attributes ?? {},
    sellingPrice: Number(raw.sellingPrice),
    stock: Number(raw.stock),
  };
}

export function sanitizePublicProduct(raw: PublicProductDto): PublicProductDto {
  const images = Array.isArray(raw.images)
    ? raw.images.filter(
        (img): img is string =>
          typeof img === 'string' && img.trim().length > 0,
      )
    : [];

  return {
    id: raw.id,
    shopId: raw.shopId,
    shopName: raw.shopName,
    category: raw.category,
    name: raw.name,
    description: raw.description,
    images,
    weightGrams:
      typeof raw.weightGrams === 'number' ? raw.weightGrams : undefined,
    policyAndPromotions: raw.policyAndPromotions,
    reviewSummary: raw.reviewSummary,
    variants: Array.isArray(raw.variants)
      ? raw.variants.map(sanitizePublicSku)
      : [],
  };
}

export function getProductImageUrl(product: PublicProductDto): string {
  const first = product.images?.find(
    (img) => typeof img === 'string' && img.trim().length > 0,
  );
  return first ?? CATEGORY_FALLBACK_IMAGES[product.category];
}

function buildQuery(params?: {
  q?: string;
  category?: ProductCategory | 'ALL';
  shopId?: string;
}): string {
  const parts: string[] = [];
  if (params?.q?.trim()) {
    parts.push(`q=${encodeURIComponent(params.q.trim())}`);
  }
  if (params?.category && params.category !== 'ALL') {
    parts.push(`category=${encodeURIComponent(params.category)}`);
  }
  if (params?.shopId?.trim()) {
    parts.push(`shopId=${encodeURIComponent(params.shopId.trim())}`);
  }
  return parts.length > 0 ? `?${parts.join('&')}` : '';
}

function filterFallback(params?: {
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

export async function fetchPublicCatalog(params?: {
  q?: string;
  category?: ProductCategory | 'ALL';
  shopId?: string;
}): Promise<CatalogFetchResult> {
  const url = `${API_BASE_URL}/catalog/products${buildQuery(params)}`;

  try {
    const response = await fetchWithTimeout(url);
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
      products: filterFallback(params),
      source: 'fallback',
    };
  }
}

export async function fetchPublicShops(): Promise<PublicShopDto[]> {
  try {
    const response = await fetchWithTimeout(`${API_BASE_URL}/catalog/shops`);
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

export function formatVnd(amount: number): string {
  return `${amount.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}đ`;
}

export const MOBILE_ASPECT_LABELS_VI: Record<string, string> = {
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

export const MOBILE_CATEGORY_RADAR_AXES: Record<ProductCategory, string[]> = {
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

const SENSITIVE_ASPECTS_MOBILE: Record<ProductCategory, string[]> = {
  FASHION: ['size_fit', 'fabric'],
  LIPSTICK: ['lipstick_texture', 'staying_power', 'lipstick_colour'],
  SKINCARE: ['skin_reaction', 'skin_suitability', 'skincare_effectiveness'],
};

/**
 * Resolves 2-state Smart Fit / Skin Shield (`D-044`) from Backend `skuShield` or aspect summary fallback.
 */
export function resolveMobileSkuShield(product: PublicProductDto): SkuShieldDto {
  const serverShield = product.reviewSummary?.skuShield;
  if (serverShield && (serverShield.status === 'SAFE' || serverShield.status === 'WARNING')) {
    return serverShield;
  }

  const summary = product.reviewSummary;
  const sensitiveAxes = SENSITIVE_ASPECTS_MOBILE[product.category];
  const primaryAspect = sensitiveAxes[0];

  if (!summary || summary.reviewCount === 0) {
    return {
      status: 'SAFE',
      title: 'Khiên chọn phân loại An toàn',
      message:
        'Chưa có phản ánh rủi ro chọn nhầm size hoặc kích ứng da. Bạn có thể chọn đúng phân loại mong muốn.',
      affectedAspect: primaryAspect,
      negativeCount: 0,
      positiveCount: 0,
    };
  }

  let worstAspect = primaryAspect;
  let maxNeg = -1;
  let worstPos = 0;
  let bestAspect = primaryAspect;
  let maxPos = 0;
  let bestNeg = 0;

  for (const asp of sensitiveAxes) {
    const counts = summary.wilsonAspectScores?.[asp] ?? summary.aspectScores?.[asp];
    const neg = counts?.negative ?? 0;
    const pos = counts?.positive ?? 0;
    if (neg > maxNeg) {
      maxNeg = neg;
      worstAspect = asp;
      worstPos = pos;
    }
    if (pos >= maxPos) {
      maxPos = pos;
      bestAspect = asp;
      bestNeg = neg;
    }
  }

  if (maxNeg >= 2) {
    const label = MOBILE_ASPECT_LABELS_VI[worstAspect] ?? worstAspect;
    return {
      status: 'WARNING',
      title: `Lưu ý khía cạnh ${label}`,
      message: `Có ${maxNeg} đánh giá phản ánh về ${label.toLowerCase()}. Nên đọc kỹ mô tả & review trước khi chọn phân loại.`,
      affectedAspect: worstAspect,
      negativeCount: maxNeg,
      positiveCount: Math.max(0, worstPos),
    };
  }

  const bestLabel = MOBILE_ASPECT_LABELS_VI[bestAspect] ?? bestAspect;
  return {
    status: 'SAFE',
    title: `An toàn chọn phân loại (${bestLabel})`,
    message:
      maxPos > 0
        ? `${maxPos} khách khen ngợi ${bestLabel.toLowerCase()} đạt kỳ vọng (${bestNeg} góp ý nhỏ).`
        : 'Đánh giá ổn định, chưa vượt ngưỡng cảnh báo chọn SKU.',
    affectedAspect: bestAspect,
    negativeCount: bestNeg,
    positiveCount: maxPos,
  };
}

export async function visualSearchMobile(params: {
  uri: string;
  mimeType?: string;
  fileName?: string;
  category?: ProductCategory | 'ALL';
  maxPrice?: number;
  limit?: number;
}): Promise<
  | { ok: true; data: VisualSearchResponseDto }
  | { ok: false; status: number; message: string; endpointUnavailable: boolean }
> {
  const formData = new FormData();
  const safeName = params.fileName || 'visual-query.jpg';
  const safeType = params.mimeType || 'image/jpeg';

  formData.append('image', {
    uri: params.uri,
    name: safeName,
    type: safeType,
  } as unknown as Blob);

  if (params.category && params.category !== 'ALL') {
    formData.append('category', params.category);
  }
  if (typeof params.maxPrice === 'number' && params.maxPrice > 0) {
    formData.append('maxPrice', String(params.maxPrice));
  }
  formData.append('limit', String(params.limit ?? 8));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);

  try {
    const response = await fetch(`${API_BASE_URL}/catalog/visual-search`, {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = (await response.json().catch(() => null)) as {
        message?: string | string[];
      } | null;
      const errMsg = Array.isArray(errBody?.message)
        ? errBody.message.join(', ')
        : errBody?.message;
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
          'Backend Visual Search (POST /api/v1/catalog/visual-search) chưa được bật.',
        endpointUnavailable: unavailable,
      };
    }

    const raw = (await response.json()) as {
      detection?: VisualDetectionDto;
      latencyMs?: number;
      items?: Array<{ similarityPercent: number; product: PublicProductDto }>;
    };

    return {
      ok: true,
      data: {
        detection: raw.detection ?? {
          cropMode: 'FULL_IMAGE_FALLBACK',
          detectedLabel: null,
          confidence: null,
          bbox: [0.08, 0.08, 0.92, 0.92],
        },
        latencyMs: Number(raw.latencyMs) || 0,
        items: (raw.items ?? [])
          .filter((entry) => entry?.product)
          .map((entry) => ({
            similarityPercent: Number(entry.similarityPercent) || 0,
            product: sanitizePublicProduct(entry.product),
          })),
      },
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      message: isAbort
        ? 'Visual Search quá thời gian chờ (16s).'
        : 'Không kết nối được API Visual Search (cổng 3000).',
      endpointUnavailable: !isAbort,
    };
  } finally {
    clearTimeout(timer);
  }
}

function buildMobilePreviewCompare(
  items: PublicProductDto[],
):
  | { ok: true; data: ProductCompareResponseDto }
  | { ok: false; status: number; message: string } {
  if (items.length < 2 || items.length > 3) {
    return {
      ok: false,
      status: 400,
      message: 'Cần chọn 2 sản phẩm cùng ngành để so sánh nhanh.',
    };
  }
  const category = items[0].category;
  if (items.some((item) => item.category !== category)) {
    return {
      ok: false,
      status: 400,
      message: `Chỉ so sánh được 2 sản phẩm CÙNG NGÀNH (${CATEGORY_LABELS[category]}).`,
    };
  }

  const radarAxes = MOBILE_CATEGORY_RADAR_AXES[category];
  const columns: CompareProductColumnDto[] = items.map((product) => {
    const prices = product.variants.map((v) => v.sellingPrice);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
    const totalStock = product.variants.reduce((s, v) => s + v.stock, 0);
    const wilsonAspectScores: Record<string, WilsonAspectScoreDto> = {};
    for (const axis of radarAxes) {
      wilsonAspectScores[axis] =
        product.reviewSummary?.wilsonAspectScores?.[axis] ?? {
          wilsonScore: 0,
          positive: 0,
          neutral: 0,
          negative: 0,
        };
    }

    return {
      product,
      minPrice,
      maxPrice,
      totalStock,
      trustScorePercent: product.reviewSummary?.trustScorePercent ?? 100,
      trustWeightedRating:
        product.reviewSummary?.trustWeightedRating ??
        product.reviewSummary?.avgRating ??
        0,
      reviewCount: product.reviewSummary?.reviewCount ?? 0,
      wilsonAspectScores,
      skuShield: resolveMobileSkuShield(product),
    };
  });

  const bestPrice = [...columns].sort((a, b) => a.minPrice - b.minPrice)[0];
  const bestRating = [...columns].sort(
    (a, b) => b.trustWeightedRating - a.trustWeightedRating,
  )[0];

  return {
    ok: true,
    data: {
      category,
      radarAxes,
      products: columns,
      aiVerdict: `${bestRating.product.name} dẫn đầu sao thực (${bestRating.trustWeightedRating.toFixed(1)}★ · Trust ${bestRating.trustScorePercent}%), còn ${bestPrice.product.name} có mức giá khởi điểm tốt từ ${formatVnd(bestPrice.minPrice)}.`,
      aiHighlights: columns.map(
        (c) =>
          `${c.product.name}: ${formatVnd(c.minPrice)} · Còn ${c.totalStock} sp · Khiên ${c.skuShield.status === 'WARNING' ? 'Vàng (Lưu ý)' : 'Xanh (An toàn)'}`,
      ),
      source: 'preview',
    },
  };
}

export async function compareProductsMobile(
  products: PublicProductDto[],
): Promise<
  | { ok: true; data: ProductCompareResponseDto }
  | { ok: false; status: number; message: string }
> {
  if (products.length < 2) {
    return {
      ok: false,
      status: 400,
      message: 'Hãy chọn 2 sản phẩm cùng ngành để so sánh nhanh.',
    };
  }
  const category = products[0].category;
  if (products.some((p) => p.category !== category)) {
    return {
      ok: false,
      status: 400,
      message: `Chỉ so sánh được các sản phẩm CÙNG NGÀNH (${CATEGORY_LABELS[category]}).`,
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  try {
    const response = await fetch(`${API_BASE_URL}/catalog/compare`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({ productIds: products.map((p) => p.id) }),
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
          : MOBILE_CATEGORY_RADAR_AXES[raw.category];

      const cols: CompareProductColumnDto[] = (raw.products ?? []).map(
        (entry) => {
          const prod = sanitizePublicProduct(
            (entry.product ?? entry) as PublicProductDto,
          );
          const prices = prod.variants.map((v) => v.sellingPrice);
          const minP = prices.length > 0 ? Math.min(...prices) : 0;
          const maxP = prices.length > 0 ? Math.max(...prices) : 0;
          const totalStock = prod.variants.reduce((s, v) => s + v.stock, 0);
          return {
            product: prod,
            minPrice: typeof entry.minPrice === 'number' ? entry.minPrice : minP,
            maxPrice: typeof entry.maxPrice === 'number' ? entry.maxPrice : maxP,
            totalStock:
              typeof entry.totalStock === 'number' ? entry.totalStock : totalStock,
            trustScorePercent:
              typeof entry.trustScorePercent === 'number'
                ? entry.trustScorePercent
                : (prod.reviewSummary?.trustScorePercent ?? 100),
            trustWeightedRating:
              typeof entry.trustWeightedRating === 'number'
                ? entry.trustWeightedRating
                : (prod.reviewSummary?.trustWeightedRating ??
                  prod.reviewSummary?.avgRating ??
                  0),
            reviewCount:
              typeof entry.reviewCount === 'number'
                ? entry.reviewCount
                : (prod.reviewSummary?.reviewCount ?? 0),
            wilsonAspectScores:
              (entry.wilsonAspectScores as Record<string, WilsonAspectScoreDto> | undefined) ??
              {},
            skuShield:
              (entry.skuShield as SkuShieldDto | undefined) ??
              resolveMobileSkuShield(prod),
          };
        },
      );

      return {
        ok: true,
        data: {
          category: raw.category,
          radarAxes,
          products: cols,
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
        message: msg || 'Chỉ được so sánh 2–3 sản phẩm cùng ngành.',
      };
    }

    return buildMobilePreviewCompare(products);
  } catch {
    return buildMobilePreviewCompare(products);
  } finally {
    clearTimeout(timer);
  }
}
