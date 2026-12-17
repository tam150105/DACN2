import { randomUUID } from 'node:crypto';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { ReviewAnalysisStatus, ReviewSentiment } from './review.schema';

export type ReviewAnalysisDocument = HydratedDocument<ReviewAnalysisModel>;

@Schema({ _id: false })
export class DetailedAspectScoreSubdocument {
  @Prop({ required: true })
  aspect!: string;

  @Prop({
    type: String,
    required: true,
    enum: ['POSITIVE', 'NEUTRAL', 'NEGATIVE'],
  })
  sentiment!: ReviewSentiment;

  @Prop({ required: true, min: 0, max: 1 })
  confidence!: number;
}

export const DetailedAspectScoreSchema = SchemaFactory.createForClass(
  DetailedAspectScoreSubdocument,
);

@Schema({ _id: false })
export class ReviewTrustSignalsSubdocument {
  @Prop({ required: true, default: 0, min: 0, max: 1 })
  spamProb!: number;

  @Prop({ required: true, default: 0, min: 0, max: 1 })
  maxSimilarity!: number;

  @Prop({ required: true, default: false })
  isHollowPraise!: boolean;

  @Prop({ required: true, default: false })
  sentimentRatingMismatch!: boolean;

  @Prop({ type: Number, default: null })
  minutesFromDeliveryToReview!: number | null;

  @Prop({ required: true, default: false })
  isBurstReview!: boolean;
}

export const ReviewTrustSignalsSchema = SchemaFactory.createForClass(
  ReviewTrustSignalsSubdocument,
);

/**
 * Isolated AI Analysis collection (`D-038`, MongoDB Best Practice).
 * Stores heavy 768-d `clsEmbedding`, detailed BamiBERT 17-head confidence scores,
 * anti-seeding `trustSignals`, and full `(reviewId, revision, modelVersion)` history.
 * Denormalizes `productId`, `shopId`, `rating`, `isLatest`, `isSuspicious` for fast single-table queries.
 */
@Schema({ collection: 'review_analyses', timestamps: true })
export class ReviewAnalysisModel {
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ required: true, index: true })
  reviewId!: string;

  // Denormalized filter fields for single-table AI/Analytics queries (no $lookup needed)
  @Prop({ required: true, index: true })
  productId!: string;

  @Prop({ required: true, index: true })
  shopId!: string;

  @Prop({ required: true, min: 1, max: 5 })
  rating!: number;

  @Prop({ required: true, min: 1 })
  revision!: number;

  /**
   * Ensures product-level Trustpilot/Wilson aggregation only counts the newest analysis
   * when a buyer edits their review (`BR-OR-04`).
   */
  @Prop({ required: true, default: true, index: true })
  isLatest!: boolean;

  @Prop({ required: true, trim: true })
  modelVersion!: string;

  @Prop({
    type: String,
    required: true,
    enum: ['PENDING', 'COMPLETED', 'FAILED'],
    default: 'PENDING',
    index: true,
  })
  status!: ReviewAnalysisStatus;

  @Prop({ type: [DetailedAspectScoreSchema], default: [] })
  aspects!: DetailedAspectScoreSubdocument[];

  /**
   * L2-normalized 768-dim BamiBERT [CLS] sentence vector for semantic plagiarism/seeding detection.
   */
  @Prop({ type: [Number], default: [] })
  clsEmbedding!: number[];

  @Prop({
    type: ReviewTrustSignalsSchema,
    default: () => ({
      spamProb: 0,
      maxSimilarity: 0,
      isHollowPraise: false,
      sentimentRatingMismatch: false,
      minutesFromDeliveryToReview: null,
      isBurstReview: false,
    }),
  })
  trustSignals!: ReviewTrustSignalsSubdocument;

  /**
   * Credibility weight c_i = 1 - p_spam in [0, 1] used in Trustpilot Bayesian & Wilson Score.
   */
  @Prop({ required: true, default: 1.0, min: 0, max: 1 })
  credibilityWeight!: number;

  @Prop({ required: true, default: false, index: true })
  isSuspicious!: boolean;

  @Prop({ type: [String], default: [] })
  suspicionReasons!: string[];

  @Prop({ type: Number, default: 0, min: 0 })
  latencyMs!: number;
}

export const ReviewAnalysisSchema =
  SchemaFactory.createForClass(ReviewAnalysisModel);

ReviewAnalysisSchema.index(
  { reviewId: 1, revision: 1, modelVersion: 1 },
  { unique: true },
);
ReviewAnalysisSchema.index({ productId: 1, isLatest: 1, status: 1 });
ReviewAnalysisSchema.index({ shopId: 1, isLatest: 1, isSuspicious: 1, createdAt: -1 });
