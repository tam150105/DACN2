import { type ProductCategory } from './catalogApi';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api/v1';

export type PlatformCampaignStatus =
  | 'DRAFT'
  | 'REGISTRATION_OPEN'
  | 'UPCOMING'
  | 'LIVE'
  | 'PAUSED'
  | 'ENDED';

export type PlatformCampaignTheme =
  | 'ATELIER_PLUM'
  | 'MEGA_CRIMSON'
  | 'MIDNIGHT_GOLD'
  | 'TIKI_CYBER_BLUE'
  | 'TIKI_WARM_MARKET'
  | 'NOEL_FESTIVE';

export type CampaignBannerPlacement =
  | 'VOUCHER_HEADER'
  | 'FLASH_HEADER'
  | 'BRANDS_HEADER'
  | 'DEALS_HEADER'
  | 'PROMO_FULL_TOP'
  | 'PROMO_FULL_MID'
  | 'PROMO_GRID_2'
  | 'PROMO_GRID_3';

export interface CampaignHeroSlideDto {
  id: string;
  imageUrl: string;
  alt?: string;
  linkUrl?: string;
  isFullArt?: boolean;
}

export interface CampaignSectionBannerDto {
  id: string;
  placement: CampaignBannerPlacement;
  imageUrl: string;
  title?: string;
  subtitle?: string;
  linkUrl?: string;
  isFullArt?: boolean;
  sortOrder?: number;
}

export interface CuratedSectionVisualPresetDto {
  id: string;
  label: string;
  subtitle: string;
  category: 'RIBBON' | 'PROMO';
  defaultPlacement: CampaignBannerPlacement;
  defaultTitle: string;
  theme: PlatformCampaignTheme;
  imageUrl: string;
}

export interface PublicCampaignShopSpotlightDto {
  shopId: string;
  shopName: string;
  shopSlug: string;
  shopBadge: 'NONE' | 'MALL' | 'PREFERRED';
  avatarUrl: string | null;
  dealCount: number;
  maxDiscountPct: number;
  avgTrustScorePct: number;
}

export type PlatformCampaignItemStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'WITHDRAWN';

export type PlatformVoucherFundingType = 'PLATFORM_100' | 'CO_FUNDED';

export interface CampaignFlashSlotDto {
  slotId: string;
  label: string;
  startHour: number;
  endHour: number;
  enabled: boolean;
}

export interface CampaignEligibilityRulesDto {
  allowedCategories: ProductCategory[];
  minDiscountPct: number;
  minTrustScorePct: number;
  maxPenaltyPoints: number;
  minStockPerItem: number;
  badgeRestriction: 'ALL' | 'MALL_ONLY' | 'PREFERRED_OR_MALL';
}

export interface CuratedBannerPresetDto {
  id: string;
  label: string;
  subtitle: string;
  theme: PlatformCampaignTheme;
  imageUrl: string;
}

export interface PublicCampaignDealCardDto {
  id: string;
  productId: string;
  productName: string;
  productImage: string | null;
  shopId: string;
  shopName: string;
  shopBadge: 'NONE' | 'MALL' | 'PREFERRED';
  category: ProductCategory;
  slotId: string;
  originalPrice: number;
  campaignPrice: number;
  discountPct: number;
  quotaLimit: number;
  soldCount: number;
  remainingQuota: number;
  trustScorePct: number;
}

export interface PublicFlashSlotDto {
  slotId: string;
  label: string;
  startHour: number;
  endHour: number;
  state: 'ACTIVE' | 'UPCOMING' | 'ENDED';
  countdownTargetAt: string;
  itemCount: number;
  items: PublicCampaignDealCardDto[];
}

export interface PlatformVoucherDto {
  id: string;
  code: string;
  title: string;
  description: string;
  campaignId: string | null;
  fundingType: PlatformVoucherFundingType;
  platformSharePct: number;
  sellerSharePct: number;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  maxDiscount: number | null;
  minOrderValue: number;
  applicableCategories: ProductCategory[];
  totalBudgetCap: number | null;
  spentPlatformSubsidy: number;
  remainingBudget: number | null;
  usageLimit: number;
  usedCount: number;
  remainingUses: number;
  claimedCount: number;
  isClaimed: boolean;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

export interface PublicHomeCampaignShowcaseDto {
  serverTime?: string;
  featuredCampaign: {
    id: string;
    slug: string;
    name: string;
    badgeText: string;
    subtitle: string;
    description: string;
    bannerImageUrl: string;
    theme: PlatformCampaignTheme;
    status: PlatformCampaignStatus;
    startsAt: string;
    endsAt: string;
    rules: CampaignEligibilityRulesDto;
    flashSlots: PublicFlashSlotDto[];
    deals: PublicCampaignDealCardDto[];
    participatingShopsCount: number;
    approvedDealsCount: number;
  } | null;
  activeCampaigns: Array<{
    id: string;
    slug: string;
    name: string;
    badgeText: string;
    subtitle: string;
    bannerImageUrl: string;
    theme: PlatformCampaignTheme;
    status: PlatformCampaignStatus;
    startsAt: string;
    endsAt: string;
  }>;
  platformVouchers: PlatformVoucherDto[];
}

export interface PublicCampaignLandingDto {
  serverTime: string;
  campaign: {
    id: string;
    slug: string;
    name: string;
    badgeText: string;
    subtitle: string;
    description: string;
    bannerImageUrl: string;
    heroBanners?: CampaignHeroSlideDto[];
    sectionBanners?: CampaignSectionBannerDto[];
    hasCustomVisuals?: boolean;
    theme: PlatformCampaignTheme;
    status: PlatformCampaignStatus;
    startsAt: string;
    endsAt: string;
    registrationEndsAt: string;
    lockPriceBeforeHours: number;
    rules: CampaignEligibilityRulesDto;
    participatingShopsCount: number;
    approvedDealsCount: number;
    totalSoldUnits: number;
  };
  flashSlots: PublicFlashSlotDto[];
  deals: PublicCampaignDealCardDto[];
  participatingShops?: PublicCampaignShopSpotlightDto[];
  vouchers: PlatformVoucherDto[];
}

export interface AdminCampaignRowDto {
  id: string;
  slug: string;
  name: string;
  badgeText: string;
  subtitle: string;
  description: string;
  bannerImageUrl: string;
  heroBanners?: CampaignHeroSlideDto[];
  sectionBanners?: CampaignSectionBannerDto[];
  hasCustomVisuals?: boolean;
  theme: PlatformCampaignTheme;
  status: PlatformCampaignStatus;
  isFeaturedOnHome: boolean;
  registrationStartsAt: string;
  registrationEndsAt: string;
  startsAt: string;
  endsAt: string;
  lockPriceBeforeHours: number;
  flashSlots: CampaignFlashSlotDto[];
  rules: CampaignEligibilityRulesDto;
  metrics: {
    approvedItemsCount: number;
    pendingItemsCount: number;
    participatingShopsCount: number;
    totalQuota: number;
    totalSoldUnits: number;
    campaignGmv: number;
    campaignOrders: number;
    subsidySpent: number;
  };
}

export interface AdminCampaignNominationDto {
  id: string;
  campaignId: string;
  campaignName: string;
  campaignBadge: string;
  shopId: string;
  shopName: string;
  shopBadge: 'NONE' | 'MALL' | 'PREFERRED';
  productId: string;
  productName: string;
  productImage: string | null;
  category: ProductCategory;
  slotId: string;
  originalPrice: number;
  campaignPrice: number;
  discountPct: number;
  quotaLimit: number;
  soldCount: number;
  status: PlatformCampaignItemStatus;
  eligibilitySnapshot: {
    passed: boolean;
    trustScorePct: number;
    penaltyPoints: number;
    reasons: string[];
  };
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AdminCampaignDashboardDto {
  summary: {
    liveCampaignsCount: number;
    pendingNominationsCount: number;
    approvedDealsCount: number;
    totalSoldUnits: number;
    activePlatformVouchersCount: number;
    totalPlatformSubsidySpent: number;
    totalCampaignGmv: number;
  };
  curatedBanners: CuratedBannerPresetDto[];
  curatedSectionVisuals?: CuratedSectionVisualPresetDto[];
  campaigns: AdminCampaignRowDto[];
  nominations: AdminCampaignNominationDto[];
  platformVouchers: PlatformVoucherDto[];
  shopVouchers: Array<{
    shopId: string;
    shopName: string;
    shopStatus: string;
    code: string;
    description: string;
    discountType: 'PERCENT' | 'FIXED';
    discountValue: number;
    maxDiscount: number | null;
    minOrderValue: number;
    expiresAt: string | null;
    isActive: boolean;
  }>;
}

export interface SellerCampaignProductEvalDto {
  productId: string;
  name: string;
  image: string | null;
  category: ProductCategory;
  originalPrice: number;
  totalStock: number;
  trustScorePct: number;
  eligible: boolean;
  reasons: string[];
  suggestedMaxCampaignPrice: number;
  existingNomination: {
    id: string;
    status: PlatformCampaignItemStatus;
    slotId: string;
    campaignPrice: number;
    discountPct: number;
    quotaLimit: number;
    soldCount: number;
    reviewNote: string | null;
  } | null;
  priceLock: {
    campaignName: string;
    campaignSlug: string;
    lockPriceBeforeHours: number;
  } | null;
}

export interface SellerCampaignWorkspaceDto {
  shop: {
    shopId: string;
    shopName: string;
    badge: 'NONE' | 'MALL' | 'PREFERRED';
    penaltyPoints: number;
  };
  campaigns: Array<{
    id: string;
    slug: string;
    name: string;
    badgeText: string;
    subtitle: string;
    bannerImageUrl: string;
    theme: PlatformCampaignTheme;
    status: PlatformCampaignStatus;
    canRegister: boolean;
    registrationStartsAt: string;
    registrationEndsAt: string;
    startsAt: string;
    endsAt: string;
    lockPriceBeforeHours: number;
    flashSlots: CampaignFlashSlotDto[];
    rules: CampaignEligibilityRulesDto;
    eligibleProductCount: number;
    myNominatedCount: number;
    products: SellerCampaignProductEvalDto[];
  }>;
  myNominations: Array<{
    id: string;
    campaignId: string;
    campaignName: string;
    campaignSlug: string;
    campaignStatus: PlatformCampaignStatus;
    productId: string;
    productName: string;
    productImage: string | null;
    category: ProductCategory;
    slotId: string;
    originalPrice: number;
    campaignPrice: number;
    discountPct: number;
    quotaLimit: number;
    soldCount: number;
    status: PlatformCampaignItemStatus;
    eligibilitySnapshot: {
      passed: boolean;
      trustScorePct: number;
      penaltyPoints: number;
      reasons: string[];
    };
    reviewNote: string | null;
    isPriceLocked: boolean;
    createdAt: string;
  }>;
}

export const CAMPAIGN_STATUS_LABELS_VI: Record<PlatformCampaignStatus, string> = {
  DRAFT: 'Bản nháp',
  REGISTRATION_OPEN: 'Mở đăng ký Shop',
  UPCOMING: 'Sắp diễn ra (Teasing)',
  LIVE: 'Đang diễn ra (LIVE)',
  PAUSED: 'Tạm dừng',
  ENDED: 'Đã kết thúc',
};

export const CAMPAIGN_THEME_LABELS_VI: Record<PlatformCampaignTheme, string> = {
  MIDNIGHT_GOLD: 'Đêm Vàng Midnight Obsidian (2026)',
  TIKI_CYBER_BLUE: 'Mùa Sale Huyền Thoại 2026 (Tiki Cyber Navy)',
  MEGA_CRIMSON: 'Siêu Sale Đỏ Vàng 12.12 (Shopee/TikTok Mega)',
  TIKI_WARM_MARKET: 'Đại Siêu Thị / Beauty Pastel (Tiki Kem Ấm)',
  NOEL_FESTIVE: 'Giáng Sinh Noel 2026 (Đỏ Nhung & Tuyết Vàng)',
  ATELIER_PLUM: 'Atelier Mận Chín & Vàng Champagne',
};

export const CAMPAIGN_THEME_SWATCHES: Record<
  PlatformCampaignTheme,
  { bg: string; accent: string; chip: string; shortLabel: string }
> = {
  MIDNIGHT_GOLD: {
    bg: 'linear-gradient(135deg, #0c0a14, #2a2013)',
    accent: '#f5c969',
    chip: 'Đêm Vàng',
    shortLabel: 'Midnight Gold',
  },
  TIKI_CYBER_BLUE: {
    bg: 'linear-gradient(135deg, #000b8c, #0066ff)',
    accent: '#00e1ff',
    chip: 'Tiki Cyber',
    shortLabel: 'Cyber Navy',
  },
  MEGA_CRIMSON: {
    bg: 'linear-gradient(135deg, #b91c1c, #f97316)',
    accent: '#fde047',
    chip: 'Shopee Mega',
    shortLabel: 'Đỏ Vàng 12.12',
  },
  TIKI_WARM_MARKET: {
    bg: 'linear-gradient(135deg, #f3dec6, #e6c6a2)',
    accent: '#0a68ff',
    chip: 'Đại Siêu Thị',
    shortLabel: 'Kem Ấm Tiki',
  },
  NOEL_FESTIVE: {
    bg: 'linear-gradient(135deg, #7f1d1d, #14532d)',
    accent: '#fde68a',
    chip: 'Noel 2026',
    shortLabel: 'Giáng Sinh Noel',
  },
  ATELIER_PLUM: {
    bg: 'linear-gradient(135deg, #3b0d2c, #7e1d54)',
    accent: '#f3d28e',
    chip: 'Atelier Mận',
    shortLabel: 'Atelier Plum',
  },
};

export const CAMPAIGN_PLACEMENT_LABELS_VI: Record<CampaignBannerPlacement, string> = {
  VOUCHER_HEADER: 'Dải tiêu đề 3D · Kho Voucher',
  FLASH_HEADER: 'Dải tiêu đề 3D · Flash Sale',
  BRANDS_HEADER: 'Dải tiêu đề 3D · Gian Hàng Mall',
  DEALS_HEADER: 'Dải tiêu đề 3D · Toàn bộ Siêu Deal',
  PROMO_FULL_TOP: 'Poster ngang rộng (Sau Kho Voucher)',
  PROMO_FULL_MID: 'Poster ngang rộng (Sau Flash Sale)',
  PROMO_GRID_2: 'Lưới 2 Banner ngang (Xen giữa)',
  PROMO_GRID_3: 'Lưới 3 Banner ngang (Xen giữa)',
};

const FULL_ART_BANNER_SIGNATURES = [
  'banner-real-',
  '/tiki-ui/banner-vip.jpg',
  '/tiki-ui/banner-deal.jpg',
  '/tiki-ui/banner-beauty.jpg',
  '/tiki-ui/banner-tryon.jpg',
  'festive-poster',
  '/campaigns/meta26/hero-midnight-gold.jpg',
  '/campaigns/meta26/hero-shopee-mega.jpg',
  '/campaigns/meta26/hero-cyber-legend.jpg',
  '/campaigns/meta26/promo-voucher-mall.jpg',
  '/campaigns/platform-mega-1212.jpg',
  '/campaigns/platform-midnight-flash.jpg',
  '/campaigns/platform-beauty-week.jpg',
  '/campaigns/laroche-noel-2026-hero.jpg',
];

export function isFullArtCampaignBannerUrl(url?: string | null): boolean {
  const clean = (url || '').trim().toLowerCase();
  if (!clean) return false;
  return FULL_ART_BANNER_SIGNATURES.some((sig) => clean.includes(sig));
}

export function buildClientPresetVisualPack(
  theme: PlatformCampaignTheme,
  badgeText?: string,
): {
  heroBanners: CampaignHeroSlideDto[];
  sectionBanners: CampaignSectionBannerDto[];
} {
  const cleanBadge = (badgeText || 'SIÊU HỘI MIXI').trim().toUpperCase();
  const map: Record<
    PlatformCampaignTheme,
    {
      hero1: string;
      hero2: string;
      voucherRibbon: string;
      flashRibbon: string;
      brandsRibbon: string;
      dealsRibbon: string;
      promoTop: string;
      grid2A: { img: string; title: string; sub: string; link: string };
      grid2B: { img: string; title: string; sub: string; link: string };
    }
  > = {
    MIDNIGHT_GOLD: {
      hero1: '/tiki-ui/banner-real-mixi-squad.jpg',
      hero2: '/tiki-ui/banner-real-noel-squad.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      flashRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      dealsRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      promoTop: '/tiki-ui/banner-real-mall-models.jpg',
      grid2A: {
        img: '/tiki-ui/banner-real-couple-deal.jpg',
        title: 'DEAL TO HẾT CỠ · CHỐT NĂM RỰC RỠ',
        sub: 'Săn Deal giới hạn · Khóa giá thật T-24h',
        link: '#camp-flash',
      },
      grid2B: {
        img: '/tiki-ui/banner-real-beauty-kol.jpg',
        title: 'MIXI BEAUTY 12.12 · VOUCHER ĐẾN 50%',
        sub: '100% sản phẩm lọc đánh giá AI ≥ 75%',
        link: '#camp-deals',
      },
    },
    TIKI_CYBER_BLUE: {
      hero1: '/tiki-ui/banner-real-sky-group.jpg',
      hero2: '/tiki-ui/banner-real-1212-group.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      flashRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      dealsRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      promoTop: '/tiki-ui/banner-real-mall-models.jpg',
      grid2A: {
        img: '/tiki-ui/banner-real-couple-deal.jpg',
        title: 'DEAL TO HẾT CỠ · CHỐT NĂM RỰC RỠ',
        sub: 'Voucher giảm đến 35% · Freeship 0Đ',
        link: '#camp-vouchers',
      },
      grid2B: {
        img: '/tiki-ui/banner-real-beauty-kol.jpg',
        title: 'TUẦN LỄ MỸ PHẨM CHÍNH HÃNG',
        sub: 'Voucher 20H giảm đến 50% trên MIXI Mall',
        link: '#camp-deals',
      },
    },
    MEGA_CRIMSON: {
      hero1: '/tiki-ui/banner-real-1212-group.jpg',
      hero2: '/tiki-ui/banner-real-couple-deal.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      flashRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      dealsRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      promoTop: '/tiki-ui/banner-real-mall-models.jpg',
      grid2A: {
        img: '/tiki-ui/banner-real-sky-group.jpg',
        title: 'TOP DEAL GIẢM SỐC ĐẾN 90%',
        sub: 'Voucher Sàn cộng dồn Voucher Shop',
        link: '#camp-flash',
      },
      grid2B: {
        img: '/tiki-ui/banner-real-beauty-kol.jpg',
        title: 'MỸ PHẨM & THỜI TRANG MALL',
        sub: 'Chính hãng 100% · Đổi trả 30 ngày',
        link: '#camp-brands',
      },
    },
    TIKI_WARM_MARKET: {
      hero1: '/tiki-ui/banner-real-beauty-kol.jpg',
      hero2: '/tiki-ui/banner-real-mall-models.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      flashRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      dealsRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      promoTop: '/tiki-ui/banner-real-1212-group.jpg',
      grid2A: {
        img: '/tiki-ui/banner-real-couple-deal.jpg',
        title: 'DEAL TO HẾT CỠ · THỜI TRANG MALL',
        sub: 'Phối đồ chuẩn gu · Thử đồ AI 1 chạm',
        link: '#camp-deals',
      },
      grid2B: {
        img: '/tiki-ui/banner-real-sky-group.jpg',
        title: 'MIXI AI · CHIÊU ĐÃI SIÊU DEAL 12.12',
        sub: 'Deal giảm đến 90% · Kiểm định AI',
        link: '#camp-brands',
      },
    },
    NOEL_FESTIVE: {
      hero1: '/tiki-ui/banner-real-noel-squad.jpg',
      hero2: '/tiki-ui/banner-real-mixi-squad.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-noel-crimson.png',
      flashRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-noel-crimson.png',
      dealsRibbon: '/campaigns/meta26/ribbon-noel-crimson.png',
      promoTop: '/tiki-ui/banner-real-mall-models.jpg',
      grid2A: {
        img: '/tiki-ui/banner-real-beauty-kol.jpg',
        title: 'QUÀ TẶNG SẮC ĐẸP 12.12 · GIẢM 50%',
        sub: 'Quà tặng chính hãng · Miễn phí gói quà',
        link: '#camp-deals',
      },
      grid2B: {
        img: '/tiki-ui/banner-real-couple-deal.jpg',
        title: 'TIỆC SALE CUỐI NĂM · X2 VOUCHER',
        sub: 'Săn mã Freeship & Giảm 90% toàn sàn',
        link: '#camp-vouchers',
      },
    },
    ATELIER_PLUM: {
      hero1: '/tiki-ui/banner-real-1212-group.jpg',
      hero2: '/tiki-ui/banner-real-couple-deal.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      flashRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      dealsRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      promoTop: '/tiki-ui/banner-real-mall-models.jpg',
      grid2A: {
        img: '/tiki-ui/banner-real-beauty-kol.jpg',
        title: 'ATELIER SẮC ĐẸP TUYỂN CHỌN',
        sub: 'Son môi & Skincare đạt chuẩn AI',
        link: '#camp-deals',
      },
      grid2B: {
        img: '/tiki-ui/banner-real-sky-group.jpg',
        title: 'BỘ SƯU TẬP THỜI TRANG 2026',
        sub: 'Ưu đãi đa gian hàng chính hãng',
        link: '#camp-brands',
      },
    },
  };
  const p = map[theme] ?? map.MIDNIGHT_GOLD;
  return {
    heroBanners: [
      { id: 'preset-hero-1', imageUrl: p.hero1, alt: `${cleanBadge} — Banner chính`, isFullArt: true },
      { id: 'preset-hero-2', imageUrl: p.hero2, alt: `${cleanBadge} — Kho Voucher & MIXI Mall`, linkUrl: '#camp-vouchers', isFullArt: true },
    ],
    sectionBanners: [
      { id: 'preset-sec-1', placement: 'VOUCHER_HEADER', imageUrl: p.voucherRibbon, title: 'KHO VOUCHER TOÀN SÀN', subtitle: 'Lưu 1 chạm · Cộng dồn Voucher Shop tại Checkout', isFullArt: false, sortOrder: 1 },
      { id: 'preset-sec-2', placement: 'PROMO_FULL_TOP', imageUrl: p.promoTop, title: "L'ORÉAL PARIS × MIXI MALL · CHÍNH HÃNG 100%", subtitle: 'Giảm chồng 2 tầng Voucher Sàn + Voucher Shop · Freeship 0Đ', linkUrl: '#camp-vouchers', isFullArt: true, sortOrder: 2 },
      { id: 'preset-sec-3', placement: 'FLASH_HEADER', imageUrl: p.flashRibbon, title: 'FLASH SALE CHỚP NHOÁNG', subtitle: 'Săn deal giới hạn theo khung giờ vàng mỗi ngày', isFullArt: false, sortOrder: 3 },
      { id: 'preset-sec-4', placement: 'PROMO_GRID_2', imageUrl: p.grid2A.img, title: p.grid2A.title, subtitle: p.grid2A.sub, linkUrl: p.grid2A.link, isFullArt: true, sortOrder: 4 },
      { id: 'preset-sec-5', placement: 'PROMO_GRID_2', imageUrl: p.grid2B.img, title: p.grid2B.title, subtitle: p.grid2B.sub, linkUrl: p.grid2B.link, isFullArt: true, sortOrder: 5 },
      { id: 'preset-sec-6', placement: 'BRANDS_HEADER', imageUrl: p.brandsRibbon, title: 'GIAN HÀNG CHÍNH HÃNG ĐỒNG HÀNH', subtitle: 'Thương hiệu uy tín kiểm chứng đánh giá AI', isFullArt: false, sortOrder: 6 },
      { id: 'preset-sec-7', placement: 'DEALS_HEADER', imageUrl: p.dealsRibbon, title: `SIÊU DEAL ${cleanBadge}`, subtitle: 'Lọc theo ngành hàng, mức giá và Gian hàng Mall', isFullArt: false, sortOrder: 7 },
    ],
  };
}

export const FALLBACK_CURATED_SECTION_VISUALS: CuratedSectionVisualPresetDto[] = [
  {
    id: 'ribbon-midnight-gold',
    label: 'Dải Tiêu Đề 3D: Đêm Vàng Midnight',
    subtitle: 'Thanh tiêu đề đen obsidian viền vàng đồng sang trọng',
    category: 'RIBBON',
    defaultPlacement: 'VOUCHER_HEADER',
    defaultTitle: 'KHO VOUCHER ĐÊM VÀNG',
    theme: 'MIDNIGHT_GOLD',
    imageUrl: '/campaigns/meta26/ribbon-midnight-gold.png',
  },
  {
    id: 'ribbon-shopee-gold',
    label: 'Dải Tiêu Đề 3D: Shopee Vàng-Đỏ Flash',
    subtitle: 'Khung vàng ánh kim + viên đỏ rực kiểu Shopee Săn Deal Siêu Hot',
    category: 'RIBBON',
    defaultPlacement: 'FLASH_HEADER',
    defaultTitle: 'FLASH SALE CHỚP NHOÁNG',
    theme: 'MEGA_CRIMSON',
    imageUrl: '/campaigns/meta26/ribbon-shopee-gold.png',
  },
  {
    id: 'ribbon-tiki-cyber',
    label: 'Dải Tiêu Đề 3D: Tiki Cyber Huyền Thoại',
    subtitle: 'Khung xanh cyan phát sáng viền đỏ-vàng kiểu Tiki Mùa Sale 2026',
    category: 'RIBBON',
    defaultPlacement: 'DEALS_HEADER',
    defaultTitle: 'DEAL HUYỀN THOẠI MIXI',
    theme: 'TIKI_CYBER_BLUE',
    imageUrl: '/campaigns/meta26/ribbon-tiki-cyber.png',
  },
  {
    id: 'ribbon-noel-crimson',
    label: 'Dải Tiêu Đề 3D: Giáng Sinh Noel 2026',
    subtitle: 'Dải đỏ nhung phủ tuyết trắng + lá nhựa ruồi & chuông vàng Noel',
    category: 'RIBBON',
    defaultPlacement: 'VOUCHER_HEADER',
    defaultTitle: 'ƯU ĐÃI GIÁNG SINH NOEL',
    theme: 'NOEL_FESTIVE',
    imageUrl: '/campaigns/meta26/ribbon-noel-crimson.png',
  },
  {
    id: 'promo-voucher-mall-card',
    label: 'Poster Phụ: Kho Voucher & MIXI Mall',
    subtitle: 'Poster ngang 2K nổi bật cho ưu đãi cộng dồn & gian hàng chính hãng',
    category: 'PROMO',
    defaultPlacement: 'PROMO_FULL_TOP',
    defaultTitle: 'VOUCHER CỘNG DỒN · FREESHIP ĐẾN 100K',
    theme: 'TIKI_CYBER_BLUE',
    imageUrl: '/campaigns/meta26/promo-voucher-mall.jpg',
  },
  {
    id: 'promo-vip-banner',
    label: 'Poster Phụ: Đặc Quyền MIXI VIP',
    subtitle: 'Banner quyền lợi thành viên MIXI VIP & robot 3D cúp vàng',
    category: 'PROMO',
    defaultPlacement: 'PROMO_FULL_MID',
    defaultTitle: 'ĐẶC QUYỀN MIXI VIP · HOÀN ĐIỂM & FREESHIP',
    theme: 'TIKI_CYBER_BLUE',
    imageUrl: '/tiki-ui/banner-vip.jpg',
  },
  {
    id: 'promo-deal-banner',
    label: 'Poster Phụ: Deal Cực Chất — Gu Cực Đỉnh',
    subtitle: 'Banner mỹ phẩm & thời trang ưu đãi đến 49% kèm coupon 80K',
    category: 'PROMO',
    defaultPlacement: 'PROMO_GRID_2',
    defaultTitle: 'DEAL CỰC CHẤT · GIẢM ĐẾN 49%',
    theme: 'TIKI_CYBER_BLUE',
    imageUrl: '/tiki-ui/banner-deal.jpg',
  },
];

export const CAMPAIGN_ITEM_STATUS_LABELS_VI: Record<PlatformCampaignItemStatus, string> = {
  PENDING: 'Chờ Admin duyệt',
  APPROVED: 'Đã duyệt lên sàn',
  REJECTED: 'Từ chối',
  WITHDRAWN: 'Shop đã rút',
};

const CLAIMED_PLATFORM_VOUCHERS_KEY = 'dacn2_claimed_platform_vouchers_v1';

export function loadLocalClaimedPlatformVouchers(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CLAIMED_PLATFORM_VOUCHERS_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveLocalClaimedPlatformVoucher(code: string): string[] {
  const upper = code.trim().toUpperCase();
  const prev = loadLocalClaimedPlatformVouchers();
  const next = prev.includes(upper) ? prev : [...prev, upper];
  try {
    localStorage.setItem(CLAIMED_PLATFORM_VOUCHERS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function computePlatformVoucherClientDiscount(
  v: Pick<
    PlatformVoucherDto,
    'discountType' | 'discountValue' | 'maxDiscount' | 'minOrderValue' | 'applicableCategories' | 'remainingUses'
  >,
  subtotalAfterShopVoucher: number,
  cartCategories: ProductCategory[],
): { eligible: boolean; discount: number; reason: string } {
  if (v.remainingUses <= 0) {
    return { eligible: false, discount: 0, reason: 'Mã đã hết lượt sử dụng' };
  }
  if (
    v.applicableCategories.length > 0 &&
    !cartCategories.some((c) => v.applicableCategories.includes(c))
  ) {
    return { eligible: false, discount: 0, reason: 'Không áp dụng cho ngành hàng hiện tại' };
  }
  if (subtotalAfterShopVoucher < v.minOrderValue) {
    const lack = Math.max(0, v.minOrderValue - subtotalAfterShopVoucher);
    return {
      eligible: false,
      discount: 0,
      reason: `Mua thêm ${lack.toLocaleString('vi-VN')}₫ để đạt đơn tối thiểu`,
    };
  }
  let raw =
    v.discountType === 'PERCENT'
      ? Math.floor((subtotalAfterShopVoucher * v.discountValue) / 100)
      : v.discountValue;
  if (v.discountType === 'PERCENT' && v.maxDiscount && v.maxDiscount > 0) {
    raw = Math.min(raw, v.maxDiscount);
  }
  const discount = Math.max(0, Math.min(raw, subtotalAfterShopVoucher));
  return { eligible: discount > 0, discount, reason: '' };
}

export function formatCountdownParts(targetIso: string, nowMs: number) {
  const diff = Math.max(0, Math.floor((new Date(targetIso).getTime() - nowMs) / 1000));
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const minutes = Math.floor((diff % 3600) / 60);
  const seconds = diff % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    expired: diff <= 0,
    days,
    hours: pad(hours),
    minutes: pad(minutes),
    seconds: pad(seconds),
    totalHours: pad(days * 24 + hours),
  };
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  const body = (await res.json().catch(() => null)) as { message?: string | string[] } | null;
  if (Array.isArray(body?.message)) return body.message.join(', ');
  if (typeof body?.message === 'string' && body.message.trim()) return body.message;
  return fallback;
}

// --- PUBLIC BUYER ---

export async function fetchPublicHomeCampaignShowcase(
  token?: string | null,
): Promise<PublicHomeCampaignShowcaseDto | null> {
  try {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE_URL}/campaigns/home-showcase`, { headers });
    if (!res.ok) return null;
    return (await res.json()) as PublicHomeCampaignShowcaseDto;
  } catch {
    return null;
  }
}

export async function fetchPublicCampaignBySlug(
  slug: string,
  token?: string | null,
): Promise<PublicCampaignLandingDto> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${API_BASE_URL}/campaigns/${encodeURIComponent(slug)}`, { headers });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không tìm thấy chiến dịch này.'));
  }
  return (await res.json()) as PublicCampaignLandingDto;
}

export async function fetchActivePlatformVouchers(
  token?: string | null,
): Promise<PlatformVoucherDto[]> {
  try {
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`${API_BASE_URL}/campaigns/vouchers/active`, { headers });
    if (!res.ok) return [];
    return (await res.json()) as PlatformVoucherDto[];
  } catch {
    return [];
  }
}

export async function claimPlatformVoucher(
  token: string,
  voucherId: string,
): Promise<PlatformVoucherDto> {
  const res = await fetch(
    `${API_BASE_URL}/campaigns/vouchers/${encodeURIComponent(voucherId)}/claim`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể lưu voucher toàn sàn.'));
  }
  return (await res.json()) as PlatformVoucherDto;
}

// --- SELLER PORTAL ---

export async function fetchSellerCampaignWorkspace(
  token: string,
): Promise<SellerCampaignWorkspaceDto> {
  const res = await fetch(`${API_BASE_URL}/seller/platform-campaigns`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không tải được danh sách chiến dịch sàn.'));
  }
  return (await res.json()) as SellerCampaignWorkspaceDto;
}

export async function nominateSellerProductForCampaign(
  token: string,
  campaignId: string,
  payload: { productId: string; slotId: string; campaignPrice: number; quotaLimit: number },
) {
  const res = await fetch(
    `${API_BASE_URL}/seller/platform-campaigns/${encodeURIComponent(campaignId)}/nominate`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể đăng ký sản phẩm vào chiến dịch.'));
  }
  return res.json();
}

export async function withdrawSellerCampaignNomination(token: string, itemId: string) {
  const res = await fetch(
    `${API_BASE_URL}/seller/platform-campaigns/nominations/${encodeURIComponent(itemId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể rút hồ sơ đăng ký chiến dịch.'));
  }
  return res.json();
}

// --- ADMIN CONTROL TOWER ---

export async function fetchAdminCampaignDashboard(
  token: string,
): Promise<AdminCampaignDashboardDto> {
  const res = await fetch(`${API_BASE_URL}/admin/campaigns/dashboard`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không tải được bảng điều khiển chiến dịch.'));
  }
  return (await res.json()) as AdminCampaignDashboardDto;
}

export async function createAdminCampaign(
  token: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(`${API_BASE_URL}/admin/campaigns`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể tạo chiến dịch mới.'));
  }
  return res.json();
}

export async function updateAdminCampaign(
  token: string,
  campaignId: string,
  payload: Record<string, unknown>,
) {
  const res = await fetch(
    `${API_BASE_URL}/admin/campaigns/${encodeURIComponent(campaignId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể cập nhật chiến dịch.'));
  }
  return res.json();
}

export async function uploadAdminCampaignBanner(
  token: string,
  file: File,
): Promise<{ url: string; contentType: string; sizeBytes: number; storage: string }> {
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE_URL}/admin/campaigns/upload-banner`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể tải ảnh banner lên máy chủ.'));
  }
  return (await res.json()) as {
    url: string;
    contentType: string;
    sizeBytes: number;
    storage: string;
  };
}

export async function reviewAdminCampaignNomination(
  token: string,
  itemId: string,
  payload: { status: 'APPROVED' | 'REJECTED'; reviewNote?: string },
) {
  const res = await fetch(
    `${API_BASE_URL}/admin/campaigns/nominations/${encodeURIComponent(itemId)}/review`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể lưu quyết định duyệt sản phẩm.'));
  }
  return res.json();
}

export async function adminQuickAddProductToCampaign(
  token: string,
  campaignId: string,
  payload: { productId: string; slotId: string; campaignPrice: number; quotaLimit: number },
) {
  const res = await fetch(
    `${API_BASE_URL}/admin/campaigns/${encodeURIComponent(campaignId)}/quick-add`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể gán nhanh sản phẩm vào chiến dịch.'));
  }
  return res.json();
}

export async function createAdminPlatformVoucher(
  token: string,
  payload: Record<string, unknown>,
): Promise<PlatformVoucherDto> {
  const res = await fetch(`${API_BASE_URL}/admin/campaigns/vouchers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể phát hành voucher toàn sàn.'));
  }
  return (await res.json()) as PlatformVoucherDto;
}

export async function updateAdminPlatformVoucher(
  token: string,
  voucherId: string,
  payload: Record<string, unknown>,
): Promise<PlatformVoucherDto> {
  const res = await fetch(
    `${API_BASE_URL}/admin/campaigns/vouchers/${encodeURIComponent(voucherId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, 'Không thể cập nhật voucher toàn sàn.'));
  }
  return (await res.json()) as PlatformVoucherDto;
}
