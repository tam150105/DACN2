import { createHash } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isPubliclySellable, publicSaleFilter } from '../database/admin-restriction';
import { Model } from 'mongoose';
import {
  ProductCategory,
  PublicProductDto,
  toPublicSkuDto,
  VisualDetectionDto,
} from '../common/dto/sku-response.dto';
import {
  IN_MEMORY_PRODUCTS,
  IN_MEMORY_SHOPS,
} from '../database/in-memory-store';
import {
  ProductDocument,
  ProductModel,
} from '../database/schemas/product-variant.schema';
import { ShopDocument, ShopModel } from '../database/schemas/user-shop.schema';

export const VISUAL_SEARCH_MAX_BYTES = 5 * 1024 * 1024; // 5MB
export const VISUAL_SEARCH_INDEX_NAME = 'product_visual_embedding_idx';
const VALID_CATEGORIES: readonly ProductCategory[] = [
  'FASHION',
  'LIPSTICK',
  'SKINCARE',
];
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

export interface UploadedImageLike {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

export interface VisualSearchFiltersDto {
  category?: string;
  maxPrice?: number | string;
  q?: string;
  limit?: number | string;
}

export interface AiCropEmbedResult {
  modelVersion: string;
  embedding: number[];
  detection: VisualDetectionDto;
  latencyMs: number;
}

export interface VisualSearchResultItemDto {
  similarityPercent: number;
  similarityScore: number;
  product: PublicProductDto;
}

export interface VisualSearchResponseDto {
  detection: VisualDetectionDto;
  modelVersion: string;
  latencyMs: number;
  items: VisualSearchResultItemDto[];
}

function l2Normalize(vec: number[]): number[] {
  const norm = Math.sqrt(vec.reduce((sum, x) => sum + x * x, 0));
  if (!norm || !Number.isFinite(norm)) return vec;
  return vec.map((x) => Number((x / norm).toFixed(6)));
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (!denom) return 0;
  return dot / denom;
}

function buildDeterministicFallbackEmbedding(seed: Buffer | string): number[] {
  const vec: number[] = [];
  let counter = 0;
  while (vec.length < 512) {
    const hash = createHash('sha256')
      .update(seed)
      .update(`:${counter}`)
      .digest();
    for (let i = 0; i < hash.length && vec.length < 512; i += 2) {
      const val = ((hash[i] << 8) | hash[i + 1]) / 65535;
      vec.push(val * 2 - 1);
    }
    counter += 1;
  }
  return l2Normalize(vec);
}

@Injectable()
export class VisualSearchService {
  private readonly logger = new Logger(VisualSearchService.name);

  constructor(
    @Optional()
    @InjectModel(ProductModel.name)
    private readonly productModel?: Model<ProductDocument>,
    @Optional()
    @InjectModel(ShopModel.name)
    private readonly shopModel?: Model<ShopDocument>,
  ) {}

  private getAiServiceBaseUrl(): string {
    return (
      process.env.AI_SERVICE_URL ||
      `http://127.0.0.1:${process.env.AI_SERVICE_PORT || '8000'}`
    ).replace(/\/+$/, '');
  }

  validateUploadedImage(file: UploadedImageLike | undefined): UploadedImageLike {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException(
        'Vui lòng tải lên 1 ảnh sản phẩm (field "image").',
      );
    }
    const mime = (file.mimetype || '').toLowerCase().trim();
    if (!ALLOWED_MIME_TYPES.has(mime)) {
      throw new BadRequestException(
        `Định dạng ảnh không hỗ trợ (${mime || 'unknown'}). Chỉ nhận image/jpeg, image/png hoặc image/webp.`,
      );
    }
    if (file.size > VISUAL_SEARCH_MAX_BYTES || file.buffer.length > VISUAL_SEARCH_MAX_BYTES) {
      throw new BadRequestException(
        'Kích thước ảnh vượt quá giới hạn tối đa 5MB.',
      );
    }
    return file;
  }

  async cropAndEmbedImage(input: {
    file?: UploadedImageLike;
    imageUrl?: string;
    timeoutMs?: number;
  }): Promise<AiCropEmbedResult> {
    const startedAt = Date.now();
    const endpoint = `${this.getAiServiceBaseUrl()}/api/v1/ai/visual/crop-embed`;

    try {
      const form = new FormData();
      if (input.file) {
        const blob = new Blob([new Uint8Array(input.file.buffer)], {
          type: input.file.mimetype || 'image/jpeg',
        });
        form.append('image', blob, input.file.originalname || 'query.jpg');
      } else if (input.imageUrl) {
        form.append('imageUrl', input.imageUrl);
      } else {
        throw new Error('Missing image or imageUrl');
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(input.timeoutMs ?? 35000),
      });

      if (res.ok) {
        const data = (await res.json()) as Partial<AiCropEmbedResult>;
        if (Array.isArray(data.embedding) && data.embedding.length === 512) {
          return {
            modelVersion: data.modelVersion || 'yolov8n+clip-vit-base-patch32',
            embedding: data.embedding.map(Number),
            detection: data.detection ?? {
              cropMode: 'FULL_IMAGE_FALLBACK',
              detectedLabel: null,
              confidence: null,
              bbox: [0, 0, 1, 1],
            },
            latencyMs: Number(data.latencyMs ?? Date.now() - startedAt),
          };
        }
      }
    } catch (err) {
      this.logger.warn(
        `FastAPI crop-embed unavailable (${endpoint}), using offline fallback: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    const seed = input.file?.buffer ?? input.imageUrl ?? 'dacn2-fallback';
    return {
      modelVersion: 'offline-fallback-512d',
      embedding: buildDeterministicFallbackEmbedding(seed),
      detection: {
        cropMode: 'FULL_IMAGE_FALLBACK',
        detectedLabel: null,
        confidence: null,
        bbox: [0, 0, 1, 1],
      },
      latencyMs: Date.now() - startedAt,
    };
  }

  private toPublicProductDto(
    doc: Record<string, unknown>,
    shopOverride?: { name: string; policyAndPromotions: string },
  ): PublicProductDto {
    const rawVariants = Array.isArray(doc.variants)
      ? (doc.variants as Array<{
          id: string;
          skuCode: string;
          attributes: Record<string, string>;
          sellingPrice: number;
          stock: number;
        }>)
      : [];

    const images = Array.isArray(doc.images)
      ? (doc.images as unknown[]).filter(
          (img): img is string =>
            typeof img === 'string' && img.trim().length > 0,
        )
      : [];

    const specifications = Array.isArray(doc.specifications)
      ? (doc.specifications as Array<{ name?: unknown; value?: unknown }>)
          .filter(
            (s) =>
              s &&
              typeof s.name === 'string' &&
              s.name.trim().length > 0 &&
              typeof s.value === 'string' &&
              s.value.trim().length > 0,
          )
          .map((s) => ({
            name: String(s.name).trim(),
            value: String(s.value).trim(),
          }))
      : [];

    return {
      id: String(doc.id ?? doc._id),
      shopId: String(doc.shopId),
      shopName: shopOverride?.name ?? String(doc.shopName ?? ''),
      category: doc.category as ProductCategory,
      targetGender: doc.targetGender as PublicProductDto['targetGender'],
      subCategory:
        typeof doc.subCategory === 'string' ? doc.subCategory : undefined,
      categoryPath: Array.isArray(doc.categoryPath)
        ? (doc.categoryPath as string[])
        : undefined,
      brand:
        typeof doc.brand === 'string' && doc.brand.trim().length > 0
          ? doc.brand.trim()
          : null,
      name: String(doc.name ?? ''),
      description: String(doc.description ?? ''),
      specifications,
      images,
      weightGrams:
        typeof doc.weightGrams === 'number' ? doc.weightGrams : undefined,
      policyAndPromotions:
        shopOverride?.policyAndPromotions ??
        String(doc.policyAndPromotions ?? ''),
      reviewSummary: doc.reviewSummary as PublicProductDto['reviewSummary'],
      variants: rawVariants.map(toPublicSkuDto),
    };
  }

  private matchesPostFilters(
    product: PublicProductDto,
    maxPrice: number | null,
    keyword: string,
  ): boolean {
    if (maxPrice !== null) {
      const prices = product.variants.map((v) => v.sellingPrice);
      const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
      if (minPrice > maxPrice) return false;
    }

    if (keyword) {
      const inText =
        product.name.toLowerCase().includes(keyword) ||
        product.description.toLowerCase().includes(keyword) ||
        product.shopName.toLowerCase().includes(keyword) ||
        product.variants.some((v) =>
          v.skuCode.toLowerCase().includes(keyword),
        );
      if (!inText) return false;
    }

    return true;
  }

  async visualSearch(
    file: UploadedImageLike | undefined,
    filters: VisualSearchFiltersDto,
  ): Promise<VisualSearchResponseDto> {
    const startedAt = Date.now();
    const validFile = this.validateUploadedImage(file);

    const rawCategory = (filters.category ?? '').trim().toUpperCase();
    let category: ProductCategory | null = null;
    if (rawCategory) {
      if (!VALID_CATEGORIES.includes(rawCategory as ProductCategory)) {
        throw new BadRequestException(
          'Ngành hàng không hợp lệ. Chỉ chấp nhận FASHION, LIPSTICK hoặc SKINCARE.',
        );
      }
      category = rawCategory as ProductCategory;
    }

    let maxPrice: number | null = null;
    if (
      filters.maxPrice !== undefined &&
      filters.maxPrice !== null &&
      String(filters.maxPrice).trim() !== ''
    ) {
      const parsed = Number(filters.maxPrice);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new BadRequestException('Giá tối đa (maxPrice) phải là số > 0.');
      }
      maxPrice = parsed;
    }

    const parsedLimit =
      filters.limit !== undefined && String(filters.limit).trim() !== ''
        ? Number(filters.limit)
        : 10;
    const limit = Math.max(
      1,
      Math.min(20, Number.isFinite(parsedLimit) ? Math.floor(parsedLimit) : 10),
    );
    const keyword = (filters.q ?? '').trim().toLowerCase();

    const aiResult = await this.cropAndEmbedImage({ file: validFile });

    // 1. MongoDB Atlas `$vectorSearch` path (`D-042`)
    if (this.productModel) {
      const vectorFilter: Record<string, unknown> = { status: 'ACTIVE' };
      if (category) {
        vectorFilter.category = category;
      }

      // The legacy vector index can prefilter category/status, but Admin restrictions are postfiltered.
      const fetchLimit = Math.min(80, limit * 4);
      const numCandidates = Math.max(fetchLimit * 10, 60);

      const rawDocs = (await this.productModel.collection
        .aggregate([
          {
            $vectorSearch: {
              index: VISUAL_SEARCH_INDEX_NAME,
              path: 'visualEmbedding',
              queryVector: aiResult.embedding,
              numCandidates,
              limit: fetchLimit,
              filter: vectorFilter,
            },
          },
          {
            $match: publicSaleFilter,
          },
          {
            $addFields: {
              vectorScore: { $meta: 'vectorSearchScore' },
            },
          },
          {
            $project: {
              visualEmbedding: 0,
              visualEmbeddingModel: 0,
            },
          },
        ])
        .toArray()) as Array<Record<string, unknown>>;

      const activeShopMap = new Map<
        string,
        { name: string; policyAndPromotions: string }
      >();
      if (this.shopModel) {
        const shops = await this.shopModel.collection
          .find(publicSaleFilter)
          .toArray();
        for (const s of shops) {
          activeShopMap.set(String(s._id), {
            name: String(s.name ?? ''),
            policyAndPromotions: String(s.policyAndPromotions ?? ''),
          });
        }
      }

      const items: VisualSearchResultItemDto[] = [];
      for (const doc of rawDocs) {
        const shopId = String(doc.shopId ?? '');
        if (this.shopModel && !activeShopMap.has(shopId)) continue;
        const product = this.toPublicProductDto(doc, activeShopMap.get(shopId));
        if (!this.matchesPostFilters(product, maxPrice, keyword)) continue;

        const rawScore = Number(doc.vectorScore ?? 0);
        const pct = Number((Math.max(0, Math.min(1, rawScore)) * 100).toFixed(1));
        items.push({
          similarityPercent: pct,
          similarityScore: pct,
          product,
        });
        if (items.length >= limit) break;
      }

      return {
        detection: aiResult.detection,
        modelVersion: aiResult.modelVersion,
        latencyMs: Date.now() - startedAt,
        items,
      };
    }

    // 2. Offline / In-Memory Store path for E2E tests
    const activeShopMap = new Map(
      IN_MEMORY_SHOPS.filter(isPubliclySellable).map((s) => [
        s.id,
        { name: s.name, policyAndPromotions: s.policyAndPromotions },
      ]),
    );

    const scored: VisualSearchResultItemDto[] = [];
    for (const p of IN_MEMORY_PRODUCTS) {
      if (!isPubliclySellable(p)) continue;
      if (category && p.category !== category) continue;
      const shopOverride = activeShopMap.get(p.shopId);
      if (!shopOverride) continue;

      const product = this.toPublicProductDto(
        p as unknown as Record<string, unknown>,
        shopOverride,
      );
      if (!this.matchesPostFilters(product, maxPrice, keyword)) continue;

      const candidateEmb =
        Array.isArray(p.visualEmbedding) && p.visualEmbedding.length === 512
          ? p.visualEmbedding
          : buildDeterministicFallbackEmbedding(p.images?.[0] || p.name);
      const sim = cosineSimilarity(aiResult.embedding, candidateEmb);
      // Map cosine [-1, 1] -> [0, 1] matching Atlas vectorSearchScore normalization
      const normalized = (sim + 1) / 2;
      const pct = Number((Math.max(0, Math.min(1, normalized)) * 100).toFixed(1));

      scored.push({
        similarityPercent: pct,
        similarityScore: pct,
        product,
      });
    }

    scored.sort((a, b) => b.similarityPercent - a.similarityPercent);

    return {
      detection: aiResult.detection,
      modelVersion: aiResult.modelVersion,
      latencyMs: Date.now() - startedAt,
      items: scored.slice(0, limit),
    };
  }

  /**
   * Non-blocking auto-embed hook called by `SellerService` when a Seller creates
   * or changes a product's primary image (`DAC-25`). Never throws.
   */
  async embedAndSaveProductImage(
    productId: string,
    primaryImageUrl: string,
  ): Promise<void> {
    const cleanUrl = (primaryImageUrl ?? '').trim();
    if (!cleanUrl) return;

    try {
      const result = await this.cropAndEmbedImage({ imageUrl: cleanUrl });
      if (this.productModel) {
        await this.productModel.updateOne(
          { _id: productId },
          {
            $set: {
              visualEmbedding: result.embedding,
              visualEmbeddingModel: result.modelVersion,
            },
          },
        );
        return;
      }

      const mem = IN_MEMORY_PRODUCTS.find((p) => p.id === productId);
      if (mem) {
        mem.visualEmbedding = result.embedding;
        mem.visualEmbeddingModel = result.modelVersion;
      }
    } catch (err) {
      this.logger.warn(
        `Non-blocking auto-embed skipped for product ${productId}: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
}
