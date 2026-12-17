import { ASPECT_LABELS_VI } from '../catalog/product-compare.service';
import { AiCropEmbedResult, cosineSimilarity } from '../catalog/visual-search.service';
import { ProductCategory, ProductReviewSummaryDto } from '../common/dto/sku-response.dto';
import { ReviewAiSummarySubdocument, SellerReplySubdocument } from '../database/schemas/review.schema';
import { CATEGORY_SENSITIVE_ASPECTS, computeWilsonLowerBoundPercent } from '../reviews/trust-math.util';
import { clamp, DAY_MS, InventoryProduct, isExpired } from './seller-ai-inventory';

export interface AiProduct extends InventoryProduct {
  shopId: string;
  description: string;
  reviewSummary?: ProductReviewSummaryDto;
  verifiedCareOrSizeGuide?: string | null;
  visualEmbedding?: number[];
  visualEmbeddingModel?: string;
}

export interface AiReview {
  id: string;
  productId: string;
  skuCode: string;
  buyerDisplayName: string;
  rating: number;
  content: string;
  aiSummary?: ReviewAiSummarySubdocument;
  sellerReply?: SellerReplySubdocument;
  createdAt?: Date;
}

const MIN_PEERS = 3;
const CATEGORIES: ProductCategory[] = ['FASHION', 'LIPSTICK', 'SKINCARE'];

export function primaryCategory(products: AiProduct[]) {
  const counts = new Map(CATEGORIES.map((category) => [category, 0]));
  for (const product of products) counts.set(product.category, (counts.get(product.category) ?? 0) + 1);
  return [...CATEGORIES].sort((a, b) => counts.get(b)! - counts.get(a)!)[0];
}

function aspectScore(products: AiProduct[], aspect: string): number | null {
  let positive = 0;
  let total = 0;
  for (const product of products) {
    const counts = product.reviewSummary?.aspectScores?.[aspect];
    if (!counts) continue;
    positive += counts.positive ?? 0;
    total += (counts.positive ?? 0) + (counts.neutral ?? 0) + (counts.negative ?? 0);
  }
  return total > 0 ? computeWilsonLowerBoundPercent(positive, total) : null;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const middle = Math.floor(values.length / 2);
  return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
}

function shopPrice(products: AiProduct[]) {
  return median(products.flatMap((p) => p.variants.map((v) => v.sellingPrice).filter((price) => price > 0)));
}

export function buildRadar(shopId: string, category: ProductCategory, own: AiProduct[], peers: AiProduct[]) {
  const peerProducts = new Map<string, AiProduct[]>();
  for (const product of peers) {
    if (product.shopId === shopId || product.category !== category) continue;
    const group = peerProducts.get(product.shopId) ?? [];
    group.push(product);
    peerProducts.set(product.shopId, group);
  }
  const activePeerShopCount = peerProducts.size;
  const kAnonymitySatisfied = activePeerShopCount >= MIN_PEERS;
  const groups = kAnonymitySatisfied ? [...peerProducts.values()] : [];
  const peerPrices = groups.map(shopPrice).filter((price) => price !== null);
  const ownCategory = own.filter((p) => p.category === category);
  return {
    shopId, category, activePeerShopCount, kAnonymitySatisfied, minRequiredPeers: MIN_PEERS,
    privacyNotice: kAnonymitySatisfied ? null : 'Chưa đủ 3 shop đang hoạt động khác cùng ngành để hiển thị đối chuẩn.',
    shopMedianPriceVnd: shopPrice(ownCategory) ?? 0,
    categoryMedianPriceVnd: peerPrices.length >= MIN_PEERS ? median(peerPrices) : null,
    axes: Object.entries(ASPECT_LABELS_VI).map(([aspect, labelVi]) => {
      const shopScorePercent = aspectScore(ownCategory, aspect) ?? 0;
      // Each published axis needs evidence from at least three distinct shops.
      const scores = groups.map((group) => aspectScore(group, aspect)).filter((score) => score !== null);
      const categoryAvgPercent = scores.length >= MIN_PEERS
        ? Math.round(10 * scores.reduce((sum, score) => sum + score, 0) / scores.length) / 10 : null;
      return {
        aspect, labelVi, shopScorePercent, categoryAvgPercent,
        deltaPercent: categoryAvgPercent === null ? null : Math.round(10 * (shopScorePercent - categoryAvgPercent)) / 10,
      };
    }),
  };
}

export function diagnoseListing(product: AiProduct, reviews: AiReview[], visual?: AiCropEmbedResult) {
  const causes = new Map<string, { aspect: string; negativeCount: number; sampleQuotes: string[] }>();
  const affected = new Set<string>();
  for (const review of reviews) {
    for (const { aspect, sentiment } of review.aiSummary?.aspects ?? []) {
      if (sentiment !== 'NEGATIVE') continue;
      if (review.skuCode && product.variants.some((v) => v.skuCode === review.skuCode)) affected.add(review.skuCode);
      const cause = causes.get(aspect) ?? { aspect, negativeCount: 0, sampleQuotes: [] };
      cause.negativeCount++;
      if (cause.sampleQuotes.length < 3) cause.sampleQuotes.push(review.content.slice(0, 240));
      causes.set(aspect, cause);
    }
  }
  const rootCauses = [...causes.values()].sort((a, b) => b.negativeCount - a.negativeCount);
  const imageCount = product.images?.length ?? 0;
  const detected = visual?.detection.cropMode === 'YOLO_BBOX';
  const [x1, y1, x2, y2] = visual?.detection.bbox ?? [0, 0, 0, 0];
  const subjectCoveragePercent = detected ? Math.round(clamp((x2 - x1) * (y2 - y1), 0, 1) * 100) : 0;
  const appearanceAspects = ['fashion_design', 'fashion_style', 'lipstick_colour', 'lipstick_texture', 'skincare_texture'];
  const hasVisualReviewMismatch = Boolean(visual) && rootCauses.some(({ aspect }) => appearanceAspects.includes(aspect));
  const notes = [imageCount === 0 ? 'Sản phẩm chưa có ảnh để kiểm tra.'
    : detected ? 'YOLO đã định vị chủ thể trên ảnh bìa.'
    : visual ? 'Ảnh bìa chưa có vùng chủ thể được YOLO xác nhận.'
    : 'Chưa có kết quả phân tích hình ảnh cho ảnh bìa.'];
  if (hasVisualReviewMismatch) notes.push('Review có phản ánh về hình ảnh hoặc ngoại quan. Cần đối chiếu ảnh với sản phẩm thực tế.');
  const description = product.description.trim();
  const variants = product.variants.map((v) => [v.skuCode, ...Object.values(v.attributes ?? {})].join(' · '));
  const proposedDescription = variants.length
    ? [description, 'Phân loại đang bán:', ...variants.map((variant) => `• ${variant}`)].filter(Boolean).join('\n')
    : description;
  const touchesHardSpecs = rootCauses.some(({ aspect }) => CATEGORY_SENSITIVE_ASPECTS[product.category].includes(aspect));
  const proposedCareOrSizeGuide = product.verifiedCareOrSizeGuide ?? (product.category === 'FASHION'
    ? 'Đối chiếu số đo của bạn với bảng size đã xác nhận của shop. Hỏi shop khi cần kiểm tra số đo của SKU.'
    : 'Kiểm tra hướng dẫn sử dụng và danh sách thành phần trên nhãn. Hỏi shop nếu cần đối chiếu thông tin trước khi chọn.');
  const healthScoreBefore = Math.round(clamp(35 + Math.min(description.length / 4, 25)
    + Math.min(imageCount, 3) * 7 + Math.min(subjectCoveragePercent / 10, 10)
    - Math.min(rootCauses.length * 4, 20), 0, 100));
  const clarityGain = variants.length ? Math.min(10, 4 + variants.length) : 0;
  return {
    productId: product.id, productName: product.name, imageUrl: product.images?.[0] ?? null,
    skuShieldStatus: product.qualityWarning ? 'WARNING' : 'SAFE',
    healthScoreBefore, healthScoreAfter: Math.min(100, healthScoreBefore + clarityGain),
    visualAudit: { imageCount, subjectCoveragePercent, hasVisualReviewMismatch, notes },
    affectedVariants: [...affected], rootCauses, currentDescription: description, proposedDescription,
    proposedCareOrSizeGuide, touchesHardSpecs,
    hardSpecWarning: touchesHardSpecs ? 'Cần chủ shop đối chiếu và xác nhận thông số trước khi chỉnh nội dung.' : null,
  };
}

export function rankReview(review: AiReview, product: AiProduct, now: number) {
  const starSeverity = Math.round(clamp(5 - review.rating, 0, 4) * 10);
  const critical = CATEGORY_SENSITIVE_ASPECTS[product.category];
  const negative = new Set((review.aiSummary?.aspects ?? []).filter((a) => a.sentiment === 'NEGATIVE').map((a) => a.aspect));
  const aspectCriticality = Math.min(30, [...negative].reduce((score, aspect) => score + (critical.includes(aspect) ? 15 : 6), 0));
  const credibilityWeight = clamp(review.aiSummary?.credibilityWeight ?? 1, 0, 1);
  const timestamp = review.createdAt ? new Date(review.createdAt).getTime() : NaN;
  const age = Number.isFinite(timestamp) ? Math.max(0, (now - timestamp) / DAY_MS) : Infinity;
  const credibilityFactor = Math.round(credibilityWeight * 10);
  const recencyFactor = Math.round(clamp(10 - age / 3, 0, 10));
  const unresolvedFactor = review.sellerReply?.publishedText ? 0 : 10;
  return {
    reviewId: review.id, productId: product.id, productName: product.name, skuCode: review.skuCode,
    buyerDisplayName: review.buyerDisplayName, rating: review.rating, content: review.content,
    isSuspiciousSpam: false, credibilityWeight,
    priorityScore: starSeverity + aspectCriticality + credibilityFactor + recencyFactor + unresolvedFactor,
    priorityBreakdown: { starSeverity, aspectCriticality, credibilityFactor, recencyFactor, unresolvedFactor },
    suggestedDraftReply: review.sellerReply?.draftText ?? null,
  };
}

export function suggestBundles(products: AiProduct[], visuals: Map<string, AiCropEmbedResult>, now: number) {
  const candidates = products.flatMap((product) => {
    const computed = visuals.get(product.id);
    const savedClip = product.visualEmbeddingModel?.includes('clip') ? product.visualEmbedding : undefined;
    const embedding = computed?.embedding ?? savedClip;
    if (!embedding || embedding.length !== 512 || !embedding.every(Number.isFinite)) return [];
    const available = product.variants.filter((variant) => variant.stock > 0 && !isExpired(product, variant, now));
    const stock = available.reduce((sum, variant) => sum + variant.stock, 0);
    const prices = available.map((variant) => variant.sellingPrice);
    const trust = product.reviewSummary?.trustScorePercent ?? 0;
    if (!prices.length || product.qualityWarning) return [];
    return [{ product, stock, price: Math.min(...prices), trust, embedding }];
  });
  const bundles = [];
  for (const overstock of candidates.filter((p) => p.stock >= 30 && p.trust >= 60)) {
    const pair = candidates.filter((p) => p.product.id !== overstock.product.id
      && p.product.category === overstock.product.category && p.trust >= 60
      && (p.product.reviewSummary?.reviewCount ?? 0) > 0)
      .map((hero) => ({ hero, similarity: cosineSimilarity(hero.embedding, overstock.embedding) }))
      .sort((a, b) => b.similarity - a.similarity)[0];
    if (!pair || pair.similarity < 0.65) continue;
    const { hero, similarity } = pair;
    bundles.push({
      heroProductId: hero.product.id, heroProductName: hero.product.name, heroImageUrl: hero.product.images?.[0] ?? null,
      overstockProductId: overstock.product.id, overstockProductName: overstock.product.name,
      overstockImageUrl: overstock.product.images?.[0] ?? null,
      overstockQty: overstock.stock, overstockTrustPercent: overstock.trust,
      similarityScore: Math.round(similarity * 1000) / 1000,
      suggestedBundleDiscountVnd: Math.floor((hero.price + overstock.price) * 0.08),
      rationale: 'Hai sản phẩm cùng ngành có hình ảnh tương đồng theo CLIP và SKU còn hàng.',
    });
  }
  return bundles.sort((a, b) => b.similarityScore - a.similarityScore);
}
