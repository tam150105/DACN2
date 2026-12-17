import { ClientSession, Model } from 'mongoose';
import { ProductModel } from '../database/schemas/product-variant.schema';
import { ReviewAnalysisModel } from '../database/schemas/review-analysis.schema';
import { ReviewModel } from '../database/schemas/review.schema';
import { aggregateProductReviewSummary } from './trust-math.util';

export function flagCleared(review: Pick<ReviewModel, 'moderation' | 'revision'>) {
  return review.moderation?.clearedFlag === true && review.moderation.revision === review.revision;
}

export const effectiveSuspicion = {
  $and: [
    { $eq: ['$aiSummary.isSuspicious', true] },
    { $not: [{ $and: [
      { $eq: ['$moderation.clearedFlag', true] },
      { $eq: ['$moderation.revision', '$revision'] },
    ] }] },
  ],
};

export async function recalculateReviewSummary(
  products: Model<ProductModel>,
  reviews: Model<ReviewModel>,
  analyses: Model<ReviewAnalysisModel>,
  productId: string,
  session: ClientSession,
) {
  const product = await products.findById(productId, { category: 1 }).session(session).lean();
  const visible = await reviews.find({
    productId, source: 'VERIFIED_PURCHASE', isHiddenByAdmin: { $ne: true },
  }, 'revision moderation').session(session).lean();
  const byId = new Map(visible.map((review) => [review._id, review]));
  const latest = await analyses.find({
    productId, reviewId: { $in: [...byId.keys()] }, isLatest: true, status: 'COMPLETED',
  }).session(session).lean();
  let suspiciousReviewCount = 0;
  const eligible = latest.flatMap((analysis) => {
    const review = byId.get(analysis.reviewId);
    if (!review || review.revision !== analysis.revision) return [];
    const cleared = flagCleared(review);
    if (analysis.isSuspicious && !cleared) {
      suspiciousReviewCount++;
      return [];
    }
    return [{
      rating: analysis.rating, credibilityWeight: cleared && analysis.isSuspicious ? 1 : analysis.credibilityWeight,
      aspects: analysis.aspects ?? [], isSuspicious: false,
      createdAt: (analysis as typeof analysis & { createdAt?: Date }).createdAt ?? new Date(),
    }];
  });
  const summary = { ...aggregateProductReviewSummary(eligible, new Date(), product?.category), suspiciousReviewCount };
  await products.updateOne({ _id: productId }, { $set: { reviewSummary: summary } }, { session });
  return summary;
}
