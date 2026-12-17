/**
 * Shared DTO Contracts for Sprint 1 (`DAC-1` / `T007`)
 * Enforces Rule BR-CAT-02: Internal management fields (`version`, `INACTIVE` products)
 * are strictly excluded from all Public/Buyer responses.
 */

export type UserRole = 'BUYER' | 'SELLER' | 'ADMIN';
export type UserAccountStatus = 'ACTIVE' | 'BANNED';
export type ProductCategory = 'FASHION' | 'LIPSTICK' | 'SKINCARE';
export type TargetGender = 'MALE' | 'FEMALE' | 'UNISEX';
export type ShopStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export interface AddressDto {
  recipientName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  lat?: number | null;
  lng?: number | null;
  isDefault?: boolean;
}

export interface WilsonAspectScoreDto {
  wilsonScore: number;
  positive: number;
  neutral: number;
  negative: number;
}

export type SkuShieldStatus = 'SAFE' | 'WARNING';

/**
 * Smart Fit / Skin Shield 2-state indicator (`D-044`, `DAC-21`, `DAC-27`).
 */
export interface SkuShieldDto {
  status: SkuShieldStatus;
  title: string;
  message: string;
  affectedAspect: string;
  negativeCount: number;
  positiveCount: number;
}

export interface VisualDetectionDto {
  cropMode: 'YOLO_BBOX' | 'FULL_IMAGE_FALLBACK';
  detectedLabel: string | null;
  confidence: number | null;
  bbox: [number, number, number, number];
}

export interface ReviewAiDigestPointDto {
  title: string;
  detail: string;
  mentionCount: number;
  aspect?: string | null;
  filterKeyword?: string | null;
}

export interface ReviewSelectionAdviceDto {
  label: string;
  headline: string;
  tips: string[];
}

export interface ReviewBuyVerdictDto {
  buyIf: string[];
  considerIf: string[];
}

export interface ProductReviewAiDigestDto {
  version: number;
  fingerprint: string;
  sourceReviewCount: number;
  isLowSample: boolean;
  overview: string;
  pros: ReviewAiDigestPointDto[];
  cons: ReviewAiDigestPointDto[];
  selectionAdvice: ReviewSelectionAdviceDto;
  verdict: ReviewBuyVerdictDto;
  modelUsed: string;
  generatedAt: string;
}

export interface ProductReviewSummaryDto {
  reviewCount: number;
  avgRating: number;
  aspectScores: Record<
    string,
    { positive: number; neutral: number; negative: number }
  >;
  verifiedReviewCount?: number;
  suspiciousReviewCount?: number;
  rawAvgRating?: number;
  trustWeightedRating?: number;
  trustScorePercent?: number;
  wilsonAspectScores?: Record<string, WilsonAspectScoreDto>;
  skuShieldHint?: string | null;
  skuShield?: SkuShieldDto | null;
  aiDigest?: ProductReviewAiDigestDto | null;
  updatedAt?: Date | string | null;
}

export interface PublicSkuDto {
  id: string;
  skuCode: string;
  attributes: Record<string, string>;
  sellingPrice: number;
  stock: number;
}

export interface SellerSkuDto extends PublicSkuDto {
  version: number;
}

export interface ActiveCampaignDealDto {
  campaignId: string;
  campaignSlug: string;
  campaignName: string;
  campaignBadge: string;
  campaignItemId: string;
  slotId: string;
  slotLabel: string;
  originalPrice: number;
  campaignPrice: number;
  discountPct: number;
  quotaLimit: number;
  soldCount: number;
  remainingQuota: number;
  endsAt: string;
}

export interface ProductSpecificationDto {
  name: string;
  value: string;
}

export interface PublicProductDto {
  id: string;
  shopId: string;
  shopName: string;
  category: ProductCategory;
  targetGender?: TargetGender;
  subCategory?: string;
  categoryPath?: string[];
  brand?: string | null;
  name: string;
  description: string;
  specifications?: ProductSpecificationDto[];
  images?: string[];
  weightGrams?: number;
  policyAndPromotions: string;
  reviewSummary?: ProductReviewSummaryDto;
  activeCampaignDeal?: ActiveCampaignDealDto | null;
  variants: PublicSkuDto[];
}

export interface SellerProductDto extends Omit<PublicProductDto, 'variants'> {
  status: 'ACTIVE' | 'INACTIVE';
  version: number;
  variants: SellerSkuDto[];
}

export function toPublicSkuDto(variant: {
  id: string;
  skuCode: string;
  attributes: Record<string, string>;
  sellingPrice: number;
  stock: number;
}): PublicSkuDto {
  return {
    id: variant.id,
    skuCode: variant.skuCode,
    attributes: variant.attributes,
    sellingPrice: Number(variant.sellingPrice),
    stock: Number(variant.stock),
  };
}

export function toSellerSkuDto(variant: {
  id: string;
  skuCode: string;
  attributes: Record<string, string>;
  sellingPrice: number;
  stock: number;
  version?: number;
}): SellerSkuDto {
  return {
    id: variant.id,
    skuCode: variant.skuCode,
    attributes: variant.attributes,
    sellingPrice: Number(variant.sellingPrice),
    stock: Number(variant.stock),
    version: Number(variant.version ?? 1),
  };
}
