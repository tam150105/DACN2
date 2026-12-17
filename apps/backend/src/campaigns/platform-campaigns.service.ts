import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ClientSession, Model } from 'mongoose';
import { AuthenticatedUser } from '../auth/roles.guard';
import {
  ActiveCampaignDealDto,
  ProductCategory,
} from '../common/dto/sku-response.dto';
import { isPubliclySellable } from '../database/admin-restriction';
import {
  ModerationAuditModel,
  ModerationCaseModel,
} from '../database/schemas/moderation.schema';
import { OrderModel } from '../database/schemas/order.schema';
import {
  buildDefaultCampaignVisualPack,
  CAMPAIGN_BANNER_PLACEMENTS,
  CAMPAIGN_STATUSES,
  CAMPAIGN_THEMES,
  CampaignBannerPlacement,
  CampaignEligibilityRulesDto,
  CampaignFlashSlotDto,
  CampaignHeroSlideDto,
  CampaignItemEligibilitySnapshot,
  CampaignSectionBannerDto,
  CURATED_CAMPAIGN_BANNERS,
  CURATED_SECTION_VISUALS,
  DEFAULT_CAMPAIGN_RULES,
  DEFAULT_FLASH_SLOTS,
  PLATFORM_VOUCHER_FUNDING_TYPES,
  PlatformCampaignItemModel,
  PlatformCampaignModel,
  PlatformCampaignStatus,
  PlatformCampaignTheme,
  PlatformVoucherFundingType,
  PlatformVoucherModel,
} from '../database/schemas/platform-campaign.schema';
import { ProductModel } from '../database/schemas/product-variant.schema';
import { ShopModel, UserModel } from '../database/schemas/user-shop.schema';
import {
  SellerMediaService,
  UploadedSellerFile,
} from '../seller/seller-media.service';

export interface CreatePlatformCampaignDto {
  name: string;
  slug?: string;
  badgeText?: string;
  subtitle?: string;
  description?: string;
  bannerImageUrl?: string;
  heroBanners?: CampaignHeroSlideDto[];
  sectionBanners?: CampaignSectionBannerDto[];
  hasCustomVisuals?: boolean;
  theme?: PlatformCampaignTheme;
  status?: PlatformCampaignStatus;
  isFeaturedOnHome?: boolean;
  registrationStartsAt?: string;
  registrationEndsAt?: string;
  startsAt?: string;
  endsAt?: string;
  lockPriceBeforeHours?: number;
  flashSlots?: CampaignFlashSlotDto[];
  rules?: Partial<CampaignEligibilityRulesDto>;
}

export interface NominateCampaignProductDto {
  productId: string;
  slotId?: string;
  campaignPrice: number;
  quotaLimit: number;
}

export interface CreatePlatformVoucherDto {
  code: string;
  title: string;
  description?: string;
  campaignId?: string | null;
  fundingType?: PlatformVoucherFundingType;
  platformSharePct?: number;
  discountType?: 'PERCENT' | 'FIXED';
  discountValue: number;
  maxDiscount?: number | null;
  minOrderValue?: number;
  applicableCategories?: ProductCategory[];
  totalBudgetCap?: number | null;
  usageLimit?: number;
  startsAt?: string;
  endsAt?: string;
  isActive?: boolean;
}

export interface PlatformVoucherAllocation {
  voucherId: string;
  code: string;
  fundingType: PlatformVoucherFundingType;
  platformSharePct: number;
  sellerSharePct: number;
  campaignId: string | null;
  totalDiscount: number;
  totalPlatformSubsidy: number;
  totalSellerCoFund: number;
  perShop: Record<
    string,
    {
      discount: number;
      platformSubsidy: number;
      sellerCoFund: number;
    }
  >;
}

function toSlug(raw: string): string {
  return (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getVietnamHour(now = new Date()): number {
  const vnTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return vnTime.getUTCHours();
}

function resolveSlotState(
  slot: CampaignFlashSlotDto,
  vnHour: number,
  campaignStatus: PlatformCampaignStatus,
): 'ACTIVE' | 'UPCOMING' | 'ENDED' {
  if (campaignStatus === 'ENDED') return 'ENDED';
  if (campaignStatus !== 'LIVE') return 'UPCOMING';
  if (vnHour >= slot.startHour && vnHour < slot.endHour) return 'ACTIVE';
  if (vnHour < slot.startHour) return 'UPCOMING';
  return 'ENDED';
}

function getMinSellingPrice(
  variants?: Array<{ sellingPrice?: number; stock?: number }>,
): number {
  const list = Array.isArray(variants) ? variants : [];
  const inStock = list.filter((v) => Number(v?.stock ?? 0) > 0);
  const src = inStock.length > 0 ? inStock : list;
  const prices = src
    .map((v) => Number(v?.sellingPrice ?? 0))
    .filter((p) => Number.isFinite(p) && p > 0);
  return prices.length > 0 ? Math.min(...prices) : 0;
}

function getTotalStock(variants?: Array<{ stock?: number }>): number {
  return (variants ?? []).reduce((s, v) => s + Math.max(0, Number(v?.stock ?? 0)), 0);
}

function sanitizeHeroBanners(raw: unknown): CampaignHeroSlideDto[] {
  if (!Array.isArray(raw)) return [];
  const out: CampaignHeroSlideDto[] = [];
  for (const item of raw.slice(0, 6)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const imageUrl = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';
    if (!imageUrl) continue;
    out.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 48)
          : `hero-${randomUUID().slice(0, 8)}`,
      imageUrl: imageUrl.slice(0, 500),
      alt: typeof obj.alt === 'string' ? obj.alt.trim().slice(0, 140) : '',
      linkUrl: typeof obj.linkUrl === 'string' ? obj.linkUrl.trim().slice(0, 260) : '',
      isFullArt: Boolean(obj.isFullArt),
    });
  }
  return out;
}

function sanitizeSectionBanners(raw: unknown): CampaignSectionBannerDto[] {
  if (!Array.isArray(raw)) return [];
  const allowed = new Set<string>(CAMPAIGN_BANNER_PLACEMENTS);
  const out: CampaignSectionBannerDto[] = [];
  raw.slice(0, 20).forEach((item, idx) => {
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const imageUrl = typeof obj.imageUrl === 'string' ? obj.imageUrl.trim() : '';
    const placement = typeof obj.placement === 'string' ? obj.placement.trim() : '';
    if (!imageUrl || !allowed.has(placement)) return;
    out.push({
      id:
        typeof obj.id === 'string' && obj.id.trim()
          ? obj.id.trim().slice(0, 48)
          : `sec-${randomUUID().slice(0, 8)}`,
      placement: placement as CampaignBannerPlacement,
      imageUrl: imageUrl.slice(0, 500),
      title: typeof obj.title === 'string' ? obj.title.trim().slice(0, 120) : '',
      subtitle: typeof obj.subtitle === 'string' ? obj.subtitle.trim().slice(0, 220) : '',
      linkUrl: typeof obj.linkUrl === 'string' ? obj.linkUrl.trim().slice(0, 260) : '',
      isFullArt: Boolean(obj.isFullArt),
      sortOrder: typeof obj.sortOrder === 'number' && Number.isFinite(obj.sortOrder) ? obj.sortOrder : idx,
    });
  });
  return out.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
}

@Injectable()
export class PlatformCampaignsService {
  constructor(
    @Optional()
    @InjectModel(PlatformCampaignModel.name)
    private readonly campaigns?: Model<PlatformCampaignModel>,
    @Optional()
    @InjectModel(PlatformCampaignItemModel.name)
    private readonly campaignItems?: Model<PlatformCampaignItemModel>,
    @Optional()
    @InjectModel(PlatformVoucherModel.name)
    private readonly platformVouchers?: Model<PlatformVoucherModel>,
    @Optional()
    @InjectModel(ProductModel.name)
    private readonly products?: Model<ProductModel>,
    @Optional()
    @InjectModel(ShopModel.name)
    private readonly shops?: Model<ShopModel>,
    @Optional()
    @InjectModel(OrderModel.name)
    private readonly orders?: Model<OrderModel>,
    @Optional()
    @InjectModel(ModerationCaseModel.name)
    private readonly cases?: Model<ModerationCaseModel>,
    @Optional()
    @InjectModel(ModerationAuditModel.name)
    private readonly events?: Model<ModerationAuditModel>,
    @Optional()
    @InjectModel(UserModel.name)
    private readonly users?: Model<UserModel>,
    @Optional()
    private readonly mediaService?: SellerMediaService,
  ) {}

  private storage() {
    const {
      campaigns,
      campaignItems,
      platformVouchers,
      products,
      shops,
      orders,
      cases,
      events,
      users,
    } = this;
    if (
      !campaigns ||
      !campaignItems ||
      !platformVouchers ||
      !products ||
      !shops ||
      !orders ||
      !cases ||
      !events ||
      !users
    ) {
      throw new ServiceUnavailableException(
        'Hệ thống Chiến dịch Sàn yêu cầu kết nối MongoDB.',
      );
    }
    return {
      campaigns,
      campaignItems,
      platformVouchers,
      products,
      shops,
      orders,
      cases,
      events,
      users,
    };
  }

  private async runAdminTx<T>(
    user: AuthenticatedUser,
    work: (session: ClientSession) => Promise<T>,
  ): Promise<T> {
    const { users, events } = this.storage();
    if (user.role !== 'ADMIN' || !user.sub) {
      throw new ForbiddenException('Chỉ Quản trị viên (ADMIN) mới có quyền thao tác.');
    }
    return events.db.transaction(async (session) => {
      const actor = await users.updateOne(
        { _id: user.sub, role: 'ADMIN', status: 'ACTIVE' },
        { $inc: { moderationWriteFence: 1 } },
        { session, timestamps: false },
      );
      if (actor.matchedCount !== 1) {
        throw new ForbiddenException('Tài khoản Admin không còn hoạt động.');
      }
      return work(session);
    });
  }

  private async computeShopPenaltyPoints(shopId: string): Promise<number> {
    if (!this.cases || !this.orders) return 0;
    const [shopCases, shopOrders] = await Promise.all([
      this.cases.find({ shopId }).lean(),
      this.orders.find({ shopId }, { orderStatus: 1 }).lean(),
    ]);
    let penalty = 0;
    for (const c of shopCases) {
      if (c.action === 'WARN') penalty += 2;
      else if (c.action === 'RESTRICT') penalty += 5;
      else if (c.action === 'HIDE_REVIEW') penalty += 1;
    }
    const total = shopOrders.length;
    const cancelled = shopOrders.filter((o) => o.orderStatus === 'CANCELLED').length;
    if (total >= 5 && cancelled / total > 0.25) {
      penalty += 2;
    }
    return penalty;
  }

  evaluateProductEligibility(
    campaign: Pick<PlatformCampaignModel, 'rules'>,
    product: {
      category: ProductCategory;
      status?: string;
      adminRestricted?: boolean;
      variants?: Array<{ sellingPrice?: number; stock?: number }>;
      reviewSummary?: { trustScorePercent?: number; reviewCount?: number };
    },
    shop: {
      badge?: 'NONE' | 'MALL' | 'PREFERRED';
      status?: string;
      adminRestricted?: boolean;
    },
    shopPenaltyPoints: number,
    proposedCampaignPrice?: number,
    proposedQuota?: number,
  ): CampaignItemEligibilitySnapshot & {
    originalPrice: number;
    totalStock: number;
    discountPct: number;
  } {
    const rules = { ...DEFAULT_CAMPAIGN_RULES, ...(campaign.rules ?? {}) };
    const originalPrice = getMinSellingPrice(product.variants);
    const totalStock = getTotalStock(product.variants);
    const trustScorePct =
      typeof product.reviewSummary?.trustScorePercent === 'number'
        ? Math.round(product.reviewSummary.trustScorePercent)
        : 100;
    const reasons: string[] = [];

    if (!isPubliclySellable({ status: shop.status ?? 'INACTIVE', adminRestricted: shop.adminRestricted })) {
      reasons.push('Gian hàng đang không ở trạng thái hoạt động công khai.');
    }
    if (!isPubliclySellable({ status: product.status ?? 'INACTIVE', adminRestricted: product.adminRestricted })) {
      reasons.push('Sản phẩm đang ẩn hoặc bị hạn chế bán.');
    }
    if (
      Array.isArray(rules.allowedCategories) &&
      rules.allowedCategories.length > 0 &&
      !rules.allowedCategories.includes(product.category)
    ) {
      reasons.push(`Ngành hàng ${product.category} không nằm trong phạm vi chiến dịch.`);
    }
    const badge = shop.badge ?? 'NONE';
    if (rules.badgeRestriction === 'MALL_ONLY' && badge !== 'MALL') {
      reasons.push('Chiến dịch chỉ dành riêng cho gian hàng đạt chuẩn Shop Mall.');
    } else if (
      rules.badgeRestriction === 'PREFERRED_OR_MALL' &&
      badge !== 'MALL' &&
      badge !== 'PREFERRED'
    ) {
      reasons.push('Chiến dịch yêu cầu gian hàng đạt danh hiệu Yêu thích hoặc Shop Mall.');
    }
    if (shopPenaltyPoints > rules.maxPenaltyPoints) {
      reasons.push(
        `Điểm phạt gian hàng (${shopPenaltyPoints}) vượt ngưỡng tối đa (${rules.maxPenaltyPoints}).`,
      );
    }
    if (trustScorePct < rules.minTrustScorePct) {
      reasons.push(
        `AI BamiBERT TrustScore (${trustScorePct}%) chưa đạt chuẩn tối thiểu (${rules.minTrustScorePct}%).`,
      );
    }
    if (totalStock < rules.minStockPerItem) {
      reasons.push(
        `Tổng tồn kho (${totalStock}) thấp hơn mức tối thiểu (${rules.minStockPerItem} sản phẩm).`,
      );
    }

    let discountPct = 0;
    if (typeof proposedCampaignPrice === 'number' && originalPrice > 0) {
      if (proposedCampaignPrice <= 0 || proposedCampaignPrice >= originalPrice) {
        reasons.push('Giá chiến dịch phải thấp hơn giá bán gốc.');
      } else {
        discountPct = Math.round(((originalPrice - proposedCampaignPrice) / originalPrice) * 100);
        if (discountPct < rules.minDiscountPct) {
          reasons.push(
            `Mức giảm giá (${discountPct}%) chưa đạt yêu cầu tối thiểu (${rules.minDiscountPct}%).`,
          );
        }
      }
    }
    if (typeof proposedQuota === 'number') {
      if (proposedQuota < 1) {
        reasons.push('Số suất tồn kho tham gia chiến dịch phải lớn hơn 0.');
      } else if (proposedQuota > totalStock) {
        reasons.push(`Số suất đăng ký (${proposedQuota}) vượt quá tổng tồn kho hiện có (${totalStock}).`);
      }
    }

    return {
      passed: reasons.length === 0,
      trustScorePct,
      penaltyPoints: shopPenaltyPoints,
      reasons,
      originalPrice,
      totalStock,
      discountPct,
    };
  }

  /**
   * Used by PublicCatalogService, CartService & OrdersService to resolve live Campaign Prices.
   * Returns an empty Map gracefully when DB is disabled or no campaigns are LIVE.
   */
  async getActiveCampaignDealMap(
    productIds?: string[],
  ): Promise<Map<string, ActiveCampaignDealDto>> {
    const map = new Map<string, ActiveCampaignDealDto>();
    if (!this.campaigns || !this.campaignItems) return map;

    const now = new Date();
    const liveCampaigns = await this.campaigns
      .find({
        status: 'LIVE',
        startsAt: { $lte: now },
        endsAt: { $gte: now },
      })
      .lean();
    if (liveCampaigns.length === 0) return map;

    const campaignById = new Map(liveCampaigns.map((c) => [String(c._id), c]));
    const filter: Record<string, unknown> = {
      campaignId: { $in: liveCampaigns.map((c) => String(c._id)) },
      status: 'APPROVED',
    };
    if (productIds && productIds.length > 0) {
      filter.productId = { $in: productIds };
    }

    const approvedItems = await this.campaignItems.find(filter).lean();
    const vnHour = getVietnamHour(now);

    for (const item of approvedItems) {
      const remainingQuota = Math.max(0, Number(item.quotaLimit ?? 0) - Number(item.soldCount ?? 0));
      if (remainingQuota <= 0) continue;

      const camp = campaignById.get(String(item.campaignId));
      if (!camp) continue;

      let slotLabel = 'Deal toàn chiến dịch';
      if (item.slotId && item.slotId !== 'ALL_DAY') {
        const slot = (camp.flashSlots ?? []).find((s) => s.slotId === item.slotId && s.enabled);
        if (!slot) continue;
        // Live checkout/catalog price applies during the active Flash Sale window
        if (resolveSlotState(slot, vnHour, camp.status) !== 'ACTIVE') {
          continue;
        }
        slotLabel = slot.label;
      }

      const candidate: ActiveCampaignDealDto = {
        campaignId: String(camp._id),
        campaignSlug: camp.slug,
        campaignName: camp.name,
        campaignBadge: camp.badgeText,
        campaignItemId: String(item._id),
        slotId: item.slotId || 'ALL_DAY',
        slotLabel,
        originalPrice: Number(item.originalPrice),
        campaignPrice: Number(item.campaignPrice),
        discountPct: Number(item.discountPct),
        quotaLimit: Number(item.quotaLimit),
        soldCount: Number(item.soldCount ?? 0),
        remainingQuota,
        endsAt: camp.endsAt.toISOString(),
      };

      const existing = map.get(String(item.productId));
      if (!existing || candidate.campaignPrice < existing.campaignPrice) {
        map.set(String(item.productId), candidate);
      }
    }

    return map;
  }

  /**
   * T-24h / Live Campaign Price Lock Guard (Lazada/Shopee standard).
   * Prevents Sellers from mutating prices or deactivating a product locked into an upcoming/live campaign.
   */
  async evaluateProductPriceLock(productId: string): Promise<{
    locked: boolean;
    campaignId?: string;
    campaignName?: string;
    campaignSlug?: string;
    lockPriceBeforeHours?: number;
    startsAt?: string;
    endsAt?: string;
  }> {
    if (!this.campaigns || !this.campaignItems) return { locked: false };
    const approved = await this.campaignItems
      .find({ productId, status: 'APPROVED' })
      .lean();
    if (approved.length === 0) return { locked: false };

    const campIds = approved.map((a) => String(a.campaignId));
    const camps = await this.campaigns
      .find({
        _id: { $in: campIds },
        status: { $in: ['LIVE', 'UPCOMING', 'REGISTRATION_OPEN'] },
      })
      .lean();

    const nowMs = Date.now();
    for (const camp of camps) {
      const lockHours = Math.max(0, Number(camp.lockPriceBeforeHours ?? 24));
      const lockStartMs = new Date(camp.startsAt).getTime() - lockHours * 3600_000;
      const endMs = new Date(camp.endsAt).getTime();
      if (camp.status === 'LIVE' || (nowMs >= lockStartMs && nowMs <= endMs)) {
        return {
          locked: true,
          campaignId: String(camp._id),
          campaignName: camp.name,
          campaignSlug: camp.slug,
          lockPriceBeforeHours: lockHours,
          startsAt: new Date(camp.startsAt).toISOString(),
          endsAt: new Date(camp.endsAt).toISOString(),
        };
      }
    }
    return { locked: false };
  }

  async getLockedProductMap(
    productIds: string[],
  ): Promise<Map<string, { campaignName: string; campaignSlug: string; lockPriceBeforeHours: number }>> {
    const result = new Map<
      string,
      { campaignName: string; campaignSlug: string; lockPriceBeforeHours: number }
    >();
    if (!this.campaigns || !this.campaignItems || productIds.length === 0) return result;

    const approved = await this.campaignItems
      .find({ productId: { $in: productIds }, status: 'APPROVED' })
      .lean();
    if (approved.length === 0) return result;

    const camps = await this.campaigns
      .find({
        _id: { $in: [...new Set(approved.map((a) => String(a.campaignId)))] },
        status: { $in: ['LIVE', 'UPCOMING', 'REGISTRATION_OPEN'] },
      })
      .lean();
    const campById = new Map(camps.map((c) => [String(c._id), c]));
    const nowMs = Date.now();

    for (const item of approved) {
      const camp = campById.get(String(item.campaignId));
      if (!camp) continue;
      const lockHours = Math.max(0, Number(camp.lockPriceBeforeHours ?? 24));
      const lockStartMs = new Date(camp.startsAt).getTime() - lockHours * 3600_000;
      const endMs = new Date(camp.endsAt).getTime();
      if (camp.status === 'LIVE' || (nowMs >= lockStartMs && nowMs <= endMs)) {
        result.set(String(item.productId), {
          campaignName: camp.name,
          campaignSlug: camp.slug,
          lockPriceBeforeHours: lockHours,
        });
      }
    }
    return result;
  }

  /**
   * Atomically reserve Flash Sale / Campaign quota during Checkout.
   */
  async reserveCampaignItemQuota(
    campaignItemId: string,
    quantity: number,
    session: ClientSession | null = null,
  ): Promise<boolean> {
    if (!this.campaignItems || quantity <= 0) return true;
    const res = await this.campaignItems.updateOne(
      {
        _id: campaignItemId,
        status: 'APPROVED',
        $expr: {
          $lte: [{ $add: ['$soldCount', quantity] }, '$quotaLimit'],
        },
      },
      { $inc: { soldCount: quantity } },
      { session: session ?? undefined },
    );
    return res.matchedCount === 1;
  }

  async releaseCampaignItemQuota(
    campaignItemId: string,
    quantity: number,
    session: ClientSession | null = null,
  ): Promise<void> {
    if (!this.campaignItems || quantity <= 0) return;
    const item = await this.campaignItems.findById(campaignItemId).session(session).lean();
    if (!item) return;
    const nextSold = Math.max(0, Number(item.soldCount ?? 0) - quantity);
    await this.campaignItems.updateOne(
      { _id: campaignItemId },
      { $set: { soldCount: nextSold } },
      { session: session ?? undefined },
    );
  }

  /**
   * Validate & calculate stackable Platform / Co-Funded Voucher across one or more shop groups.
   */
  async previewPlatformVoucherAllocation(
    rawCode: string | undefined,
    shopGroups: Array<{
      shopId: string;
      subtotalAfterShopVoucher: number;
      categories: ProductCategory[];
    }>,
    session: ClientSession | null = null,
  ): Promise<PlatformVoucherAllocation | null> {
    const code = (rawCode ?? '').trim().toUpperCase();
    if (!code) return null;
    if (!this.platformVouchers) {
      throw new BadRequestException('Voucher toàn sàn chỉ khả dụng khi kết nối MongoDB.');
    }

    const voucher = await this.platformVouchers
      .findOne({ code })
      .session(session)
      .lean();
    if (!voucher || !voucher.isActive) {
      throw new BadRequestException(
        `Voucher toàn sàn "${code}" không tồn tại hoặc đã ngừng áp dụng.`,
      );
    }

    const now = new Date();
    if (new Date(voucher.startsAt).getTime() > now.getTime()) {
      throw new BadRequestException(`Voucher toàn sàn "${code}" chưa đến giờ mở sử dụng.`);
    }
    if (new Date(voucher.endsAt).getTime() < now.getTime()) {
      throw new BadRequestException(`Voucher toàn sàn "${code}" đã hết hạn sử dụng.`);
    }
    if (Number(voucher.usedCount ?? 0) >= Number(voucher.usageLimit ?? 0)) {
      throw new BadRequestException(`Voucher toàn sàn "${code}" đã hết lượt sử dụng.`);
    }

    const allowedCats = Array.isArray(voucher.applicableCategories)
      ? voucher.applicableCategories
      : [];
    const eligibleGroups = shopGroups.filter((g) => {
      if (g.subtotalAfterShopVoucher <= 0) return false;
      if (allowedCats.length === 0) return true;
      return g.categories.some((c) => allowedCats.includes(c));
    });

    const eligibleSubtotal = eligibleGroups.reduce(
      (s, g) => s + g.subtotalAfterShopVoucher,
      0,
    );
    if (eligibleGroups.length === 0 || eligibleSubtotal <= 0) {
      throw new BadRequestException(
        `Voucher toàn sàn "${code}" không áp dụng cho ngành hàng trong giỏ của bạn.`,
      );
    }

    const minOrderValue = Math.max(0, Number(voucher.minOrderValue ?? 0));
    if (eligibleSubtotal < minOrderValue) {
      throw new BadRequestException(
        `Đơn hàng cần tối thiểu ${minOrderValue.toLocaleString('vi-VN')}₫ (sau voucher shop) để áp mã "${code}".`,
      );
    }

    let rawDiscount = 0;
    if (voucher.discountType === 'PERCENT') {
      rawDiscount = Math.floor((eligibleSubtotal * Number(voucher.discountValue)) / 100);
      if (voucher.maxDiscount && Number(voucher.maxDiscount) > 0) {
        rawDiscount = Math.min(rawDiscount, Number(voucher.maxDiscount));
      }
    } else {
      rawDiscount = Number(voucher.discountValue);
    }
    let totalDiscount = Math.max(0, Math.min(rawDiscount, eligibleSubtotal));

    const platformSharePct =
      voucher.fundingType === 'PLATFORM_100'
        ? 100
        : Math.max(0, Math.min(100, Number(voucher.platformSharePct ?? 50)));
    const sellerSharePct = 100 - platformSharePct;

    if (voucher.totalBudgetCap && Number(voucher.totalBudgetCap) > 0) {
      const remainingBudget = Math.max(
        0,
        Number(voucher.totalBudgetCap) - Number(voucher.spentPlatformSubsidy ?? 0),
      );
      if (remainingBudget <= 0) {
        throw new BadRequestException(
          `Voucher toàn sàn "${code}" đã hết ngân sách trợ giá từ sàn.`,
        );
      }
      const proposedSubsidy = Math.round((totalDiscount * platformSharePct) / 100);
      if (proposedSubsidy > remainingBudget && platformSharePct > 0) {
        totalDiscount = Math.floor((remainingBudget * 100) / platformSharePct);
      }
    }

    const perShop: PlatformVoucherAllocation['perShop'] = {};
    let allocatedDiscount = 0;
    let totalPlatformSubsidy = 0;
    let totalSellerCoFund = 0;

    eligibleGroups.forEach((g, idx) => {
      const isLast = idx === eligibleGroups.length - 1;
      const share = isLast
        ? Math.max(0, totalDiscount - allocatedDiscount)
        : Math.floor((totalDiscount * g.subtotalAfterShopVoucher) / eligibleSubtotal);
      const capped = Math.min(share, g.subtotalAfterShopVoucher);
      allocatedDiscount += capped;
      const subsidy = Math.round((capped * platformSharePct) / 100);
      const coFund = Math.max(0, capped - subsidy);
      totalPlatformSubsidy += subsidy;
      totalSellerCoFund += coFund;
      perShop[g.shopId] = {
        discount: capped,
        platformSubsidy: subsidy,
        sellerCoFund: coFund,
      };
    });

    return {
      voucherId: String(voucher._id),
      code: voucher.code,
      fundingType: voucher.fundingType,
      platformSharePct,
      sellerSharePct,
      campaignId: voucher.campaignId ?? null,
      totalDiscount: allocatedDiscount,
      totalPlatformSubsidy,
      totalSellerCoFund,
      perShop,
    };
  }

  async commitPlatformVoucherUsage(
    voucherId: string,
    platformSubsidyAmount: number,
  ): Promise<void> {
    if (!this.platformVouchers) return;
    await this.platformVouchers.updateOne(
      { _id: voucherId },
      {
        $inc: {
          usedCount: 1,
          spentPlatformSubsidy: Math.max(0, platformSubsidyAmount),
        },
      },
    );
  }

  // ===========================================================================
  // PUBLIC BUYER ENDPOINTS
  // ===========================================================================

  private serializeVoucher(
    v: PlatformVoucherModel,
    buyerId?: string | null,
  ) {
    const claimed = Boolean(
      buyerId && Array.isArray(v.claimedByBuyerIds) && v.claimedByBuyerIds.includes(buyerId),
    );
    const remainingUses = Math.max(0, Number(v.usageLimit ?? 0) - Number(v.usedCount ?? 0));
    const remainingBudget =
      v.totalBudgetCap && Number(v.totalBudgetCap) > 0
        ? Math.max(0, Number(v.totalBudgetCap) - Number(v.spentPlatformSubsidy ?? 0))
        : null;
    return {
      id: String(v._id),
      code: v.code,
      title: v.title,
      description: v.description || '',
      campaignId: v.campaignId ?? null,
      fundingType: v.fundingType,
      platformSharePct: v.platformSharePct,
      sellerSharePct: v.sellerSharePct,
      discountType: v.discountType,
      discountValue: v.discountValue,
      maxDiscount: v.maxDiscount ?? null,
      minOrderValue: v.minOrderValue ?? 0,
      applicableCategories: v.applicableCategories ?? [],
      totalBudgetCap: v.totalBudgetCap ?? null,
      spentPlatformSubsidy: v.spentPlatformSubsidy ?? 0,
      remainingBudget,
      usageLimit: v.usageLimit,
      usedCount: v.usedCount ?? 0,
      remainingUses,
      claimedCount: Array.isArray(v.claimedByBuyerIds) ? v.claimedByBuyerIds.length : 0,
      isClaimed: claimed,
      startsAt: new Date(v.startsAt).toISOString(),
      endsAt: new Date(v.endsAt).toISOString(),
      isActive: Boolean(v.isActive),
    };
  }

  private buildFlashSlotsPayload(
    camp: PlatformCampaignModel,
    approvedItems: PlatformCampaignItemModel[],
    now = new Date(),
  ) {
    const vnHour = getVietnamHour(now);
    const slots = (camp.flashSlots && camp.flashSlots.length > 0
      ? camp.flashSlots
      : DEFAULT_FLASH_SLOTS
    ).filter((s) => s.enabled !== false);

    return slots.map((slot) => {
      const slotItems = approvedItems
        .filter((it) => it.slotId === slot.slotId)
        .map((it) => ({
          id: String(it._id),
          productId: it.productId,
          productName: it.productName,
          productImage: it.productImage,
          shopId: it.shopId,
          shopName: it.shopName,
          shopBadge: it.shopBadge ?? 'NONE',
          category: it.category,
          slotId: it.slotId,
          originalPrice: it.originalPrice,
          campaignPrice: it.campaignPrice,
          discountPct: it.discountPct,
          quotaLimit: it.quotaLimit,
          soldCount: it.soldCount ?? 0,
          remainingQuota: Math.max(0, it.quotaLimit - (it.soldCount ?? 0)),
          trustScorePct: it.eligibilitySnapshot?.trustScorePct ?? 100,
        }));

      const state = resolveSlotState(slot, vnHour, camp.status);
      // Compute next boundary ISO in VN timezone (+07:00) for exact slot countdown
      const vnNow = new Date(now.getTime() + 7 * 3600_000);
      const targetHour = state === 'ACTIVE' ? slot.endHour : slot.startHour;
      const boundaryVn = new Date(
        Date.UTC(
          vnNow.getUTCFullYear(),
          vnNow.getUTCMonth(),
          vnNow.getUTCDate() + (state === 'ENDED' ? 1 : 0),
          targetHour,
          0,
          0,
        ),
      );
      const boundaryUtc = new Date(boundaryVn.getTime() - 7 * 3600_000);

      return {
        slotId: slot.slotId,
        label: slot.label,
        startHour: slot.startHour,
        endHour: slot.endHour,
        state,
        countdownTargetAt: boundaryUtc.toISOString(),
        itemCount: slotItems.length,
        items: slotItems,
      };
    });
  }

  async getPublicHomeShowcase(buyerId?: string | null) {
    if (!this.campaigns || !this.campaignItems || !this.platformVouchers) {
      return { featuredCampaign: null, activeCampaigns: [], platformVouchers: [] };
    }
    const now = new Date();
    const publicCampaigns = await this.campaigns
      .find({ status: { $in: ['LIVE', 'UPCOMING'] } })
      .sort({ isFeaturedOnHome: -1, status: 1, startsAt: 1 })
      .lean();

    const activeVouchers = await this.platformVouchers
      .find({
        isActive: true,
        startsAt: { $lte: now },
        endsAt: { $gte: now },
      })
      .sort({ fundingType: 1, discountValue: -1 })
      .lean();

    const featured =
      publicCampaigns.find((c) => c.isFeaturedOnHome && c.status === 'LIVE') ??
      publicCampaigns.find((c) => c.status === 'LIVE') ??
      publicCampaigns.find((c) => c.isFeaturedOnHome) ??
      publicCampaigns[0] ??
      null;

    if (!featured) {
      return {
        featuredCampaign: null,
        activeCampaigns: [],
        platformVouchers: activeVouchers.map((v) => this.serializeVoucher(v, buyerId)),
      };
    }

    const approvedItems = await this.campaignItems
      .find({ campaignId: String(featured._id), status: 'APPROVED' })
      .sort({ discountPct: -1, soldCount: -1 })
      .lean();

    const flashSlots = this.buildFlashSlotsPayload(featured, approvedItems, now);
    const allDeals = approvedItems.map((it) => ({
      id: String(it._id),
      productId: it.productId,
      productName: it.productName,
      productImage: it.productImage,
      shopId: it.shopId,
      shopName: it.shopName,
      shopBadge: it.shopBadge ?? 'NONE',
      category: it.category,
      slotId: it.slotId,
      originalPrice: it.originalPrice,
      campaignPrice: it.campaignPrice,
      discountPct: it.discountPct,
      quotaLimit: it.quotaLimit,
      soldCount: it.soldCount ?? 0,
      remainingQuota: Math.max(0, it.quotaLimit - (it.soldCount ?? 0)),
      trustScorePct: it.eligibilitySnapshot?.trustScorePct ?? 100,
    }));

    return {
      serverTime: now.toISOString(),
      featuredCampaign: {
        id: String(featured._id),
        slug: featured.slug,
        name: featured.name,
        badgeText: featured.badgeText,
        subtitle: featured.subtitle,
        description: featured.description,
        bannerImageUrl: featured.bannerImageUrl,
        theme: featured.theme,
        status: featured.status,
        startsAt: new Date(featured.startsAt).toISOString(),
        endsAt: new Date(featured.endsAt).toISOString(),
        rules: { ...DEFAULT_CAMPAIGN_RULES, ...(featured.rules ?? {}) },
        flashSlots,
        deals: allDeals,
        participatingShopsCount: new Set(approvedItems.map((i) => i.shopId)).size,
        approvedDealsCount: approvedItems.length,
      },
      activeCampaigns: publicCampaigns.map((c) => ({
        id: String(c._id),
        slug: c.slug,
        name: c.name,
        badgeText: c.badgeText,
        subtitle: c.subtitle,
        bannerImageUrl: c.bannerImageUrl,
        theme: c.theme,
        status: c.status,
        startsAt: new Date(c.startsAt).toISOString(),
        endsAt: new Date(c.endsAt).toISOString(),
      })),
      platformVouchers: activeVouchers.map((v) => this.serializeVoucher(v, buyerId)),
    };
  }

  async getPublicCampaignBySlug(slug: string, buyerId?: string | null) {
    const { campaigns, campaignItems, platformVouchers, shops } = this.storage();
    const camp = await campaigns.findOne({ slug: slug.trim().toLowerCase() }).lean();
    if (!camp || camp.status === 'DRAFT') {
      throw new NotFoundException('Không tìm thấy chiến dịch này trên sàn.');
    }

    const now = new Date();
    const [approvedItems, directVouchers] = await Promise.all([
      campaignItems
        .find({ campaignId: String(camp._id), status: 'APPROVED' })
        .sort({ discountPct: -1, soldCount: -1 })
        .lean(),
      platformVouchers
        .find({
          isActive: true,
          $or: [{ campaignId: String(camp._id) }, { campaignId: null }],
          endsAt: { $gte: now },
        })
        .sort({ campaignId: -1, discountValue: -1 })
        .lean(),
    ]);

    // Fallback: if this campaign has fewer than 2 dedicated/global vouchers, include active platform vouchers
    let vouchers = directVouchers;
    if (vouchers.length < 2) {
      const existingIds = new Set(vouchers.map((v) => String(v._id)));
      const fallbackVouchers = await platformVouchers
        .find({
          isActive: true,
          endsAt: { $gte: now },
        })
        .sort({ fundingType: 1, discountValue: -1 })
        .limit(6)
        .lean();
      vouchers = [
        ...vouchers,
        ...fallbackVouchers.filter((v) => !existingIds.has(String(v._id))),
      ];
    }

    // Build participating shops (Brand Spotlight / Super Brand Day)
    const uniqueShopIds = [...new Set(approvedItems.map((i) => String(i.shopId)))];
    const shopDocs = uniqueShopIds.length
      ? await shops
          .find(
            { _id: { $in: uniqueShopIds } },
            { name: 1, badge: 1, logoUrl: 1, bannerUrl: 1, themeColor: 1 },
          )
          .lean()
      : [];
    const shopById = new Map(shopDocs.map((s) => [String(s._id), s]));

    const shopMap = new Map<
      string,
      {
        shopId: string;
        shopName: string;
        shopSlug: string;
        shopBadge: 'NONE' | 'MALL' | 'PREFERRED';
        avatarUrl: string | null;
        dealCount: number;
        maxDiscountPct: number;
        trustSum: number;
      }
    >();
    for (const it of approvedItems) {
      const sid = String(it.shopId);
      const doc = shopById.get(sid);
      const shopName = doc?.name ?? it.shopName;
      const cur = shopMap.get(sid) ?? {
        shopId: sid,
        shopName,
        shopSlug: `${toSlug(shopName) || 'shop'}-${sid.slice(0, 8)}`,
        shopBadge: (doc?.badge ?? it.shopBadge ?? 'NONE') as 'NONE' | 'MALL' | 'PREFERRED',
        avatarUrl: doc?.logoUrl ?? it.productImage ?? null,
        dealCount: 0,
        maxDiscountPct: 0,
        trustSum: 0,
      };
      cur.dealCount += 1;
      cur.maxDiscountPct = Math.max(cur.maxDiscountPct, Number(it.discountPct ?? 0));
      cur.trustSum += Number(it.eligibilitySnapshot?.trustScorePct ?? 100);
      shopMap.set(sid, cur);
    }
    const participatingShops = [...shopMap.values()]
      .map((s) => ({
        shopId: s.shopId,
        shopName: s.shopName,
        shopSlug: s.shopSlug,
        shopBadge: s.shopBadge,
        avatarUrl: s.avatarUrl,
        dealCount: s.dealCount,
        maxDiscountPct: s.maxDiscountPct,
        avgTrustScorePct: Math.round(s.trustSum / Math.max(1, s.dealCount)),
      }))
      .sort((a, b) => b.dealCount - a.dealCount || b.maxDiscountPct - a.maxDiscountPct);

    const flashSlots = this.buildFlashSlotsPayload(camp, approvedItems, now);
    const deals = approvedItems.map((it) => {
      const doc = shopById.get(String(it.shopId));
      return {
        id: String(it._id),
        productId: it.productId,
        productName: it.productName,
        productImage: it.productImage,
        shopId: it.shopId,
        shopName: doc?.name ?? it.shopName,
        shopBadge: (doc?.badge ?? it.shopBadge ?? 'NONE') as 'NONE' | 'MALL' | 'PREFERRED',
        category: it.category,
        slotId: it.slotId,
        originalPrice: it.originalPrice,
        campaignPrice: it.campaignPrice,
        discountPct: it.discountPct,
        quotaLimit: it.quotaLimit,
        soldCount: it.soldCount ?? 0,
        remainingQuota: Math.max(0, it.quotaLimit - (it.soldCount ?? 0)),
        trustScorePct: it.eligibilitySnapshot?.trustScorePct ?? 100,
      };
    });

    const theme = (CAMPAIGN_THEMES as readonly string[]).includes(String(camp.theme))
      ? (camp.theme as PlatformCampaignTheme)
      : 'MIDNIGHT_GOLD';
    const defaultPack = buildDefaultCampaignVisualPack(theme, camp.badgeText, camp.bannerImageUrl);
    const hasCustomVisuals = Boolean(camp.hasCustomVisuals);
    const heroBanners =
      hasCustomVisuals && Array.isArray(camp.heroBanners) && camp.heroBanners.length > 0
        ? camp.heroBanners
        : defaultPack.heroBanners;
    const sectionBanners = hasCustomVisuals
      ? Array.isArray(camp.sectionBanners)
        ? camp.sectionBanners
        : []
      : defaultPack.sectionBanners;

    return {
      serverTime: now.toISOString(),
      campaign: {
        id: String(camp._id),
        slug: camp.slug,
        name: camp.name,
        badgeText: camp.badgeText,
        subtitle: camp.subtitle,
        description: camp.description,
        bannerImageUrl: heroBanners[0]?.imageUrl || camp.bannerImageUrl,
        heroBanners,
        sectionBanners,
        hasCustomVisuals,
        theme,
        status: camp.status,
        startsAt: new Date(camp.startsAt).toISOString(),
        endsAt: new Date(camp.endsAt).toISOString(),
        registrationEndsAt: new Date(camp.registrationEndsAt).toISOString(),
        lockPriceBeforeHours: camp.lockPriceBeforeHours ?? 24,
        rules: { ...DEFAULT_CAMPAIGN_RULES, ...(camp.rules ?? {}) },
        participatingShopsCount: new Set(approvedItems.map((i) => i.shopId)).size,
        approvedDealsCount: approvedItems.length,
        totalSoldUnits: approvedItems.reduce((s, i) => s + Number(i.soldCount ?? 0), 0),
      },
      flashSlots,
      deals,
      participatingShops,
      vouchers: vouchers.map((v) => this.serializeVoucher(v, buyerId)),
    };
  }

  async listActivePlatformVouchers(buyerId?: string | null) {
    if (!this.platformVouchers) return [];
    const now = new Date();
    const list = await this.platformVouchers
      .find({
        isActive: true,
        startsAt: { $lte: now },
        endsAt: { $gte: now },
      })
      .sort({ fundingType: 1, discountValue: -1 })
      .lean();
    return list.map((v) => this.serializeVoucher(v, buyerId));
  }

  async claimPlatformVoucher(user: AuthenticatedUser, voucherId: string) {
    const { platformVouchers } = this.storage();
    const v = await platformVouchers.findById(voucherId).lean();
    if (!v || !v.isActive) {
      throw new NotFoundException('Không tìm thấy mã ưu đãi toàn sàn đang hoạt động.');
    }
    if (new Date(v.endsAt).getTime() < Date.now()) {
      throw new BadRequestException('Mã ưu đãi toàn sàn này đã hết hạn.');
    }
    if (Number(v.usedCount ?? 0) >= Number(v.usageLimit ?? 0)) {
      throw new BadRequestException('Mã ưu đãi này đã hết lượt sử dụng.');
    }
    const updated = await platformVouchers
      .findByIdAndUpdate(
        voucherId,
        { $addToSet: { claimedByBuyerIds: user.sub } },
        { new: true },
      )
      .lean();
    return this.serializeVoucher(updated!, user.sub);
  }

  // ===========================================================================
  // SELLER PORTAL ENDPOINTS (NOMINATION + ELIGIBILITY + LOCK STATUS)
  // ===========================================================================

  async getSellerCampaignWorkspace(user: AuthenticatedUser) {
    const { campaigns, campaignItems, products, shops } = this.storage();
    const shop = await shops.findOne({ ownerId: user.sub }).lean();
    if (!shop) {
      throw new NotFoundException('Bạn chưa có gian hàng để tham gia chiến dịch sàn.');
    }
    const shopId = String(shop._id);
    const [penaltyPoints, myProducts, openCampaigns, myNominations] = await Promise.all([
      this.computeShopPenaltyPoints(shopId),
      products.find({ shopId }).sort({ createdAt: -1 }).lean(),
      campaigns
        .find({ status: { $in: ['REGISTRATION_OPEN', 'UPCOMING', 'LIVE', 'ENDED'] } })
        .sort({ status: 1, startsAt: -1 })
        .lean(),
      campaignItems.find({ shopId }).sort({ createdAt: -1 }).lean(),
    ]);

    const lockedMap = await this.getLockedProductMap(myProducts.map((p) => String(p._id)));

    const campMap = new Map(openCampaigns.map((c) => [String(c._id), c]));

    const serializedCampaigns = openCampaigns.map((camp) => {
      const campId = String(camp._id);
      const nomByProduct = new Map(
        myNominations
          .filter((n) => String(n.campaignId) === campId && n.status !== 'WITHDRAWN')
          .map((n) => [String(n.productId), n]),
      );

      const evaluatedProducts = myProducts.map((p) => {
        const pid = String(p._id);
        const evalRes = this.evaluateProductEligibility(camp, p, shop, penaltyPoints);
        const existingNom = nomByProduct.get(pid);
        return {
          productId: pid,
          name: p.name,
          image: p.images?.[0] ?? null,
          category: p.category,
          originalPrice: evalRes.originalPrice,
          totalStock: evalRes.totalStock,
          trustScorePct: evalRes.trustScorePct,
          eligible: evalRes.passed,
          reasons: evalRes.reasons,
          suggestedMaxCampaignPrice:
            evalRes.originalPrice > 0
              ? Math.floor(
                  (evalRes.originalPrice *
                    (100 - (camp.rules?.minDiscountPct ?? DEFAULT_CAMPAIGN_RULES.minDiscountPct))) /
                    100,
                )
              : 0,
          existingNomination: existingNom
            ? {
                id: String(existingNom._id),
                status: existingNom.status,
                slotId: existingNom.slotId,
                campaignPrice: existingNom.campaignPrice,
                discountPct: existingNom.discountPct,
                quotaLimit: existingNom.quotaLimit,
                soldCount: existingNom.soldCount ?? 0,
                reviewNote: existingNom.reviewNote ?? null,
              }
            : null,
          priceLock: lockedMap.get(pid) ?? null,
        };
      });

      const canRegister =
        (camp.status === 'REGISTRATION_OPEN' || camp.status === 'LIVE') &&
        new Date(camp.registrationEndsAt).getTime() >= Date.now();

      return {
        id: campId,
        slug: camp.slug,
        name: camp.name,
        badgeText: camp.badgeText,
        subtitle: camp.subtitle,
        bannerImageUrl: camp.bannerImageUrl,
        theme: camp.theme,
        status: camp.status,
        canRegister,
        registrationStartsAt: new Date(camp.registrationStartsAt).toISOString(),
        registrationEndsAt: new Date(camp.registrationEndsAt).toISOString(),
        startsAt: new Date(camp.startsAt).toISOString(),
        endsAt: new Date(camp.endsAt).toISOString(),
        lockPriceBeforeHours: camp.lockPriceBeforeHours ?? 24,
        flashSlots: (camp.flashSlots ?? DEFAULT_FLASH_SLOTS).filter((s) => s.enabled !== false),
        rules: { ...DEFAULT_CAMPAIGN_RULES, ...(camp.rules ?? {}) },
        eligibleProductCount: evaluatedProducts.filter((p) => p.eligible).length,
        myNominatedCount: nomByProduct.size,
        products: evaluatedProducts,
      };
    });

    return {
      shop: {
        shopId,
        shopName: shop.name,
        badge: shop.badge ?? 'NONE',
        penaltyPoints,
      },
      campaigns: serializedCampaigns,
      myNominations: myNominations.map((n) => {
        const camp = campMap.get(String(n.campaignId));
        return {
          id: String(n._id),
          campaignId: String(n.campaignId),
          campaignName: camp?.name ?? 'Chiến dịch sàn',
          campaignSlug: camp?.slug ?? '',
          campaignStatus: camp?.status ?? 'ENDED',
          productId: n.productId,
          productName: n.productName,
          productImage: n.productImage,
          category: n.category,
          slotId: n.slotId,
          originalPrice: n.originalPrice,
          campaignPrice: n.campaignPrice,
          discountPct: n.discountPct,
          quotaLimit: n.quotaLimit,
          soldCount: n.soldCount ?? 0,
          status: n.status,
          eligibilitySnapshot: n.eligibilitySnapshot,
          reviewNote: n.reviewNote ?? null,
          isPriceLocked: Boolean(lockedMap.get(String(n.productId))),
          createdAt: n.createdAt ? new Date(n.createdAt).toISOString() : new Date().toISOString(),
        };
      }),
    };
  }

  async nominateProductForCampaign(
    user: AuthenticatedUser,
    campaignId: string,
    dto: NominateCampaignProductDto,
  ) {
    const { campaigns, campaignItems, products, shops } = this.storage();
    const shop = await shops.findOne({ ownerId: user.sub }).lean();
    if (!shop) {
      throw new NotFoundException('Không tìm thấy gian hàng của bạn.');
    }
    const camp = await campaigns.findById(campaignId).lean();
    if (!camp) {
      throw new NotFoundException('Không tìm thấy chiến dịch sàn.');
    }
    if (!['REGISTRATION_OPEN', 'LIVE'].includes(camp.status)) {
      throw new BadRequestException('Chiến dịch hiện không mở cổng nhận đăng ký.');
    }
    if (new Date(camp.registrationEndsAt).getTime() < Date.now()) {
      throw new BadRequestException('Đã hết hạn đăng ký sản phẩm cho chiến dịch này.');
    }

    const product = await products
      .findOne({ _id: dto.productId, shopId: String(shop._id) })
      .lean();
    if (!product) {
      throw new NotFoundException('Không tìm thấy sản phẩm thuộc gian hàng của bạn.');
    }

    const penaltyPoints = await this.computeShopPenaltyPoints(String(shop._id));
    const campaignPrice = Math.round(Number(dto.campaignPrice));
    const quotaLimit = Math.round(Number(dto.quotaLimit));

    const evalRes = this.evaluateProductEligibility(
      camp,
      product,
      shop,
      penaltyPoints,
      campaignPrice,
      quotaLimit,
    );
    if (!evalRes.passed) {
      throw new BadRequestException(evalRes.reasons.join(' '));
    }

    const slotId = (dto.slotId || 'ALL_DAY').trim();
    if (slotId !== 'ALL_DAY') {
      const slotExists = (camp.flashSlots ?? []).some(
        (s) => s.slotId === slotId && s.enabled !== false,
      );
      if (!slotExists) {
        throw new BadRequestException(`Khung giờ Flash Sale "${slotId}" không hợp lệ.`);
      }
    }

    const existing = await campaignItems
      .findOne({ campaignId, productId: dto.productId })
      .lean();
    if (existing && (existing.status === 'PENDING' || existing.status === 'APPROVED')) {
      throw new ConflictException(
        'Sản phẩm này đã được đăng ký hoặc đã duyệt trong chiến dịch này.',
      );
    }

    const payload = {
      campaignId,
      shopId: String(shop._id),
      shopName: shop.name,
      shopBadge: (shop.badge ?? 'NONE') as 'NONE' | 'MALL' | 'PREFERRED',
      productId: String(product._id),
      productName: product.name,
      productImage: product.images?.[0] ?? null,
      category: product.category,
      slotId,
      originalPrice: evalRes.originalPrice,
      campaignPrice,
      discountPct: evalRes.discountPct,
      quotaLimit,
      soldCount: 0,
      status: 'PENDING' as const,
      eligibilitySnapshot: {
        passed: evalRes.passed,
        trustScorePct: evalRes.trustScorePct,
        penaltyPoints: evalRes.penaltyPoints,
        reasons: evalRes.reasons,
      },
      reviewNote: null,
      reviewedBy: null,
      reviewedAt: null,
      nominatedBy: user.sub,
    };

    if (existing) {
      const updated = await campaignItems
        .findByIdAndUpdate(existing._id, { $set: payload }, { new: true })
        .lean();
      return updated;
    }

    const created = await campaignItems.create({ _id: randomUUID(), ...payload });
    return created.toObject();
  }

  async withdrawSellerNomination(user: AuthenticatedUser, itemId: string) {
    const { campaignItems, shops } = this.storage();
    const shop = await shops.findOne({ ownerId: user.sub }).lean();
    if (!shop) throw new NotFoundException('Không tìm thấy gian hàng.');
    const item = await campaignItems
      .findOne({ _id: itemId, shopId: String(shop._id) })
      .lean();
    if (!item) throw new NotFoundException('Không tìm thấy hồ sơ đăng ký.');
    if (item.status === 'APPROVED') {
      throw new ConflictException(
        'Sản phẩm đã được Admin duyệt vào chiến dịch nên không thể tự rút (Khóa cam kết T-24h).',
      );
    }
    await campaignItems.updateOne({ _id: itemId }, { $set: { status: 'WITHDRAWN' } });
    return { withdrawn: true, id: itemId };
  }

  // ===========================================================================
  // ADMIN CONTROL TOWER ENDPOINTS
  // ===========================================================================

  async getAdminCampaignDashboard() {
    const { campaigns, campaignItems, platformVouchers, orders, shops } = this.storage();
    const [allCampaigns, allItems, allPlatformVouchers, allOrders, allShops] =
      await Promise.all([
        campaigns.find().sort({ isFeaturedOnHome: -1, createdAt: -1 }).lean(),
        campaignItems.find({ status: { $ne: 'WITHDRAWN' } }).sort({ createdAt: -1 }).lean(),
        platformVouchers.find().sort({ createdAt: -1 }).lean(),
        orders
          .find(
            {},
            {
              orderStatus: 1,
              goodsSubtotal: 1,
              grandTotal: 1,
              platformVoucherCode: 1,
              platformVoucherDiscount: 1,
              platformSubsidyAmount: 1,
              sellerCoFundAmount: 1,
              campaignIds: 1,
              items: 1,
            },
          )
          .lean(),
        shops.find({}, { name: 1, vouchers: 1, status: 1, badge: 1 }).lean(),
      ]);

    const campMap = new Map(allCampaigns.map((c) => [String(c._id), c]));

    const campaignRows = allCampaigns.map((camp) => {
      const cid = String(camp._id);
      const items = allItems.filter((i) => String(i.campaignId) === cid);
      const approved = items.filter((i) => i.status === 'APPROVED');
      const pending = items.filter((i) => i.status === 'PENDING');
      const campVouchers = allPlatformVouchers.filter((v) => String(v.campaignId ?? '') === cid);

      let campaignGmv = 0;
      let campaignOrders = 0;
      let subsidySpent = 0;
      for (const o of allOrders) {
        if (o.orderStatus === 'CANCELLED') continue;
        const matched =
          (Array.isArray(o.campaignIds) && o.campaignIds.includes(cid)) ||
          (o.items ?? []).some((it) => it.campaignId === cid);
        if (matched) {
          campaignOrders += 1;
          campaignGmv += Number(o.goodsSubtotal ?? 0);
          subsidySpent += Number(o.platformSubsidyAmount ?? 0);
        }
      }
      if (subsidySpent === 0) {
        subsidySpent = campVouchers.reduce((s, v) => s + Number(v.spentPlatformSubsidy ?? 0), 0);
      }

      const campTheme = (CAMPAIGN_THEMES as readonly string[]).includes(String(camp.theme))
        ? (camp.theme as PlatformCampaignTheme)
        : 'MIDNIGHT_GOLD';
      const defaultPack = buildDefaultCampaignVisualPack(
        campTheme,
        camp.badgeText,
        camp.bannerImageUrl,
      );
      const hasCustomVisuals = Boolean(camp.hasCustomVisuals);
      const heroBanners =
        hasCustomVisuals && Array.isArray(camp.heroBanners) && camp.heroBanners.length > 0
          ? camp.heroBanners
          : defaultPack.heroBanners;
      const sectionBanners = hasCustomVisuals
        ? Array.isArray(camp.sectionBanners)
          ? camp.sectionBanners
          : []
        : defaultPack.sectionBanners;

      return {
        id: cid,
        slug: camp.slug,
        name: camp.name,
        badgeText: camp.badgeText,
        subtitle: camp.subtitle,
        description: camp.description,
        bannerImageUrl: heroBanners[0]?.imageUrl || camp.bannerImageUrl,
        heroBanners,
        sectionBanners,
        hasCustomVisuals,
        theme: campTheme,
        status: camp.status,
        isFeaturedOnHome: Boolean(camp.isFeaturedOnHome),
        registrationStartsAt: new Date(camp.registrationStartsAt).toISOString(),
        registrationEndsAt: new Date(camp.registrationEndsAt).toISOString(),
        startsAt: new Date(camp.startsAt).toISOString(),
        endsAt: new Date(camp.endsAt).toISOString(),
        lockPriceBeforeHours: camp.lockPriceBeforeHours ?? 24,
        flashSlots: camp.flashSlots ?? DEFAULT_FLASH_SLOTS,
        rules: { ...DEFAULT_CAMPAIGN_RULES, ...(camp.rules ?? {}) },
        metrics: {
          approvedItemsCount: approved.length,
          pendingItemsCount: pending.length,
          participatingShopsCount: new Set(approved.map((i) => i.shopId)).size,
          totalQuota: approved.reduce((s, i) => s + Number(i.quotaLimit ?? 0), 0),
          totalSoldUnits: approved.reduce((s, i) => s + Number(i.soldCount ?? 0), 0),
          campaignGmv,
          campaignOrders,
          subsidySpent,
        },
      };
    });

    const shopVouchers = allShops.flatMap((shop) =>
      (Array.isArray(shop.vouchers) ? shop.vouchers : []).map((v) => ({
        shopId: String(shop._id),
        shopName: shop.name,
        shopStatus: shop.status,
        code: v.code,
        description: v.title,
        discountType: v.discountType,
        discountValue: v.discountValue,
        maxDiscount: v.maxDiscount ?? null,
        minOrderValue: v.minOrderValue,
        expiresAt: v.expiresAt ?? null,
        isActive: Boolean(v.isActive),
      })),
    );

    const summary = {
      liveCampaignsCount: allCampaigns.filter((c) => c.status === 'LIVE').length,
      pendingNominationsCount: allItems.filter((i) => i.status === 'PENDING').length,
      approvedDealsCount: allItems.filter((i) => i.status === 'APPROVED').length,
      totalSoldUnits: allItems
        .filter((i) => i.status === 'APPROVED')
        .reduce((s, i) => s + Number(i.soldCount ?? 0), 0),
      activePlatformVouchersCount: allPlatformVouchers.filter((v) => v.isActive).length,
      totalPlatformSubsidySpent: allPlatformVouchers.reduce(
        (s, v) => s + Number(v.spentPlatformSubsidy ?? 0),
        0,
      ),
      totalCampaignGmv: campaignRows.reduce((s, c) => s + c.metrics.campaignGmv, 0),
    };

    return {
      summary,
      curatedBanners: CURATED_CAMPAIGN_BANNERS,
      curatedSectionVisuals: CURATED_SECTION_VISUALS,
      campaigns: campaignRows,
      nominations: allItems.map((it) => {
        const camp = campMap.get(String(it.campaignId));
        return {
          id: String(it._id),
          campaignId: String(it.campaignId),
          campaignName: camp?.name ?? 'Chiến dịch sàn',
          campaignBadge: camp?.badgeText ?? '',
          shopId: it.shopId,
          shopName: it.shopName,
          shopBadge: it.shopBadge ?? 'NONE',
          productId: it.productId,
          productName: it.productName,
          productImage: it.productImage,
          category: it.category,
          slotId: it.slotId,
          originalPrice: it.originalPrice,
          campaignPrice: it.campaignPrice,
          discountPct: it.discountPct,
          quotaLimit: it.quotaLimit,
          soldCount: it.soldCount ?? 0,
          status: it.status,
          eligibilitySnapshot: it.eligibilitySnapshot,
          reviewNote: it.reviewNote ?? null,
          reviewedAt: it.reviewedAt ? new Date(it.reviewedAt).toISOString() : null,
          createdAt: it.createdAt ? new Date(it.createdAt).toISOString() : new Date().toISOString(),
        };
      }),
      platformVouchers: allPlatformVouchers.map((v) => this.serializeVoucher(v, null)),
      shopVouchers,
    };
  }

  async createCampaign(user: AuthenticatedUser, dto: CreatePlatformCampaignDto) {
    const { campaigns, events } = this.storage();
    const name = (dto.name ?? '').trim();
    if (!name) throw new BadRequestException('Vui lòng nhập tên chiến dịch.');

    const rawSlug = toSlug(dto.slug || name) || `campaign-${Date.now()}`;
    const existingSlug = await campaigns.findOne({ slug: rawSlug }).lean();
    const slug = existingSlug ? `${rawSlug}-${randomUUID().slice(0, 4)}` : rawSlug;

    const now = Date.now();
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : new Date(now);
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : new Date(now + 10 * 86400_000);
    const regStart = dto.registrationStartsAt
      ? new Date(dto.registrationStartsAt)
      : new Date(now - 2 * 86400_000);
    const regEnd = dto.registrationEndsAt
      ? new Date(dto.registrationEndsAt)
      : new Date(endsAt.getTime());

    if (endsAt.getTime() <= startsAt.getTime()) {
      throw new BadRequestException('Thời gian kết thúc phải sau thời gian bắt đầu chiến dịch.');
    }

    const theme: PlatformCampaignTheme = (CAMPAIGN_THEMES as readonly string[]).includes(
      String(dto.theme),
    )
      ? (dto.theme as PlatformCampaignTheme)
      : 'ATELIER_PLUM';
    const status: PlatformCampaignStatus = (CAMPAIGN_STATUSES as readonly string[]).includes(
      String(dto.status),
    )
      ? (dto.status as PlatformCampaignStatus)
      : 'REGISTRATION_OPEN';

    return this.runAdminTx(user, async (session) => {
      if (dto.isFeaturedOnHome) {
        await campaigns.updateMany({}, { $set: { isFeaturedOnHome: false } }, { session });
      }
      const id = randomUUID();
      const sanitizedHeroes = sanitizeHeroBanners(dto.heroBanners);
      const sanitizedSections = sanitizeSectionBanners(dto.sectionBanners);
      const hasCustomVisuals =
        typeof dto.hasCustomVisuals === 'boolean'
          ? dto.hasCustomVisuals
          : sanitizedHeroes.length > 0 || sanitizedSections.length > 0;
      const primaryBanner =
        sanitizedHeroes[0]?.imageUrl ||
        (dto.bannerImageUrl || '/campaigns/meta26/hero-midnight-gold.jpg').trim();
      const [created] = await campaigns.create(
        [
          {
            _id: id,
            slug,
            name,
            badgeText: (dto.badgeText || 'SIÊU HỘI MIXI').trim().slice(0, 40),
            subtitle: (dto.subtitle || '').trim().slice(0, 200),
            description: (dto.description || '').trim().slice(0, 600),
            bannerImageUrl: primaryBanner,
            heroBanners: sanitizedHeroes,
            sectionBanners: sanitizedSections,
            hasCustomVisuals,
            theme,
            status,
            isFeaturedOnHome: Boolean(dto.isFeaturedOnHome),
            registrationStartsAt: regStart,
            registrationEndsAt: regEnd,
            startsAt,
            endsAt,
            lockPriceBeforeHours: Math.max(0, Math.min(168, Number(dto.lockPriceBeforeHours ?? 24))),
            flashSlots:
              Array.isArray(dto.flashSlots) && dto.flashSlots.length > 0
                ? dto.flashSlots
                : DEFAULT_FLASH_SLOTS.map((s) => ({ ...s })),
            rules: {
              ...DEFAULT_CAMPAIGN_RULES,
              ...(dto.rules ?? {}),
            },
            createdBy: user.sub,
          },
        ],
        { session },
      );

      await events.create(
        [
          {
            _id: randomUUID(),
            caseId: `campaign:${id}`,
            actorId: user.sub,
            targetType: 'CAMPAIGN',
            targetId: id,
            action: 'CREATE_CAMPAIGN',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: {},
            after: { name, slug, status, theme },
          },
        ],
        { session },
      );
      return created.toObject();
    });
  }

  async updateCampaign(
    user: AuthenticatedUser,
    campaignId: string,
    dto: Partial<CreatePlatformCampaignDto>,
  ) {
    const { campaigns, events } = this.storage();
    return this.runAdminTx(user, async (session) => {
      const existing = await campaigns.findById(campaignId).session(session).lean();
      if (!existing) throw new NotFoundException('Không tìm thấy chiến dịch.');

      if (dto.isFeaturedOnHome) {
        await campaigns.updateMany(
          { _id: { $ne: campaignId } },
          { $set: { isFeaturedOnHome: false } },
          { session },
        );
      }

      const patch: Record<string, unknown> = {};
      if (typeof dto.name === 'string' && dto.name.trim()) patch.name = dto.name.trim();
      if (typeof dto.badgeText === 'string') patch.badgeText = dto.badgeText.trim().slice(0, 40);
      if (typeof dto.subtitle === 'string') patch.subtitle = dto.subtitle.trim().slice(0, 200);
      if (typeof dto.description === 'string') patch.description = dto.description.trim().slice(0, 600);
      if (typeof dto.bannerImageUrl === 'string' && dto.bannerImageUrl.trim()) {
        patch.bannerImageUrl = dto.bannerImageUrl.trim();
      }
      if (Array.isArray(dto.heroBanners)) {
        const sanitizedHeroes = sanitizeHeroBanners(dto.heroBanners);
        patch.heroBanners = sanitizedHeroes;
        if (sanitizedHeroes[0]?.imageUrl) {
          patch.bannerImageUrl = sanitizedHeroes[0].imageUrl;
        }
        patch.hasCustomVisuals = true;
      }
      if (Array.isArray(dto.sectionBanners)) {
        patch.sectionBanners = sanitizeSectionBanners(dto.sectionBanners);
        patch.hasCustomVisuals = true;
      }
      if (typeof dto.hasCustomVisuals === 'boolean') {
        patch.hasCustomVisuals = dto.hasCustomVisuals;
      }
      if (dto.theme && (CAMPAIGN_THEMES as readonly string[]).includes(dto.theme)) {
        patch.theme = dto.theme;
      }
      if (dto.status && (CAMPAIGN_STATUSES as readonly string[]).includes(dto.status)) {
        patch.status = dto.status;
      }
      if (typeof dto.isFeaturedOnHome === 'boolean') {
        patch.isFeaturedOnHome = dto.isFeaturedOnHome;
      }
      if (dto.startsAt) patch.startsAt = new Date(dto.startsAt);
      if (dto.endsAt) patch.endsAt = new Date(dto.endsAt);
      if (dto.registrationStartsAt) patch.registrationStartsAt = new Date(dto.registrationStartsAt);
      if (dto.registrationEndsAt) patch.registrationEndsAt = new Date(dto.registrationEndsAt);
      if (typeof dto.lockPriceBeforeHours === 'number') {
        patch.lockPriceBeforeHours = Math.max(0, Math.min(168, dto.lockPriceBeforeHours));
      }
      if (Array.isArray(dto.flashSlots) && dto.flashSlots.length > 0) {
        patch.flashSlots = dto.flashSlots;
      }
      if (dto.rules) {
        patch.rules = { ...DEFAULT_CAMPAIGN_RULES, ...(existing.rules ?? {}), ...dto.rules };
      }

      const updated = await campaigns
        .findByIdAndUpdate(campaignId, { $set: patch }, { new: true, session })
        .lean();

      await events.create(
        [
          {
            _id: randomUUID(),
            caseId: `campaign:${campaignId}`,
            actorId: user.sub,
            targetType: 'CAMPAIGN',
            targetId: campaignId,
            action: 'UPDATE_CAMPAIGN',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: {
              status: existing.status,
              theme: existing.theme,
              isFeaturedOnHome: existing.isFeaturedOnHome,
            },
            after: {
              status: updated?.status,
              theme: updated?.theme,
              isFeaturedOnHome: updated?.isFeaturedOnHome,
            },
          },
        ],
        { session },
      );

      return updated;
    });
  }

  async uploadCampaignBanner(
    user: AuthenticatedUser,
    file: UploadedSellerFile | undefined,
  ): Promise<{ url: string; contentType: string; sizeBytes: number; storage: 'r2' | 'local' }> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException('Vui lòng chọn tệp ảnh banner (JPEG/PNG/WEBP ≤ 5MB).');
    }
    const mime = (file.mimetype || '').toLowerCase();
    const extMap: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };
    const ext = extMap[mime];
    if (!ext) {
      throw new BadRequestException('Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP.');
    }
    if (file.buffer.length > 5 * 1024 * 1024) {
      throw new BadRequestException('Ảnh banner tối đa 5MB.');
    }

    // Try Cloudflare R2 if configured cleanly, otherwise persist directly into apps/web/public/campaigns
    const hasR2 = Boolean(
      process.env.R2_ACCESS_KEY_ID &&
        process.env.R2_SECRET_ACCESS_KEY &&
        process.env.R2_PUBLIC_URL &&
        (process.env.R2_BUCKET || process.env.R2_BUCKET_NAME),
    );
    if (hasR2 && this.mediaService) {
      try {
        const uploaded = await this.mediaService.uploadImage(`admin-${user.sub.slice(0, 8)}`, file, 'banners');
        if (uploaded.url && !uploaded.url.includes('r2-mock.dacn2.local')) {
          return {
            url: uploaded.url,
            contentType: uploaded.contentType,
            sizeBytes: uploaded.sizeBytes,
            storage: 'r2',
          };
        }
      } catch {
        // Fallback to local public asset
      }
    }

    const fileName = `admin-banner-${Date.now()}-${randomUUID().slice(0, 6)}.${ext}`;
    const publicDir = path.resolve(process.cwd(), '..', 'web', 'public', 'campaigns');
    await fs.mkdir(publicDir, { recursive: true });
    await fs.writeFile(path.join(publicDir, fileName), file.buffer);
    return {
      url: `/campaigns/${fileName}`,
      contentType: mime === 'image/jpg' ? 'image/jpeg' : mime,
      sizeBytes: file.buffer.length,
      storage: 'local',
    };
  }

  async reviewCampaignNomination(
    user: AuthenticatedUser,
    itemId: string,
    decision: { status: 'APPROVED' | 'REJECTED'; reviewNote?: string },
  ) {
    const { campaignItems, events } = this.storage();
    if (decision.status !== 'APPROVED' && decision.status !== 'REJECTED') {
      throw new BadRequestException('Trạng thái duyệt chỉ nhận APPROVED hoặc REJECTED.');
    }
    return this.runAdminTx(user, async (session) => {
      const existing = await campaignItems.findById(itemId).session(session).lean();
      if (!existing) throw new NotFoundException('Không tìm thấy sản phẩm đăng ký chiến dịch.');

      const updated = await campaignItems
        .findByIdAndUpdate(
          itemId,
          {
            $set: {
              status: decision.status,
              reviewNote: (decision.reviewNote ?? '').trim() || null,
              reviewedBy: user.sub,
              reviewedAt: new Date(),
            },
          },
          { new: true, session },
        )
        .lean();

      await events.create(
        [
          {
            _id: randomUUID(),
            caseId: `campaign-item:${itemId}`,
            actorId: user.sub,
            targetType: 'CAMPAIGN',
            targetId: String(existing.campaignId),
            action: 'REVIEW_CAMPAIGN_ITEM',
            reasonCode: decision.status === 'APPROVED' ? 'ISSUE_RESOLVED' : 'POLICY_VIOLATION',
            occurredAt: new Date(),
            before: { productId: existing.productId, status: existing.status },
            after: {
              productId: existing.productId,
              productName: existing.productName,
              status: decision.status,
              reviewNote: updated?.reviewNote,
            },
          },
        ],
        { session },
      );
      return updated;
    });
  }

  async adminQuickAddProductToCampaign(
    user: AuthenticatedUser,
    campaignId: string,
    dto: NominateCampaignProductDto,
  ) {
    const { campaigns, campaignItems, products, shops, events } = this.storage();
    const camp = await campaigns.findById(campaignId).lean();
    if (!camp) throw new NotFoundException('Không tìm thấy chiến dịch.');
    const product = await products.findById(dto.productId).lean();
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');
    const shop = await shops.findById(product.shopId).lean();
    if (!shop) throw new NotFoundException('Không tìm thấy gian hàng.');

    const originalPrice = getMinSellingPrice(product.variants);
    const campaignPrice = Math.round(Number(dto.campaignPrice));
    if (campaignPrice <= 0 || campaignPrice >= originalPrice) {
      throw new BadRequestException('Giá chiến dịch phải thấp hơn giá bán gốc.');
    }
    const discountPct = Math.round(((originalPrice - campaignPrice) / originalPrice) * 100);
    const penaltyPoints = await this.computeShopPenaltyPoints(String(shop._id));
    const trustScorePct =
      typeof product.reviewSummary?.trustScorePercent === 'number'
        ? Math.round(product.reviewSummary.trustScorePercent)
        : 100;

    return this.runAdminTx(user, async (session) => {
      const existing = await campaignItems
        .findOne({ campaignId, productId: dto.productId })
        .session(session)
        .lean();

      const payload = {
        campaignId,
        shopId: String(shop._id),
        shopName: shop.name,
        shopBadge: (shop.badge ?? 'NONE') as 'NONE' | 'MALL' | 'PREFERRED',
        productId: String(product._id),
        productName: product.name,
        productImage: product.images?.[0] ?? null,
        category: product.category,
        slotId: (dto.slotId || 'ALL_DAY').trim(),
        originalPrice,
        campaignPrice,
        discountPct,
        quotaLimit: Math.max(1, Math.round(Number(dto.quotaLimit || 20))),
        soldCount: existing?.soldCount ?? 0,
        status: 'APPROVED' as const,
        eligibilitySnapshot: {
          passed: true,
          trustScorePct,
          penaltyPoints,
          reasons: [],
        },
        reviewNote: 'Admin gán trực tiếp vào chiến dịch',
        reviewedBy: user.sub,
        reviewedAt: new Date(),
        nominatedBy: user.sub,
      };

      const saved = existing
        ? await campaignItems
            .findByIdAndUpdate(existing._id, { $set: payload }, { new: true, session })
            .lean()
        : (await campaignItems.create([{ _id: randomUUID(), ...payload }], { session }))[0].toObject();

      await events.create(
        [
          {
            _id: randomUUID(),
            caseId: `campaign-item:${saved?._id}`,
            actorId: user.sub,
            targetType: 'CAMPAIGN',
            targetId: campaignId,
            action: 'REVIEW_CAMPAIGN_ITEM',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: { status: existing?.status ?? null },
            after: { productName: product.name, campaignPrice, status: 'APPROVED' },
          },
        ],
        { session },
      );

      return saved;
    });
  }

  async createPlatformVoucher(user: AuthenticatedUser, dto: CreatePlatformVoucherDto) {
    const { platformVouchers, events } = this.storage();
    const code = (dto.code ?? '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{3,24}$/.test(code)) {
      throw new BadRequestException(
        'Mã voucher phải dài 3–24 ký tự gồm chữ in hoa, số, gạch ngang hoặc gạch dưới.',
      );
    }
    const existing = await platformVouchers.findOne({ code }).lean();
    if (existing) {
      throw new ConflictException(`Mã voucher toàn sàn "${code}" đã tồn tại.`);
    }

    const fundingType: PlatformVoucherFundingType = (
      PLATFORM_VOUCHER_FUNDING_TYPES as readonly string[]
    ).includes(String(dto.fundingType))
      ? (dto.fundingType as PlatformVoucherFundingType)
      : 'PLATFORM_100';
    const platformSharePct =
      fundingType === 'PLATFORM_100'
        ? 100
        : Math.max(10, Math.min(90, Math.round(Number(dto.platformSharePct ?? 50))));
    const sellerSharePct = 100 - platformSharePct;

    const discountType = dto.discountType === 'FIXED' ? 'FIXED' : 'PERCENT';
    const discountValue = Math.round(Number(dto.discountValue ?? 0));
    if (discountValue <= 0 || (discountType === 'PERCENT' && discountValue > 80)) {
      throw new BadRequestException('Giá trị giảm không hợp lệ (1–80% hoặc > 0₫).');
    }

    const now = Date.now();
    const startsAt = dto.startsAt ? new Date(dto.startsAt) : new Date(now);
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : new Date(now + 14 * 86400_000);

    return this.runAdminTx(user, async (session) => {
      const id = randomUUID();
      const [created] = await platformVouchers.create(
        [
          {
            _id: id,
            code,
            title: (dto.title || `Ưu đãi ${code}`).trim().slice(0, 120),
            description: (dto.description || '').trim().slice(0, 240),
            campaignId: dto.campaignId || null,
            fundingType,
            platformSharePct,
            sellerSharePct,
            discountType,
            discountValue,
            maxDiscount:
              dto.maxDiscount && Number(dto.maxDiscount) > 0
                ? Math.round(Number(dto.maxDiscount))
                : null,
            minOrderValue: Math.max(0, Math.round(Number(dto.minOrderValue ?? 0))),
            applicableCategories: Array.isArray(dto.applicableCategories)
              ? dto.applicableCategories
              : [],
            totalBudgetCap:
              dto.totalBudgetCap && Number(dto.totalBudgetCap) > 0
                ? Math.round(Number(dto.totalBudgetCap))
                : null,
            spentPlatformSubsidy: 0,
            usageLimit: Math.max(1, Math.round(Number(dto.usageLimit ?? 200))),
            usedCount: 0,
            claimedByBuyerIds: [],
            startsAt,
            endsAt,
            isActive: dto.isActive ?? true,
            createdBy: user.sub,
          },
        ],
        { session },
      );

      await events.create(
        [
          {
            _id: randomUUID(),
            caseId: `platform-voucher:${id}`,
            actorId: user.sub,
            targetType: 'PLATFORM_VOUCHER',
            targetId: id,
            action: 'CREATE_PLATFORM_VOUCHER',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: {},
            after: { code, fundingType, platformSharePct, sellerSharePct, discountValue },
          },
        ],
        { session },
      );

      return this.serializeVoucher(created.toObject(), null);
    });
  }

  async updatePlatformVoucher(
    user: AuthenticatedUser,
    voucherId: string,
    dto: Partial<CreatePlatformVoucherDto>,
  ) {
    const { platformVouchers, events } = this.storage();
    return this.runAdminTx(user, async (session) => {
      const existing = await platformVouchers.findById(voucherId).session(session).lean();
      if (!existing) throw new NotFoundException('Không tìm thấy voucher toàn sàn.');

      const patch: Record<string, unknown> = {};
      if (typeof dto.isActive === 'boolean') patch.isActive = dto.isActive;
      if (typeof dto.title === 'string' && dto.title.trim()) patch.title = dto.title.trim();
      if (typeof dto.description === 'string') patch.description = dto.description.trim();
      if (typeof dto.usageLimit === 'number' && dto.usageLimit >= 1) {
        patch.usageLimit = Math.round(dto.usageLimit);
      }
      if (dto.totalBudgetCap !== undefined) {
        patch.totalBudgetCap =
          dto.totalBudgetCap && dto.totalBudgetCap > 0
            ? Math.round(dto.totalBudgetCap)
            : null;
      }
      if (dto.endsAt) patch.endsAt = new Date(dto.endsAt);

      const updated = await platformVouchers
        .findByIdAndUpdate(voucherId, { $set: patch }, { new: true, session })
        .lean();

      await events.create(
        [
          {
            _id: randomUUID(),
            caseId: `platform-voucher:${voucherId}`,
            actorId: user.sub,
            targetType: 'PLATFORM_VOUCHER',
            targetId: voucherId,
            action: 'UPDATE_PLATFORM_VOUCHER',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: { code: existing.code, isActive: existing.isActive, usageLimit: existing.usageLimit },
            after: { code: updated?.code, isActive: updated?.isActive, usageLimit: updated?.usageLimit },
          },
        ],
        { session },
      );

      return this.serializeVoucher(updated!, null);
    });
  }
}
