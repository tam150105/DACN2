import { BadRequestException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AuthenticatedUser } from '../auth/roles.guard';
import { AiCropEmbedResult, VisualSearchService } from '../catalog/visual-search.service';
import { ProductCategory, ProductReviewSummaryDto } from '../common/dto/sku-response.dto';
import { IN_MEMORY_ORDERS, IN_MEMORY_PRODUCTS, IN_MEMORY_REVIEWS, IN_MEMORY_SHOPS } from '../database/in-memory-store';
import { OrderModel, ProductModel, ReviewModel, ShopModel } from '../database/schemas';
import { DAY_MS, forecastInventory, simulateStock, SkuDemand, skuKey } from './seller-ai-inventory';
import { AiProduct, AiReview, buildRadar, diagnoseListing, primaryCategory, rankReview, suggestBundles } from './seller-ai-optimizer';
import { SellerService } from './seller.service';

export interface WhatIfInput {
  shopId?: string;
  productId: string;
  variantId?: string | null;
  discountPercent: number;
  leadTimeDays: number;
  horizonDays?: number;
}

const PRODUCT_FIELDS = 'shopId name category description images variants reviewSummary verifiedCareOrSizeGuide';
const REVIEW_FIELDS = 'productId skuCode buyerDisplayName rating content aiSummary sellerReply createdAt';
const FORECAST_REVIEW_FIELDS = 'productId skuCode aiSummary.aspects';
const VISIBLE_REVIEW = { isHiddenByAdmin: { $ne: true } };
const ACCEPTED_ORDER = { $in: ['CONFIRMED', 'SHIPPING', 'COMPLETED'] };

function toAiProduct(product: Omit<AiProduct, 'id' | 'qualityWarning'>, id: string): AiProduct {
  return {
    ...product, id, variants: product.variants ?? [],
    qualityWarning: product.reviewSummary?.skuShield?.status === 'WARNING',
  };
}

function asNumber(value: unknown, name: string, minimum: number, maximum: number, integer = false): number {
  const parsed = typeof value === 'number' ? value
    : typeof value === 'string' && value.trim() ? Number(value) : NaN;
  if (!Number.isFinite(parsed) || parsed < minimum || parsed > maximum || (integer && !Number.isInteger(parsed))) {
    throw new BadRequestException(`${name} phải nằm trong khoảng ${minimum}–${maximum}${integer ? ' và là số nguyên' : ''}.`);
  }
  return parsed;
}

@Injectable()
export class SellerAiService {
  constructor(
    private readonly sellers: SellerService,
    private readonly visual: VisualSearchService,
    @Optional() @InjectModel(ProductModel.name) private readonly products?: Model<ProductModel>,
    @Optional() @InjectModel(ShopModel.name) private readonly shops?: Model<ShopModel>,
    @Optional() @InjectModel(OrderModel.name) private readonly orders?: Model<OrderModel>,
    @Optional() @InjectModel(ReviewModel.name) private readonly reviews?: Model<ReviewModel>,
  ) {}

  private async ownedShop(user: AuthenticatedUser, requestedShop: unknown) {
    const shop = await this.sellers.requireOwnedShop(user);
    if (requestedShop !== undefined && requestedShop !== shop.id) {
      throw new ForbiddenException('BR-CAT-01: Bạn chỉ được xem dữ liệu AI của gian hàng mình.');
    }
    return shop.id;
  }

  private async ownedProducts(shopId: string, visuals = false): Promise<AiProduct[]> {
    const filter = { shopId, status: 'ACTIVE' };
    if (!this.products) {
      return IN_MEMORY_PRODUCTS.filter((p) => p.shopId === shopId && p.status === 'ACTIVE')
        .map((p) => toAiProduct(p, p.id));
    }
    const projection = visuals ? `${PRODUCT_FIELDS} +visualEmbedding +visualEmbeddingModel` : PRODUCT_FIELDS;
    const products = await this.products.find(filter).select(projection).lean();
    return products.map((p) => toAiProduct(p, String(p._id)));
  }

  private async demand(shopId: string, products: AiProduct[], days: number, now: number) {
    const cutoff = now - days * DAY_MS;
    const createdAt = { $gte: new Date(cutoff), $lte: new Date(now) };
    const inWindow = (date: Date) => new Date(date).getTime() >= cutoff && new Date(date).getTime() <= now;
    const productIds = products.map(({ id }) => id);
    if (!productIds.length) return [];
    const [orders, reviews] = await Promise.all([
      this.orders ? this.orders.find({ shopId, orderStatus: ACCEPTED_ORDER, createdAt }, 'items').lean()
        : IN_MEMORY_ORDERS.filter((o) => o.shopId === shopId && ACCEPTED_ORDER.$in.includes(o.orderStatus) && inWindow(o.createdAt)),
      this.reviews ? this.reviews.find({
        shopId, productId: { $in: productIds }, ...VISIBLE_REVIEW, createdAt, 'aiSummary.isSuspicious': { $ne: true },
      }, FORECAST_REVIEW_FIELDS).lean()
        : IN_MEMORY_REVIEWS.filter((r) => r.shopId === shopId && !r.isHiddenByAdmin && !r.aiSummary?.isSuspicious && inWindow(r.createdAt)),
    ]);
    const byVariant = new Map<string, SkuDemand>();
    const bySkuCode = new Map<string, SkuDemand>();
    for (const product of products) {
      for (const variant of product.variants) {
        const record = {
          productId: product.id, variantId: variant.id, soldUnits: 0,
          orderCount: 0, reviewCount: 0, positive: 0, negative: 0,
        };
        byVariant.set(skuKey(product.id, variant.id), record);
        bySkuCode.set(skuKey(product.id, variant.skuCode), record);
        if (product.variants.length === 1) bySkuCode.set(skuKey(product.id, ''), record);
      }
    }
    for (const order of orders) {
      const counted = new Set<SkuDemand>();
      for (const item of order.items ?? []) {
        const record = byVariant.get(skuKey(item.productId, item.variantId))
          ?? bySkuCode.get(skuKey(item.productId, item.skuCode));
        if (!record || item.quantity <= 0) continue;
        record.soldUnits += item.quantity;
        counted.add(record);
      }
      for (const record of counted) record.orderCount++;
    }
    for (const review of reviews) {
      const record = bySkuCode.get(skuKey(review.productId, review.skuCode ?? ''));
      if (!record) continue;
      record.reviewCount++;
      for (const { sentiment } of review.aiSummary?.aspects ?? []) {
        if (sentiment === 'POSITIVE') record.positive++;
        if (sentiment === 'NEGATIVE') record.negative++;
      }
    }
    return [...byVariant.values()];
  }

  private async aiVelocity(shopId: string, days: number, items: SkuDemand[]) {
    const velocity = new Map<string, number>();
    if (!items.length) return velocity;
    const base = (process.env.AI_SERVICE_URL || `http://127.0.0.1:${process.env.AI_SERVICE_PORT || '8000'}`).replace(/\/+$/, '');
    try {
      const response = await fetch(`${base}/api/v1/ai/seller/inventory-sku-velocity`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopId, days, items }), signal: AbortSignal.timeout(2500),
      });
      if (!response.ok) return velocity;
      const payload = await response.json();
      if (payload?.shopId !== shopId || !Array.isArray(payload.items)) return velocity;
      const local = new Map(items.map((item) => [skuKey(item.productId, item.variantId), item]));
      for (const item of payload.items) {
        if (typeof item?.productId !== 'string' || typeof item.variantId !== 'string'
          || typeof item.dailyVelocity !== 'number' || !Number.isFinite(item.dailyVelocity)) continue;
        const key = skuKey(item.productId, item.variantId);
        const known = local.get(key);
        if (!known) continue;
        const raw = known.soldUnits / days;
        if (item.dailyVelocity >= raw * 0.75 && item.dailyVelocity <= raw * 1.25) {
          velocity.set(key, item.dailyVelocity);
        }
      }
    } catch {
      // FastAPI may be unavailable. Inventory rules still run against authoritative local data.
    }
    return velocity;
  }

  async inventory(user: AuthenticatedUser, query: Record<string, unknown>) {
    const shopId = await this.ownedShop(user, query.shopId);
    const days = asNumber(query.days ?? 30, 'days', 14, 30, true);
    if (days !== 14 && days !== 30) throw new BadRequestException('days chỉ nhận 14 hoặc 30.');
    const leadTimeDays = asNumber(query.leadTimeDays ?? 7, 'leadTimeDays', 1, 45, true);
    const budgetVnd = query.budgetVnd === undefined ? null : asNumber(query.budgetVnd, 'budgetVnd', 0, Number.MAX_SAFE_INTEGER);
    const now = Date.now();
    const products = await this.ownedProducts(shopId);
    const metrics = await this.demand(shopId, products, days, now);
    const remoteVelocity = await this.aiVelocity(shopId, days, metrics);
    return { shopId, ...forecastInventory(products, metrics, { days, leadTimeDays, budgetVnd, now }, remoteVelocity) };
  }

  async whatIf(user: AuthenticatedUser, body: WhatIfInput) {
    const shopId = await this.ownedShop(user, body?.shopId);
    if (typeof body?.productId !== 'string' || !body.productId.trim()
      || (body.variantId != null && (typeof body.variantId !== 'string' || !body.variantId.trim()))) {
      throw new BadRequestException('productId là bắt buộc và variantId phải là mã SKU hợp lệ.');
    }
    const discountPercent = asNumber(body.discountPercent, 'discountPercent', 0, 30);
    const leadTimeDays = asNumber(body.leadTimeDays, 'leadTimeDays', 1, 45, true);
    const horizonDays = asNumber(body.horizonDays ?? 21, 'horizonDays', 1, 365, true);
    const products = await this.ownedProducts(shopId);
    const product = products.find((p) => p.id === body.productId);
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm trong gian hàng.');
    if (!product.variants.some((v) => body.variantId == null || v.id === body.variantId)) {
      throw new NotFoundException('Không tìm thấy SKU trong sản phẩm.');
    }
    const now = Date.now();
    const days = 30;
    const metrics = await this.demand(shopId, products, days, now);
    const forecast = forecastInventory(products, metrics, { days, leadTimeDays, budgetVnd: null, now });
    return simulateStock(product, forecast.items, {
      variantId: body.variantId ?? undefined, discountPercent, leadTimeDays, horizonDays, now,
    });
  }

  private async peers(shopId: string, category: ProductCategory): Promise<AiProduct[]> {
    if (!this.shops || !this.products) {
      const active = new Set(IN_MEMORY_SHOPS.filter((shop) => shop.id !== shopId && shop.status === 'ACTIVE').map((shop) => shop.id));
      return IN_MEMORY_PRODUCTS.filter((p) => active.has(p.shopId) && p.status === 'ACTIVE' && p.category === category)
        .map((p) => toAiProduct(p, p.id));
    }
    const active = await this.shops.distinct('_id', { _id: { $ne: shopId }, status: 'ACTIVE' });
    const products = await this.products.find({ shopId: { $in: active }, category, status: 'ACTIVE' })
      .select('shopId category variants.sellingPrice reviewSummary.aspectScores').lean();
    return products.map((p) => toAiProduct(p, String(p._id)));
  }

  async benchmark(user: AuthenticatedUser, requestedShop?: string) {
    const shopId = await this.ownedShop(user, requestedShop);
    const own = await this.ownedProducts(shopId);
    const category = primaryCategory(own);
    return buildRadar(shopId, category, own, await this.peers(shopId, category));
  }

  private async visibleReviews(shopId: string, productIds: string[]): Promise<AiReview[]> {
    if (!productIds.length) return [];
    if (!this.reviews) {
      const ids = new Set(productIds);
      return IN_MEMORY_REVIEWS.filter((r) => r.shopId === shopId && ids.has(r.productId) && !r.isHiddenByAdmin);
    }
    const docs = await this.reviews.find({ shopId, productId: { $in: productIds }, ...VISIBLE_REVIEW })
      .select(REVIEW_FIELDS).sort({ createdAt: -1 }).lean<Array<Omit<AiReview, 'id'> & { _id: string }>>();
    return docs.map((r) => ({ ...r, id: String(r._id) }));
  }

  private async auditImages(products: AiProduct[]) {
    // Only inspect trusted asset origins. The visual service fetches the URL server-side.
    const trusted = new Set(['https://images.unsplash.com']);
    try {
      if (process.env.R2_PUBLIC_URL) trusted.add(new URL(process.env.R2_PUBLIC_URL).origin);
    } catch {
      // An invalid optional storage origin does not prevent text diagnosis.
    }
    const eligible = products.filter((product) => {
      try {
        const url = new URL(product.images?.[0] ?? '');
        return !url.username && !url.password && trusted.has(url.origin);
      } catch {
        return false;
      }
    });
    const visuals = new Map<string, AiCropEmbedResult>();
    // Limit each detector batch to avoid flooding YOLO and CLIP with a large catalog.
    for (let index = 0; index < eligible.length; index += 4) {
      const batch = await Promise.all(eligible.slice(index, index + 4).map(async (product) => ({
        id: product.id, result: await this.visual.cropAndEmbedImage({ imageUrl: product.images![0], timeoutMs: 12000 }),
      })));
      for (const { id, result } of batch) {
        if (!result.modelVersion.startsWith('offline-')) visuals.set(id, result);
      }
      if (batch.every(({ result }) => result.modelVersion.startsWith('offline-'))) break;
    }
    return visuals;
  }

  async listingDoctor(user: AuthenticatedUser, requestedShop?: string) {
    const shopId = await this.ownedShop(user, requestedShop);
    const products = await this.ownedProducts(shopId, true);
    const productById = new Map(products.map((product) => [product.id, product]));
    const [reviews, visuals] = await Promise.all([
      this.visibleReviews(shopId, [...productById.keys()]), this.auditImages(products),
    ]);
    let spamQuarantineCount = 0;
    const genuineByProduct = new Map<string, AiReview[]>();
    const prioritizedReviews: ReturnType<typeof rankReview>[] = [];
    const now = Date.now();
    for (const review of reviews) {
      if (review.aiSummary?.isSuspicious) {
        spamQuarantineCount++;
        continue;
      }
      const product = productById.get(review.productId);
      if (!product) continue;
      const genuine = genuineByProduct.get(product.id) ?? [];
      genuine.push(review);
      genuineByProduct.set(product.id, genuine);
      prioritizedReviews.push(rankReview(review, product, now));
    }
    return {
      shopId,
      diagnoses: products.map((product) => diagnoseListing(product, genuineByProduct.get(product.id) ?? [], visuals.get(product.id))),
      smartBundles: suggestBundles(products, visuals, now),
      prioritizedReviews: prioritizedReviews.sort((a, b) => b.priorityScore - a.priorityScore || a.reviewId.localeCompare(b.reviewId)),
      spamQuarantineCount,
    };
  }
}
