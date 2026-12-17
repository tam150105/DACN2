import { randomUUID } from 'node:crypto';
import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { ProductCategory } from '../../common/dto/sku-response.dto';

export const CAMPAIGN_STATUSES = [
  'DRAFT',
  'REGISTRATION_OPEN',
  'UPCOMING',
  'LIVE',
  'PAUSED',
  'ENDED',
] as const;
export type PlatformCampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CAMPAIGN_THEMES = [
  'ATELIER_PLUM',
  'MEGA_CRIMSON',
  'MIDNIGHT_GOLD',
  'TIKI_CYBER_BLUE',
  'TIKI_WARM_MARKET',
  'NOEL_FESTIVE',
] as const;
export type PlatformCampaignTheme = (typeof CAMPAIGN_THEMES)[number];

export const CAMPAIGN_BANNER_PLACEMENTS = [
  'VOUCHER_HEADER',
  'FLASH_HEADER',
  'BRANDS_HEADER',
  'DEALS_HEADER',
  'PROMO_FULL_TOP',
  'PROMO_FULL_MID',
  'PROMO_GRID_2',
  'PROMO_GRID_3',
] as const;
export type CampaignBannerPlacement = (typeof CAMPAIGN_BANNER_PLACEMENTS)[number];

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

export interface CuratedSectionVisualPreset {
  id: string;
  label: string;
  subtitle: string;
  category: 'RIBBON' | 'PROMO';
  defaultPlacement: CampaignBannerPlacement;
  defaultTitle: string;
  theme: PlatformCampaignTheme;
  imageUrl: string;
}

export const CAMPAIGN_ITEM_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
] as const;
export type PlatformCampaignItemStatus = (typeof CAMPAIGN_ITEM_STATUSES)[number];

export const PLATFORM_VOUCHER_FUNDING_TYPES = [
  'PLATFORM_100',
  'CO_FUNDED',
] as const;
export type PlatformVoucherFundingType = (typeof PLATFORM_VOUCHER_FUNDING_TYPES)[number];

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

export interface CampaignItemEligibilitySnapshot {
  passed: boolean;
  trustScorePct: number;
  penaltyPoints: number;
  reasons: string[];
}

export interface CuratedBannerPreset {
  id: string;
  label: string;
  subtitle: string;
  theme: PlatformCampaignTheme;
  imageUrl: string;
}

export const CURATED_CAMPAIGN_BANNERS: CuratedBannerPreset[] = [
  {
    id: 'midnight-gold-2k',
    label: 'Đêm Vàng Midnight Flash MIXI (2K)',
    subtitle: 'Nền đen obsidian & ánh vàng đồng sang trọng cho giờ vàng 20H–24H',
    theme: 'MIDNIGHT_GOLD',
    imageUrl: '/campaigns/meta26/hero-midnight-gold.jpg',
  },
  {
    id: 'tiki-cyber-legend-2k',
    label: 'Mùa Sale Huyền Thoại MIXI 2026 (2K)',
    subtitle: 'Tông xanh navy neon rực rỡ cùng mascot AI 3D chuẩn Tiki 2026',
    theme: 'TIKI_CYBER_BLUE',
    imageUrl: '/campaigns/meta26/hero-cyber-legend.jpg',
  },
  {
    id: 'shopee-mega-crimson-2k',
    label: 'Siêu Sale Đỏ Vàng 12.12 MIXI (2K)',
    subtitle: 'Tông đỏ cam bùng nổ 3D kèm voucher & quà tặng kiểu Shopee/TikTok',
    theme: 'MEGA_CRIMSON',
    imageUrl: '/campaigns/meta26/hero-shopee-mega.jpg',
  },
  {
    id: 'voucher-mall-2k',
    label: 'Kho Voucher Cộng Dồn & Mall MIXI (2K)',
    subtitle: 'Xanh cobalt kính lỏng & hộp quà voucher vàng ánh kim',
    theme: 'TIKI_WARM_MARKET',
    imageUrl: '/campaigns/meta26/promo-voucher-mall.jpg',
  },
  {
    id: 'noel-luxury',
    label: 'Giáng Sinh Noel & Quà Tặng MIXI',
    subtitle: 'Không khí lễ hội mùa đông sang trọng cho dịp cuối năm & Giáng Sinh',
    theme: 'NOEL_FESTIVE',
    imageUrl: '/campaigns/laroche-noel-2026-hero.jpg',
  },
  {
    id: 'mega-1212',
    label: 'Atelier Mận Chín & Vàng Champagne',
    subtitle: 'Editorial thời trang & mỹ phẩm ánh vàng champagne thanh lịch',
    theme: 'ATELIER_PLUM',
    imageUrl: '/campaigns/platform-mega-1212.jpg',
  },
  {
    id: 'beauty-week',
    label: 'Tuần Lễ Mỹ Phẩm Chính Hãng MIXI',
    subtitle: 'Tông hồng gỗ sang trọng · Serum & Son môi chính hãng',
    theme: 'TIKI_WARM_MARKET',
    imageUrl: '/campaigns/platform-beauty-week.jpg',
  },
  {
    id: 'midnight-flash-classic',
    label: 'Đêm Vàng Midnight Editorial (Classic)',
    subtitle: 'Ảnh bìa đen tuyền tối giản & ánh sáng hổ phách',
    theme: 'MIDNIGHT_GOLD',
    imageUrl: '/campaigns/platform-midnight-flash.jpg',
  },
  {
    id: 'teelab-editorial',
    label: 'Streetwear Summer Editorial',
    subtitle: 'Phong cách thời trang đường phố hiện đại',
    theme: 'TIKI_WARM_MARKET',
    imageUrl: '/campaigns/teelab-ss26-editorial-hero.jpg',
  },
];

export const CURATED_SECTION_VISUALS: CuratedSectionVisualPreset[] = [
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
    id: 'promo-midnight-card',
    label: 'Poster Phụ: Giờ Vàng Midnight 20H–24H',
    subtitle: 'Banner quảng bá khung giờ vàng săn deal giới hạn',
    category: 'PROMO',
    defaultPlacement: 'PROMO_GRID_2',
    defaultTitle: 'GIỜ VÀNG 20:00 – 24:00',
    theme: 'MIDNIGHT_GOLD',
    imageUrl: '/campaigns/platform-midnight-flash.jpg',
  },
  {
    id: 'promo-beauty-card',
    label: 'Poster Phụ: Sắc Đẹp & Skincare Chính Hãng',
    subtitle: 'Banner ngành Mỹ phẩm, Son môi & Skincare lọc đánh giá AI',
    category: 'PROMO',
    defaultPlacement: 'PROMO_GRID_2',
    defaultTitle: 'SẮC ĐẸP & SKINCARE CHÍNH HÃNG',
    theme: 'TIKI_WARM_MARKET',
    imageUrl: '/campaigns/platform-beauty-week.jpg',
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

export function buildDefaultCampaignVisualPack(
  theme: PlatformCampaignTheme,
  badgeText?: string,
  existingBannerUrl?: string,
): {
  heroBanners: CampaignHeroSlideDto[];
  sectionBanners: CampaignSectionBannerDto[];
} {
  const cleanBadge = (badgeText || 'SIÊU HỘI MIXI').trim().toUpperCase();
  const isLegacyDefault =
    !existingBannerUrl ||
    existingBannerUrl === '/campaigns/platform-midnight-flash.jpg' ||
    existingBannerUrl === '/campaigns/platform-mega-1212.jpg' ||
    existingBannerUrl === '/campaigns/platform-1212-festive-poster.jpg';

  const packByTheme: Record<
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
      hero1: '/campaigns/meta26/hero-midnight-gold.jpg',
      hero2: '/campaigns/meta26/promo-voucher-mall.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      flashRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      dealsRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      promoTop: '/campaigns/meta26/promo-voucher-mall.jpg',
      grid2A: {
        img: '/campaigns/platform-midnight-flash.jpg',
        title: 'GIỜ VÀNG 20:00 – 24:00',
        sub: 'Săn Deal giới hạn · Khóa giá thật T-24h',
        link: '#camp-flash',
      },
      grid2B: {
        img: '/tiki-ui/banner-deal.jpg',
        title: 'THỜI TRANG & SẮC ĐẸP CHÍNH HÃNG',
        sub: '100% sản phẩm lọc đánh giá AI ≥ 75%',
        link: '#camp-deals',
      },
    },
    TIKI_CYBER_BLUE: {
      hero1: '/campaigns/meta26/hero-cyber-legend.jpg',
      hero2: '/tiki-ui/banner-vip.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      flashRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      dealsRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      promoTop: '/campaigns/meta26/promo-voucher-mall.jpg',
      grid2A: {
        img: '/tiki-ui/banner-vip.jpg',
        title: 'QUYỀN LỢI MIXI VIP',
        sub: 'Deal sốc 50% · Freeship đơn từ 99K',
        link: '#camp-vouchers',
      },
      grid2B: {
        img: '/tiki-ui/banner-deal.jpg',
        title: 'DEAL HUYỀN THOẠI CHÍNH HÃNG',
        sub: 'Ưu đãi đến 49% + Coupon giảm thêm 80K',
        link: '#camp-deals',
      },
    },
    MEGA_CRIMSON: {
      hero1: '/campaigns/meta26/hero-shopee-mega.jpg',
      hero2: '/campaigns/meta26/promo-voucher-mall.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      flashRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      dealsRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      promoTop: '/campaigns/meta26/promo-voucher-mall.jpg',
      grid2A: {
        img: '/tiki-ui/banner-deal.jpg',
        title: 'TOP DEAL GIẢM SỐC HÔM NAY',
        sub: 'Voucher Sàn cộng dồn Voucher Shop',
        link: '#camp-flash',
      },
      grid2B: {
        img: '/campaigns/platform-beauty-week.jpg',
        title: 'MỸ PHẨM & THỜI TRANG MALL',
        sub: 'Chính hãng 100% · Đổi trả 30 ngày',
        link: '#camp-brands',
      },
    },
    TIKI_WARM_MARKET: {
      hero1: '/campaigns/platform-beauty-week.jpg',
      hero2: '/campaigns/meta26/promo-voucher-mall.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      flashRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      dealsRibbon: '/campaigns/meta26/ribbon-tiki-cyber.png',
      promoTop: '/campaigns/meta26/promo-voucher-mall.jpg',
      grid2A: {
        img: '/campaigns/teelab-ss26-editorial-hero.jpg',
        title: 'THỜI TRANG PHỐ HIỆN ĐẠI',
        sub: 'Phối đồ chuẩn gu · Thử đồ AI 1 chạm',
        link: '#camp-deals',
      },
      grid2B: {
        img: '/tiki-ui/banner-deal.jpg',
        title: 'ĐẠI SIÊU THỊ SẮC ĐẸP MIXI',
        sub: 'Deal giảm đến 49% · Kiểm định AI',
        link: '#camp-brands',
      },
    },
    NOEL_FESTIVE: {
      hero1: '/campaigns/laroche-noel-2026-hero.jpg',
      hero2: '/campaigns/meta26/hero-shopee-mega.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-noel-crimson.png',
      flashRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-noel-crimson.png',
      dealsRibbon: '/campaigns/meta26/ribbon-noel-crimson.png',
      promoTop: '/campaigns/meta26/promo-voucher-mall.jpg',
      grid2A: {
        img: '/campaigns/laroche-noel-2026-gift.jpg',
        title: 'HỘP QUÀ GIÁNG SINH 2026',
        sub: 'Quà tặng chính hãng · Miễn phí gói quà',
        link: '#camp-deals',
      },
      grid2B: {
        img: '/tiki-ui/banner-vip.jpg',
        title: 'TIỆC SALE NOEL · X2 VOUCHER',
        sub: 'Săn mã Freeship & Giảm 15% toàn sàn',
        link: '#camp-vouchers',
      },
    },
    ATELIER_PLUM: {
      hero1: '/campaigns/platform-mega-1212.jpg',
      hero2: '/campaigns/meta26/hero-midnight-gold.jpg',
      voucherRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      flashRibbon: '/campaigns/meta26/ribbon-shopee-gold.png',
      brandsRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      dealsRibbon: '/campaigns/meta26/ribbon-midnight-gold.png',
      promoTop: '/campaigns/meta26/promo-voucher-mall.jpg',
      grid2A: {
        img: '/campaigns/platform-beauty-week.jpg',
        title: 'ATELIER SẮC ĐẸP TUYỂN CHỌN',
        sub: 'Son môi & Skincare đạt chuẩn AI',
        link: '#camp-deals',
      },
      grid2B: {
        img: '/campaigns/teelab-ss26-editorial-hero.jpg',
        title: 'BỘ SƯU TẬP THỜI TRANG 2026',
        sub: 'Ưu đãi đa gian hàng chính hãng',
        link: '#camp-brands',
      },
    },
  };

  const p = packByTheme[theme] ?? packByTheme.MIDNIGHT_GOLD;
  const primaryHero = !isLegacyDefault && existingBannerUrl ? existingBannerUrl : p.hero1;

  return {
    heroBanners: [
      {
        id: 'auto-hero-1',
        imageUrl: primaryHero,
        alt: `${cleanBadge} — Banner chính`,
        isFullArt: true,
      },
      {
        id: 'auto-hero-2',
        imageUrl: p.hero2,
        alt: `${cleanBadge} — Kho Voucher & MIXI Mall`,
        linkUrl: '#camp-vouchers',
        isFullArt: true,
      },
    ],
    sectionBanners: [
      {
        id: 'auto-sec-voucher',
        placement: 'VOUCHER_HEADER',
        imageUrl: p.voucherRibbon,
        title: 'KHO VOUCHER TOÀN SÀN',
        subtitle: 'Lưu 1 chạm · Cộng dồn Voucher Shop tại Checkout',
        isFullArt: false,
        sortOrder: 1,
      },
      {
        id: 'auto-sec-promo-top',
        placement: 'PROMO_FULL_TOP',
        imageUrl: p.promoTop,
        title: "L'ORÉAL PARIS × MIXI MALL · CHÍNH HÃNG 100%",
        subtitle: 'Giảm chồng 2 tầng Voucher Sàn + Voucher Shop · Freeship 0Đ',
        linkUrl: '#camp-vouchers',
        isFullArt: true,
        sortOrder: 2,
      },
      {
        id: 'auto-sec-flash',
        placement: 'FLASH_HEADER',
        imageUrl: p.flashRibbon,
        title: 'FLASH SALE CHỚP NHOÁNG',
        subtitle: 'Săn deal giới hạn theo khung giờ vàng mỗi ngày',
        isFullArt: false,
        sortOrder: 3,
      },
      {
        id: 'auto-sec-grid-1',
        placement: 'PROMO_GRID_2',
        imageUrl: p.grid2A.img,
        title: p.grid2A.title,
        subtitle: p.grid2A.sub,
        linkUrl: p.grid2A.link,
        isFullArt: true,
        sortOrder: 4,
      },
      {
        id: 'auto-sec-grid-2',
        placement: 'PROMO_GRID_2',
        imageUrl: p.grid2B.img,
        title: p.grid2B.title,
        subtitle: p.grid2B.sub,
        linkUrl: p.grid2B.link,
        isFullArt: true,
        sortOrder: 5,
      },
      {
        id: 'auto-sec-brands',
        placement: 'BRANDS_HEADER',
        imageUrl: p.brandsRibbon,
        title: 'GIAN HÀNG CHÍNH HÃNG ĐỒNG HÀNH',
        subtitle: 'Thương hiệu uy tín kiểm chứng đánh giá AI',
        isFullArt: false,
        sortOrder: 6,
      },
      {
        id: 'auto-sec-deals',
        placement: 'DEALS_HEADER',
        imageUrl: p.dealsRibbon,
        title: `SIÊU DEAL ${cleanBadge}`,
        subtitle: 'Lọc theo ngành hàng, mức giá và Gian hàng Mall',
        isFullArt: false,
        sortOrder: 7,
      },
    ],
  };
}

export const DEFAULT_FLASH_SLOTS: CampaignFlashSlotDto[] = [
  {
    slotId: '00:00',
    label: '00:00 · Mở bát đêm',
    startHour: 0,
    endHour: 12,
    enabled: true,
  },
  {
    slotId: '12:00',
    label: '12:00 · Săn Deal trưa',
    startHour: 12,
    endHour: 20,
    enabled: true,
  },
  {
    slotId: '20:00',
    label: '20:00 · Giờ vàng tối',
    startHour: 20,
    endHour: 24,
    enabled: true,
  },
];

export const DEFAULT_CAMPAIGN_RULES: CampaignEligibilityRulesDto = {
  allowedCategories: [],
  minDiscountPct: 15,
  minTrustScorePct: 75,
  maxPenaltyPoints: 6,
  minStockPerItem: 5,
  badgeRestriction: 'ALL',
};

export type PlatformCampaignDocument = HydratedDocument<PlatformCampaignModel>;
export type PlatformCampaignItemDocument = HydratedDocument<PlatformCampaignItemModel>;
export type PlatformVoucherDocument = HydratedDocument<PlatformVoucherModel>;

@Schema({ collection: 'platform_campaigns', timestamps: true })
export class PlatformCampaignModel {
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ required: true, unique: true, trim: true, lowercase: true, index: true })
  slug!: string;

  @Prop({ required: true, trim: true })
  name!: string;

  @Prop({ required: true, trim: true, default: 'SIÊU HỘI 12.12' })
  badgeText!: string;

  @Prop({ type: String, default: '' })
  subtitle!: string;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({ type: String, default: '/campaigns/meta26/hero-midnight-gold.jpg' })
  bannerImageUrl!: string;

  @Prop({ type: [Object], default: [] })
  heroBanners?: CampaignHeroSlideDto[];

  @Prop({ type: [Object], default: [] })
  sectionBanners?: CampaignSectionBannerDto[];

  @Prop({ type: Boolean, default: false })
  hasCustomVisuals?: boolean;

  @Prop({ type: String, enum: CAMPAIGN_THEMES, default: 'MIDNIGHT_GOLD' })
  theme!: PlatformCampaignTheme;

  @Prop({ type: String, enum: CAMPAIGN_STATUSES, default: 'DRAFT', index: true })
  status!: PlatformCampaignStatus;

  @Prop({ type: Boolean, default: false, index: true })
  isFeaturedOnHome!: boolean;

  @Prop({ type: Date, required: true })
  registrationStartsAt!: Date;

  @Prop({ type: Date, required: true })
  registrationEndsAt!: Date;

  @Prop({ type: Date, required: true })
  startsAt!: Date;

  @Prop({ type: Date, required: true })
  endsAt!: Date;

  @Prop({ type: Number, default: 24, min: 0, max: 168 })
  lockPriceBeforeHours!: number;

  @Prop({ type: [Object], default: () => DEFAULT_FLASH_SLOTS.map((s) => ({ ...s })) })
  flashSlots!: CampaignFlashSlotDto[];

  @Prop({ type: Object, default: () => ({ ...DEFAULT_CAMPAIGN_RULES }) })
  rules!: CampaignEligibilityRulesDto;

  @Prop({ type: String, default: 'system' })
  createdBy!: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const PlatformCampaignSchema = SchemaFactory.createForClass(PlatformCampaignModel);

@Schema({ collection: 'platform_campaign_items', timestamps: true })
export class PlatformCampaignItemModel {
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ required: true, index: true })
  campaignId!: string;

  @Prop({ required: true, index: true })
  shopId!: string;

  @Prop({ required: true })
  shopName!: string;

  @Prop({ type: String, enum: ['NONE', 'MALL', 'PREFERRED'], default: 'NONE' })
  shopBadge!: 'NONE' | 'MALL' | 'PREFERRED';

  @Prop({ required: true, index: true })
  productId!: string;

  @Prop({ required: true })
  productName!: string;

  @Prop({ type: String, default: null })
  productImage!: string | null;

  @Prop({ type: String, enum: ['FASHION', 'LIPSTICK', 'SKINCARE'], required: true })
  category!: ProductCategory;

  @Prop({ type: String, default: 'ALL_DAY', index: true })
  slotId!: string;

  @Prop({ type: Number, required: true, min: 1 })
  originalPrice!: number;

  @Prop({ type: Number, required: true, min: 1 })
  campaignPrice!: number;

  @Prop({ type: Number, required: true, min: 1, max: 95 })
  discountPct!: number;

  @Prop({ type: Number, required: true, min: 1 })
  quotaLimit!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  soldCount!: number;

  @Prop({ type: String, enum: CAMPAIGN_ITEM_STATUSES, default: 'PENDING', index: true })
  status!: PlatformCampaignItemStatus;

  @Prop({
    type: Object,
    default: () => ({ passed: true, trustScorePct: 100, penaltyPoints: 0, reasons: [] }),
  })
  eligibilitySnapshot!: CampaignItemEligibilitySnapshot;

  @Prop({ type: String, default: null })
  reviewNote!: string | null;

  @Prop({ type: String, default: null })
  reviewedBy!: string | null;

  @Prop({ type: Date, default: null })
  reviewedAt!: Date | null;

  @Prop({ type: String, required: true })
  nominatedBy!: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const PlatformCampaignItemSchema = SchemaFactory.createForClass(PlatformCampaignItemModel);
PlatformCampaignItemSchema.index({ campaignId: 1, productId: 1 }, { unique: true });

@Schema({ collection: 'platform_vouchers', timestamps: true })
export class PlatformVoucherModel {
  @Prop({ type: String, default: () => randomUUID() })
  _id!: string;

  @Prop({ required: true, unique: true, trim: true, uppercase: true, index: true })
  code!: string;

  @Prop({ required: true, trim: true })
  title!: string;

  @Prop({ type: String, default: '' })
  description!: string;

  @Prop({ type: String, default: null, index: true })
  campaignId!: string | null;

  @Prop({ type: String, enum: PLATFORM_VOUCHER_FUNDING_TYPES, default: 'PLATFORM_100' })
  fundingType!: PlatformVoucherFundingType;

  @Prop({ type: Number, default: 100, min: 0, max: 100 })
  platformSharePct!: number;

  @Prop({ type: Number, default: 0, min: 0, max: 100 })
  sellerSharePct!: number;

  @Prop({ type: String, enum: ['PERCENT', 'FIXED'], default: 'PERCENT' })
  discountType!: 'PERCENT' | 'FIXED';

  @Prop({ type: Number, required: true, min: 1 })
  discountValue!: number;

  @Prop({ type: Number, default: null })
  maxDiscount!: number | null;

  @Prop({ type: Number, default: 0, min: 0 })
  minOrderValue!: number;

  @Prop({ type: [String], default: [] })
  applicableCategories!: ProductCategory[];

  @Prop({ type: Number, default: null })
  totalBudgetCap!: number | null;

  @Prop({ type: Number, default: 0, min: 0 })
  spentPlatformSubsidy!: number;

  @Prop({ type: Number, default: 200, min: 1 })
  usageLimit!: number;

  @Prop({ type: Number, default: 0, min: 0 })
  usedCount!: number;

  @Prop({ type: [String], default: [] })
  claimedByBuyerIds!: string[];

  @Prop({ type: Date, required: true })
  startsAt!: Date;

  @Prop({ type: Date, required: true })
  endsAt!: Date;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;

  @Prop({ type: String, default: 'system' })
  createdBy!: string;

  createdAt?: Date;
  updatedAt?: Date;
}

export const PlatformVoucherSchema = SchemaFactory.createForClass(PlatformVoucherModel);
