export type ShopVoucherDiscountType = 'PERCENT' | 'FIXED';

export interface ShopVoucherDto {
  code: string;
  title: string;
  discountType: ShopVoucherDiscountType;
  discountValue: number;
  maxDiscount?: number | null;
  minOrderValue: number;
  expiresAt?: string | null;
  isActive: boolean;
  campaignProposalId?: string;
}

export type StorefrontBlockType =
  | 'HERO_BANNER'
  | 'PRODUCT_COLLECTION'
  | 'LOOKBOOK_GRID'
  | 'PROMO_HIGHLIGHT'
  | 'BRAND_STORY'
  | 'PRODUCT_SPOTLIGHT'
  | 'SHOP_THE_LOOK'
  | 'FLASH_DEAL'
  | 'SEASONAL_CAMPAIGN'
  | 'CUSTOM_HTML';

export const SEASON_KEYS = [
  'NOEL', 'TET', 'HALLOWEEN', 'SUMMER', 'BLACK_FRIDAY', 'CUSTOM',
] as const;
export type SeasonKey = (typeof SEASON_KEYS)[number];

export const SEASONAL_ORNAMENT_STYLES = [
  'NORDIC_PINE', 'CLINICAL_FROST', 'VELVET_HOLIDAY', 'TET_BLOSSOM',
  'HALLOWEEN_AMBER', 'SUMMER_BREEZE', 'MINIMAL_DROP',
] as const;

export interface SeasonalCampaignShowcaseDto {
  seasonKey: SeasonKey;
  customSeasonLabel?: string | null;
  campaignTitle: string;
  campaignSubtitle: string;
  brandHarmonyPalette: {
    accentColor?: string;
    surfaceTint?: string;
    borderTone?: string;
    badgeLabel?: string;
    ornamentStyle?: (typeof SEASONAL_ORNAMENT_STYLES)[number];
  };
  mainProductIds: string[];
  boosterProductIds: string[];
  voucherCode: string;
  countdownEndsAt?: string | null;
  ribbonText?: string;
  stopLossMinStock?: number;
  eligibleSkuCodes?: Record<string, string[]>;
  dealGridHeadline?: string;
}

export interface AutopilotConfigDto {
  tier1AutoThankFiveStar: boolean;
  tier2StagingEnabled: boolean;
  maxAutoRepliesPerHour: number;
  autoFreezePromoOnQualitySpike: boolean;
  recentAuditLogs?: Array<{ timestamp?: string; action?: string; reason?: string }>;
}

export interface StorefrontHeroSlideDto {
  imageUrl: string;
  headline: string;
  caption: string;
  ctaLabel: string;
  targetProductId?: string | null;
  targetSubCategory?: string | null;
}

export interface StorefrontLookbookTileDto {
  imageUrl: string;
  label: string;
  targetSubCategory?: string | null;
}

export interface StorefrontLookHotspotDto {
  id: string;
  xPercent: number;
  yPercent: number;
  productId: string;
  label?: string | null;
}

export interface StorefrontBlockDto {
  id: string;
  type: StorefrontBlockType;
  enabled: boolean;
  title?: string | null;
  subtitle?: string | null;
  width?: 'CONTENT' | 'FULL';
  // HERO_BANNER
  slides?: StorefrontHeroSlideDto[];
  // PRODUCT_COLLECTION & FLASH_DEAL
  selectionMode?: 'MANUAL' | 'TOP_TRUSTED' | 'BEST_PRICE' | 'NEWEST';
  productIds?: string[];
  limit?: number;
  columns?: 2 | 3 | 4;
  displayStyle?: 'GRID' | 'CAROUSEL';
  cardStyle?: 'ELEVATED' | 'GLASS' | 'MINIMAL';
  // LOOKBOOK_GRID
  tiles?: StorefrontLookbookTileDto[];
  // BRAND_STORY
  storyImageUrl?: string | null;
  storyBody?: string | null;
  highlights?: string[];
  // PRODUCT_SPOTLIGHT
  spotlightProductId?: string | null;
  badgeText?: string | null;
  ctaLabel?: string | null;
  customNote?: string | null;
  // SHOP_THE_LOOK (Interactive Outfit / Beauty Flatlay Pins)
  lookImageUrl?: string | null;
  hotspots?: StorefrontLookHotspotDto[];
  // FLASH_DEAL (Countdown Campaign Shelf)
  endsAt?: string | null;
  discountHeadline?: string | null;
  seasonalShowcase?: SeasonalCampaignShowcaseDto | null;
  // CUSTOM_HTML (Synced from Full Storefront Page Code)
  htmlContent?: string | null;
}

export type StorefrontAtmosphereEffect =
  | 'NONE'
  | 'SNOW'
  | 'SAKURA_TET'
  | 'SPARKLE'
  | 'AURORA';

export type StorefrontMotionPreset =
  | 'NONE'
  | 'REVEAL_FLOAT'
  | 'SHIMMER_GLOW';

export type StorefrontFontPreset =
  | 'MODERN'
  | 'LUXURY_SERIF'
  | 'STREETWEAR'
  | 'SOFT_BEAUTY';

export interface StorefrontPageStyleDto {
  contentWidth: 'COMPACT' | 'STANDARD' | 'WIDE' | 'FULL';
  backgroundColor: string;
  backgroundGradient?: string;
  backgroundImageUrl?: string;
  backgroundFit?: 'COVER' | 'CONTAIN';
  backgroundOverlayOpacity?: number;
  backgroundParallax?: boolean;
  surfaceColor: string;
  glassmorphism?: boolean;
  fontPreset?: StorefrontFontPreset;
  patternPreset?: 'NONE' | 'DOTS' | 'GRID';
  effectPreset?: 'NONE' | 'FADE' | 'FLOAT' | 'GLOW';
  atmosphereEffect?: StorefrontAtmosphereEffect;
  motionPreset?: StorefrontMotionPreset;
  marqueeEnabled?: boolean;
  marqueeText?: string;
  marqueeBgColor?: string;
  sectionGap: number;
  sidePadding: number;
  cornerRadius: number;
  coverHeight: number;
}

export type StorefrontCompositionNode =
  | { type: 'BLOCK'; blockId: string; variant?: 'PLAIN' | 'CARD' | 'SPLIT' }
  | { type: 'ROW'; columns: 2 | 3; children: StorefrontCompositionNode[] }
  | {
      type: 'EDITORIAL';
      eyebrow?: string;
      title: string;
      body?: string;
      align?: 'LEFT' | 'CENTER';
    };

export interface StorefrontLayoutDto {
  version: number;
  publishedAt?: string | null;
  blocks: StorefrontBlockDto[];
  pageStyle?: StorefrontPageStyleDto;
  customCss?: string;
  composition?: StorefrontCompositionNode[];
}

export interface SellerShippingChannelsDto {
  standardEnabled: boolean;
  expressEnabled: boolean;
}

export interface SellerMediaUploadResponseDto {
  url: string;
  key: string;
  contentType: string;
  sizeBytes: number;
}
