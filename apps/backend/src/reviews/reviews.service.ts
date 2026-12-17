import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { AdminReviewQueue } from '../admin/admin-review-queue.service';
import { PublicCatalogService } from '../catalog/public-catalog.service';
import { effectiveSuspicion, flagCleared, recalculateReviewSummary } from './review-summary.persistence';
import { SellerCampaignSafetyService } from '../seller/seller-campaign-safety.service';
import { Model } from 'mongoose';
import {
  ProductCategory,
  ProductReviewAiDigestDto,
  ProductReviewSummaryDto,
} from '../common/dto/sku-response.dto';
import {
  IN_MEMORY_PRODUCTS,
  IN_MEMORY_REVIEWS,
} from '../database/in-memory-store';
import { OrderDocument, OrderModel } from '../database/schemas/order.schema';
import {
  ProductModel,
} from '../database/schemas/product-variant.schema';
import {
  ReviewAnalysisModel,
} from '../database/schemas/review-analysis.schema';
import {
  ReviewModel,
  ReviewSentiment,
} from '../database/schemas/review.schema';
import {
  aggregateProductReviewSummary,
} from './trust-math.util';

export interface CreateReviewInput {
  orderId: string;
  orderItemId: string;
  rating: number;
  content: string;
}

export interface UpdateReviewInput {
  rating?: number;
  content?: string;
}

interface AiEvaluateResponse {
  modelVersion: string;
  spamModelMode: string;
  aspects: Array<{
    aspect: string;
    sentiment: ReviewSentiment;
    confidence: number;
  }>;
  clsEmbedding: number[];
  trustSignals: {
    spamProb: number;
    maxSimilarity: number;
    isHollowPraise: boolean;
    sentimentRatingMismatch: boolean;
    minutesFromDeliveryToReview: number | null;
    isBurstReview: boolean;
  };
  credibilityWeight: number;
  isSuspicious: boolean;
  suspicionReasons: string[];
  latencyMs: number;
}

function maskBuyerDisplayName(fullName: string): string {
  const clean = (fullName || 'Khách hàng').trim();
  if (clean.length <= 2) return `${clean[0] ?? 'K'}***`;
  return `${clean[0]}***${clean[clean.length - 1]}`;
}

const REVIEW_DIGEST_SCHEMA_VERSION = 3;

function computeReviewDigestFingerprint(
  docs: Array<{
    _id?: unknown;
    revision?: number;
    rating?: number;
    createdAt?: Date | string;
    updatedAt?: Date | string;
    aiSummary?: { isSuspicious?: boolean };
    moderation?: { clearedFlag?: boolean; revision?: number };
  }>,
): string {
  if (!docs.length) return `v${REVIEW_DIGEST_SCHEMA_VERSION}:0:0:0`;
  let trustedCount = 0;
  let suspiciousCount = 0;
  let latestMs = 0;
  let ratingSum = 0;
  for (const d of docs) {
    const isSusp = Boolean(
      d.aiSummary?.isSuspicious &&
        !(d.moderation?.clearedFlag === true && d.moderation.revision === d.revision),
    );
    if (isSusp) {
      suspiciousCount += 1;
    } else {
      trustedCount += 1;
    }
    ratingSum += Number(d.rating ?? 0);
    const ts = new Date(d.updatedAt ?? d.createdAt ?? 0).getTime();
    if (Number.isFinite(ts) && ts > latestMs) {
      latestMs = ts;
    }
  }
  return `v${REVIEW_DIGEST_SCHEMA_VERSION}:${docs.length}:${trustedCount}:${suspiciousCount}:${ratingSum}:${latestMs}`;
}

@Injectable()
export class ReviewsService {
  private readonly logger = new Logger(ReviewsService.name);
  private readonly inFlightDigests = new Map<
    string,
    Promise<ProductReviewAiDigestDto | null>
  >();

  constructor(
    @Optional()
    @InjectModel(OrderModel.name)
    private readonly orderModel?: Model<OrderDocument>,
    @Optional()
    @InjectModel(ProductModel.name)
    private readonly productModel?: Model<ProductModel>,
    @Optional()
    @InjectModel(ReviewModel.name)
    private readonly reviewModel?: Model<ReviewModel>,
    @Optional()
    @InjectModel(ReviewAnalysisModel.name)
    private readonly analysisModel?: Model<ReviewAnalysisModel>,
    private readonly campaigns?: SellerCampaignSafetyService,
    private readonly queue?: AdminReviewQueue,
    private readonly catalog?: PublicCatalogService,
  ) {}

  private ensureDbReady(): void {
    if (
      !this.orderModel ||
      !this.productModel ||
      !this.reviewModel ||
      !this.analysisModel
    ) {
      throw new BadRequestException(
        'ReviewsService yêu cầu kết nối MongoDB Atlas đang hoạt động.',
      );
    }
  }

  private async callAiEvaluate(payload: {
    text: string;
    rating: number;
    category: ProductCategory;
    existingEmbeddings: number[][];
    minutesFromDeliveryToReview: number | null;
    recentReviewCountLast15m: number;
  }): Promise<AiEvaluateResponse | null> {
    const aiBase = (
      process.env.AI_SERVICE_URL || `http://127.0.0.1:${process.env.AI_SERVICE_PORT || '8000'}`
    ).replace(/\/+$/, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(`${aiBase}/api/v1/ai/reviews/evaluate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!resp.ok) {
        this.logger.warn(`AI review evaluate returned HTTP ${resp.status}`);
        return null;
      }
      return (await resp.json()) as AiEvaluateResponse;
    } catch (err) {
      this.logger.warn(
        `AI review evaluate unavailable (${err instanceof Error ? err.message : 'unknown'}). Keeping review safely with FAILED analysis status.`,
      );
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  private async runAiAnalysisAndPersist(params: {
    reviewId: string;
    productId: string;
    shopId: string;
    category: ProductCategory;
    rating: number;
    content: string;
    revision: number;
    minutesFromDeliveryToReview: number | null;
  }): Promise<void> {
    this.ensureDbReady();

    // 1. Fetch prior 768-d embeddings of OTHER reviews on the same product (single-table query on review_analyses!)
    const priorAnalyses = await this.analysisModel!
      .find(
        {
          productId: params.productId,
          reviewId: { $ne: params.reviewId },
          isLatest: true,
          status: 'COMPLETED',
        },
        { clsEmbedding: 1 },
      )
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const existingEmbeddings = priorAnalyses
      .map((a) => a.clsEmbedding)
      .filter((vec): vec is number[] => Array.isArray(vec) && vec.length > 0);

    // 2. Count recent reviews in the last 15 minutes for burst detection
    const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);
    const recentReviewCountLast15m = await this.reviewModel!.countDocuments({
      productId: params.productId,
      _id: { $ne: params.reviewId },
      createdAt: { $gte: fifteenMinAgo },
    });

    // 3. Call FastAPI DAC-18 single-pass BamiBERT v3 + Anti-Seeding
    const aiRes = await this.callAiEvaluate({
      text: params.content,
      rating: params.rating,
      category: params.category,
      existingEmbeddings,
      minutesFromDeliveryToReview: params.minutesFromDeliveryToReview,
      recentReviewCountLast15m,
    });

    await this.reviewModel!.db.transaction(async (session) => {
      const analysisId = randomUUID();
      const aiSummary = aiRes ? {
        analysisId, status: 'COMPLETED', modelVersion: aiRes.modelVersion,
        aspects: aiRes.aspects.map(({ aspect, sentiment }) => ({ aspect, sentiment })),
        credibilityWeight: aiRes.credibilityWeight, isSuspicious: aiRes.isSuspicious,
        suspicionReasons: aiRes.suspicionReasons,
      } : {
        analysisId, status: 'FAILED', modelVersion: null, aspects: [],
        credibilityWeight: 1, isSuspicious: false, suspicionReasons: [],
      };
      const updated = await this.reviewModel!.updateOne(
        { _id: params.reviewId, revision: params.revision }, { $set: { aiSummary } }, { session },
      );
      if (!updated.matchedCount) return;
      await this.analysisModel!.updateMany({ reviewId: params.reviewId, isLatest: true }, { $set: { isLatest: false } }, { session });
      await this.analysisModel!.create([{
        _id: analysisId, reviewId: params.reviewId, productId: params.productId, shopId: params.shopId,
        rating: params.rating, revision: params.revision, isLatest: true,
        modelVersion: aiRes?.modelVersion ?? 'unavailable', status: aiSummary.status,
        ...(aiRes ? { spamModelMode: aiRes.spamModelMode, trustSignals: aiRes.trustSignals } : {}),
        aspects: aiRes?.aspects ?? [], clsEmbedding: aiRes?.clsEmbedding ?? [],
        credibilityWeight: aiSummary.credibilityWeight, isSuspicious: aiSummary.isSuspicious,
        suspicionReasons: aiSummary.suspicionReasons, latencyMs: aiRes?.latencyMs ?? 0,
      }], { session });
      await this.queue?.recordSignal({
        id: params.reviewId, shopId: params.shopId, revision: params.revision, flagged: aiSummary.isSuspicious,
      }, session);
      await recalculateReviewSummary(this.productModel!, this.reviewModel!, this.analysisModel!, params.productId, session);
    });
  }

  async recalculateProductSummary(productId: string): Promise<ProductReviewSummaryDto> {
    this.ensureDbReady();
    return this.productModel!.db.transaction((session) =>
      recalculateReviewSummary(this.productModel!, this.reviewModel!, this.analysisModel!, productId, session));
  }

  async createReview(
    buyerId: string,
    buyerFullName: string,
    input: CreateReviewInput,
  ): Promise<{
    review: Record<string, unknown> | null;
    productSummary: ProductReviewSummaryDto | null;
  }> {
    this.ensureDbReady();

    const rating = Number(input.rating);
    const content = String(input.content || '').trim();
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new BadRequestException('Điểm sao đánh giá phải là số nguyên từ 1 đến 5.');
    }
    if (content.length < 3 || content.length > 2000) {
      throw new BadRequestException('Nội dung đánh giá phải từ 3 đến 2000 ký tự.');
    }

    const order = await this.orderModel!.findById(input.orderId).lean();
    if (!order) {
      throw new NotFoundException('Không tìm thấy đơn hàng.');
    }
    // BR-OR-01: Must be owner of the order
    if (order.buyerId !== buyerId) {
      throw new ForbiddenException(
        'Bạn không có quyền đánh giá đơn hàng của người dùng khác (BR-OR-01).',
      );
    }
    // BR-OR-02 & BR-OR-05: Must be COMPLETED
    if (order.paymentMethod === 'SEPAY_SANDBOX') {
      throw new BadRequestException('Đơn thử nghiệm không hỗ trợ đánh giá sản phẩm.');
    }
    if (order.orderStatus !== 'COMPLETED') {
      throw new BadRequestException(
        'Chỉ được viết đánh giá khi đơn hàng đã ở trạng thái Hoàn tất (COMPLETED — BR-OR-02).',
      );
    }

    const orderItem = (order.items || []).find(
      (i) => i.orderItemId === input.orderItemId,
    );
    if (!orderItem) {
      throw new BadRequestException('Dòng sản phẩm không thuộc đơn hàng này.');
    }

    // BR-OR-03: Unique (orderId, orderItemId)
    const existing = await this.reviewModel!
      .findOne({ orderId: order._id, orderItemId: orderItem.orderItemId })
      .lean();
    if (existing) {
      throw new ConflictException(
        'Bạn đã đánh giá sản phẩm này trong đơn hàng. Vui lòng dùng chức năng Sửa đánh giá (tối đa 1 lần).',
      );
    }

    const product = await this.productModel!.findById(orderItem.productId).lean();
    const category: ProductCategory = product?.category ?? 'FASHION';

    const reviewId = randomUUID();
    await this.reviewModel!.create({
      _id: reviewId,
      orderId: order._id,
      orderItemId: orderItem.orderItemId,
      buyerId,
      buyerDisplayName: maskBuyerDisplayName(buyerFullName),
      productId: orderItem.productId,
      shopId: order.shopId,
      skuCode: orderItem.skuCode,
      rating,
      content,
      editCount: 0,
      revision: 1,
      source: 'VERIFIED_PURCHASE',
      helpfulCount: 0,
      helpfulVoterIds: [],
    });

    await this.orderModel!.updateOne(
      { _id: order._id, 'items.orderItemId': orderItem.orderItemId },
      { $set: { 'items.$.isReviewed': true } },
    );

    const minutesFromDeliveryToReview = order.completedAt
      ? Math.max(0, (Date.now() - new Date(order.completedAt).getTime()) / 60000)
      : null;

    await this.runAiAnalysisAndPersist({
      reviewId,
      productId: orderItem.productId,
      shopId: order.shopId,
      category,
      rating,
      content,
      revision: 1,
      minutesFromDeliveryToReview,
    });

    await this.campaigns?.afterReview(order.shopId, orderItem.productId, reviewId);
    const created = await this.reviewModel!.findById(reviewId).lean();
    const updatedProduct = await this.productModel!
      .findById(orderItem.productId, { reviewSummary: 1 })
      .lean();

    // Refresh cached Gemini review digest asynchronously in the background
    void this.getOrGenerateProductReviewAiDigest(orderItem.productId, {
      force: true,
    }).catch(() => undefined);

    return {
      review: created as unknown as Record<string, unknown> | null,
      productSummary: updatedProduct?.reviewSummary ?? null,
    };
  }

  async updateReview(
    buyerId: string,
    reviewId: string,
    input: UpdateReviewInput,
  ): Promise<{
    review: Record<string, unknown> | null;
    productSummary: ProductReviewSummaryDto | null;
  }> {
    this.ensureDbReady();

    const existing = await this.reviewModel!.findById(reviewId).lean();
    if (!existing) {
      throw new NotFoundException('Không tìm thấy đánh giá.');
    }
    if (existing.buyerId !== buyerId) {
      throw new ForbiddenException('Bạn không có quyền sửa đánh giá của người khác.');
    }

    const nextRating =
      input.rating !== undefined ? Number(input.rating) : existing.rating;
    const nextContent =
      input.content !== undefined
        ? String(input.content).trim()
        : existing.content;

    if (!Number.isInteger(nextRating) || nextRating < 1 || nextRating > 5) {
      throw new BadRequestException('Điểm sao đánh giá phải là số nguyên từ 1 đến 5.');
    }
    if (nextContent.length < 3 || nextContent.length > 2000) {
      throw new BadRequestException('Nội dung đánh giá phải từ 3 đến 2000 ký tự.');
    }

    // Invalidate the previous revision's contribution while its replacement is being analyzed.
    const updated = await this.reviewModel!.db.transaction(async (session) => {
      const current = await this.reviewModel!.findOneAndUpdate(
        { _id: reviewId, buyerId, editCount: 0 },
        { $set: {
          rating: nextRating, content: nextContent, editCount: 1,
          aiSummary: { status: 'PENDING', isSuspicious: false },
        }, $inc: { revision: 1 } },
        { new: true, session },
      ).lean();
      if (!current) throw new BadRequestException('Mỗi đánh giá chỉ được chỉnh sửa tối đa 1 lần (BR-OR-04).');
      await recalculateReviewSummary(this.productModel!, this.reviewModel!, this.analysisModel!, current.productId, session);
      return current;
    });

    const product = await this.productModel!.findById(updated.productId).lean();
    const category: ProductCategory = product?.category ?? 'FASHION';

    await this.runAiAnalysisAndPersist({
      reviewId: updated._id,
      productId: updated.productId,
      shopId: updated.shopId,
      category,
      rating: updated.rating,
      content: updated.content,
      revision: updated.revision,
      minutesFromDeliveryToReview: null,
    });

    await this.campaigns?.afterReview(updated.shopId, updated.productId, reviewId);
    const refreshed = await this.reviewModel!.findById(updated._id).lean();
    const updatedProduct = await this.productModel!
      .findById(updated.productId, { reviewSummary: 1 })
      .lean();

    // Refresh cached Gemini review digest asynchronously after review edit
    void this.getOrGenerateProductReviewAiDigest(updated.productId, {
      force: true,
    }).catch(() => undefined);

    return {
      review: refreshed as unknown as Record<string, unknown> | null,
      productSummary: updatedProduct?.reviewSummary ?? null,
    };
  }

  async listBuyerReviews(
    buyerId: string,
  ): Promise<Array<Record<string, unknown>>> {
    if (!this.reviewModel) {
      return [];
    }
    const docs = await this.reviewModel
      .find({ buyerId })
      .select('-helpfulVoterIds')
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    return docs.map((d) => ({
      ...d,
      id: String(d._id),
    }));
  }

  async toggleHelpful(
    userId: string,
    reviewId: string,
  ): Promise<{
    reviewId: string;
    helpfulCount: number;
    viewerHasVoted: boolean;
  }> {
    this.ensureDbReady();

    const doc = await this.reviewModel!
      .findById(reviewId)
      .select('+helpfulVoterIds')
      .lean();
    if (!doc) {
      throw new NotFoundException('Không tìm thấy đánh giá.');
    }

    const voters = Array.isArray(doc.helpfulVoterIds) ? doc.helpfulVoterIds : [];
    const alreadyVoted = voters.includes(userId);

    const updated = await this.reviewModel!
      .findOneAndUpdate(
        { _id: reviewId },
        alreadyVoted
          ? { $pull: { helpfulVoterIds: userId } }
          : { $addToSet: { helpfulVoterIds: userId } },
        { new: true },
      )
      .select('+helpfulVoterIds')
      .lean();

    const newCount = updated?.helpfulVoterIds?.length ?? 0;
    await this.reviewModel!.updateOne(
      { _id: reviewId },
      { $set: { helpfulCount: newCount } },
    );

    return {
      reviewId,
      helpfulCount: newCount,
      viewerHasVoted: !alreadyVoted,
    };
  }

  async getPublicProductReviews(
    productId: string,
    options?: {
      filter?: 'all' | 'verified' | 'suspicious';
      sort?: 'newest' | 'helpful';
      viewerId?: string | null;
    },
  ): Promise<{
    productId: string;
    productName: string;
    category: ProductCategory;
    productSummary: ProductReviewSummaryDto;
    aiDigestStatus?: 'fresh' | 'stale' | 'empty';
    total: number;
    items: Array<Record<string, unknown>>;
  }> {
    await this.catalog?.getProductById(productId);
    if (!this.reviewModel || !this.productModel) {
      const memProduct = IN_MEMORY_PRODUCTS.find((p) => p.id === productId);
      if (!memProduct) {
        throw new NotFoundException('Không tìm thấy sản phẩm.');
      }
      const memReviews = IN_MEMORY_REVIEWS.filter((r) => {
        if (r.productId !== productId || r.isHiddenByAdmin) return false;
        if (options?.filter === 'verified' && r.aiSummary.isSuspicious) return false;
        if (options?.filter === 'suspicious' && !r.aiSummary.isSuspicious) return false;
        return true;
      });
      return {
        productId: memProduct.id,
        productName: memProduct.name,
        category: memProduct.category,
        productSummary: memProduct.reviewSummary ?? aggregateProductReviewSummary([]),
        total: memReviews.length,
        items: memReviews.map(({ buyerId, orderId, orderItemId, ...r }) => ({
          ...r,
          isVerifiedPurchase: r.source === 'VERIFIED_PURCHASE',
          sellerReply: r.sellerReply.publishedText
            ? {
                publishedText: r.sellerReply.publishedText,
                repliedAt: r.sellerReply.repliedAt,
              }
            : null,
          viewerHasVoted: false,
        })),
      };
    }

    const product = await this.productModel
      .findById(productId, { name: 1, category: 1, reviewSummary: 1 })
      .lean();
    if (!product) {
      throw new NotFoundException('Không tìm thấy sản phẩm.');
    }

    const query: Record<string, unknown> = {
      productId,
      isHiddenByAdmin: { $ne: true },
    };

    const includeImported = !options?.filter || options.filter === 'all';
    if (includeImported) {
      query.$or = [
        { source: 'VERIFIED_PURCHASE' },
        { source: 'CSV_IMPORT', 'shopeeSource.reviewId': { $exists: true } },
      ];
    } else {
      query.source = 'VERIFIED_PURCHASE';
    }

    if (options?.filter === 'verified') {
      query['$expr'] = { $not: [effectiveSuspicion] };
    } else if (options?.filter === 'suspicious') {
      query['$expr'] = effectiveSuspicion;
    }

    const sortSpec: Record<string, 1 | -1> =
      options?.sort === 'helpful'
        ? { helpfulCount: -1, createdAt: -1 }
        : { createdAt: -1 };

    const docs = await this.reviewModel
      .find(query)
      .select('+helpfulVoterIds -shopeeSource')
      .sort(sortSpec)
      .limit(includeImported ? 200 : 100)
      .lean();

    const items = docs.map((d) => {
      const voters = Array.isArray(d.helpfulVoterIds) ? d.helpfulVoterIds : [];
      const { helpfulVoterIds, buyerId, orderId, orderItemId, moderation, ...publicFields } = d;
      const publishedReply = d.sellerReply?.publishedText
        ? {
            publishedText: d.sellerReply.publishedText,
            repliedAt: d.sellerReply.repliedAt ?? null,
          }
        : null;
      return {
        ...publicFields,
        buyerDisplayName: d.source === 'CSV_IMPORT' ? 'Khách hàng' : d.buyerDisplayName,
        isVerifiedPurchase: d.source === 'VERIFIED_PURCHASE',
        aiSummary: { ...d.aiSummary, isSuspicious: Boolean(d.aiSummary?.isSuspicious && !flagCleared(d)) },
        sellerReply: publishedReply,
        id: d._id,
        viewerHasVoted: Boolean(options?.viewerId && voters.includes(options.viewerId)),
      };
    });

    const productSummary =
      product.reviewSummary ?? aggregateProductReviewSummary([]);
    const expectedFingerprint = computeReviewDigestFingerprint(
      docs as Array<{
        _id?: unknown;
        revision?: number;
        rating?: number;
        createdAt?: Date | string;
        updatedAt?: Date | string;
        aiSummary?: { isSuspicious?: boolean };
        moderation?: { clearedFlag?: boolean; revision?: number };
      }>,
    );
    const cachedDigest = productSummary.aiDigest ?? null;
    const isDigestFresh =
      Boolean(cachedDigest) &&
      cachedDigest?.version === REVIEW_DIGEST_SCHEMA_VERSION &&
      (!includeImported || cachedDigest?.fingerprint === expectedFingerprint);

    const aiDigestStatus: 'fresh' | 'stale' | 'empty' =
      docs.length === 0 ? 'empty' : isDigestFresh ? 'fresh' : 'stale';

    return {
      productId: product._id,
      productName: product.name,
      category: product.category,
      productSummary,
      aiDigestStatus,
      total: items.length,
      items,
    };
  }

  private async callAiSummarize(payload: {
    productId: string;
    productName: string;
    category: ProductCategory;
    totalReviews: number;
    verifiedReviewCount: number;
    suspiciousReviewCount: number;
    trustWeightedRating: number;
    trustScorePercent: number;
    wilsonAspectScores: Record<string, unknown>;
    reviews: Array<{
      id: string;
      rating: number;
      content: string;
      skuCode: string;
      credibilityWeight: number;
      isVerifiedPurchase: boolean;
      helpfulCount: number;
      aspects: Array<{ aspect: string; sentiment: string }>;
    }>;
  }): Promise<Omit<ProductReviewAiDigestDto, 'fingerprint'> | null> {
    const aiBase = (
      process.env.AI_SERVICE_URL ||
      `http://127.0.0.1:${process.env.AI_SERVICE_PORT || '8000'}`
    ).replace(/\/+$/, '');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 28000);
    try {
      const resp = await fetch(`${aiBase}/api/v1/ai/reviews/summarize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      if (!resp.ok) {
        this.logger.warn(`AI review summarize returned HTTP ${resp.status}`);
        return null;
      }
      return (await resp.json()) as Omit<ProductReviewAiDigestDto, 'fingerprint'>;
    } catch (err) {
      this.logger.warn(
        `AI review summarize unavailable (${err instanceof Error ? err.message : 'unknown'}).`,
      );
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  async getOrGenerateProductReviewAiDigest(
    productId: string,
    options?: { force?: boolean },
  ): Promise<{
    productId: string;
    cached: boolean;
    aiDigest: ProductReviewAiDigestDto | null;
  }> {
    if (!this.reviewModel || !this.productModel) {
      return { productId, cached: false, aiDigest: null };
    }

    const product = await this.productModel
      .findById(productId, { name: 1, category: 1, reviewSummary: 1 })
      .lean();
    if (!product) {
      throw new NotFoundException('Không tìm thấy sản phẩm.');
    }

    const docs = await this.reviewModel
      .find({
        productId,
        isHiddenByAdmin: { $ne: true },
        $or: [
          { source: 'VERIFIED_PURCHASE' },
          { source: 'CSV_IMPORT', 'shopeeSource.reviewId': { $exists: true } },
        ],
      })
      .select(
        '_id rating content skuCode source helpfulCount aiSummary moderation revision createdAt updatedAt',
      )
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();

    if (docs.length === 0) {
      return { productId, cached: true, aiDigest: null };
    }

    const fingerprint = computeReviewDigestFingerprint(
      docs as Array<{
        _id?: unknown;
        revision?: number;
        rating?: number;
        createdAt?: Date | string;
        updatedAt?: Date | string;
        aiSummary?: { isSuspicious?: boolean };
        moderation?: { clearedFlag?: boolean; revision?: number };
      }>,
    );

    const existingDigest = product.reviewSummary?.aiDigest ?? null;
    if (
      !options?.force &&
      existingDigest &&
      existingDigest.version === REVIEW_DIGEST_SCHEMA_VERSION &&
      existingDigest.fingerprint === fingerprint
    ) {
      return { productId, cached: true, aiDigest: existingDigest };
    }

    // Deduplicate concurrent cold-start generation requests for the same product
    const existingInFlight = this.inFlightDigests.get(productId);
    if (existingInFlight && !options?.force) {
      const digest = await existingInFlight;
      return { productId, cached: false, aiDigest: digest };
    }

    const work = (async (): Promise<ProductReviewAiDigestDto | null> => {
      const trustedDocs = docs.filter(
        (d) => !(Boolean(d.aiSummary?.isSuspicious) && !flagCleared(d)),
      );
      const effectiveDocs = trustedDocs.length > 0 ? trustedDocs : docs;
      const suspiciousCount = docs.length - trustedDocs.length;

      const summary = product.reviewSummary;
      const avgRating =
        summary?.trustWeightedRating ??
        summary?.avgRating ??
        (effectiveDocs.length > 0
          ? Number(
              (
                effectiveDocs.reduce((acc, r) => acc + Number(r.rating || 0), 0) /
                effectiveDocs.length
              ).toFixed(2),
            )
          : 0);

      const aiRes = await this.callAiSummarize({
        productId: product._id,
        productName: product.name,
        category: product.category,
        totalReviews: effectiveDocs.length,
        verifiedReviewCount: summary?.verifiedReviewCount ?? trustedDocs.length,
        suspiciousReviewCount: summary?.suspiciousReviewCount ?? suspiciousCount,
        trustWeightedRating: avgRating,
        trustScorePercent: summary?.trustScorePercent ?? 100,
        wilsonAspectScores: (summary?.wilsonAspectScores ??
          summary?.aspectScores ??
          {}) as Record<string, unknown>,
        reviews: effectiveDocs.map((d) => ({
          id: String(d._id),
          rating: Math.max(1, Math.min(5, Math.round(Number(d.rating || 5)))),
          content: String(d.content || ''),
          skuCode: String(d.skuCode || ''),
          credibilityWeight: Number(d.aiSummary?.credibilityWeight ?? 1),
          isVerifiedPurchase: d.source === 'VERIFIED_PURCHASE',
          helpfulCount: Number(d.helpfulCount ?? 0),
          aspects: (d.aiSummary?.aspects ?? []).map((a) => ({
            aspect: String(a.aspect),
            sentiment: String(a.sentiment),
          })),
        })),
      });

      if (!aiRes) {
        return existingDigest;
      }

      const fullDigest: ProductReviewAiDigestDto = {
        ...aiRes,
        fingerprint,
      };

      try {
        if (product.reviewSummary) {
          await this.productModel!.updateOne(
            { _id: product._id },
            { $set: { 'reviewSummary.aiDigest': fullDigest } },
          );
        } else {
          await this.productModel!.updateOne(
            { _id: product._id },
            {
              $set: {
                reviewSummary: {
                  ...aggregateProductReviewSummary([]),
                  aiDigest: fullDigest,
                },
              },
            },
          );
        }
      } catch (persistErr) {
        this.logger.warn(
          `Failed to persist aiDigest for product=${product._id}: ${
            persistErr instanceof Error ? persistErr.message : 'unknown'
          }`,
        );
      }

      return fullDigest;
    })();

    this.inFlightDigests.set(productId, work);
    try {
      const digest = await work;
      return { productId, cached: false, aiDigest: digest };
    } finally {
      if (this.inFlightDigests.get(productId) === work) {
        this.inFlightDigests.delete(productId);
      }
    }
  }
}
