import { randomUUID } from 'node:crypto';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type ReviewDocument = HydratedDocument<ReviewModel>;

export type ReviewSource = 'VERIFIED_PURCHASE' | 'CSV_IMPORT' | 'SEED';
export type ReviewAnalysisStatus = 'PENDING' | 'COMPLETED' | 'FAILED';
export type ReviewSentiment = 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';

@Schema({ _id: false })
export class ReviewAspectTagSubdocument {
  @Prop({ required: true })
  aspect!: string;

  @Prop({
    type: String,
    required: true,
    enum: ['POSITIVE', 'NEUTRAL', 'NEGATIVE'],
  })
  sentiment!: ReviewSentiment;
}

export const ReviewAspectTagSchema = SchemaFactory.createForClass(
  ReviewAspectTagSubdocument,
);

/**
 * Lightweight UI snapshot embedded on `reviews` (no 768-d vectors or raw signals)
 * so product detail pages render review + aspect tags + trust badge in a single query.
 */
@Schema({ _id: false })
export class ReviewAiSummarySubdocument {
  @Prop({ type: String, default: null })
  analysisId!: string | null;

  @Prop({
    type: String,
    required: true,
    enum: ['PENDING', 'COMPLETED', 'FAILED'],
    default: 'PENDING',
  })
  status!: ReviewAnalysisStatus;

  @Prop({ type: String, default: null })
  modelVersion!: string | null;

  @Prop({ type: [ReviewAspectTagSchema], default: [] })
  aspects!: ReviewAspectTagSubdocument[];

  @Prop({ type: Number, default: 1.0, min: 0, max: 1 })
  credibilityWeight!: number;

  @Prop({ type: Boolean, default: false })
  isSuspicious!: boolean;

  @Prop({ type: [String], default: [] })
  suspicionReasons!: string[];
}

export const ReviewAiSummarySchema = SchemaFactory.createForClass(
  ReviewAiSummarySubdocument,
);

@Schema({ _id: false })
export class SellerReplySubdocument {
  @Prop({ type: String, default: null })
  draftText!: string | null;

  @Prop({ type: String, default: null })
  publishedText!: string | null;

  @Prop({ type: Date, default: null })
  repliedAt!: Date | null;
}

export const SellerReplySchema = SchemaFactory.createForClass(
  SellerReplySubdocument,
);

/**
 * Operational review document (lightweight, transaction-backed per `BR-OR-01`..`BR-OR-06`).
 * Heavy AI data (768-d `clsEmbedding`, `trustSignals`, revision history) lives in `review_analyses`.
 */
@Schema({ collection: 'reviews', timestamps: true })
export class ReviewModel {
  @Prop({ type: Object })
  moderation?: {
    action: 'CLEAR_FLAG' | 'HIDE_REVIEW' | 'RESTORE_REVIEW';
    revision: number;
    clearedFlag?: boolean;
    hiddenByCaseId?: string | null;
  };
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ required: true, index: true })
  orderId!: string;

  @Prop({ required: true })
  orderItemId!: string;

  @Prop({ required: true, index: true })
  buyerId!: string;

  @Prop({ required: true, trim: true })
  buyerDisplayName!: string;

  @Prop({ required: true, index: true })
  productId!: string;

  @Prop({ required: true, index: true })
  shopId!: string;

  @Prop({ type: String, default: '' })
  skuCode!: string;

  @Prop({ required: true, min: 1, max: 5 })
  rating!: number;

  @Prop({ required: true, trim: true, maxlength: 2000 })
  content!: string;

  /**
   * BR-OR-04: Maximum 1 edit per review (`0` -> `1`).
   */
  @Prop({ required: true, default: 0, min: 0, max: 1 })
  editCount!: number;

  @Prop({ required: true, default: 1, min: 1 })
  revision!: number;

  /**
   * BR-OR-06: Strict provenance separation between verified orders and CSV/seed reviews.
   */
  @Prop({
    type: String,
    required: true,
    enum: ['VERIFIED_PURCHASE', 'CSV_IMPORT', 'SEED'],
    default: 'VERIFIED_PURCHASE',
    index: true,
  })
  source!: ReviewSource;

  /**
   * Helpful ("Hữu ích") votes counter + unique voter list (excluded from public payload).
   */
  @Prop({ required: true, default: 0, min: 0 })
  helpfulCount!: number;

  @Prop({ type: [String], default: [], select: false })
  helpfulVoterIds!: string[];

  @Prop({
    type: ReviewAiSummarySchema,
    default: () => ({
      analysisId: null,
      status: 'PENDING',
      modelVersion: null,
      aspects: [],
      credibilityWeight: 1.0,
      isSuspicious: false,
      suspicionReasons: [],
    }),
  })
  aiSummary!: ReviewAiSummarySubdocument;

  @Prop({
    type: SellerReplySchema,
    default: () => ({ draftText: null, publishedText: null, repliedAt: null }),
  })
  sellerReply!: SellerReplySubdocument;

  @Prop({ type: Boolean, default: false })
  isHiddenByAdmin!: boolean;
}

export const ReviewSchema = SchemaFactory.createForClass(ReviewModel);

// BR-OR-03: Exactly 1 review per order line item
ReviewSchema.index({ orderId: 1, orderItemId: 1 }, { unique: true });
ReviewSchema.index({ productId: 1, source: 1, createdAt: -1 });
ReviewSchema.index({ shopId: 1, createdAt: -1 });
