import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { flagCleared } from '../reviews/review-summary.persistence';
import { Model } from 'mongoose';
import { AuthenticatedUser } from '../auth/roles.guard';
import { ProductCategory } from '../common/dto/sku-response.dto';
import {
  IN_MEMORY_PRODUCTS,
  IN_MEMORY_REVIEWS,
} from '../database/in-memory-store';
import {
  ProductDocument,
  ProductModel,
} from '../database/schemas/product-variant.schema';
import { ReviewDocument, ReviewModel } from '../database/schemas/review.schema';
import { SellerService } from './seller.service';

export interface SellerReviewsQueryDto {
  replyStatus?: 'all' | 'unreplied' | 'replied';
  rating?: number | string;
  suspiciousOnly?: boolean | string;
  productId?: string;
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
  aiSummary: {
    aspects: Array<{ aspect: string; sentiment: string }>;
    credibilityWeight: number;
    isSuspicious: boolean;
    suspicionReasons: string[];
  };
  sellerReply: {
    draftText: string | null;
    publishedText: string | null;
    repliedAt: string | null;
  };
}

export interface SellerReviewListResponseDto {
  total: number;
  unrepliedCount: number;
  suspiciousCount: number;
  items: SellerReviewItemDto[];
}

@Injectable()
export class SellerReviewsService {
  private readonly logger = new Logger(SellerReviewsService.name);

  constructor(
    private readonly sellerService: SellerService,
    @Optional()
    @InjectModel(ReviewModel.name)
    private readonly reviewModel?: Model<ReviewDocument>,
    @Optional()
    @InjectModel(ProductModel.name)
    private readonly productModel?: Model<ProductDocument>,
  ) {}

  private getAiServiceBaseUrl(): string {
    return (
      process.env.AI_SERVICE_URL ||
      `http://127.0.0.1:${process.env.AI_SERVICE_PORT || '8000'}`
    ).replace(/\/+$/, '');
  }

  private buildRuleBasedReplyDraft(params: {
    shopName: string;
    buyerDisplayName: string;
    productName: string;
    rating: number;
    aspects: Array<{ aspect: string; sentiment: string }>;
  }): string {
    const negatives = params.aspects
      .filter((a) => a.sentiment === 'NEGATIVE')
      .map((a) => a.aspect);

    if (params.rating >= 4 && negatives.length === 0) {
      return `Chào ${params.buyerDisplayName}, ${params.shopName} chân thành cảm ơn bạn đã tin tưởng lựa chọn "${params.productName}" và dành đánh giá ${params.rating} sao! Rất mong tiếp tục được đồng hành cùng bạn ở những đơn hàng tiếp theo.`;
    }

    const issueNote =
      negatives.length > 0
        ? ` Shop đã ghi nhận phản hồi của bạn về ${negatives.join(', ')} để cải thiện chất lượng tư vấn và đóng gói tốt hơn.`
        : ' Shop rất tiếc khi trải nghiệm lần này chưa trọn vẹn như kỳ vọng.';

    // BR-AH-05: Never promise refunds in AI draft — invite buyer to inbox/support for sizing or exchange guidance
    return `Chào ${params.buyerDisplayName}, ${params.shopName} cảm ơn bạn đã góp ý cho "${params.productName}".${issueNote} Bạn vui lòng nhắn tin trực tiếp qua mục Chăm sóc khách hàng của shop để đội ngũ hỗ trợ tư vấn chi tiết hơn nhé!`;
  }

  async listShopReviews(
    user: AuthenticatedUser,
    query: SellerReviewsQueryDto,
  ): Promise<SellerReviewListResponseDto> {
    const shop = await this.sellerService.getMyShop(user);
    if (!shop) {
      return { total: 0, unrepliedCount: 0, suspiciousCount: 0, items: [] };
    }

    const replyStatus = (query.replyStatus || 'all').toLowerCase();
    const ratingFilter =
      query.rating !== undefined && String(query.rating).trim() !== ''
        ? Number(query.rating)
        : null;
    const suspiciousOnly =
      query.suspiciousOnly === true ||
      String(query.suspiciousOnly).toLowerCase() === 'true';
    const productIdFilter = (query.productId || '').trim();

    const productMeta = new Map<
      string,
      { name: string; imageUrl: string | null; category: ProductCategory }
    >();

    let rawReviews: Array<{
      id: string;
      productId: string;
      skuCode: string;
      buyerDisplayName: string;
      rating: number;
      content: string;
      createdAt: string;
      aiSummary: SellerReviewItemDto['aiSummary'];
      sellerReply: SellerReviewItemDto['sellerReply'];
    }> = [];

    if (this.reviewModel) {
      const docs = await this.reviewModel
        .find({ shopId: shop.id, isHiddenByAdmin: { $ne: true } })
        .select('-helpfulVoterIds')
        .sort({ createdAt: -1 })
        .limit(300)
        .lean();

      const productIds = Array.from(new Set(docs.map((d) => d.productId)));
      if (this.productModel && productIds.length > 0) {
        const prods = await this.productModel
          .find(
            { _id: { $in: productIds } },
            { name: 1, images: 1, category: 1 },
          )
          .lean();
        for (const p of prods) {
          productMeta.set(String(p._id), {
            name: p.name,
            imageUrl: p.images?.[0] ?? null,
            category: p.category,
          });
        }
      }

      rawReviews = docs.map((d) => ({
        id: String(d._id),
        productId: d.productId,
        skuCode: d.skuCode || '',
        buyerDisplayName: d.buyerDisplayName,
        rating: d.rating,
        content: d.content,
        createdAt: new Date(
          (d as unknown as { createdAt?: Date | string }).createdAt ?? Date.now(),
        ).toISOString(),
        aiSummary: {
          aspects: (d.aiSummary?.aspects ?? []).map((a) => ({
            aspect: a.aspect,
            sentiment: a.sentiment,
          })),
          credibilityWeight: Number(d.aiSummary?.credibilityWeight ?? 1),
          isSuspicious: Boolean(d.aiSummary?.isSuspicious && !flagCleared(d)),
          suspicionReasons: d.aiSummary?.suspicionReasons ?? [],
        },
        sellerReply: {
          draftText: d.sellerReply?.draftText ?? null,
          publishedText: d.sellerReply?.publishedText ?? null,
          repliedAt: d.sellerReply?.repliedAt
            ? new Date(d.sellerReply.repliedAt).toISOString()
            : null,
        },
      }));
    } else {
      for (const p of IN_MEMORY_PRODUCTS) {
        productMeta.set(p.id, {
          name: p.name,
          imageUrl: p.images?.[0] ?? null,
          category: p.category,
        });
      }
      rawReviews = IN_MEMORY_REVIEWS.filter(
        (r) => r.shopId === shop.id && !r.isHiddenByAdmin,
      )
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((r) => ({
          id: r.id,
          productId: r.productId,
          skuCode: r.skuCode,
          buyerDisplayName: r.buyerDisplayName,
          rating: r.rating,
          content: r.content,
          createdAt: r.createdAt.toISOString(),
          aiSummary: {
            aspects: r.aiSummary.aspects,
            credibilityWeight: r.aiSummary.credibilityWeight,
            isSuspicious: r.aiSummary.isSuspicious,
            suspicionReasons: r.aiSummary.suspicionReasons,
          },
          sellerReply: {
            draftText: r.sellerReply.draftText,
            publishedText: r.sellerReply.publishedText,
            repliedAt: r.sellerReply.repliedAt
              ? r.sellerReply.repliedAt.toISOString()
              : null,
          },
        }));
    }

    const total = rawReviews.length;
    const unrepliedCount = rawReviews.filter(
      (r) => !r.sellerReply.publishedText?.trim(),
    ).length;
    const suspiciousCount = rawReviews.filter(
      (r) => r.aiSummary.isSuspicious,
    ).length;

    const filtered = rawReviews.filter((r) => {
      if (replyStatus === 'unreplied' && r.sellerReply.publishedText?.trim()) {
        return false;
      }
      if (replyStatus === 'replied' && !r.sellerReply.publishedText?.trim()) {
        return false;
      }
      if (
        ratingFilter !== null &&
        Number.isInteger(ratingFilter) &&
        ratingFilter >= 1 &&
        ratingFilter <= 5 &&
        r.rating !== ratingFilter
      ) {
        return false;
      }
      if (suspiciousOnly && !r.aiSummary.isSuspicious) {
        return false;
      }
      if (productIdFilter && r.productId !== productIdFilter) {
        return false;
      }
      return true;
    });

    const items: SellerReviewItemDto[] = filtered.map((r) => {
      const meta = productMeta.get(r.productId);
      return {
        ...r,
        productName: meta?.name ?? 'Sản phẩm của shop',
        productImageUrl: meta?.imageUrl ?? null,
        category: meta?.category ?? 'FASHION',
      };
    });

    return {
      total,
      unrepliedCount,
      suspiciousCount,
      items,
    };
  }

  /**
   * DAC-33: Generate AI reply draft (`BR-AH-05` Human-in-the-loop).
   * Saves ONLY to `sellerReply.draftText` — NEVER publishes automatically!
   */
  async generateReplyDraft(
    user: AuthenticatedUser,
    reviewId: string,
  ): Promise<{
    reviewId: string;
    draftText: string;
    modelUsed: string;
    sellerReply: {
      draftText: string;
      publishedText: string | null;
      repliedAt: string | null;
    };
  }> {
    const shop = await this.sellerService.getMyShop(user);
    if (!shop) {
      throw new ForbiddenException('Chủ shop chưa thiết lập gian hàng.');
    }

    let reviewData: {
      id: string;
      shopId: string;
      productId: string;
      buyerDisplayName: string;
      rating: number;
      content: string;
      aspects: Array<{ aspect: string; sentiment: string }>;
      publishedText: string | null;
      repliedAt: string | null;
    } | null = null;

    if (this.reviewModel) {
      const doc = await this.reviewModel.findById(reviewId).lean();
      if (!doc) throw new NotFoundException('Không tìm thấy đánh giá.');
      if (doc.shopId !== shop.id) {
        throw new ForbiddenException(
          'BR-CAT-01: Bạn không có quyền tạo nháp phản hồi cho đánh giá của shop khác.',
        );
      }
      reviewData = {
        id: String(doc._id),
        shopId: doc.shopId,
        productId: doc.productId,
        buyerDisplayName: doc.buyerDisplayName,
        rating: doc.rating,
        content: doc.content,
        aspects: doc.aiSummary?.aspects ?? [],
        publishedText: doc.sellerReply?.publishedText ?? null,
        repliedAt: doc.sellerReply?.repliedAt
          ? new Date(doc.sellerReply.repliedAt).toISOString()
          : null,
      };
    } else {
      const mem = IN_MEMORY_REVIEWS.find((r) => r.id === reviewId);
      if (!mem) throw new NotFoundException('Không tìm thấy đánh giá.');
      if (mem.shopId !== shop.id) {
        throw new ForbiddenException(
          'BR-CAT-01: Bạn không có quyền tạo nháp phản hồi cho đánh giá của shop khác.',
        );
      }
      reviewData = {
        id: mem.id,
        shopId: mem.shopId,
        productId: mem.productId,
        buyerDisplayName: mem.buyerDisplayName,
        rating: mem.rating,
        content: mem.content,
        aspects: mem.aiSummary.aspects,
        publishedText: mem.sellerReply.publishedText,
        repliedAt: mem.sellerReply.repliedAt
          ? mem.sellerReply.repliedAt.toISOString()
          : null,
      };
    }

    let productName = 'sản phẩm';
    let productCategory: ProductCategory = 'FASHION';
    if (this.productModel) {
      const p = await this.productModel
        .findById(reviewData.productId, { name: 1, category: 1 })
        .lean();
      if (p?.name) productName = p.name;
      if (p?.category) productCategory = p.category;
    } else {
      const p = IN_MEMORY_PRODUCTS.find((x) => x.id === reviewData!.productId);
      if (p?.name) productName = p.name;
      if (p?.category) productCategory = p.category;
    }

    // Try FastAPI POST /api/v1/ai/seller/reply-draft first, fallback to rule-based
    let draftText = '';
    let modelUsed = 'rule-based-seller-reply-fallback';
    const endpoint = `${this.getAiServiceBaseUrl()}/api/v1/ai/seller/reply-draft`;

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          shopName: shop.name,
          productName,
          category: productCategory,
          buyerDisplayName: reviewData.buyerDisplayName,
          rating: reviewData.rating,
          reviewContent: reviewData.content,
          aspects: reviewData.aspects,
          policyAndPromotions: (shop.policyAndPromotions || '').slice(0, 2000),
        }),
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          draftText?: string;
          modelUsed?: string;
        };
        if (typeof data.draftText === 'string' && data.draftText.trim().length >= 3) {
          draftText = data.draftText.trim();
          modelUsed = data.modelUsed || 'ai-seller-reply-draft';
        }
      }
    } catch (err) {
      this.logger.warn(
        `FastAPI seller reply-draft unavailable (${endpoint}), using rule-based fallback: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }

    if (!draftText) {
      draftText = this.buildRuleBasedReplyDraft({
        shopName: shop.name,
        buyerDisplayName: reviewData.buyerDisplayName,
        productName,
        rating: reviewData.rating,
        aspects: reviewData.aspects,
      });
    }

    // Save ONLY draftText (NEVER auto-publish per BR-AH-05)
    if (this.reviewModel) {
      await this.reviewModel.updateOne(
        { _id: reviewId, shopId: shop.id },
        { $set: { 'sellerReply.draftText': draftText } },
      );
    } else {
      const mem = IN_MEMORY_REVIEWS.find((r) => r.id === reviewId);
      if (mem) {
        mem.sellerReply.draftText = draftText;
      }
    }

    return {
      reviewId,
      draftText,
      modelUsed,
      sellerReply: {
        draftText,
        publishedText: reviewData.publishedText,
        repliedAt: reviewData.repliedAt,
      },
    };
  }

  /**
   * DAC-33: Human-approved publish of Seller reply (`PUT /api/v1/seller/reviews/:reviewId/reply-publish`).
   * Validates 3..1000 chars and saves `publishedText` + `repliedAt` for public Buyer display.
   */
  async publishReply(
    user: AuthenticatedUser,
    reviewId: string,
    rawReplyText: string,
  ): Promise<{
    reviewId: string;
    publishedText: string;
    repliedAt: string;
    sellerReply: {
      draftText: string | null;
      publishedText: string;
      repliedAt: string;
    };
  }> {
    const shop = await this.sellerService.getMyShop(user);
    if (!shop) {
      throw new ForbiddenException('Chủ shop chưa thiết lập gian hàng.');
    }

    const cleanText = String(rawReplyText ?? '').trim();
    if (cleanText.length < 3 || cleanText.length > 1000) {
      throw new BadRequestException(
        'Nội dung phản hồi công khai phải từ 3 đến 1000 ký tự.',
      );
    }

    const now = new Date();

    if (this.reviewModel) {
      const existing = await this.reviewModel.findById(reviewId).lean();
      if (!existing) throw new NotFoundException('Không tìm thấy đánh giá.');
      if (existing.shopId !== shop.id) {
        throw new ForbiddenException(
          'BR-CAT-01: Bạn không có quyền đăng phản hồi cho đánh giá của shop khác.',
        );
      }

      await this.reviewModel.updateOne(
        { _id: reviewId, shopId: shop.id },
        {
          $set: {
            'sellerReply.publishedText': cleanText,
            'sellerReply.repliedAt': now,
          },
        },
      );

      return {
        reviewId,
        publishedText: cleanText,
        repliedAt: now.toISOString(),
        sellerReply: {
          draftText: existing.sellerReply?.draftText ?? null,
          publishedText: cleanText,
          repliedAt: now.toISOString(),
        },
      };
    }

    const mem = IN_MEMORY_REVIEWS.find((r) => r.id === reviewId);
    if (!mem) throw new NotFoundException('Không tìm thấy đánh giá.');
    if (mem.shopId !== shop.id) {
      throw new ForbiddenException(
        'BR-CAT-01: Bạn không có quyền đăng phản hồi cho đánh giá của shop khác.',
      );
    }

    mem.sellerReply.publishedText = cleanText;
    mem.sellerReply.repliedAt = now;

    return {
      reviewId,
      publishedText: cleanText,
      repliedAt: now.toISOString(),
      sellerReply: {
        draftText: mem.sellerReply.draftText,
        publishedText: cleanText,
        repliedAt: now.toISOString(),
      },
    };
  }
}
