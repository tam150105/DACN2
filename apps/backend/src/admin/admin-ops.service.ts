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
import { SHOPEE_CATEGORY_TREE } from '../catalog/shopee-taxonomy.constant';
import { ProductCategory } from '../common/dto/sku-response.dto';
import { CategoryModel } from '../database/schemas/category.schema';
import {
  DEFAULT_CAMPAIGN_BANNER,
  DEFAULT_COMMISSION_RATES,
  DEFAULT_TOP_SLOGAN,
  DEFAULT_UI_THEME_PACK,
  ModerationAuditModel,
  ModerationCaseModel,
  PlatformSettingsModel,
} from '../database/schemas/moderation.schema';
import { OrderModel } from '../database/schemas/order.schema';
import {
  PlatformCampaignModel,
  PlatformVoucherModel,
} from '../database/schemas/platform-campaign.schema';
import { ProductModel } from '../database/schemas/product-variant.schema';
import { ReviewAnalysisModel } from '../database/schemas/review-analysis.schema';
import { ReviewModel } from '../database/schemas/review.schema';
import { ShopModel, UserModel } from '../database/schemas/user-shop.schema';
import { flagCleared, recalculateReviewSummary } from '../reviews/review-summary.persistence';
import {
  AuditEventDto,
  ModerationAction,
  PlatformCampaignBannerDto,
  PlatformCommissionRatesDto,
  PlatformTopSloganDto,
  PlatformUiThemePackDto,
  UiThemePackMode,
  REASON_CODES,
  ReasonCode,
  SHOP_BADGES,
  ShopBadgeType,
} from './admin.dto';
import { AdminService } from './admin.service';

function maskEmail(email: string): string {
  const [local, domain] = (email || '').split('@');
  if (!local || !domain) return '***';
  const keep = local.slice(0, Math.min(2, local.length));
  return `${keep}***@${domain}`;
}

function maskPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const clean = phone.replace(/\s+/g, '');
  if (clean.length < 6) return '***';
  return `${clean.slice(0, 3)}****${clean.slice(-3)}`;
}

function toSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

@Injectable()
export class AdminOpsService {
  constructor(
    private readonly adminService: AdminService,
    @Optional() @InjectModel(UserModel.name) private readonly users?: Model<UserModel>,
    @Optional() @InjectModel(ShopModel.name) private readonly shops?: Model<ShopModel>,
    @Optional() @InjectModel(ProductModel.name) private readonly products?: Model<ProductModel>,
    @Optional() @InjectModel(CategoryModel.name) private readonly categories?: Model<CategoryModel>,
    @Optional() @InjectModel(OrderModel.name) private readonly orders?: Model<OrderModel>,
    @Optional() @InjectModel(ReviewModel.name) private readonly reviews?: Model<ReviewModel>,
    @Optional() @InjectModel(ReviewAnalysisModel.name) private readonly analyses?: Model<ReviewAnalysisModel>,
    @Optional() @InjectModel(ModerationCaseModel.name) private readonly cases?: Model<ModerationCaseModel>,
    @Optional() @InjectModel(ModerationAuditModel.name) private readonly events?: Model<ModerationAuditModel>,
    @Optional() @InjectModel(PlatformSettingsModel.name) private readonly settings?: Model<PlatformSettingsModel>,
    @Optional() @InjectModel(PlatformCampaignModel.name) private readonly platformCampaigns?: Model<PlatformCampaignModel>,
    @Optional() @InjectModel(PlatformVoucherModel.name) private readonly platformVouchers?: Model<PlatformVoucherModel>,
  ) {}

  private storage() {
    const { users, shops, products, categories, orders, reviews, analyses, cases, events, settings } = this;
    if (!users || !shops || !products || !categories || !orders || !reviews || !analyses || !cases || !events || !settings) {
      throw new ServiceUnavailableException('Chức năng quản trị sàn yêu cầu kết nối MongoDB.');
    }
    return { users, shops, products, categories, orders, reviews, analyses, cases, events, settings };
  }

  private async runAdminTx<T>(user: AuthenticatedUser, work: (session: ClientSession) => Promise<T>): Promise<T> {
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

  private async getOrCreateSettings(): Promise<{
    campaignBanner: PlatformCampaignBannerDto;
    topSlogan: PlatformTopSloganDto;
    uiThemePack: PlatformUiThemePackDto;
    commissionRates: PlatformCommissionRatesDto;
    updatedAt: Date | null;
  }> {
    const { settings } = this.storage();
    const doc = await settings.findById('default').lean();
    if (!doc) {
      return {
        campaignBanner: { ...DEFAULT_CAMPAIGN_BANNER },
        topSlogan: { ...DEFAULT_TOP_SLOGAN },
        uiThemePack: { ...DEFAULT_UI_THEME_PACK },
        commissionRates: { ...DEFAULT_COMMISSION_RATES },
        updatedAt: null,
      };
    }
    return {
      campaignBanner: { ...DEFAULT_CAMPAIGN_BANNER, ...(doc.campaignBanner ?? {}) },
      topSlogan: { ...DEFAULT_TOP_SLOGAN, ...(doc.topSlogan ?? {}) },
      uiThemePack: { ...DEFAULT_UI_THEME_PACK, ...(doc.uiThemePack ?? {}) },
      commissionRates: { ...DEFAULT_COMMISSION_RATES, ...(doc.commissionRates ?? {}) },
      updatedAt: doc.updatedAt ?? null,
    };
  }

  // =========================================================================
  // 1. EXECUTIVE DASHBOARD + ENRICHED PLATFORM PULSE
  // =========================================================================
  async getOverview() {
    const { users, shops, products, orders, reviews, cases } = this.storage();
    const [pulse, settingsDoc, shopDocs, productDocs, orderDocs, userCounts, reviewFlags] =
      await Promise.all([
        this.adminService.pulse(),
        this.getOrCreateSettings(),
        shops.find({}, 'name logoUrl status adminRestricted badge').lean(),
        products.find({}, 'name shopId category status adminRestricted images reviewSummary').lean(),
        orders.find({ paymentMethod: { $ne: 'SEPAY_SANDBOX' } }, 'shopId shopName orderStatus paymentMethod paymentStatus goodsSubtotal shippingFee voucherDiscount grandTotal createdAt items.productId items.unitSellingPrice items.quantity').lean(),
        users.aggregate<{ _id: { role: string; status: string }; count: number }>([
          { $group: { _id: { role: '$role', status: '$status' }, count: { $sum: 1 } } },
        ]),
        reviews.find(
          { 'aiSummary.isSuspicious': true, isHiddenByAdmin: { $ne: true } },
          'productId shopId revision moderation aiSummary.isSuspicious',
        ).lean(),
      ]);

    const shopNameMap = new Map(shopDocs.map((s) => [String(s._id), { name: s.name, badge: s.badge ?? 'NONE', logoUrl: s.logoUrl ?? null }]));
    const productMap = new Map(productDocs.map((p) => [String(p._id), p]));

    const unresolvedReviewFlags = reviewFlags.filter((r) => !flagCleared(r));

    const validOrders = orderDocs.filter((o) => o.orderStatus !== 'CANCELLED');
    const completedOrders = orderDocs.filter((o) => o.orderStatus === 'COMPLETED');
    const cancelledOrders = orderDocs.filter((o) => o.orderStatus === 'CANCELLED');
    const totalGmvVnd = validOrders.reduce((s, o) => s + Number(o.grandTotal ?? 0), 0);
    const completedGmvVnd = completedOrders.reduce((s, o) => s + Number(o.grandTotal ?? 0), 0);
    const escrowGmvVnd = Math.max(0, totalGmvVnd - completedGmvVnd);

    const rates = settingsDoc.commissionRates;
    let estimatedPlatformFeeVnd = 0;
    const shopGmv = new Map<string, { shopId: string; shopName: string; badge: ShopBadgeType; gmvVnd: number; orderCount: number; completedCount: number; cancelledCount: number }>();

    for (const o of orderDocs) {
      const sId = String(o.shopId);
      const sMeta = shopNameMap.get(sId);
      const entry = shopGmv.get(sId) ?? {
        shopId: sId,
        shopName: sMeta?.name ?? o.shopName ?? sId,
        badge: (sMeta?.badge as ShopBadgeType) ?? 'NONE',
        gmvVnd: 0,
        orderCount: 0,
        completedCount: 0,
        cancelledCount: 0,
      };
      entry.orderCount += 1;
      if (o.orderStatus === 'CANCELLED') {
        entry.cancelledCount += 1;
      } else {
        entry.gmvVnd += Number(o.grandTotal ?? 0);
        if (o.orderStatus === 'COMPLETED') entry.completedCount += 1;
        // Commission by category
        const items = Array.isArray(o.items) ? o.items : [];
        let orderCommission = 0;
        for (const it of items) {
          const prod = productMap.get(String(it.productId));
          const cat: ProductCategory = (prod?.category as ProductCategory) ?? 'FASHION';
          const ratePct = rates[cat] ?? 8;
          const lineAmt = Number(it.unitSellingPrice ?? 0) * Number(it.quantity ?? 1);
          orderCommission += Math.round((lineAmt * ratePct) / 100);
        }
        estimatedPlatformFeeVnd += orderCommission;
      }
      shopGmv.set(sId, entry);
    }

    // 14-day revenue & order trend
    const now = new Date();
    const dayMs = 86400000;
    const since = new Date(+now - 14 * dayMs);
    const dailyRevenue = Array.from({ length: 14 }, (_, idx) => {
      const from = new Date(+since + idx * dayMs);
      const to = new Date(+from + dayMs);
      const bucket = validOrders.filter((o) => {
        const dt = new Date((o as unknown as { createdAt?: Date }).createdAt ?? 0);
        return dt >= from && (dt < to || (idx === 13 && +dt === +to));
      });
      return {
        from,
        to,
        orderCount: bucket.length,
        gmvVnd: bucket.reduce((s, o) => s + Number(o.grandTotal ?? 0), 0),
      };
    });

    let totalBuyers = 0;
    let totalSellers = 0;
    let bannedUsers = 0;
    for (const row of userCounts) {
      if (row._id.role === 'BUYER') totalBuyers += row.count;
      if (row._id.role === 'SELLER') totalSellers += row.count;
      if (row._id.status === 'BANNED') bannedUsers += row.count;
    }

    const activeShopsCount = shopDocs.filter((s) => s.status === 'ACTIVE' && s.adminRestricted !== true).length;
    const restrictedShopsCount = shopDocs.filter((s) => s.adminRestricted === true).length;
    const activeProductsCount = productDocs.filter((p) => p.status === 'ACTIVE' && p.adminRestricted !== true).length;
    const restrictedProductsCount = productDocs.filter((p) => p.adminRestricted === true).length;
    const openCasesCount = await cases.countDocuments({ status: 'OPEN' });

    const enrichedWarnings = pulse.warnings.map((w) => {
      if (w.targetType === 'SHOP') {
        const s = shopNameMap.get(w.targetId);
        return { ...w, targetName: s?.name ?? w.targetId, shopName: s?.name ?? null };
      }
      const p = productMap.get(w.targetId);
      const s = p ? shopNameMap.get(String(p.shopId)) : undefined;
      return {
        ...w,
        targetName: p?.name ?? w.targetId,
        shopName: s?.name ?? null,
      };
    });

    const enrichedTopCases = pulse.topCases.map((c) => {
      const s = shopNameMap.get(c.shopId);
      let targetName = c.targetId;
      if (c.targetType === 'SHOP') targetName = s?.name ?? c.targetId;
      else if (c.targetType === 'PRODUCT') targetName = productMap.get(c.targetId)?.name ?? c.targetId;
      else targetName = `Đánh giá #${c.targetId.slice(0, 8)}`;
      return { ...c, targetName, shopName: s?.name ?? c.shopId };
    });

    const topShops = [...shopGmv.values()]
      .sort((a, b) => b.gmvVnd - a.gmvVnd)
      .slice(0, 5);

    return {
      kpis: {
        totalGmvVnd,
        completedGmvVnd,
        escrowGmvVnd,
        estimatedPlatformFeeVnd,
        totalOrders: orderDocs.length,
        completedOrders: completedOrders.length,
        cancelledOrders: cancelledOrders.length,
        cancelRatePct: orderDocs.length > 0 ? Math.round((cancelledOrders.length / orderDocs.length) * 1000) / 10 : 0,
        totalShops: shopDocs.length,
        activeShops: activeShopsCount,
        restrictedShops: restrictedShopsCount,
        totalProducts: productDocs.length,
        activeProducts: activeProductsCount,
        restrictedProducts: restrictedProductsCount,
        totalBuyers,
        totalSellers,
        bannedUsers,
        openCases: openCasesCount,
        pendingFlaggedReviews: unresolvedReviewFlags.length,
      },
      dailyRevenue,
      topShops,
      campaignBannerEnabled: settingsDoc.campaignBanner.enabled,
      pulse: {
        ...pulse,
        topCases: enrichedTopCases,
        warnings: enrichedWarnings,
      },
    };
  }

  // =========================================================================
  // 2. SHOP GOVERNANCE (LIST, BADGE MALL/PREFERRED, 1-CLICK MODERATE)
  // =========================================================================
  async listShops(q?: string, statusFilter?: string) {
    const { shops, users, products, orders, reviews, cases } = this.storage();
    const [shopDocs, userDocs, prodDocs, orderDocs, revDocs, caseDocs] = await Promise.all([
      shops.find({}).sort({ createdAt: -1 }).lean(),
      users.find({ role: { $in: ['SELLER', 'ADMIN'] } }, 'fullName email status').lean(),
      products.find({}, 'shopId status adminRestricted').lean(),
      orders.find({}, 'shopId orderStatus grandTotal').lean(),
      reviews.find({ 'aiSummary.isSuspicious': true, isHiddenByAdmin: { $ne: true } }, 'shopId revision moderation aiSummary.isSuspicious').lean(),
      cases.find({ targetType: 'SHOP' }).sort({ updatedAt: -1 }).lean(),
    ]);

    const userMap = new Map(userDocs.map((u) => [String(u._id), u]));
    const kw = (q ?? '').trim().toLowerCase();

    const rows = shopDocs.map((shop) => {
      const shopId = String(shop._id);
      const owner = userMap.get(String(shop.ownerId));
      const shopProds = prodDocs.filter((p) => String(p.shopId) === shopId);
      const activeProds = shopProds.filter((p) => p.status === 'ACTIVE' && p.adminRestricted !== true);
      const shopOrders = orderDocs.filter((o) => String(o.shopId) === shopId);
      const validOrders = shopOrders.filter((o) => o.orderStatus !== 'CANCELLED');
      const cancelledOrders = shopOrders.filter((o) => o.orderStatus === 'CANCELLED');
      const gmvVnd = validOrders.reduce((s, o) => s + Number(o.grandTotal ?? 0), 0);
      const unresolvedFlagCount = revDocs.filter((r) => String(r.shopId) === shopId && !flagCleared(r)).length;
      const shopCases = caseDocs.filter((c) => c.targetId === shopId);
      const warnCount = shopCases.filter((c) => c.action === 'WARN').length;
      const restrictCount = shopCases.filter((c) => c.action === 'RESTRICT').length;
      const cancelRatePct = shopOrders.length > 0 ? Math.round((cancelledOrders.length / shopOrders.length) * 1000) / 10 : 0;
      const penaltyPoints = warnCount * 1 + restrictCount * 3 + (cancelRatePct >= 20 ? 2 : 0) + (unresolvedFlagCount >= 5 ? 1 : 0);
      const openCase = shopCases.find((c) => c.status === 'OPEN');

      return {
        id: shopId,
        name: shop.name,
        logoUrl: shop.logoUrl ?? null,
        badge: (shop.badge as ShopBadgeType) ?? 'NONE',
        sellerStatus: shop.status,
        adminRestricted: shop.adminRestricted === true,
        adminRestrictionCaseId: shop.adminRestrictionCaseId ?? null,
        openCaseId: openCase?._id ?? null,
        ownerName: owner?.fullName ?? 'Chủ shop',
        ownerEmailMasked: owner ? maskEmail(owner.email) : '***',
        ownerStatus: owner?.status ?? 'ACTIVE',
        productCount: shopProds.length,
        activeProductCount: activeProds.length,
        orderCount: shopOrders.length,
        cancelledOrderCount: cancelledOrders.length,
        cancelRatePct,
        gmvVnd,
        unresolvedFlagCount,
        penaltyPoints,
        voucherCount: Array.isArray(shop.vouchers) ? shop.vouchers.filter((v) => v?.isActive).length : 0,
        createdAt: (shop as unknown as { createdAt?: Date }).createdAt ?? null,
      };
    });

    return rows.filter((row) => {
      if (statusFilter === 'RESTRICTED' && !row.adminRestricted) return false;
      if (statusFilter === 'ACTIVE' && (row.adminRestricted || row.sellerStatus !== 'ACTIVE')) return false;
      if (statusFilter === 'MALL' && row.badge !== 'MALL') return false;
      if (statusFilter === 'PREFERRED' && row.badge !== 'PREFERRED') return false;
      if (statusFilter === 'FLAGGED' && row.unresolvedFlagCount === 0 && row.penaltyPoints === 0) return false;
      if (kw) {
        return (
          row.name.toLowerCase().includes(kw) ||
          row.ownerName.toLowerCase().includes(kw) ||
          row.id.toLowerCase().includes(kw)
        );
      }
      return true;
    });
  }

  async updateShopBadge(user: AuthenticatedUser, shopId: string, badge: ShopBadgeType) {
    if (!SHOP_BADGES.includes(badge)) {
      throw new BadRequestException('Huy hiệu shop không hợp lệ (NONE, MALL, PREFERRED).');
    }
    return this.runAdminTx(user, async (session) => {
      const { shops, events } = this.storage();
      const shop = await shops.findById(shopId, 'name badge').session(session).lean();
      if (!shop) throw new NotFoundException('Không tìm thấy gian hàng.');
      const beforeBadge = (shop.badge as ShopBadgeType) ?? 'NONE';
      await shops.updateOne({ _id: shopId }, { $set: { badge } }, { session });
      await events.create(
        [
          {
            caseId: `badge:${shopId}`,
            actorId: user.sub,
            targetType: 'SHOP',
            targetId: shopId,
            action: 'UPDATE_SHOP_BADGE',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: { badge: beforeBadge },
            after: { badge },
          },
        ],
        { session },
      );
      return { id: shopId, name: shop.name, badge };
    });
  }

  async moderateShopQuick(
    user: AuthenticatedUser,
    shopId: string,
    input: { action: 'WARN' | 'RESTRICT' | 'RESTORE_SALE'; reasonCode: ReasonCode },
  ) {
    if (!['WARN', 'RESTRICT', 'RESTORE_SALE'].includes(input?.action) || !REASON_CODES.includes(input?.reasonCode)) {
      throw new BadRequestException('Cần hành động (WARN, RESTRICT, RESTORE_SALE) và mã lý do hợp lệ.');
    }
    const { shops, cases } = this.storage();
    const shop = await shops.findById(shopId, 'adminRestricted adminRestrictionCaseId').lean();
    if (!shop) throw new NotFoundException('Không tìm thấy gian hàng.');

    if (input.action === 'RESTORE_SALE') {
      const caseId =
        shop.adminRestrictionCaseId ??
        (await cases.findOne({ targetType: 'SHOP', targetId: shopId, action: 'RESTRICT' }).sort({ updatedAt: -1 }).lean())?._id;
      if (!caseId) {
        const opened = await this.adminService.open(user, { targetType: 'SHOP', targetId: shopId, reasonCode: input.reasonCode });
        return this.adminService.decide(user, opened.id, { action: 'RESTORE_SALE', reasonCode: input.reasonCode });
      }
      return this.adminService.decide(user, caseId, { action: 'RESTORE_SALE', reasonCode: input.reasonCode });
    }

    const existingOpen = await cases.findOne({ targetType: 'SHOP', targetId: shopId, status: 'OPEN' }).lean();
    const caseId = existingOpen
      ? existingOpen._id
      : (await this.adminService.open(user, { targetType: 'SHOP', targetId: shopId, reasonCode: input.reasonCode })).id;
    return this.adminService.decide(user, caseId, { action: input.action, reasonCode: input.reasonCode });
  }

  // =========================================================================
  // 3A. GLOBAL PRODUCT MODERATION DIRECTORY
  // =========================================================================
  async listProducts(params: { q?: string; shopId?: string; category?: string; status?: string }) {
    const { products, shops, reviews, cases } = this.storage();
    const [prodDocs, shopDocs, revDocs, caseDocs] = await Promise.all([
      products.find({}).sort({ createdAt: -1 }).lean(),
      shops.find({}, 'name badge status adminRestricted').lean(),
      reviews.find({ 'aiSummary.isSuspicious': true, isHiddenByAdmin: { $ne: true } }, 'productId revision moderation aiSummary.isSuspicious').lean(),
      cases.find({ targetType: 'PRODUCT', status: 'OPEN' }, '_id targetId').lean(),
    ]);

    const shopMap = new Map(shopDocs.map((s) => [String(s._id), s]));
    const openCaseMap = new Map(caseDocs.map((c) => [c.targetId, c._id]));
    const flagCountMap = new Map<string, number>();
    for (const r of revDocs) {
      if (flagCleared(r)) continue;
      const pId = String(r.productId);
      flagCountMap.set(pId, (flagCountMap.get(pId) ?? 0) + 1);
    }

    const kw = (params.q ?? '').trim().toLowerCase();
    const rows = prodDocs.map((p) => {
      const id = String(p._id);
      const shop = shopMap.get(String(p.shopId));
      const variants = Array.isArray(p.variants) ? p.variants : [];
      const prices = variants.map((v) => Number(v.sellingPrice ?? 0)).filter((n) => n > 0);
      const totalStock = variants.reduce((s, v) => s + Number(v.stock ?? 0), 0);
      const rs = p.reviewSummary;
      return {
        id,
        name: p.name,
        imageUrl: Array.isArray(p.images) && p.images[0] ? p.images[0] : null,
        shopId: String(p.shopId),
        shopName: shop?.name ?? p.shopName,
        shopBadge: (shop?.badge as ShopBadgeType) ?? 'NONE',
        shopRestricted: shop?.adminRestricted === true,
        category: p.category,
        subCategory: p.subCategory ?? null,
        minPrice: prices.length ? Math.min(...prices) : 0,
        maxPrice: prices.length ? Math.max(...prices) : 0,
        totalStock,
        skuCount: variants.length,
        sellerStatus: p.status,
        adminRestricted: p.adminRestricted === true,
        adminRestrictionCaseId: p.adminRestrictionCaseId ?? null,
        openCaseId: openCaseMap.get(id) ?? null,
        reviewCount: rs?.reviewCount ?? 0,
        trustWeightedRating: rs?.trustWeightedRating ?? rs?.avgRating ?? 0,
        trustScorePercent: rs?.trustScorePercent ?? 100,
        unresolvedFlagCount: flagCountMap.get(id) ?? 0,
      };
    });

    return rows.filter((row) => {
      if (params.shopId && row.shopId !== params.shopId) return false;
      if (params.category && params.category !== 'ALL' && row.category !== params.category) return false;
      if (params.status === 'RESTRICTED' && !row.adminRestricted) return false;
      if (params.status === 'SELLER_HIDDEN' && row.sellerStatus !== 'INACTIVE') return false;
      if (params.status === 'ACTIVE' && (row.adminRestricted || row.shopRestricted || row.sellerStatus !== 'ACTIVE')) return false;
      if (params.status === 'FLAGGED' && row.unresolvedFlagCount === 0) return false;
      if (kw) {
        return (
          row.name.toLowerCase().includes(kw) ||
          row.shopName.toLowerCase().includes(kw) ||
          row.id.toLowerCase().includes(kw) ||
          (row.subCategory ?? '').toLowerCase().includes(kw)
        );
      }
      return true;
    });
  }

  async moderateProductQuick(
    user: AuthenticatedUser,
    productId: string,
    input: { action: 'WARN' | 'RESTRICT' | 'RESTORE_SALE'; reasonCode: ReasonCode },
  ) {
    if (!['WARN', 'RESTRICT', 'RESTORE_SALE'].includes(input?.action) || !REASON_CODES.includes(input?.reasonCode)) {
      throw new BadRequestException('Cần hành động (WARN, RESTRICT, RESTORE_SALE) và mã lý do hợp lệ.');
    }
    const { products, cases } = this.storage();
    const product = await products.findById(productId, 'adminRestricted adminRestrictionCaseId').lean();
    if (!product) throw new NotFoundException('Không tìm thấy sản phẩm.');

    if (input.action === 'RESTORE_SALE') {
      const caseId =
        product.adminRestrictionCaseId ??
        (await cases.findOne({ targetType: 'PRODUCT', targetId: productId, action: 'RESTRICT' }).sort({ updatedAt: -1 }).lean())?._id;
      if (!caseId) {
        const opened = await this.adminService.open(user, { targetType: 'PRODUCT', targetId: productId, reasonCode: input.reasonCode });
        return this.adminService.decide(user, opened.id, { action: 'RESTORE_SALE', reasonCode: input.reasonCode });
      }
      return this.adminService.decide(user, caseId, { action: 'RESTORE_SALE', reasonCode: input.reasonCode });
    }

    const existingOpen = await cases.findOne({ targetType: 'PRODUCT', targetId: productId, status: 'OPEN' }).lean();
    const caseId = existingOpen
      ? existingOpen._id
      : (await this.adminService.open(user, { targetType: 'PRODUCT', targetId: productId, reasonCode: input.reasonCode })).id;
    return this.adminService.decide(user, caseId, { action: input.action, reasonCode: input.reasonCode });
  }

  // =========================================================================
  // 3B. CATEGORY TREE MANAGEMENT (MONGODB REAL PERSISTENCE)
  // =========================================================================
  private async ensureSeededCategories() {
    const { categories } = this.storage();
    const count = await categories.countDocuments({});
    if (count > 0) return;
    await categories.insertMany(
      SHOPEE_CATEGORY_TREE.map((node) => ({
        _id: node.slug,
        slug: node.slug,
        name: node.name,
        aiCategory: node.aiCategory,
        aiCategories: node.aiCategories,
        targetGender: node.targetGender,
        order: node.order,
        subCategories: node.subCategories.map((s) => ({ slug: s.slug, name: s.name })),
      })),
    );
  }

  async listCategories() {
    await this.ensureSeededCategories();
    const { categories, products } = this.storage();
    const [catDocs, prodDocs] = await Promise.all([
      categories.find({}).sort({ order: 1 }).lean(),
      products.find({}, 'category targetGender subCategory status adminRestricted').lean(),
    ]);

    return catDocs.map((node) => {
      const aiCats = Array.isArray(node.aiCategories) && node.aiCategories.length > 0 ? node.aiCategories : [node.aiCategory];
      const matching = prodDocs.filter((p) => aiCats.includes(p.category));
      return {
        slug: node.slug,
        name: node.name,
        aiCategory: node.aiCategory,
        aiCategories: aiCats,
        targetGender: node.targetGender,
        order: node.order,
        productCount: matching.length,
        subCategories: (node.subCategories ?? []).map((sub) => ({
          slug: sub.slug,
          name: sub.name,
          productCount: matching.filter(
            (p) => (p.subCategory ?? '').trim().toLowerCase() === sub.name.trim().toLowerCase(),
          ).length,
        })),
      };
    });
  }

  async addSubCategory(user: AuthenticatedUser, categorySlug: string, name: string) {
    await this.ensureSeededCategories();
    const cleanName = (name ?? '').trim();
    if (cleanName.length < 2 || cleanName.length > 60) {
      throw new BadRequestException('Tên danh mục con phải từ 2 đến 60 ký tự.');
    }
    const subSlug = toSlug(cleanName);
    if (!subSlug) throw new BadRequestException('Tên danh mục con không hợp lệ.');

    return this.runAdminTx(user, async (session) => {
      const { categories, events } = this.storage();
      const cat = await categories.findOne({ slug: categorySlug }).session(session).lean();
      if (!cat) throw new NotFoundException('Không tìm thấy danh mục cha.');
      const existing = cat.subCategories ?? [];
      if (existing.some((s) => s.slug === subSlug || s.name.toLowerCase() === cleanName.toLowerCase())) {
        throw new ConflictException('Danh mục con này đã tồn tại.');
      }
      const nextSubs = [...existing, { slug: subSlug, name: cleanName }];
      await categories.updateOne({ slug: categorySlug }, { $set: { subCategories: nextSubs } }, { session });
      await events.create(
        [
          {
            caseId: `category:${categorySlug}`,
            actorId: user.sub,
            targetType: 'CATEGORY',
            targetId: `${categorySlug}/${subSlug}`,
            action: 'UPDATE_CATEGORY',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: { subCategoryCount: existing.length },
            after: { subCategoryCount: nextSubs.length, added: cleanName },
          },
        ],
        { session },
      );
      return this.listCategories();
    });
  }

  async removeSubCategory(user: AuthenticatedUser, categorySlug: string, subSlug: string) {
    await this.ensureSeededCategories();
    return this.runAdminTx(user, async (session) => {
      const { categories, events } = this.storage();
      const cat = await categories.findOne({ slug: categorySlug }).session(session).lean();
      if (!cat) throw new NotFoundException('Không tìm thấy danh mục cha.');
      const existing = cat.subCategories ?? [];
      const removed = existing.find((s) => s.slug === subSlug);
      if (!removed) throw new NotFoundException('Không tìm thấy danh mục con.');
      const nextSubs = existing.filter((s) => s.slug !== subSlug);
      await categories.updateOne({ slug: categorySlug }, { $set: { subCategories: nextSubs } }, { session });
      await events.create(
        [
          {
            caseId: `category:${categorySlug}`,
            actorId: user.sub,
            targetType: 'CATEGORY',
            targetId: `${categorySlug}/${subSlug}`,
            action: 'UPDATE_CATEGORY',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: { subCategoryCount: existing.length, removed: removed.name },
            after: { subCategoryCount: nextSubs.length },
          },
        ],
        { session },
      );
      return this.listCategories();
    });
  }

  // =========================================================================
  // 4. REAL REVIEW MODERATION QUEUE (55+ AI-FLAGGED REVIEWS, 1-CLICK ACTION)
  // =========================================================================
  async listReviewQueue(filter = 'FLAGGED_PENDING', q?: string) {
    const { reviews, analyses, products, shops, orders, cases } = this.storage();
    const query: Record<string, unknown> = {};
    if (filter === 'FLAGGED_PENDING') {
      query['aiSummary.isSuspicious'] = true;
      query.isHiddenByAdmin = { $ne: true };
    } else if (filter === 'HIDDEN') {
      query.isHiddenByAdmin = true;
    } else if (filter === 'CLEARED') {
      query['moderation.clearedFlag'] = true;
      query.isHiddenByAdmin = { $ne: true };
    }

    const revDocs = await reviews
      .find(
        query,
        '_id productId shopId orderId orderItemId buyerId source rating content revision isHiddenByAdmin aiSummary moderation createdAt updatedAt',
      )
      .sort({ createdAt: -1 })
      .limit(120)
      .lean();

    const filteredRevs =
      filter === 'FLAGGED_PENDING'
        ? revDocs.filter((r) => !flagCleared(r))
        : revDocs;

    const revIds = filteredRevs.map((r) => String(r._id));
    const prodIds = [...new Set(filteredRevs.map((r) => String(r.productId)))];
    const shopIds = [...new Set(filteredRevs.map((r) => String(r.shopId)))];
    const orderIds = [...new Set(filteredRevs.map((r) => r.orderId).filter(Boolean))];

    const [analysisDocs, prodDocs, shopDocs, orderDocs, caseDocs] = await Promise.all([
      analyses.find({ reviewId: { $in: revIds }, isLatest: true }, 'reviewId revision status modelVersion isSuspicious trustSignals aspects suspicionReasons').lean(),
      products.find({ _id: { $in: prodIds } }, 'name images category shopId').lean(),
      shops.find({ _id: { $in: shopIds } }, 'name badge').lean(),
      orders.find({ _id: { $in: orderIds } }, '_id orderStatus shopId buyerId items.orderItemId items.productId').lean(),
      cases.find({ targetType: 'REVIEW', targetId: { $in: revIds } }, '_id targetId status action').sort({ updatedAt: -1 }).lean(),
    ]);

    const analysisMap = new Map(analysisDocs.map((a) => [`${a.reviewId}:${a.revision}`, a]));
    const prodMap = new Map(prodDocs.map((p) => [String(p._id), p]));
    const shopMap = new Map(shopDocs.map((s) => [String(s._id), s]));
    const orderMap = new Map(orderDocs.map((o) => [String(o._id), o]));
    const caseMap = new Map<string, { id: string; status: string; action: string | null }>();
    for (const c of caseDocs) {
      if (!caseMap.has(c.targetId)) caseMap.set(c.targetId, { id: c._id, status: c.status, action: c.action ?? null });
    }

    const kw = (q ?? '').trim().toLowerCase();

    const items = filteredRevs.map((r) => {
      const reviewId = String(r._id);
      const revNum = Number(r.revision ?? 1);
      const analysis = analysisMap.get(`${reviewId}:${revNum}`);
      const prod = prodMap.get(String(r.productId));
      const shop = shopMap.get(String(r.shopId));

      // Compute purchase verification WITHOUT leaking buyerId/orderId/PII (BR-CAT-02)
      let verification: 'VERIFIED' | 'IMPORTED' | 'SEEDED' | 'UNVERIFIED' = 'UNVERIFIED';
      let orderStatus: string | null = null;
      if (r.source === 'CSV_IMPORT') verification = 'IMPORTED';
      else if (r.source === 'SEED') verification = 'SEEDED';
      else if (r.source === 'VERIFIED_PURCHASE' && r.orderId) {
        const ord = orderMap.get(String(r.orderId));
        const matched =
          ord &&
          String(ord.shopId) === String(r.shopId) &&
          String(ord.buyerId) === String(r.buyerId) &&
          (ord.items ?? []).some(
            (it) => it.orderItemId === r.orderItemId && String(it.productId) === String(r.productId),
          );
        if (matched) {
          orderStatus = ord.orderStatus ?? null;
          verification = orderStatus === 'COMPLETED' ? 'VERIFIED' : 'UNVERIFIED';
        }
      }

      const spamProb =
        typeof analysis?.trustSignals?.spamProb === 'number'
          ? analysis.trustSignals.spamProb
          : r.aiSummary?.isSuspicious
            ? Math.max(0.55, 1 - Number(r.aiSummary?.credibilityWeight ?? 0.3))
            : null;
      const suspicionScore = spamProb !== null ? Math.round(spamProb * 10000) / 100 : null;
      const isSuspicious = typeof analysis?.isSuspicious === 'boolean' ? analysis.isSuspicious : r.aiSummary?.isSuspicious ?? null;
      const priority: 'HIGH' | 'MEDIUM' | 'LOW' | null =
        isSuspicious === true
          ? (suspicionScore ?? 0) >= 80
            ? 'HIGH'
            : 'MEDIUM'
          : isSuspicious === false
            ? 'LOW'
            : null;

      const aspects =
        analysis?.aspects?.length
          ? analysis.aspects.map((a) => ({ aspect: a.aspect, sentiment: a.sentiment, confidence: a.confidence ?? null }))
          : (r.aiSummary?.aspects ?? []).map((a) => ({ aspect: a.aspect, sentiment: a.sentiment, confidence: null }));

      const linkedCase = caseMap.get(reviewId) ?? null;

      return {
        reviewId,
        productId: String(r.productId),
        productName: prod?.name ?? String(r.productId),
        productImage: Array.isArray(prod?.images) && prod.images[0] ? prod.images[0] : null,
        category: prod?.category ?? null,
        shopId: String(r.shopId),
        shopName: shop?.name ?? String(r.shopId),
        rating: Number(r.rating ?? 0),
        content: r.content ?? '',
        revision: revNum,
        isHiddenByAdmin: r.isHiddenByAdmin === true,
        flagCleared: flagCleared(r),
        priority,
        suspicionScore,
        credibilityWeight: typeof r.aiSummary?.credibilityWeight === 'number' ? r.aiSummary.credibilityWeight : null,
        purchase: {
          source: r.source ?? null,
          verification,
          orderStatus,
        },
        analysis: {
          status: analysis?.status ?? r.aiSummary?.status ?? 'UNAVAILABLE',
          modelVersion: analysis?.modelVersion ?? r.aiSummary?.modelVersion ?? null,
          isSuspicious,
          suspicionReasons: analysis?.suspicionReasons?.length ? analysis.suspicionReasons : r.aiSummary?.suspicionReasons ?? [],
          aspects,
          trustSignals: analysis?.trustSignals ?? null,
        },
        moderation: r.moderation ?? null,
        linkedCase,
        createdAt: (r as unknown as { createdAt?: Date }).createdAt ?? null,
      };
    });

    const priorityRank = { HIGH: 3, MEDIUM: 2, LOW: 1 };
    const filtered = items
      .filter((it) => {
        if (!kw) return true;
        return (
          it.productName.toLowerCase().includes(kw) ||
          it.shopName.toLowerCase().includes(kw) ||
          it.content.toLowerCase().includes(kw) ||
          it.reviewId.toLowerCase().includes(kw)
        );
      })
      .sort((a, b) => {
        const pa = a.priority ? priorityRank[a.priority] : 0;
        const pb = b.priority ? priorityRank[b.priority] : 0;
        if (pb !== pa) return pb - pa;
        return (b.suspicionScore ?? 0) - (a.suspicionScore ?? 0);
      });

    return filtered;
  }

  async moderateReviewQuick(
    user: AuthenticatedUser,
    reviewId: string,
    input: { action: 'CLEAR_FLAG' | 'HIDE_REVIEW' | 'RESTORE_REVIEW'; reasonCode: ReasonCode; expectedRevision: number },
  ) {
    if (!['CLEAR_FLAG', 'HIDE_REVIEW', 'RESTORE_REVIEW'].includes(input?.action) || !REASON_CODES.includes(input?.reasonCode)) {
      throw new BadRequestException('Cần hành động duyệt review và mã lý do hợp lệ.');
    }
    if (!Number.isInteger(input.expectedRevision) || input.expectedRevision < 1) {
      throw new BadRequestException('Cần expectedRevision hợp lệ của bằng chứng đang xem.');
    }

    return this.runAdminTx(user, async (session) => {
      const { reviews, products, analyses, cases, events } = this.storage();
      const review = await reviews.findById(reviewId).session(session).lean();
      if (!review) throw new NotFoundException('Không tìm thấy đánh giá.');
      if (review.revision !== input.expectedRevision) {
        throw new ConflictException('Phiên bản đánh giá đã thay đổi. Hãy tải lại bằng chứng.');
      }

      const hidden = review.isHiddenByAdmin === true;
      const { action, reasonCode } = input;
      if (
        (action === 'CLEAR_FLAG' && (!review.aiSummary?.isSuspicious || flagCleared(review))) ||
        (action === 'HIDE_REVIEW' && hidden) ||
        (action === 'RESTORE_REVIEW' && !hidden)
      ) {
        throw new ConflictException('Trạng thái kiểm duyệt của đánh giá đã thay đổi. Hãy tải lại.');
      }

      // Reuse open case or create/update a moderation case in the same transaction
      let caseRow = await cases
        .findOne({ targetType: 'REVIEW', targetId: reviewId, status: 'OPEN' })
        .session(session)
        .lean();
      const now = new Date();
      let caseId: string;
      let prevCaseStatus: string | null = null;
      if (caseRow) {
        caseId = caseRow._id;
        prevCaseStatus = caseRow.status;
      } else if (action === 'RESTORE_REVIEW' && review.moderation?.hiddenByCaseId) {
        caseId = review.moderation.hiddenByCaseId;
        prevCaseStatus = 'RESOLVED';
      } else {
        const [created] = await cases.create(
          [
            {
              targetType: 'REVIEW',
              targetId: reviewId,
              shopId: review.shopId,
              status: 'RESOLVED',
              source: review.aiSummary?.isSuspicious ? 'AI' : 'ADMIN',
              reasonCode,
              action,
              reviewRevision: review.revision,
            },
          ],
          { session },
        );
        caseId = created._id;
      }

      const nextReviewState = {
        isHiddenByAdmin: action === 'HIDE_REVIEW' || (hidden && action !== 'RESTORE_REVIEW'),
        moderation: {
          action,
          revision: review.revision,
          clearedFlag: action === 'CLEAR_FLAG' || flagCleared(review),
          hiddenByCaseId:
            action === 'HIDE_REVIEW'
              ? caseId
              : action === 'RESTORE_REVIEW'
                ? null
                : review.moderation?.hiddenByCaseId ?? null,
        },
      };

      const upd = await reviews.updateOne(
        { _id: reviewId, revision: input.expectedRevision },
        { $set: nextReviewState },
        { session },
      );
      if (!upd.matchedCount) {
        throw new ConflictException('Phiên bản đánh giá đã thay đổi trong lúc duyệt.');
      }

      await cases.updateOne(
        { _id: caseId },
        { $set: { status: 'RESOLVED', action, reasonCode, reviewRevision: review.revision, updatedAt: now } },
        { session },
      );

      await recalculateReviewSummary(products, reviews, analyses, review.productId, session);

      await events.create(
        [
          {
            caseId,
            actorId: user.sub,
            targetType: 'REVIEW',
            targetId: reviewId,
            action,
            reasonCode,
            occurredAt: now,
            before: {
              status: prevCaseStatus,
              revision: review.revision,
              isHiddenByAdmin: hidden,
              moderation: review.moderation ?? null,
            },
            after: {
              status: 'RESOLVED',
              revision: review.revision,
              ...nextReviewState,
            },
          },
        ],
        { session },
      );

      return { reviewId, caseId, action, reasonCode, revision: review.revision, ...nextReviewState };
    });
  }

  // =========================================================================
  // 5. PLATFORM ORDERS MONITORING (READ-ONLY PER PB-11, PII-MASKED)
  // =========================================================================
  async listOrders(params: { status?: string; paymentMethod?: string; shopId?: string; q?: string }) {
    const { orders } = this.storage();
    const docs = await orders.find({}).sort({ createdAt: -1 }).limit(150).lean();
    const kw = (params.q ?? '').trim().toLowerCase();

    const mapped = docs.map((o) => {
      const items = Array.isArray(o.items) ? o.items : [];
      return {
        id: String(o._id),
        orderCode: o.orderCode,
        shopId: String(o.shopId),
        shopName: o.shopName,
        orderStatus: o.orderStatus,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        shippingChannel: o.shippingChannel,
        destinationProvince: o.shippingAddress?.province ?? '—',
        buyerAlias: o.shippingAddress?.fullName
          ? `${o.shippingAddress.fullName.slice(0, 2)}***`
          : 'Khách hàng',
        itemCount: items.reduce((s, i) => s + Number(i.quantity ?? 1), 0),
        firstProductName: items[0]?.productName ?? 'Sản phẩm',
        goodsSubtotal: Number(o.goodsSubtotal ?? 0),
        shippingFee: Number(o.shippingFee ?? 0),
        voucherDiscount: Number(o.voucherDiscount ?? 0),
        grandTotal: Number(o.grandTotal ?? 0),
        createdAt: (o as unknown as { createdAt?: Date }).createdAt ?? null,
      };
    });

    const filtered = mapped.filter((o) => {
      if (params.status && params.status !== 'ALL' && o.orderStatus !== params.status) return false;
      if (params.paymentMethod && params.paymentMethod !== 'ALL' && o.paymentMethod !== params.paymentMethod) return false;
      if (params.shopId && o.shopId !== params.shopId) return false;
      if (kw) {
        return (
          o.orderCode.toLowerCase().includes(kw) ||
          o.shopName.toLowerCase().includes(kw) ||
          o.firstProductName.toLowerCase().includes(kw) ||
          o.destinationProvince.toLowerCase().includes(kw)
        );
      }
      return true;
    });

    const summary = {
      totalOrders: mapped.length,
      gmvVnd: mapped.filter((o) => o.orderStatus !== 'CANCELLED').reduce((s, o) => s + o.grandTotal, 0),
      pendingCount: mapped.filter((o) => o.orderStatus === 'PENDING_CONFIRM').length,
      shippingCount: mapped.filter((o) => o.orderStatus === 'SHIPPING' || o.orderStatus === 'CONFIRMED').length,
      completedCount: mapped.filter((o) => o.orderStatus === 'COMPLETED').length,
      cancelledCount: mapped.filter((o) => o.orderStatus === 'CANCELLED').length,
      codCount: mapped.filter((o) => o.paymentMethod === 'COD').length,
      vnpayCount: mapped.filter((o) => o.paymentMethod === 'VNPAY_SANDBOX').length,
    };

    return { summary, items: filtered };
  }

  // =========================================================================
  // 6. USER MANAGEMENT (MASKED PII, BAN / UNBAN WITH AUDIT LOG)
  // =========================================================================
  async listUsers(params: { role?: string; status?: string; q?: string }) {
    const { users, shops, orders } = this.storage();
    const [userDocs, shopDocs, orderDocs] = await Promise.all([
      users.find({}, 'email fullName phone role status createdAt').sort({ createdAt: -1 }).lean(),
      shops.find({}, 'ownerId name badge adminRestricted').lean(),
      orders.find({}, 'buyerId orderStatus grandTotal').lean(),
    ]);

    const shopByOwner = new Map(shopDocs.map((s) => [String(s.ownerId), s]));
    const orderStatsByBuyer = new Map<string, { count: number; spentVnd: number }>();
    for (const o of orderDocs) {
      const bId = String(o.buyerId);
      const st = orderStatsByBuyer.get(bId) ?? { count: 0, spentVnd: 0 };
      st.count += 1;
      if (o.orderStatus !== 'CANCELLED') st.spentVnd += Number(o.grandTotal ?? 0);
      orderStatsByBuyer.set(bId, st);
    }

    const kw = (params.q ?? '').trim().toLowerCase();
    const rows = userDocs.map((u) => {
      const id = String(u._id);
      const ownedShop = shopByOwner.get(id);
      const stats = orderStatsByBuyer.get(id) ?? { count: 0, spentVnd: 0 };
      return {
        id,
        fullName: u.fullName,
        emailMasked: maskEmail(u.email),
        phoneMasked: maskPhone(u.phone),
        role: u.role,
        status: u.status ?? 'ACTIVE',
        shopId: ownedShop ? String(ownedShop._id) : null,
        shopName: ownedShop?.name ?? null,
        orderCount: stats.count,
        totalSpentVnd: stats.spentVnd,
        createdAt: (u as unknown as { createdAt?: Date }).createdAt ?? null,
      };
    });

    return rows.filter((r) => {
      if (params.role && params.role !== 'ALL' && r.role !== params.role) return false;
      if (params.status && params.status !== 'ALL' && r.status !== params.status) return false;
      if (kw) {
        return (
          r.fullName.toLowerCase().includes(kw) ||
          r.emailMasked.toLowerCase().includes(kw) ||
          (r.shopName ?? '').toLowerCase().includes(kw) ||
          r.id.toLowerCase().includes(kw)
        );
      }
      return true;
    });
  }

  async updateUserStatus(
    user: AuthenticatedUser,
    targetUserId: string,
    input: { status: 'ACTIVE' | 'BANNED'; reasonCode: ReasonCode },
  ) {
    if (!['ACTIVE', 'BANNED'].includes(input?.status) || !REASON_CODES.includes(input?.reasonCode)) {
      throw new BadRequestException('Trạng thái (ACTIVE/BANNED) hoặc mã lý do không hợp lệ.');
    }
    if (targetUserId === user.sub) {
      throw new BadRequestException('Không thể tự khóa tài khoản Quản trị viên đang đăng nhập.');
    }

    return this.runAdminTx(user, async (session) => {
      const { users, events } = this.storage();
      const target = await users.findById(targetUserId, 'fullName role status').session(session).lean();
      if (!target) throw new NotFoundException('Không tìm thấy tài khoản.');
      if (target.role === 'ADMIN') {
        throw new ForbiddenException('Không được thay đổi trạng thái tài khoản Quản trị viên khác.');
      }
      const beforeStatus = target.status ?? 'ACTIVE';
      if (beforeStatus === input.status) {
        return { id: targetUserId, status: beforeStatus };
      }
      await users.updateOne({ _id: targetUserId }, { $set: { status: input.status } }, { session });
      await events.create(
        [
          {
            caseId: `user:${targetUserId}`,
            actorId: user.sub,
            targetType: 'USER',
            targetId: targetUserId,
            action: input.status === 'BANNED' ? 'BAN_USER' : 'UNBAN_USER',
            reasonCode: input.reasonCode,
            occurredAt: new Date(),
            before: { status: beforeStatus, role: target.role },
            after: { status: input.status, role: target.role },
          },
        ],
        { session },
      );
      return { id: targetUserId, fullName: target.fullName, status: input.status };
    });
  }

  // =========================================================================
  // 7. PLATFORM MARKETING (LIVE CAMPAIGN BANNER + ALL SHOP VOUCHERS)
  // =========================================================================
  async getMarketing() {
    const { shops } = this.storage();
    const [settingsDoc, shopDocs] = await Promise.all([
      this.getOrCreateSettings(),
      shops.find({}, 'name badge status adminRestricted vouchers').lean(),
    ]);

    const vouchers: Array<{
      shopId: string;
      shopName: string;
      shopBadge: ShopBadgeType;
      shopRestricted: boolean;
      code: string;
      title: string;
      discountType: string;
      discountValue: number;
      maxDiscount: number | null;
      minOrderValue: number;
      isActive: boolean;
    }> = [];

    for (const s of shopDocs) {
      for (const v of s.vouchers ?? []) {
        if (!v) continue;
        vouchers.push({
          shopId: String(s._id),
          shopName: s.name,
          shopBadge: (s.badge as ShopBadgeType) ?? 'NONE',
          shopRestricted: s.adminRestricted === true,
          code: v.code,
          title: v.title,
          discountType: v.discountType,
          discountValue: Number(v.discountValue ?? 0),
          maxDiscount: typeof v.maxDiscount === 'number' ? v.maxDiscount : null,
          minOrderValue: Number(v.minOrderValue ?? 0),
          isActive: v.isActive === true,
        });
      }
    }

    return {
      campaignBanner: settingsDoc.campaignBanner,
      topSlogan: settingsDoc.topSlogan,
      uiThemePack: settingsDoc.uiThemePack,
      updatedAt: settingsDoc.updatedAt,
      shopVouchers: vouchers,
    };
  }

  async updateUiThemePack(user: AuthenticatedUser, input: Partial<PlatformUiThemePackDto>) {
    return this.runAdminTx(user, async (session) => {
      const { settings, events } = this.storage();
      const prevDoc = await settings.findById('default').session(session).lean();
      const before: PlatformUiThemePackDto = {
        ...DEFAULT_UI_THEME_PACK,
        ...(prevDoc?.uiThemePack ?? {}),
      };
      const rawPack = String(input.pack ?? before.pack).trim().toUpperCase();
      const pack: UiThemePackMode =
        rawPack === 'META_2026' || rawPack === 'CHRISTMAS_2026' ? rawPack : before.pack;
      const next: PlatformUiThemePackDto = {
        pack,
        snowfallEnabled:
          input.snowfallEnabled !== undefined
            ? Boolean(input.snowfallEnabled)
            : pack === 'CHRISTMAS_2026'
              ? before.snowfallEnabled
              : false,
      };
      await settings.updateOne(
        { _id: 'default' },
        {
          $set: { uiThemePack: next },
          $setOnInsert: {
            campaignBanner: { ...DEFAULT_CAMPAIGN_BANNER },
            topSlogan: { ...DEFAULT_TOP_SLOGAN },
            commissionRates: { ...DEFAULT_COMMISSION_RATES },
          },
        },
        { session, upsert: true },
      );
      await events.create(
        [
          {
            caseId: 'platform:ui-theme-pack',
            actorId: user.sub,
            targetType: 'PLATFORM',
            targetId: 'ui-theme-pack',
            action: 'UPDATE_UI_THEME_PACK',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: { pack: before.pack, snowfallEnabled: before.snowfallEnabled },
            after: { pack: next.pack, snowfallEnabled: next.snowfallEnabled },
          },
        ],
        { session },
      );
      return next;
    });
  }

  async updateTopSlogan(user: AuthenticatedUser, input: Partial<PlatformTopSloganDto>) {
    return this.runAdminTx(user, async (session) => {
      const { settings, events } = this.storage();
      const prevDoc = await settings.findById('default').session(session).lean();
      const before = { ...DEFAULT_TOP_SLOGAN, ...(prevDoc?.topSlogan ?? {}) };
      const rawSpeed = Number(input.speedSeconds ?? before.speedSeconds);
      const speedSeconds = Number.isFinite(rawSpeed) ? Math.min(60, Math.max(8, Math.round(rawSpeed))) : before.speedSeconds;
      const safeColor = (val: unknown, fallback: string) => {
        const str = String(val ?? '').trim();
        return /^#[0-9a-fA-F]{3,8}$/.test(str) ? str : fallback;
      };
      const next: PlatformTopSloganDto = {
        enabled: input.enabled !== undefined ? Boolean(input.enabled) : before.enabled,
        text: String(input.text ?? before.text).trim().slice(0, 320) || before.text,
        linkUrl: String(input.linkUrl ?? before.linkUrl).trim().slice(0, 180),
        bgColor: safeColor(input.bgColor, before.bgColor),
        textColor: safeColor(input.textColor, before.textColor),
        speedSeconds,
      };
      await settings.updateOne(
        { _id: 'default' },
        {
          $set: { topSlogan: next },
          $setOnInsert: {
            campaignBanner: { ...DEFAULT_CAMPAIGN_BANNER },
            commissionRates: { ...DEFAULT_COMMISSION_RATES },
          },
        },
        { session, upsert: true },
      );
      await events.create(
        [
          {
            caseId: 'platform:top-slogan',
            actorId: user.sub,
            targetType: 'PLATFORM',
            targetId: 'top-slogan',
            action: 'UPDATE_TOP_SLOGAN',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: { enabled: before.enabled, text: before.text },
            after: { enabled: next.enabled, text: next.text },
          },
        ],
        { session },
      );
      return next;
    });
  }

  async updateCampaignBanner(user: AuthenticatedUser, input: Partial<PlatformCampaignBannerDto>) {
    return this.runAdminTx(user, async (session) => {
      const { settings, events } = this.storage();
      const prevDoc = await settings.findById('default').session(session).lean();
      const before = { ...DEFAULT_CAMPAIGN_BANNER, ...(prevDoc?.campaignBanner ?? {}) };
      const next: PlatformCampaignBannerDto = {
        enabled: Boolean(input.enabled),
        badgeText: String(input.badgeText ?? before.badgeText).trim().slice(0, 40) || 'CHIẾN DỊCH SÀN',
        title: String(input.title ?? before.title).trim().slice(0, 140) || before.title,
        subtitle: String(input.subtitle ?? before.subtitle).trim().slice(0, 220),
        ctaLabel: String(input.ctaLabel ?? before.ctaLabel).trim().slice(0, 40) || 'Khám phá ngay',
        ctaUrl: String(input.ctaUrl ?? before.ctaUrl).trim().slice(0, 160) || '/account?tab=vouchers',
        startsAt: input.startsAt ?? null,
        endsAt: input.endsAt ?? null,
      };
      await settings.updateOne(
        { _id: 'default' },
        { $set: { campaignBanner: next }, $setOnInsert: { commissionRates: { ...DEFAULT_COMMISSION_RATES } } },
        { session, upsert: true },
      );
      await events.create(
        [
          {
            caseId: 'platform:campaign-banner',
            actorId: user.sub,
            targetType: 'PLATFORM',
            targetId: 'campaign-banner',
            action: 'UPDATE_CAMPAIGN_BANNER',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: { enabled: before.enabled, title: before.title },
            after: { enabled: next.enabled, title: next.title },
          },
        ],
        { session },
      );
      return next;
    });
  }

  // =========================================================================
  // 8. SIMULATED FINANCE & COMMISSION SETTLEMENT + ENRICHED AUDIT LOG
  // =========================================================================
  async getFinance() {
    const { shops, products, orders } = this.storage();
    const [settingsDoc, shopDocs, prodDocs, orderDocs] = await Promise.all([
      this.getOrCreateSettings(),
      shops.find({}, 'name badge status adminRestricted').lean(),
      products.find({}, 'category shopId').lean(),
      orders
        .find(
          { paymentMethod: { $ne: 'SEPAY_SANDBOX' } },
          'shopId shopName orderStatus paymentMethod paymentStatus goodsSubtotal shippingFee voucherDiscount platformVoucherDiscount platformSubsidyAmount sellerCoFundAmount campaignIds grandTotal items',
        )
        .lean(),
    ]);

    const rates = settingsDoc.commissionRates;
    const prodCategory = new Map(prodDocs.map((p) => [String(p._id), (p.category as ProductCategory) ?? 'FASHION']));
    const shopInfo = new Map(shopDocs.map((s) => [String(s._id), s]));

    const settlements = new Map<
      string,
      {
        shopId: string;
        shopName: string;
        badge: ShopBadgeType;
        adminRestricted: boolean;
        completedOrders: number;
        escrowOrders: number;
        completedGoodsVnd: number;
        escrowGoodsVnd: number;
        voucherSubsidyByShopVnd: number;
        platformSubsidyVnd: number;
        sellerCoFundVnd: number;
        platformCommissionVnd: number;
        paymentGatewayFeeVnd: number;
        netPayoutDueVnd: number;
      }
    >();

    for (const s of shopDocs) {
      const sId = String(s._id);
      settlements.set(sId, {
        shopId: sId,
        shopName: s.name,
        badge: (s.badge as ShopBadgeType) ?? 'NONE',
        adminRestricted: s.adminRestricted === true,
        completedOrders: 0,
        escrowOrders: 0,
        completedGoodsVnd: 0,
        escrowGoodsVnd: 0,
        voucherSubsidyByShopVnd: 0,
        platformSubsidyVnd: 0,
        sellerCoFundVnd: 0,
        platformCommissionVnd: 0,
        paymentGatewayFeeVnd: 0,
        netPayoutDueVnd: 0,
      });
    }

    for (const o of orderDocs) {
      if (o.orderStatus === 'CANCELLED') continue;
      const sId = String(o.shopId);
      const s = shopInfo.get(sId);
      const row = settlements.get(sId) ?? {
        shopId: sId,
        shopName: s?.name ?? o.shopName,
        badge: (s?.badge as ShopBadgeType) ?? 'NONE',
        adminRestricted: s?.adminRestricted === true,
        completedOrders: 0,
        escrowOrders: 0,
        completedGoodsVnd: 0,
        escrowGoodsVnd: 0,
        voucherSubsidyByShopVnd: 0,
        platformSubsidyVnd: 0,
        sellerCoFundVnd: 0,
        platformCommissionVnd: 0,
        paymentGatewayFeeVnd: 0,
        netPayoutDueVnd: 0,
      };
      const goods = Number(o.goodsSubtotal ?? 0);
      const voucher = Number(o.voucherDiscount ?? 0);
      const platformSubsidy = Number(o.platformSubsidyAmount ?? 0);
      const sellerCoFund = Number(o.sellerCoFundAmount ?? 0);
      const netGoods = Math.max(0, goods - voucher - sellerCoFund);

      if (o.orderStatus === 'COMPLETED') {
        row.completedOrders += 1;
        row.completedGoodsVnd += goods;
        row.voucherSubsidyByShopVnd += voucher;
        row.platformSubsidyVnd += platformSubsidy;
        row.sellerCoFundVnd += sellerCoFund;

        let comm = 0;
        const items = Array.isArray(o.items) ? o.items : [];
        for (const it of items) {
          const cat = prodCategory.get(String(it.productId)) ?? 'FASHION';
          const pct = rates[cat] ?? 8;
          const line = Number(it.unitSellingPrice ?? 0) * Number(it.quantity ?? 1);
          comm += Math.round((line * pct) / 100);
        }
        const payFee = o.paymentMethod === 'VNPAY_SANDBOX' ? Math.round((netGoods * rates.paymentFeePct) / 100) : 0;
        row.platformCommissionVnd += comm;
        row.paymentGatewayFeeVnd += payFee;
        row.netPayoutDueVnd += Math.max(0, netGoods - comm - payFee);
      } else {
        row.escrowOrders += 1;
        row.escrowGoodsVnd += goods;
        row.platformSubsidyVnd += platformSubsidy;
        row.sellerCoFundVnd += sellerCoFund;
      }

      settlements.set(sId, row);
    }

    const shopRows = [...settlements.values()].sort(
      (a, b) => b.completedGoodsVnd + b.escrowGoodsVnd - (a.completedGoodsVnd + a.escrowGoodsVnd),
    );

    const summary = {
      completedGoodsVnd: shopRows.reduce((s, r) => s + r.completedGoodsVnd, 0),
      escrowGoodsVnd: shopRows.reduce((s, r) => s + r.escrowGoodsVnd, 0),
      totalCommissionVnd: shopRows.reduce((s, r) => s + r.platformCommissionVnd, 0),
      totalPaymentFeeVnd: shopRows.reduce((s, r) => s + r.paymentGatewayFeeVnd, 0),
      totalPlatformSubsidyVnd: shopRows.reduce((s, r) => s + r.platformSubsidyVnd, 0),
      totalSellerCoFundVnd: shopRows.reduce((s, r) => s + r.sellerCoFundVnd, 0),
      totalNetPayoutDueVnd: shopRows.reduce((s, r) => s + r.netPayoutDueVnd, 0),
    };

    return {
      isSimulated: true,
      note: 'Số liệu đối soát mô phỏng tính trực tiếp từ đơn hàng thật trên MongoDB theo tỷ lệ hoa hồng ngành.',
      commissionRates: rates,
      summary,
      shops: shopRows,
    };
  }

  async updateCommissionRates(user: AuthenticatedUser, input: Partial<PlatformCommissionRatesDto>) {
    const clampPct = (val: unknown, fallback: number, max = 30) => {
      const num = Number(val);
      if (!Number.isFinite(num) || num < 0 || num > max) return fallback;
      return Math.round(num * 10) / 10;
    };
    return this.runAdminTx(user, async (session) => {
      const { settings, events } = this.storage();
      const prevDoc = await settings.findById('default').session(session).lean();
      const before = { ...DEFAULT_COMMISSION_RATES, ...(prevDoc?.commissionRates ?? {}) };
      const next: PlatformCommissionRatesDto = {
        FASHION: clampPct(input.FASHION, before.FASHION),
        LIPSTICK: clampPct(input.LIPSTICK, before.LIPSTICK),
        SKINCARE: clampPct(input.SKINCARE, before.SKINCARE),
        paymentFeePct: clampPct(input.paymentFeePct, before.paymentFeePct, 10),
      };
      await settings.updateOne(
        { _id: 'default' },
        { $set: { commissionRates: next }, $setOnInsert: { campaignBanner: { ...DEFAULT_CAMPAIGN_BANNER } } },
        { session, upsert: true },
      );
      await events.create(
        [
          {
            caseId: 'platform:commission-rates',
            actorId: user.sub,
            targetType: 'PLATFORM',
            targetId: 'commission-rates',
            action: 'UPDATE_COMMISSION',
            reasonCode: 'ISSUE_RESOLVED',
            occurredAt: new Date(),
            before: { ...before },
            after: { ...next },
          },
        ],
        { session },
      );
      return next;
    });
  }

  async enrichAuditEvents(rows: AuditEventDto[]): Promise<AuditEventDto[]> {
    const { shops, products, users } = this.storage();
    const shopIds = new Set<string>();
    const prodIds = new Set<string>();
    const userIds = new Set<string>();
    const campIds = new Set<string>();
    const voucherIds = new Set<string>();

    for (const r of rows) {
      if (r.targetType === 'SHOP') shopIds.add(r.targetId);
      if (r.targetType === 'PRODUCT') prodIds.add(r.targetId);
      if (r.targetType === 'USER') userIds.add(r.targetId);
      if (r.targetType === 'CAMPAIGN') campIds.add(r.targetId);
      if (r.targetType === 'PLATFORM_VOUCHER') voucherIds.add(r.targetId);
    }

    const [shopDocs, prodDocs, userDocs, campDocs, voucherDocs] = await Promise.all([
      shopIds.size ? shops.find({ _id: { $in: [...shopIds] } }, 'name').lean() : [],
      prodIds.size ? products.find({ _id: { $in: [...prodIds] } }, 'name shopName').lean() : [],
      userIds.size ? users.find({ _id: { $in: [...userIds] } }, 'fullName role').lean() : [],
      campIds.size && this.platformCampaigns
        ? this.platformCampaigns.find({ _id: { $in: [...campIds] } }, 'name badgeText').lean()
        : [],
      voucherIds.size && this.platformVouchers
        ? this.platformVouchers.find({ _id: { $in: [...voucherIds] } }, 'code title').lean()
        : [],
    ]);

    const shopMap = new Map(shopDocs.map((s) => [String(s._id), s.name]));
    const prodMap = new Map(prodDocs.map((p) => [String(p._id), { name: p.name, shopName: p.shopName }]));
    const userMap = new Map(userDocs.map((u) => [String(u._id), `${u.fullName} (${u.role})`]));
    const campMap = new Map(campDocs.map((c) => [String(c._id), `${c.name}`]));
    const voucherMap = new Map(voucherDocs.map((v) => [String(v._id), `${v.code} — ${v.title}`]));

    return rows.map((r) => {
      if (r.targetType === 'SHOP') {
        return { ...r, targetName: shopMap.get(r.targetId) ?? r.targetId, shopName: shopMap.get(r.targetId) ?? null };
      }
      if (r.targetType === 'PRODUCT') {
        const p = prodMap.get(r.targetId);
        return { ...r, targetName: p?.name ?? r.targetId, shopName: p?.shopName ?? null };
      }
      if (r.targetType === 'USER') {
        return { ...r, targetName: userMap.get(r.targetId) ?? r.targetId, shopName: null };
      }
      if (r.targetType === 'CAMPAIGN') {
        return { ...r, targetName: campMap.get(r.targetId) ?? `Chiến dịch #${r.targetId.slice(0, 8)}`, shopName: null };
      }
      if (r.targetType === 'PLATFORM_VOUCHER') {
        return { ...r, targetName: voucherMap.get(r.targetId) ?? `Voucher #${r.targetId.slice(0, 8)}`, shopName: null };
      }
      if (r.targetType === 'REVIEW') {
        return { ...r, targetName: `Đánh giá #${r.targetId.slice(0, 8)}`, shopName: null };
      }
      if (r.targetType === 'PLATFORM') {
        return {
          ...r,
          targetName:
            r.targetId === 'campaign-banner'
              ? 'Banner Chiến dịch Toàn sàn'
              : r.targetId === 'top-slogan'
                ? 'Slogan chạy chữ đầu trang'
                : 'Biểu phí Hoa hồng Sàn',
          shopName: null,
        };
      }
      return { ...r, targetName: r.targetId, shopName: null };
    });
  }
}
