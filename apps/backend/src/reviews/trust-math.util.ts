import {
  ProductCategory,
  ProductReviewSummaryDto,
  SkuShieldDto,
  WilsonAspectScoreDto,
} from '../common/dto/sku-response.dto';
import { ReviewSentiment } from '../database/schemas/review.schema';

export const CATEGORY_SENSITIVE_ASPECTS: Record<ProductCategory, string[]> = {
  FASHION: ['size_fit', 'fabric'],
  LIPSTICK: ['lipstick_colour', 'lipstick_texture', 'staying_power'],
  SKINCARE: ['skin_reaction', 'skin_suitability', 'skincare_texture'],
};

const SENSITIVE_ASPECT_COPY: Record<
  string,
  {
    warnTitle: string;
    warnMessage: (neg: number) => string;
    safeTitle: string;
    safeMessage: (pos: number, neg: number) => string;
    safeNoDataMessage: string;
  }
> = {
  size_fit: {
    warnTitle: 'Lưu ý chọn size từ khách mua trước',
    warnMessage: (neg) =>
      `Có ${neg} khách hàng phản ánh form/size chưa chuẩn, bạn nên xem kỹ bảng size hoặc cân nhắc tăng 1 size.`,
    safeTitle: 'Chuẩn form & dễ chọn size',
    safeMessage: (pos, neg) =>
      `Đa số người mua đánh giá chuẩn size (${pos} lượt khen, ${neg} lượt chê).`,
    safeNoDataMessage: 'Chưa ghi nhận phản ánh tiêu cực về form/size từ người mua trước.',
  },
  fabric: {
    warnTitle: 'Lưu ý chất liệu vải',
    warnMessage: (neg) =>
      `Có ${neg} khách hàng phản ánh chất vải chưa như kỳ vọng, bạn nên xem kỹ mô tả chất liệu trước khi đặt.`,
    safeTitle: 'Chất liệu vải ổn định',
    safeMessage: (pos, neg) =>
      `Người mua đánh giá tích cực về chất vải (${pos} lượt khen, ${neg} lượt chê).`,
    safeNoDataMessage: 'Chưa ghi nhận phản ánh tiêu cực về chất liệu vải.',
  },
  lipstick_colour: {
    warnTitle: 'Lưu ý tông màu son thực tế',
    warnMessage: (neg) =>
      `Có ${neg} khách hàng phản ánh màu son thực tế lệch nhẹ so với ảnh, bạn nên xem kỹ swatch thực tế.`,
    safeTitle: 'Màu son lên chuẩn',
    safeMessage: (pos, neg) =>
      `Đa số người mua hài lòng với độ chuẩn màu son (${pos} lượt khen, ${neg} lượt chê).`,
    safeNoDataMessage: 'Chưa ghi nhận phản ánh lệch tông màu son từ người mua trước.',
  },
  lipstick_texture: {
    warnTitle: 'Lưu ý chất son / độ khô môi',
    warnMessage: (neg) =>
      `Có ${neg} khách hàng phản ánh chất son hơi khô hoặc khó tán, nên dưỡng môi trước khi dùng.`,
    safeTitle: 'Chất son mịn dễ tán',
    safeMessage: (pos, neg) =>
      `Người mua đánh giá tốt chất son mềm mịn (${pos} lượt khen, ${neg} lượt chê).`,
    safeNoDataMessage: 'Chưa ghi nhận phản ánh tiêu cực về chất son.',
  },
  staying_power: {
    warnTitle: 'Lưu ý độ bám màu son',
    warnMessage: (neg) =>
      `Có ${neg} khách hàng phản ánh son nhanh trôi khi ăn uống, cần dặm lại trong ngày.`,
    safeTitle: 'Độ bám màu ổn định',
    safeMessage: (pos, neg) =>
      `Người mua đánh giá độ bám màu tốt (${pos} lượt khen, ${neg} lượt chê).`,
    safeNoDataMessage: 'Chưa ghi nhận phản ánh tiêu cực về độ bám màu.',
  },
  skin_reaction: {
    warnTitle: 'Cảnh báo phản ứng / kích ứng da',
    warnMessage: (neg) =>
      `Có ${neg} khách hàng phản ánh tình trạng châm chích hoặc kích ứng, da nhạy cảm nên test thử vùng nhỏ trước.`,
    safeTitle: 'An toàn & dịu nhẹ cho da',
    safeMessage: (pos, neg) =>
      `Đa số người mua đánh giá lành tính, êm dịu (${pos} lượt khen, ${neg} lượt chê).`,
    safeNoDataMessage: 'Chưa ghi nhận phản ánh kích ứng da từ người mua trước.',
  },
  skin_suitability: {
    warnTitle: 'Lưu ý độ hợp loại da',
    warnMessage: (neg) =>
      `Có ${neg} khách hàng phản ánh sản phẩm kén loại da, bạn nên kiểm tra kỹ loại da phù hợp trước khi chọn.`,
    safeTitle: 'Phù hợp tốt với loại da',
    safeMessage: (pos, neg) =>
      `Người mua đánh giá sản phẩm dễ hợp da (${pos} lượt khen, ${neg} lượt chê).`,
    safeNoDataMessage: 'Chưa ghi nhận phản ánh không hợp da từ người mua trước.',
  },
  skincare_texture: {
    warnTitle: 'Lưu ý kết cấu sản phẩm',
    warnMessage: (neg) =>
      `Có ${neg} khách hàng phản ánh kết cấu hơi nhờn rít hoặc thấm chậm, da dầu nên cân nhắc lượng dùng.`,
    safeTitle: 'Kết cấu dễ thấm, thoáng da',
    safeMessage: (pos, neg) =>
      `Người mua hài lòng với kết cấu sản phẩm (${pos} lượt khen, ${neg} lượt chê).`,
    safeNoDataMessage: 'Chưa ghi nhận phản ánh tiêu cực về kết cấu sản phẩm.',
  },
};

/**
 * Computes 2-state Smart Fit / Skin Shield (`D-044`, `DAC-27`):
 * - `WARNING` (Yellow): Any sensitive aspect of the category has `negative >= 2`.
 * - `SAFE` (Green): `< 2` negatives on all sensitive aspects.
 */
export function computeSkuShield(
  aspectScores: Record<string, { positive: number; neutral: number; negative: number }>,
  category?: ProductCategory,
): SkuShieldDto {
  const candidates = category
    ? CATEGORY_SENSITIVE_ASPECTS[category]
    : Object.keys(SENSITIVE_ASPECT_COPY);

  // 1. Check WARNING condition (`negative >= 2`) — pick highest negative count
  let worstAspect: string | null = null;
  let worstNeg = 0;
  let worstPos = 0;

  for (const asp of candidates) {
    const bucket = aspectScores[asp];
    if (!bucket) continue;
    if (bucket.negative >= 2 && bucket.negative > worstNeg) {
      worstAspect = asp;
      worstNeg = bucket.negative;
      worstPos = bucket.positive;
    }
  }

  if (worstAspect) {
    const copy = SENSITIVE_ASPECT_COPY[worstAspect] ?? SENSITIVE_ASPECT_COPY.size_fit;
    return {
      status: 'WARNING',
      title: copy.warnTitle,
      message: copy.warnMessage(worstNeg),
      affectedAspect: worstAspect,
      negativeCount: worstNeg,
      positiveCount: worstPos,
    };
  }

  // 2. Otherwise SAFE — pick sensitive aspect with highest positive count (or primary aspect)
  let bestAspect = candidates[0] || 'size_fit';
  let bestPos = aspectScores[bestAspect]?.positive ?? 0;
  let bestNeg = aspectScores[bestAspect]?.negative ?? 0;

  for (const asp of candidates) {
    const bucket = aspectScores[asp];
    if (bucket && bucket.positive > bestPos) {
      bestAspect = asp;
      bestPos = bucket.positive;
      bestNeg = bucket.negative;
    }
  }

  const copy = SENSITIVE_ASPECT_COPY[bestAspect] ?? SENSITIVE_ASPECT_COPY.size_fit;
  return {
    status: 'SAFE',
    title: copy.safeTitle,
    message:
      bestPos > 0
        ? copy.safeMessage(bestPos, bestNeg)
        : copy.safeNoDataMessage,
    affectedAspect: bestAspect,
    negativeCount: bestNeg,
    positiveCount: bestPos,
  };
}

export interface TrustMathAnalysisItem {
  rating: number;
  credibilityWeight: number;
  isSuspicious: boolean;
  createdAt: Date | string;
  aspects: Array<{
    aspect: string;
    sentiment: ReviewSentiment;
    confidence?: number;
  }>;
}

export const TRUSTPILOT_DEFAULT_PRIOR_WEIGHT = 7; // C = 7 (Trustpilot standard)
export const TRUSTPILOT_DEFAULT_PRIOR_MEAN = 3.5; // m = 3.5 stars
export const TIME_DECAY_LAMBDA_PER_DAY = 0.015; // e^(-0.015 * days)
export const WILSON_Z_95 = 1.96; // 95% confidence interval

/**
 * Exponential time-decay weight w_i = exp(-lambda * deltaDays).
 */
export function computeTimeDecayWeight(
  createdAt: Date | string,
  now: Date = new Date(),
  lambdaPerDay: number = TIME_DECAY_LAMBDA_PER_DAY,
): number {
  const ts = createdAt instanceof Date ? createdAt.getTime() : Date.parse(createdAt);
  if (Number.isNaN(ts)) return 1.0;
  const deltaDays = Math.max(0, (now.getTime() - ts) / (1000 * 60 * 60 * 24));
  return Math.exp(-lambdaPerDay * deltaDays);
}

/**
 * Trustpilot / Amazon Credibility-Weighted Bayesian Rating with Exponential Time-Decay (`D-038`):
 *
 *   R_Trust = (C * m + sum(R_i * w_i * c_i)) / (C + sum(w_i * c_i))
 */
export function computeTrustWeightedRating(
  items: Array<{
    rating: number;
    credibilityWeight: number;
    createdAt: Date | string;
  }>,
  options?: {
    now?: Date;
    priorWeight?: number;
    priorMean?: number;
    lambdaPerDay?: number;
  },
): number {
  if (items.length === 0) return 0;

  const now = options?.now ?? new Date();
  const C = options?.priorWeight ?? TRUSTPILOT_DEFAULT_PRIOR_WEIGHT;
  const m = options?.priorMean ?? TRUSTPILOT_DEFAULT_PRIOR_MEAN;
  const lambda = options?.lambdaPerDay ?? TIME_DECAY_LAMBDA_PER_DAY;

  let weightedSum = 0;
  let totalWeight = 0;

  for (const item of items) {
    const c_i = Math.max(0, Math.min(1, Number(item.credibilityWeight) || 0));
    const w_i = computeTimeDecayWeight(item.createdAt, now, lambda);
    const eff = w_i * c_i;
    weightedSum += Number(item.rating) * eff;
    totalWeight += eff;
  }

  const score = (C * m + weightedSum) / (C + totalWeight);
  return Math.round(score * 100) / 100;
}

/**
 * Wilson Score Lower Bound (95% confidence, z = 1.96) for credibility-weighted aspect positivity (`D-038`).
 * Returns percentage in [0, 100] rounded to 1 decimal place.
 */
export function computeWilsonLowerBoundPercent(
  positiveWeight: number,
  totalWeight: number,
  z: number = WILSON_Z_95,
): number {
  if (totalWeight <= 0) return 0;
  const p = Math.max(0, Math.min(1, positiveWeight / totalWeight));
  const z2 = z * z;
  const v = totalWeight;
  const numerator =
    p + z2 / (2 * v) - z * Math.sqrt((p * (1 - p)) / v + z2 / (4 * v * v));
  const denominator = 1 + z2 / v;
  const bound = Math.max(0, Math.min(1, numerator / denominator));
  return Math.round(bound * 1000) / 10;
}

/**
 * Aggregates latest completed `review_analyses` into `Product.reviewSummary` (Computed Pattern).
 */
export function aggregateProductReviewSummary(
  analyses: TrustMathAnalysisItem[],
  now: Date = new Date(),
  category?: ProductCategory,
): ProductReviewSummaryDto {
  const reviewCount = analyses.length;
  if (reviewCount === 0) {
    const emptyShield = computeSkuShield({}, category);
    return {
      reviewCount: 0,
      avgRating: 0,
      aspectScores: {},
      verifiedReviewCount: 0,
      suspiciousReviewCount: 0,
      rawAvgRating: 0,
      trustWeightedRating: 0,
      trustScorePercent: 100,
      wilsonAspectScores: {},
      skuShieldHint: null,
      skuShield: emptyShield,
      updatedAt: now,
    };
  }

  let rawSum = 0;
  let credSum = 0;
  let verifiedReviewCount = 0;
  let suspiciousReviewCount = 0;

  const aspectBuckets: Record<
    string,
    {
      positive: number;
      neutral: number;
      negative: number;
      posWeight: number;
      totalWeight: number;
    }
  > = {};

  for (const item of analyses) {
    const c_i = Math.max(0, Math.min(1, Number(item.credibilityWeight) || 0));
    rawSum += Number(item.rating);
    credSum += c_i;
    if (item.isSuspicious) {
      suspiciousReviewCount += 1;
    } else {
      verifiedReviewCount += 1;
    }

    for (const asp of item.aspects || []) {
      if (!aspectBuckets[asp.aspect]) {
        aspectBuckets[asp.aspect] = {
          positive: 0,
          neutral: 0,
          negative: 0,
          posWeight: 0,
          totalWeight: 0,
        };
      }
      const bucket = aspectBuckets[asp.aspect];
      if (asp.sentiment === 'POSITIVE') {
        bucket.positive += 1;
        bucket.posWeight += c_i;
      } else if (asp.sentiment === 'NEGATIVE') {
        bucket.negative += 1;
      } else {
        bucket.neutral += 1;
      }
      bucket.totalWeight += c_i;
    }
  }

  const rawAvgRating = Math.round((rawSum / reviewCount) * 100) / 100;
  const trustWeightedRating = computeTrustWeightedRating(analyses, { now });
  const trustScorePercent = Math.round((credSum / reviewCount) * 100);

  const aspectScores: Record<
    string,
    { positive: number; neutral: number; negative: number }
  > = {};
  const wilsonAspectScores: Record<string, WilsonAspectScoreDto> = {};

  for (const [aspectName, b] of Object.entries(aspectBuckets)) {
    aspectScores[aspectName] = {
      positive: b.positive,
      neutral: b.neutral,
      negative: b.negative,
    };
    wilsonAspectScores[aspectName] = {
      wilsonScore: computeWilsonLowerBoundPercent(b.posWeight, b.totalWeight),
      positive: b.positive,
      neutral: b.neutral,
      negative: b.negative,
    };
  }

  const skuShield = computeSkuShield(aspectScores, category);

  return {
    reviewCount,
    avgRating: trustWeightedRating,
    aspectScores,
    verifiedReviewCount,
    suspiciousReviewCount,
    rawAvgRating,
    trustWeightedRating,
    trustScorePercent,
    wilsonAspectScores,
    skuShieldHint: skuShield.status === 'WARNING' ? skuShield.message : null,
    skuShield,
    updatedAt: now,
  };
}
