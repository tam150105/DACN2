import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  ProductCategory,
  PublicProductDto,
} from '../common/dto/sku-response.dto';
import { PublicCatalogService } from './public-catalog.service';

export const CATEGORY_LABELS_VI: Record<ProductCategory, string> = {
  FASHION: 'Thời trang',
  LIPSTICK: 'Son môi',
  SKINCARE: 'Chăm sóc da',
};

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

export const CATEGORY_RADAR_AXES: Record<ProductCategory, string[]> = {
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

export interface CompareProductsRequestDto {
  productIds: string[];
}

export interface ComparedProductItemDto extends PublicProductDto {
  minPrice: number;
  maxPrice: number;
  totalStock: number;
  variantCount: number;
  radarScores: Record<string, number>;
}

export interface ProductCompareResponseDto {
  category: ProductCategory;
  radarAxes: string[];
  radarAxisLabels: Record<string, string>;
  products: ComparedProductItemDto[];
  aiVerdict: string;
  aiHighlights: string[];
  modelUsed: string;
  latencyMs: number;
}

function formatVndSimple(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

@Injectable()
export class ProductCompareService {
  private readonly logger = new Logger(ProductCompareService.name);

  constructor(private readonly catalogService: PublicCatalogService) {}

  private getAiServiceBaseUrl(): string {
    return (
      process.env.AI_SERVICE_URL ||
      `http://127.0.0.1:${process.env.AI_SERVICE_PORT || '8000'}`
    ).replace(/\/+$/, '');
  }

  private buildRuleBasedFallbackVerdict(
    category: ProductCategory,
    products: ComparedProductItemDto[],
    radarAxes: string[],
  ): { verdict: string; highlights: string[]; modelUsed: string } {
    const sortedByPrice = [...products].sort((a, b) => a.minPrice - b.minPrice);
    const cheapest = sortedByPrice[0];

    const sortedByTrust = [...products].sort((a, b) => {
      const trustA =
        a.reviewSummary?.trustWeightedRating ?? a.reviewSummary?.avgRating ?? 0;
      const trustB =
        b.reviewSummary?.trustWeightedRating ?? b.reviewSummary?.avgRating ?? 0;
      if (trustB !== trustA) return trustB - trustA;
      return (
        (b.reviewSummary?.trustScorePercent ?? 0) -
        (a.reviewSummary?.trustScorePercent ?? 0)
      );
    });
    const topTrusted = sortedByTrust[0];

    const sortedByStock = [...products].sort(
      (a, b) => b.totalStock - a.totalStock,
    );
    const bestStock = sortedByStock[0];

    const highlights: string[] = [
      `Giá tốt nhất: "${cheapest.name}" chỉ từ ${formatVndSimple(cheapest.minPrice)} (${cheapest.shopName}).`,
    ];

    const topTrustRating =
      topTrusted.reviewSummary?.trustWeightedRating ??
      topTrusted.reviewSummary?.avgRating ??
      0;
    const topTrustPct = topTrusted.reviewSummary?.trustScorePercent ?? 100;
    if (topTrustRating > 0) {
      highlights.push(
        `Độ tin cậy đánh giá cao nhất: "${topTrusted.name}" đạt ${topTrustRating.toFixed(1)}★ thực (AI Trust Score ${Math.round(topTrustPct)}%).`,
      );
    } else {
      highlights.push(
        `Sẵn hàng dồi dào nhất: "${bestStock.name}" hiện còn ${bestStock.totalStock} sản phẩm trong kho.`,
      );
    }

    // Highlight best product on primary category axis if scored
    const primaryAxis = radarAxes[0];
    let bestAxisProd: ComparedProductItemDto | null = null;
    let bestAxisVal = 0;
    for (const p of products) {
      const val = p.radarScores[primaryAxis] ?? 0;
      if (val > bestAxisVal) {
        bestAxisVal = val;
        bestAxisProd = p;
      }
    }
    if (bestAxisProd && bestAxisVal > 0) {
      highlights.push(
        `Nổi bật nhất về ${ASPECT_LABELS_VI[primaryAxis] ?? primaryAxis}: "${bestAxisProd.name}" (${bestAxisVal.toFixed(1)} điểm Wilson).`,
      );
    }

    const warned = products.find((p) => p.reviewSummary?.skuShield?.status === 'WARNING');
    if (warned && warned.reviewSummary?.skuShield) {
      highlights.push(
        `Lưu ý Khiên SKU cho "${warned.name}": ${warned.reviewSummary.skuShield.message}`,
      );
    }

    const verdict =
      topTrusted.id === cheapest.id
        ? `Trong nhóm ${CATEGORY_LABELS_VI[category]} đang đối đầu, "${topTrusted.name}" là lựa chọn cân bằng nhất khi vừa có mức giá tốt nhất (từ ${formatVndSimple(cheapest.minPrice)}) vừa dẫn đầu về độ tin cậy đánh giá.`
        : `Nếu ưu tiên tiết kiệm chi phí, hãy chọn "${cheapest.name}" (từ ${formatVndSimple(cheapest.minPrice)}). Nếu ưu tiên độ an tâm từ phản hồi người mua thật, "${topTrusted.name}" đang dẫn đầu bảng so sánh ngành ${CATEGORY_LABELS_VI[category]}.`;

    return {
      verdict,
      highlights,
      modelUsed: 'rule-based-grounded-fallback',
    };
  }

  private async fetchAiCompareVerdict(
    category: ProductCategory,
    products: ComparedProductItemDto[],
    radarAxes: string[],
  ): Promise<{ verdict: string; highlights: string[]; modelUsed: string }> {
    const endpoint = `${this.getAiServiceBaseUrl()}/api/v1/ai/harness/compare-summary`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          products: products.map((p) => {
            const rs = p.reviewSummary;
            return {
              id: p.id,
              name: p.name,
              shopName: p.shopName,
              category: p.category,
              minPrice: p.minPrice,
              maxPrice: p.maxPrice,
              totalStock: p.totalStock,
              reviewCount: Number(rs?.reviewCount ?? 0),
              trustWeightedRating: Number(
                rs?.trustWeightedRating ?? rs?.avgRating ?? 0,
              ),
              rawAvgRating: Number(rs?.rawAvgRating ?? rs?.avgRating ?? 0),
              trustScorePercent: Number(rs?.trustScorePercent ?? 100),
              wilsonAspectScores: rs?.wilsonAspectScores ?? {},
              skuShield: rs?.skuShield ?? null,
              reviewSummary: rs,
              radarScores: p.radarScores,
            };
          }),
        }),
        signal: AbortSignal.timeout(10000),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          verdict?: string;
          highlights?: string[];
          modelUsed?: string;
        };
        if (typeof data.verdict === 'string' && data.verdict.trim().length > 0) {
          return {
            verdict: data.verdict.trim(),
            highlights: Array.isArray(data.highlights)
              ? data.highlights.filter((h) => typeof h === 'string')
              : [],
            modelUsed: data.modelUsed || 'ai-harness-compare-v1',
          };
        }
      }
    } catch (err) {
      this.logger.warn(
        `FastAPI compare-summary unavailable (${endpoint}), using grounded fallback: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    return this.buildRuleBasedFallbackVerdict(category, products, radarAxes);
  }

  async compareProducts(
    dto: CompareProductsRequestDto,
  ): Promise<ProductCompareResponseDto> {
    const startedAt = Date.now();
    const rawIds = Array.isArray(dto?.productIds)
      ? dto.productIds.map((id) => String(id ?? '').trim()).filter(Boolean)
      : [];
    const uniqueIds = Array.from(new Set(rawIds));

    if (uniqueIds.length < 2 || uniqueIds.length > 3) {
      throw new BadRequestException(
        'Vui lòng chọn từ 2 đến 3 sản phẩm khác nhau để so sánh (2 <= productIds.length <= 3).',
      );
    }

    // Fetch all ACTIVE products via PublicCatalogService (whitelisted PublicProductDto)
    const publicProducts = await Promise.all(
      uniqueIds.map((id) => this.catalogService.getProductById(id)),
    );

    // D-043: Hard lock — all compared products MUST share the same category
    const categories = Array.from(new Set(publicProducts.map((p) => p.category)));
    if (categories.length > 1) {
      const catNames = categories
        .map((c) => CATEGORY_LABELS_VI[c] ?? c)
        .join(', ');
      throw new BadRequestException(
        `Chỉ được phép so sánh các sản phẩm CÙNG NGÀNH HÀNG (D-043). Bạn đang chọn lẫn các ngành: ${catNames}.`,
      );
    }

    const category = categories[0];
    const radarAxes = CATEGORY_RADAR_AXES[category];
    const radarAxisLabels: Record<string, string> = {};
    for (const axis of radarAxes) {
      radarAxisLabels[axis] = ASPECT_LABELS_VI[axis] ?? axis;
    }

    const comparedProducts: ComparedProductItemDto[] = publicProducts.map((p) => {
      const prices = p.variants.map((v) => v.sellingPrice);
      const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
      const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
      const totalStock = p.variants.reduce((sum, v) => sum + v.stock, 0);

      const wilsonMap = p.reviewSummary?.wilsonAspectScores ?? {};
      const radarScores: Record<string, number> = {};
      for (const axis of radarAxes) {
        const entry = wilsonMap[axis];
        radarScores[axis] = entry ? Number(entry.wilsonScore ?? 0) : 0;
      }

      return {
        ...p,
        minPrice,
        maxPrice,
        totalStock,
        variantCount: p.variants.length,
        radarScores,
      };
    });

    const aiSummary = await this.fetchAiCompareVerdict(
      category,
      comparedProducts,
      radarAxes,
    );

    return {
      category,
      radarAxes,
      radarAxisLabels,
      products: comparedProducts,
      aiVerdict: aiSummary.verdict,
      aiHighlights: aiSummary.highlights,
      modelUsed: aiSummary.modelUsed,
      latencyMs: Date.now() - startedAt,
    };
  }
}
