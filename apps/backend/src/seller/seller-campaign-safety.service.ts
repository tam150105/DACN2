import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { ClientSession } from 'mongoose';
import { AutopilotConfigDto, ShopVoucherDto } from '../common/dto/shop-storefront.dto';
import { DAY_MS, DEFAULT_AUTOPILOT, HOUR_MS } from './seller-campaign-plan';
import { CampaignProposal, CampaignShop, SellerCampaignStore } from './seller-campaign.store';
import { diagnoseListing } from './seller-ai-optimizer';
import { syncVoucherPolicy, voucherExpiry } from './seller-voucher-policy';

export function autopilotConfig(shop: CampaignShop): AutopilotConfigDto {
  return { ...DEFAULT_AUTOPILOT, ...shop.autopilotConfig };
}

interface VoucherLine {
  productId: string;
  skuCode: string;
  quantity: number;
  unitSellingPrice: number;
}

const QUALITY_ASPECTS = new Set([
  'general_product', 'fabric', 'size_fit', 'fashion_design', 'fashion_style',
  'lipstick_colour', 'lipstick_texture', 'smell', 'staying_power', 'skincare_effectiveness',
  'skincare_texture', 'skin_suitability', 'skin_reaction', 'quality', 'expiry', 'authenticity',
]);

function isQualityFeedback(review: { content: string; aiSummary?: { aspects?: Array<{ aspect: string; sentiment: string }> } }) {
  const aspects = review.aiSummary?.aspects ?? [];
  if (aspects.some((aspect) => aspect.sentiment === 'NEGATIVE' && QUALITY_ASPECTS.has(aspect.aspect))) return true;
  const text = review.content.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return aspects.length === 0 && /loi chat luong|kich ung|bi rach|bi hong|het han|khong dung mo ta/.test(text);
}

@Injectable()
export class SellerCampaignSafetyService {
  constructor(private readonly store: SellerCampaignStore) {}

  private async record(shop: CampaignShop, action: string, reason: string, now: Date, session: ClientSession | null) {
    const config = autopilotConfig(shop);
    const logs = config.recentAuditLogs ?? [];
    const fresh = logs.filter((entry) => Date.parse(entry.timestamp ?? '') > +now - HOUR_MS);
    const history = logs.filter((entry) => !fresh.includes(entry)).slice(0, 20);
    const autopilotConfigWithLog = {
      ...config, recentAuditLogs: [{ timestamp: now.toISOString(), action, reason }, ...fresh, ...history],
    };
    await this.store.writeShop(shop.id, { autopilotConfig: autopilotConfigWithLog }, session);
    shop.autopilotConfig = autopilotConfigWithLog;
  }

  private async stop(
    shop: CampaignShop, proposal: CampaignProposal, reason: string, now: Date,
    session: ClientSession | null, removedProducts: Set<string> = new Set(),
  ) {
    const voucherCode = proposal.seasonalShowcase?.voucherCode;
    const showcase = proposal.seasonalShowcase;
    if (showcase) {
      proposal.seasonalShowcase = {
        ...showcase,
        mainProductIds: showcase.mainProductIds.filter((id) => !removedProducts.has(id)),
        boosterProductIds: showcase.boosterProductIds.filter((id) => !removedProducts.has(id)),
      };
    }
    const vouchers = (shop.vouchers ?? []).map((voucher) => voucher.campaignProposalId === proposal.id
      ? { ...voucher, isActive: false } : voucher);
    const layout = shop.storefrontLayout;
    const blocks = layout?.blocks.map((block) => {
      if (block.id !== `campaign-${proposal.id}` || !block.seasonalShowcase) return block;
      const data = block.seasonalShowcase;
      return {
        ...block, enabled: false, seasonalShowcase: {
          ...data, voucherCode: '',
          mainProductIds: data.mainProductIds.filter((id) => !removedProducts.has(id)),
          boosterProductIds: data.boosterProductIds.filter((id) => !removedProducts.has(id)),
        },
      };
    });
    const layoutChanged = layout && blocks?.some((block, index) => block !== layout.blocks[index]);
    const policy = syncVoucherPolicy(shop.policyAndPromotions, vouchers);
    const voucherChanged = vouchers.some((voucher, index) => voucher !== shop.vouchers?.[index]);
    const fields = {
      ...(voucherChanged ? { vouchers, policyAndPromotions: policy } : {}),
      ...(layoutChanged ? { storefrontLayout: { ...layout, blocks: blocks!, version: layout.version + 1, publishedAt: now.toISOString() } } : {}),
    };
    if (Object.keys(fields).length) {
      await this.store.writeShop(shop.id, fields, session);
      Object.assign(shop, fields);
    }
    if (voucherChanged) await this.store.syncProductsPolicy(shop.id, policy, session);
    await this.store.update(shop.id, proposal.id, {
      status: 'AUTO_STOPPED', seasonalShowcase: proposal.seasonalShowcase,
      ...(proposal.stopLossRule ? { stopLossRule: proposal.stopLossRule } : {}),
    }, session);
    await this.record(shop, 'AUTO_STOPPED', `${reason}${voucherCode ? ` (${voucherCode})` : ''}`, now, session);
  }

  async applyCampaignVoucher(
    shopId: string, voucher: ShopVoucherDto, lines: VoucherLine[], session: ClientSession | null,
  ): Promise<number> {
    const proposal = await this.store.proposal(shopId, voucher.campaignProposalId!, session);
    const rule = proposal?.stopLossRule;
    const now = new Date();
    if (!proposal || !rule || proposal.status !== 'APPROVED' || proposal.seasonalShowcase?.voucherCode !== voucher.code
      || (rule.startsAt && Date.parse(rule.startsAt) > +now) || (rule.endsAt && voucherExpiry(rule.endsAt) < +now)) {
      throw new BadRequestException('Voucher chiến dịch đã ngừng hoặc chưa đến thời gian áp dụng.');
    }
    const targets = new Map((proposal.targetProducts ?? []).map((p) => [p.productId, new Set(p.eligibleSkus ?? [])]));
    const products = await this.store.shopProducts(shopId, session, [...targets.keys()]);
    const available = new Map(products.map((product) => [product.id, new Set(product.variants
      .filter((v) => product.status === 'ACTIVE' && (product.category === 'FASHION' || !(voucherExpiry(v.expiryDate) < +now)))
      .map((v) => v.skuCode))]));
    const subtotal = lines.filter((line) => targets.get(line.productId)?.has(line.skuCode) && available.get(line.productId)?.has(line.skuCode))
      .reduce((sum, line) => sum + line.unitSellingPrice * line.quantity, 0);
    if (subtotal <= 0 || subtotal < voucher.minOrderValue) {
      throw new BadRequestException('Giá trị SKU hợp lệ trong chiến dịch chưa đủ điều kiện dùng voucher.');
    }
    const discount = Math.min(subtotal, voucher.maxDiscount ?? Infinity,
      Math.round(subtotal * voucher.discountValue / 100),
      Math.floor(rule.maxTotalDiscountBudgetVnd - rule.currentDiscountSpentVnd),
    );
    if (discount <= 0) throw new BadRequestException('Voucher chiến dịch đã hết ngân sách giảm giá.');
    proposal.stopLossRule = { ...rule, currentDiscountSpentVnd: rule.currentDiscountSpentVnd + discount };
    const depleted = new Set<string>();
    for (const [id, codes] of targets) {
      const product = products.find((entry) => entry.id === id);
      if (codes.size && [...codes].some((code) => {
        const variant = product?.variants.find((sku) => sku.skuCode === code);
        return !variant || variant.stock <= rule.minRemainingStockThreshold;
      })) depleted.add(id);
    }
    const budgetReached = proposal.stopLossRule.currentDiscountSpentVnd >= rule.maxTotalDiscountBudgetVnd;
    if (depleted.size || budgetReached) {
      const shop = (await this.store.shop(shopId, session))!;
      await this.stop(shop, proposal, depleted.size ? 'SKU mục tiêu chạm đáy tồn kho.' : 'Đã chạm trần ngân sách giảm giá.', now, session, depleted);
    } else {
      await this.store.update(shopId, proposal.id, { stopLossRule: proposal.stopLossRule }, session);
    }
    return discount;
  }

  async qualitySpike(shopId: string, now: Date, session: ClientSession | null, productIds?: ReadonlySet<string>) {
    const reviews = await this.store.shopReviews(shopId, new Date(+now - 2 * DAY_MS), session);
    const quality = reviews.filter((review) => (!productIds || productIds.has(review.productId)) && review.source === 'VERIFIED_PURCHASE' && review.rating <= 2 && isQualityFeedback(review));
    const recent = quality.filter((review) => +new Date(review.createdAt) >= +now - DAY_MS && +new Date(review.createdAt) <= +now);
    const previous = quality.filter((review) => +new Date(review.createdAt) < +now - DAY_MS);
    return recent.length >= 3 && recent.length >= 2 * Math.max(1, previous.length);
  }

  async afterReview(shopId: string, productId: string, reviewId: string) {
    const initial = await this.store.shop(shopId);
    if (!initial) return;
    await this.store.atomic(shopId, async (session) => {
      const shop = await this.store.shop(shopId, session);
      if (!shop) return;
      const config = autopilotConfig(shop);
      const now = new Date();
      const reviews = await this.store.shopReviews(shopId, new Date(+now - DAY_MS), session);
      const review = reviews.find((item) => item.id === reviewId && item.productId === productId && item.source === 'VERIFIED_PURCHASE');
      if (!review) return;
      const words = review.content.match(/\p{L}[\p{L}\p{M}\p{N}]*/gu) ?? [];
      const alreadyUsed = (config.recentAuditLogs ?? []).filter((log) => log.action === 'AUTO_THANK_FIVE_STAR'
        && Date.parse(log.timestamp ?? '') > +now - HOUR_MS).length;
      if (config.tier1AutoThankFiveStar && review.rating === 5 && words.length >= 4
        && alreadyUsed < config.maxAutoRepliesPerHour && !review.sellerReply?.publishedText) {
        const [product] = await this.store.shopProducts(shopId, session, [productId]);
        if (product) {
          const templates = [
            `Cảm ơn bạn đã dành 5 sao cho ${product.name}. Shop rất vui khi sản phẩm mang lại trải nghiệm tốt cho bạn!`,
            `Shop trân trọng đánh giá của bạn về ${product.name}. Cảm ơn bạn đã chọn mua và chia sẻ trải nghiệm!`,
            `Cảm ơn bạn đã ủng hộ ${product.name} và dành thời gian đánh giá. Hẹn gặp lại bạn tại shop!`,
          ];
          const text = templates[alreadyUsed % templates.length];
          if (await this.store.autoReply(shopId, reviewId, text, now, session)) {
            await this.record(shop, 'AUTO_THANK_FIVE_STAR', `Đã phản hồi đánh giá về ${product.name}.`, now, session);
          }
        }
      }
      if (review.rating > 2 || !isQualityFeedback(review)) return;
      if (config.tier2StagingEnabled) {
        const evidence = reviews.filter((item) => item.productId === productId && item.source === 'VERIFIED_PURCHASE'
          && item.rating <= 2 && isQualityFeedback(item));
        if (evidence.length >= 2) await this.stageListingPatch(shop, productId, evidence, now, session);
      }
      if (config.autoFreezePromoOnQualitySpike && await this.qualitySpike(shopId, now, session, new Set([productId]))) {
        const proposals = await this.store.list(shopId, session);
        for (const proposal of proposals) {
          if (!proposal.targetProducts?.some((target) => target.productId === productId)) continue;
          if (proposal.type !== 'SEASONAL_PLAYBOOK' && proposal.type !== 'SMART_BUNDLE') continue;
          if (proposal.status === 'PENDING' || (proposal.status === 'APPROVED' && proposal.stopLossRule?.autoFreezeOnQualitySpike !== false)) {
            await this.stop(shop, proposal, 'Tăng đột biến đánh giá 1–2 sao về chất lượng.', now, session);
          }
        }
      }
    });
  }

  private async stageListingPatch(
    shop: CampaignShop, productId: string, evidence: Awaited<ReturnType<SellerCampaignStore['shopReviews']>>,
    now: Date, session: ClientSession | null,
  ) {
    const proposals = await this.store.list(shop.id, session);
    if (proposals.some((proposal) => proposal.type === 'LISTING_DOCTOR_PATCH' && proposal.status === 'PENDING'
      && proposal.targetProducts?.some((product) => product.productId === productId))) return;
    const [product] = await this.store.shopProducts(shop.id, session, [productId]);
    if (!product) return;
    const diagnosis = diagnoseListing({
      ...product, qualityWarning: product.reviewSummary?.skuShield?.status === 'WARNING',
    }, evidence);
    const orders = await this.store.shopOrders(shop.id, new Date(+now - 7 * DAY_MS), session);
    const relevant = orders.filter((order) => order.items.some((line) => line.productId === productId));
    const units = relevant.flatMap((order) => order.items).filter((line) => line.productId === productId)
      .reduce((sum, line) => sum + line.quantity, 0);
    const price = Math.min(...product.variants.map((variant) => variant.sellingPrice));
    await this.store.insert({
      id: randomUUID(), shopId: shop.id, type: 'LISTING_DOCTOR_PATCH', status: 'PENDING',
      title: `Rà soát listing ${product.name}`, summary: 'Có nhiều phản hồi chất lượng gần đây. Kiểm tra thông tin listing trước khi sửa.',
      estimatedImpactVnd: Number.isFinite(price) ? Math.round(units * price) : 0,
      confidenceLevel: evidence.length >= 5 ? 'MEDIUM' : 'LOW',
      touchesHardSpecs: true, hardSpecWarning: 'Xác nhận hướng dẫn và thông số trước khi áp dụng.',
      steps: [{ stepKey: 'STEP_DOC_PATCH', title: 'Cập nhật listing', enabled: true, detail: 'Kiểm tra và duyệt bản vá thông tin sản phẩm.' }],
      targetProducts: [{
        productId, productName: product.name, proposedDescriptionPatch: diagnosis.proposedDescription,
        proposedCareOrSizeGuide: diagnosis.proposedCareOrSizeGuide,
      }],
      evidenceXray: {
        ordersAnalyzed: relevant.length, reviewsAnalyzed: evidence.length, webSources: [],
        keyMetrics: ['Giá trị ước tính theo doanh số 7 ngày gần nhất và giá SKU thấp nhất.'],
        sampleReviews: evidence.slice(0, 3).map((review) => ({
          reviewId: review.id, rating: review.rating, excerpt: review.content.slice(0, 180),
        })),
      },
      snapshotsBefore: [], createdAt: now, updatedAt: now,
    }, session);
    await this.record(shop, 'STAGED_LISTING_DOCTOR_PATCH', 'Đưa bản vá listing vào hàng đợi chờ duyệt.', now, session);
  }
}
