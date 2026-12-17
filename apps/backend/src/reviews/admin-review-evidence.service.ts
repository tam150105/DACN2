import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { IN_MEMORY_ORDERS, IN_MEMORY_REVIEWS } from '../database/in-memory-store';
import { OrderDocument, OrderModel, OrderStatus } from '../database/schemas/order.schema';
import { ReviewAnalysisDocument, ReviewAnalysisModel } from '../database/schemas/review-analysis.schema';
import { ReviewAnalysisStatus, ReviewDocument, ReviewModel, ReviewSentiment, ReviewSource } from '../database/schemas/review.schema';

const reviewFields = 'revision productId shopId orderId orderItemId buyerId source rating aiSummary.status aiSummary.analysisId';
const analysisFields = 'rating status modelVersion aspects suspicionReasons isSuspicious trustSignals.spamProb';
const HIGH_SUSPICION_PERCENT = 80;

interface EvidenceOptions {
  revision?: number;
  expectedRevision?: number;
  manualInspection?: boolean;
}

export interface AdminReviewEvidenceDto {
  reviewId: string;
  shopId: string;
  productId: string;
  revision: number;
  currentRevision: number;
  historical: boolean;
  rating: number | null;
  priority: 'HIGH' | 'MEDIUM' | 'LOW' | null;
  purchase: {
    source: ReviewSource | null;
    verification: 'VERIFIED' | 'IMPORTED' | 'SEEDED' | 'UNVERIFIED';
    orderStatus: OrderStatus | null;
  };
  analysis: {
    status: ReviewAnalysisStatus | 'UNAVAILABLE';
    modelVersion: string | null;
    isSuspicious: boolean | null;
    suspicionScore: number | null;
    suspicionReasons: string[];
    aspects: Array<{ aspect: string; sentiment: ReviewSentiment; confidence: number | null }>;
  };
}

function validProbability(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1;
}

@Injectable()
export class AdminReviewEvidenceService {
  constructor(
    @Optional() @InjectModel(ReviewModel.name) private readonly reviews?: Model<ReviewDocument>,
    @Optional() @InjectModel(ReviewAnalysisModel.name) private readonly analyses?: Model<ReviewAnalysisDocument>,
    @Optional() @InjectModel(OrderModel.name) private readonly orders?: Model<OrderDocument>,
  ) {}

  private async loadReview(reviewId: string) {
    if (this.reviews) return this.reviews.findById(reviewId).select(reviewFields).lean();
    const review = IN_MEMORY_REVIEWS.find((item) => item.id === reviewId);
    return review ? structuredClone(review) : null;
  }

  private async loadPurchase(
    review: Pick<ReviewModel, 'source' | 'orderId' | 'orderItemId' | 'buyerId' | 'shopId' | 'productId'>,
  ): Promise<AdminReviewEvidenceDto['purchase']> {
    if (review.source === 'CSV_IMPORT') return { source: review.source, verification: 'IMPORTED', orderStatus: null };
    if (review.source === 'SEED') return { source: review.source, verification: 'SEEDED', orderStatus: null };
    if (review.source !== 'VERIFIED_PURCHASE') return { source: null, verification: 'UNVERIFIED', orderStatus: null };
    const unverified = { source: review.source, verification: 'UNVERIFIED' as const, orderStatus: null };
    if (!review.orderId || !review.orderItemId || !review.buyerId || !review.shopId || !review.productId) return unverified;
    const order = this.orders
      ? await this.orders.findById(review.orderId).select('orderStatus shopId buyerId items.orderItemId items.productId').lean()
      : IN_MEMORY_ORDERS.find((item) => item.id === review.orderId);
    const matches = order && order.shopId === review.shopId && order.buyerId === review.buyerId
      && order.items?.some((item) => item.orderItemId === review.orderItemId && item.productId === review.productId);
    const orderStatus = matches ? order.orderStatus ?? null : null;
    return { source: review.source, verification: orderStatus === 'COMPLETED' ? 'VERIFIED' : 'UNVERIFIED', orderStatus };
  }

  private loadAnalysis(
    reviewId: string, productId: string, shopId: string, revision: number,
    currentAnalysisId?: string,
  ) {
    return this.analyses?.findOne({
      reviewId, productId, shopId, revision,
      ...(currentAnalysisId ? { _id: currentAnalysisId } : {}),
    }).sort({ isLatest: -1, updatedAt: -1, _id: -1 }).select(analysisFields).lean();
  }

  private revisionConflict(expectedRevision: number, currentRevision: number): never {
    throw new ConflictException({
      code: 'REVIEW_REVISION_CHANGED',
      message: 'Nội dung đánh giá đã thay đổi. Vui lòng tải lại bằng chứng trước khi duyệt.',
      expectedRevision,
      currentRevision,
    });
  }

  async getEvidence(reviewId: string, options: EvidenceOptions = {}): Promise<AdminReviewEvidenceDto> {
    const { revision, expectedRevision, manualInspection = false } = options;
    if ([revision, expectedRevision].some((value) => value !== undefined && (!Number.isSafeInteger(value) || value < 1))
      || (revision !== undefined && expectedRevision !== undefined)) {
      throw new BadRequestException('Chỉ chọn một revision hoặc expectedRevision là số nguyên dương.');
    }
    const review = await this.loadReview(reviewId);
    if (!review) throw new NotFoundException('Không tìm thấy đánh giá.');
    if (expectedRevision !== undefined && expectedRevision !== review.revision) {
      this.revisionConflict(expectedRevision, review.revision);
    }
    const selectedRevision = revision ?? review.revision;
    if (selectedRevision > review.revision) throw new NotFoundException('Không tìm thấy phiên bản đánh giá này.');
    const historical = selectedRevision !== review.revision;
    const summary = review.aiSummary;
    const currentAnalysisId = summary?.status === 'PENDING' ? null : summary?.analysisId;
    const [purchase, storedAnalysis] = await Promise.all([
      this.loadPurchase(review),
      historical || currentAnalysisId
        ? this.loadAnalysis(reviewId, review.productId, review.shopId, selectedRevision, historical ? undefined : currentAnalysisId ?? undefined)
        : undefined,
    ]);

    // Recheck after loading evidence so a concurrent buyer edit cannot mix revisions.
    const latest = await this.loadReview(reviewId);
    if (!latest) throw new NotFoundException('Không tìm thấy đánh giá.');
    if (!historical && latest.revision !== review.revision) this.revisionConflict(review.revision, latest.revision);

    const status = storedAnalysis?.status ?? (!historical && summary?.status === 'PENDING' ? 'PENDING' : 'UNAVAILABLE');
    const complete = status === 'COMPLETED' ? storedAnalysis : undefined;
    const probability = complete?.trustSignals?.spamProb;
    const suspicionScore = validProbability(probability) ? probability * 100 : null;
    const isSuspicious = typeof complete?.isSuspicious === 'boolean' ? complete.isSuspicious : null;
    let priority: AdminReviewEvidenceDto['priority'] = null;
    if (!historical && suspicionScore !== null) {
      if (isSuspicious === true) priority = suspicionScore >= HIGH_SUSPICION_PERCENT ? 'HIGH' : 'MEDIUM';
      if (isSuspicious === false && manualInspection) priority = 'LOW';
    }

    return {
      reviewId, shopId: review.shopId, productId: review.productId,
      revision: selectedRevision, currentRevision: latest.revision, historical,
      rating: historical ? storedAnalysis?.rating ?? null : review.rating,
      priority, purchase,
      analysis: {
        status,
        modelVersion: complete?.modelVersion ?? null,
        isSuspicious,
        suspicionScore: suspicionScore === null ? null : Math.round(suspicionScore * 100) / 100,
        suspicionReasons: complete?.suspicionReasons ?? [],
        aspects: (complete?.aspects ?? []).map(({ aspect, sentiment, confidence }) => ({
          aspect, sentiment, confidence: validProbability(confidence) ? confidence : null,
        })),
      },
    };
  }
}
