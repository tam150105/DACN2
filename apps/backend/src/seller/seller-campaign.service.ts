import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ClientSession } from 'mongoose';
import { isDeepStrictEqual } from 'node:util';
import { AutopilotConfigDto, ShopVoucherDto, StorefrontCompositionNode, StorefrontLayoutDto } from '../common/dto/shop-storefront.dto';
import { ActionSnapshot } from '../database/schemas/seller-action-proposal.schema';
import { diagnoseListing } from './seller-ai-optimizer';
import {
  ApproveCampaignInput, buildCampaign, conflicts, DAY_MS, DEFAULT_STOP_LOSS, eligibleSku,
  GenerateCampaignInput, numberIn, publishShowcase, STEPS, stringList, validSeason,
} from './seller-campaign-plan';
import { autopilotConfig, SellerCampaignSafetyService } from './seller-campaign-safety.service';
import { CampaignProduct, CampaignProposal, CampaignShop, SellerCampaignStore } from './seller-campaign.store';
import { syncVoucherPolicy } from './seller-voucher-policy';

function boundedText(value: unknown, label: string, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) {
    throw new BadRequestException(label + ' không hợp lệ.');
  }
  return value.trim();
}

function sameStoredValue(left: unknown, right: unknown) {
  const normalize = (value: unknown) => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
  return isDeepStrictEqual(normalize(left), normalize(right));
}

const STATUSES = ['ALL', 'PENDING', 'APPROVED', 'ROLLED_BACK', 'REJECTED', 'AUTO_STOPPED'];
const byValue = (a: CampaignProposal, b: CampaignProposal) => b.estimatedImpactVnd - a.estimatedImpactVnd
  || +new Date(b.createdAt) - +new Date(a.createdAt) || a.id.localeCompare(b.id);

function response(proposal: CampaignProposal) {
  const { snapshotsBefore, updatedAt, ...dto } = proposal;
  return dto;
}

@Injectable()
export class SellerCampaignService {
  constructor(private readonly store: SellerCampaignStore, private readonly safety: SellerCampaignSafetyService) {}

  private async shop(shopId: string, session: ClientSession | null = null) {
    const shop = await this.store.shop(shopId, session);
    if (!shop) throw new ForbiddenException('Không tìm thấy gian hàng đã xác thực.');
    return shop;
  }

  private async proposal(shopId: string, id: string, session: ClientSession | null) {
    const proposal = await this.store.proposal(shopId, id, session);
    if (!proposal) throw new ForbiddenException('BR-CAT-01: Không có quyền truy cập đề xuất này.');
    return proposal;
  }

  async get(shopId: string, id: string) {
    return response(await this.proposal(shopId, id, null));
  }

  async list(shopId: string, status: string = 'ALL') {
    if (!STATUSES.includes(status)) throw new BadRequestException('status không hợp lệ.');
    const shop = await this.shop(shopId);
    const proposals = (await this.store.list(shopId)).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    const pending = proposals.filter((proposal) => proposal.status === 'PENDING').sort(byValue);
    const now = new Date();
    const history = proposals.filter((proposal) => proposal.approvedAt);
    const earliest = history.length ? new Date(Math.min(...history.map((proposal) => +new Date(proposal.approvedAt!))) - 7 * DAY_MS) : now;
    const [orders, reviews] = history.length ? await Promise.all([
      this.store.shopOrders(shopId, earliest), this.store.shopReviews(shopId, earliest),
    ]) : [[], []];
    const withMetrics = (proposal: CampaignProposal) => {
      if (!proposal.approvedAt) return response(proposal);
      const ids = new Set(proposal.targetProducts?.map((product) => product.productId));
      const pivot = +new Date(proposal.approvedAt);
      const inWindow = (date: Date, start: number, end: number) => +new Date(date) >= start && +new Date(date) < end;
      const units = (start: number, end: number) => orders.filter((order) => inWindow(order.createdAt, start, end))
        .reduce((total, order) => total + order.items.reduce((sum, item) => sum + (ids.has(item.productId) ? item.quantity : 0), 0), 0);
      const negativeRate = (start: number, end: number) => {
        const relevant = reviews.filter((review) => ids.has(review.productId) && inWindow(review.createdAt, start, end));
        return relevant.length ? Math.round(1000 * relevant.filter((review) => review.rating <= 2).length / relevant.length) / 10 : undefined;
      };
      const after = Math.min(+now + 1, pivot + 7 * DAY_MS);
      return response({
        ...proposal, postActionMetrics: {
          ...proposal.postActionMetrics,
          unitsSoldBefore7d: units(pivot - 7 * DAY_MS, pivot), unitsSoldAfter7d: units(pivot, after),
          negativeRateBeforePercent: negativeRate(pivot - 7 * DAY_MS, pivot),
          negativeRateAfterPercent: negativeRate(pivot, after),
        },
      });
    };
    return {
      shopId,
      urgentAlertCount: pending.filter((proposal) => proposal.touchesHardSpecs || proposal.preFlightConflicts?.length
        || proposal.type === 'INVENTORY_RESTOCK' || proposal.type === 'CRISIS_REPLY_BATCH').length
        + proposals.filter((proposal) => proposal.status === 'AUTO_STOPPED' && +new Date(proposal.updatedAt) >= +now - DAY_MS).length,
      top3Today: pending.slice(0, 3).map(response),
      proposals: proposals.filter((proposal) => status === 'ALL' || proposal.status === status).map(withMetrics),
      autopilotConfig: autopilotConfig(shop),
    };
  }

  async generate(shopId: string, input: GenerateCampaignInput) {
    validSeason(input);
    const ids = stringList(input.productIds, 'productIds');
    if (ids && (!ids.length || ids.length > 6)) throw new BadRequestException('Chọn từ 1 đến 6 sản phẩm.');
    const shop = await this.shop(shopId);
    const now = new Date();
    const [products, orders, reviews] = await Promise.all([
      this.store.shopProducts(shopId, null, ids),
      this.store.shopOrders(shopId, new Date(+now - 30 * DAY_MS)),
      this.store.shopReviews(shopId, new Date(+now - 30 * DAY_MS)),
    ]);
    if (ids && products.length !== ids.length) throw new NotFoundException('Có sản phẩm không thuộc gian hàng.');
    const usable = products.filter((product) => product.status === 'ACTIVE'
      && product.reviewSummary?.skuShield?.status !== 'WARNING' && product.variants.some((sku) => eligibleSku(product, sku, 5, +now)));
    if (ids && usable.length !== ids.length) throw new BadRequestException('Có sản phẩm chưa hoạt động, thiếu tồn hoặc có cảnh báo chất lượng.');
    const stock = (product: CampaignProduct) => product.variants.filter((v) => eligibleSku(product, v, 5, +now)).reduce((sum, v) => sum + v.stock, 0);
    const ordered = ids ? ids.map((id) => usable.find((product) => product.id === id)!)
      : usable.sort((a, b) => stock(b) - stock(a) || a.id.localeCompare(b.id)).slice(0, 6);
    if (!ordered.length) throw new BadRequestException('Chưa có sản phẩm đủ điều kiện để lập Playbook.');
    const proposal = buildCampaign(shop, ordered, input, now);
    const targetIds = new Set(ordered.map((product) => product.id));
    const relevantReviews = reviews.filter((review) => targetIds.has(review.productId));
    proposal.evidenceXray = {
      ...proposal.evidenceXray, ordersAnalyzed: orders.filter((order) => order.items.some((item) => targetIds.has(item.productId))).length,
      reviewsAnalyzed: relevantReviews.length,
      sampleReviews: relevantReviews.slice(0, 3).map((review) => ({ reviewId: review.id, rating: review.rating, excerpt: review.content.slice(0, 180) })),
      webSources: input.enableWebSearch === false ? [] : await this.webEvidence(shopId, input, ordered.map((product) => product.id)),
    };
    if (proposal.evidenceXray.ordersAnalyzed >= 3 && relevantReviews.length >= 5) proposal.confidenceLevel = 'MEDIUM';
    return this.store.atomic(shopId, async (session) => {
      const current = await this.shop(shopId, session);
      if (autopilotConfig(current).autoFreezePromoOnQualitySpike && await this.safety.qualitySpike(shopId, new Date(), session, targetIds)) {
        throw new ConflictException('Autopilot đang đóng băng chương trình giảm giá vì đánh giá chất lượng tăng đột biến.');
      }
      await this.store.insert(proposal, session);
      return response(proposal);
    });
  }

  private async webEvidence(shopId: string, input: GenerateCampaignInput, productIds: string[]) {
    const base = (process.env.AI_SERVICE_URL || `http://127.0.0.1:${process.env.AI_SERVICE_PORT || '8000'}`).replace(/\/+$/, '');
    try {
      const result = await fetch(`${base}/api/v1/ai/seller/playbook-generate`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopId, seasonKey: input.seasonKey, customSeasonLabel: input.customSeasonLabel, productIds, enableWebSearch: true }),
        signal: AbortSignal.timeout(3000),
      });
      if (!result.ok) return [];
      const data = await result.json();
      if (data?.shopId !== shopId || !Array.isArray(data?.evidenceXray?.webSources)) return [];
      const sources: { title: string; url: string }[] = [];
      for (const item of data.evidenceXray.webSources.slice(0, 5)) {
        if (typeof item?.title !== 'string' || typeof item.url !== 'string' || item.url.length > 2048) continue;
        try {
          const url = new URL(item.url);
          if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) {
            sources.push({ title: item.title.slice(0, 200), url: url.href });
          }
        } catch {
          // Ignore invalid optional citations.
        }
      }
      return sources;
    } catch {
      return [];
    }
  }

  private stopLoss(input: ApproveCampaignInput, proposal: CampaignProposal, now: Date) {
    const requested = input.stopLossRule;
    if (requested !== undefined && (!requested || typeof requested !== 'object' || Array.isArray(requested))) {
      throw new BadRequestException('stopLossRule không hợp lệ.');
    }
    const defaults = { ...DEFAULT_STOP_LOSS, ...proposal.stopLossRule };
    const minRemainingStockThreshold = numberIn(requested?.minRemainingStockThreshold ?? defaults.minRemainingStockThreshold,
      'minRemainingStockThreshold', 0, Number.MAX_SAFE_INTEGER, true);
    const maxTotalDiscountBudgetVnd = numberIn(requested?.maxTotalDiscountBudgetVnd ?? defaults.maxTotalDiscountBudgetVnd,
      'maxTotalDiscountBudgetVnd', 1, Number.MAX_SAFE_INTEGER, true);
    const autoFreezeOnQualitySpike = requested?.autoFreezeOnQualitySpike ?? defaults.autoFreezeOnQualitySpike;
    const startsAt = requested?.startsAt ?? defaults.startsAt ?? now.toISOString();
    const endsAt = requested?.endsAt ?? defaults.endsAt ?? new Date(+now + 7 * DAY_MS).toISOString();
    if (typeof autoFreezeOnQualitySpike !== 'boolean' || typeof startsAt !== 'string' || typeof endsAt !== 'string'
      || !Number.isFinite(Date.parse(startsAt)) || !Number.isFinite(Date.parse(endsAt))
      || Date.parse(endsAt) <= Math.max(Date.parse(startsAt), +now)) {
      throw new BadRequestException('Thời gian hoặc cấu hình tự ngắt chiến dịch không hợp lệ.');
    }
    return { minRemainingStockThreshold, maxTotalDiscountBudgetVnd, currentDiscountSpentVnd: 0, startsAt, endsAt, autoFreezeOnQualitySpike };
  }

  async approve(shopId: string, id: string, input: ApproveCampaignInput = {}) {
    return this.store.atomic(shopId, async (session) => {
      const shop = await this.shop(shopId, session);
      const proposal = await this.proposal(shopId, id, session);
      if (proposal.status === 'APPROVED') return response(proposal);
      if (proposal.status !== 'PENDING') throw new ConflictException('Chỉ có thể thực thi đề xuất đang chờ duyệt.');
      if (proposal.touchesHardSpecs && input.specMutationConfirmed !== true) {
        throw new BadRequestException('Cần xác nhận thay đổi thông số cứng trước khi thực thi.');
      }
      const now = new Date();
      const stepKeys = stringList(input.enabledStepKeys, 'enabledStepKeys')
        ?? proposal.steps.filter((step) => step.enabled).map((step) => step.stepKey);
      if (!stepKeys.length || stepKeys.some((key) => !proposal.steps.some((step) => step.stepKey === key))) {
        throw new BadRequestException('Chọn ít nhất một bước hợp lệ của đề xuất.');
      }
      const applySeo = stepKeys.includes(STEPS.seo) || stepKeys.includes('STEP_DOC_PATCH');
      const applyVoucher = stepKeys.includes(STEPS.voucher);
      const applyShowcase = stepKeys.includes(STEPS.showcase);
      if (!applySeo && !applyVoucher && !applyShowcase && !stepKeys.includes(STEPS.basket)) {
        throw new BadRequestException('Đề xuất chưa có bước thực thi được hỗ trợ.');
      }
      if (input.overrideDiscountValue !== undefined) numberIn(input.overrideDiscountValue, 'overrideDiscountValue', 0, 30);
      const selected = stringList(input.selectedProductIds, 'selectedProductIds')
        ?? (proposal.targetProducts ?? []).map((product) => product.productId);
      const wanted = new Set(selected);
      const proposalsTargets = (proposal.targetProducts ?? []).filter((target) => wanted.has(target.productId));
      if (!selected.length || selected.length !== proposalsTargets.length) throw new BadRequestException('Chọn sản phẩm có trong đề xuất.');
      const listingEdits = new Map<string, { title: string; description: string }>();
      if (input.listingEdits !== undefined) {
        if (!applySeo || !Array.isArray(input.listingEdits) || input.listingEdits.length > selected.length) {
          throw new BadRequestException('Danh sách bản vá SEO không hợp lệ.');
        }
        for (const edit of input.listingEdits) {
          if (!edit || !wanted.has(edit.productId) || listingEdits.has(edit.productId)) {
            throw new BadRequestException('Bản vá SEO phải thuộc sản phẩm đã chọn và không được trùng.');
          }
          listingEdits.set(edit.productId, {
            title: boundedText(edit.title, 'Tiêu đề SEO', 120),
            description: boundedText(edit.description, 'Mô tả SEO', 4800),
          });
        }
      }
      const roles = input.productRoles;
      if (roles !== undefined && (!roles || typeof roles !== 'object' || Array.isArray(roles)
        || Object.entries(roles).some(([id, role]) => !wanted.has(id) || !['MAIN_OVERSTOCK', 'AOV_BOOSTER'].includes(role)))) {
        throw new BadRequestException('Vai trò sản phẩm trong chiến dịch không hợp lệ.');
      }
      const products = await this.store.shopProducts(shopId, session, selected, true);
      if (products.length !== selected.length) throw new NotFoundException('Có sản phẩm không thuộc gian hàng.');
      const byId = new Map(products.map((product) => [product.id, product]));
      const snapshots: ActionSnapshot[] = [];
      const fields: Partial<CampaignProposal> = {
        status: 'APPROVED', approvedAt: now, steps: proposal.steps.map((step) => ({ ...step, enabled: stepKeys.includes(step.stepKey) })),
      };
      const rule = this.stopLoss(input, proposal, now);
      const targets = proposalsTargets.map((target) => {
        const product = byId.get(target.productId)!;
        const eligible = new Set(target.eligibleSkus ?? product.variants.map((v) => v.skuCode));
        const eligibleSkus = product.status === 'ACTIVE' && product.reviewSummary?.skuShield?.status !== 'WARNING' ? product.variants
          .filter((sku) => eligible.has(sku.skuCode) && eligibleSku(product, sku, applyVoucher ? Math.max(5, rule.minRemainingStockThreshold) : 5, +now))
          .map((sku) => sku.skuCode) : [];
        return {
          ...target,
          role: roles?.[target.productId] ?? target.role,
          ...(listingEdits.has(target.productId) ? {
            proposedSeoTitle: listingEdits.get(target.productId)!.title,
            proposedDescriptionPatch: listingEdits.get(target.productId)!.description,
          } : {}),
          eligibleSkus, excludedLowStockSkus: product.variants.filter((sku) => !eligibleSkus.includes(sku.skuCode)).map((sku) => sku.skuCode) };
      });
      const seasonalShowcase = proposal.seasonalShowcase ? {
        ...proposal.seasonalShowcase, voucherCode: '', countdownEndsAt: rule.endsAt,
        stopLossMinStock: rule.minRemainingStockThreshold,
        eligibleSkuCodes: Object.fromEntries(targets.map((target) => [target.productId, target.eligibleSkus])),
        mainProductIds: targets.filter((target) => target.role === 'MAIN_OVERSTOCK' && target.eligibleSkus.length).map((p) => p.productId),
        boosterProductIds: targets.filter((target) => target.role === 'AOV_BOOSTER' && target.eligibleSkus.length).map((p) => p.productId),
      } : undefined;
      if ((applyVoucher || applyShowcase) && (!seasonalShowcase || !targets.some((target) => target.eligibleSkus.length))) {
        throw new BadRequestException('Không còn SKU đủ điều kiện tồn kho và hạn dùng cho chiến dịch.');
      }
      if (applyShowcase && seasonalShowcase && input.showcaseCopy !== undefined) {
        if (!input.showcaseCopy || typeof input.showcaseCopy !== 'object' || Array.isArray(input.showcaseCopy)) {
          throw new BadRequestException('Nội dung kệ chiến dịch không hợp lệ.');
        }
        const keys = ['campaignTitle', 'campaignSubtitle', 'ribbonText', 'dealGridHeadline'] as const;
        for (const key of keys) {
          const value = input.showcaseCopy[key];
          if (value !== undefined) seasonalShowcase[key] = boundedText(value, key, 300);
        }
      }
      const shopUpdates: Partial<CampaignShop> = {};
      if (applyVoucher && seasonalShowcase) {
        if (autopilotConfig(shop).autoFreezePromoOnQualitySpike && await this.safety.qualitySpike(shopId, now, session, wanted)) {
          throw new ConflictException('Autopilot đang đóng băng chương trình giảm giá vì đánh giá chất lượng tăng đột biến.');
        }
        const options = proposal.strategyOptions ?? [];
        const option = input.selectedOptionKey === undefined ? options[0] : options.find((item) => item.key === input.selectedOptionKey);
        if (!option || option.discountType !== 'PERCENT') throw new BadRequestException('Phương án voucher phần trăm không hợp lệ.');
        const code = input.voucherCode === undefined ? option.voucherCode : boundedText(input.voucherCode, 'Mã voucher', 24).toUpperCase();
        if (!/^[A-Z0-9_-]{3,24}$/.test(code)) throw new BadRequestException('Mã voucher chiến dịch không hợp lệ.');
        const voucher: ShopVoucherDto = {
          code, title: proposal.title, discountType: 'PERCENT',
          discountValue: numberIn(input.overrideDiscountValue ?? option.discountValue, 'discountValue', 0, 30),
          minOrderValue: numberIn(input.overrideMinOrderValue ?? option.minOrderValue, 'minOrderValue', 0, Number.MAX_SAFE_INTEGER),
          isActive: true,
          maxDiscount: input.maxDiscountVnd === undefined ? option.maxDiscountVnd
            : numberIn(input.maxDiscountVnd, 'maxDiscountVnd', 1, Number.MAX_SAFE_INTEGER, true),
          expiresAt: rule.endsAt, campaignProposalId: proposal.id,
        };
        if (voucher.discountValue === 0) throw new BadRequestException('Voucher phải có mức giảm lớn hơn 0.');
        const existing = shop.vouchers ?? [];
        if (existing.length >= 10) throw new ConflictException('Gian hàng đã có 10 voucher.');
        if (existing.some((v) => v.code.toUpperCase() === voucher.code.toUpperCase())) {
          throw new ConflictException('Mã voucher chiến dịch đã tồn tại.');
        }
        const requestedPauses = new Set((stringList(input.pauseConflictingVoucherCodes, 'pauseConflictingVoucherCodes') ?? []).map((code) => code.toUpperCase()));
        const clashes = conflicts(existing, voucher, +now);
        if (clashes.some((v) => !requestedPauses.has(v.code.toUpperCase()) || v.campaignProposalId)) {
          throw new ConflictException({ message: 'Voucher đang bật trùng điều kiện. Hãy xử lý các voucher xung đột.', voucherCodes: clashes.map((v) => v.code) });
        }
        const allProducts = await this.store.shopProducts(shopId, session);
        snapshots.push({
          entityType: 'VOUCHER', entityId: shopId, before: structuredClone({
            vouchers: shop.vouchers, hadVouchers: shop.vouchers !== undefined, policyAndPromotions: shop.policyAndPromotions,
            pausedCodes: clashes.map((v) => v.code),
            productPolicies: allProducts.map((p) => ({ id: p.id, policyAndPromotions: p.policyAndPromotions })),
          }),
        });
        const paused = new Set(clashes.map((v) => v.code));
        shopUpdates.vouchers = [...existing.map((v) => paused.has(v.code) ? { ...v, isActive: false } : v), voucher];
        shopUpdates.policyAndPromotions = syncVoucherPolicy(shop.policyAndPromotions, shopUpdates.vouchers);
        seasonalShowcase.voucherCode = voucher.code;
        fields.selectedOptionKey = option.key;
        fields.stopLossRule = rule;
      }
      if (applyShowcase && seasonalShowcase) {
        snapshots.push({ entityType: 'STOREFRONT_BLOCK', entityId: shopId, before: structuredClone({
          layout: shop.storefrontLayout, hadLayout: shop.storefrontLayout !== undefined,
        }) });
        shopUpdates.storefrontLayout = publishShowcase(shop.storefrontLayout, {
          id: `campaign-${proposal.id}`, type: 'SEASONAL_CAMPAIGN', enabled: true,
          title: seasonalShowcase.campaignTitle, seasonalShowcase,
        }, now);
      }
      const edits = applySeo ? targets.map((target) => {
        const product = byId.get(target.productId)!;
        snapshots.push({ entityType: 'PRODUCT', entityId: product.id, before: structuredClone({ ...product }) });
        return { product, patch: {
          name: target.proposedSeoTitle ?? product.name, description: target.proposedDescriptionPatch ?? product.description,
          ...(target.proposedCareOrSizeGuide !== undefined ? { verifiedCareOrSizeGuide: target.proposedCareOrSizeGuide } : {}),
        } };
      }) : [];
      if (edits.length) {
        const reviews = await this.store.shopReviews(shopId, new Date(+now - 7 * DAY_MS), session);
        const averageHealth = (after: boolean) => Math.round(edits.reduce((total, { product, patch }) => {
          const candidate = { ...product, ...(after ? patch : {}), qualityWarning: product.reviewSummary?.skuShield?.status === 'WARNING' };
          return total + diagnoseListing(candidate, reviews.filter((review) => review.productId === product.id)).healthScoreBefore;
        }, 0) / edits.length);
        fields.postActionMetrics = { healthScoreBefore: averageHealth(false), healthScoreAfter: averageHealth(true) };
      }
      fields.targetProducts = targets;
      fields.seasonalShowcase = seasonalShowcase;
      fields.snapshotsBefore = snapshots;

      // The pre-flight builds every snapshot and validates every selected step before any write.
      for (const { product, patch } of edits) await this.store.writeProduct(shopId, product.id, patch, session);
      if (Object.keys(shopUpdates).length) await this.store.writeShop(shopId, shopUpdates, session);
      if (shopUpdates.policyAndPromotions !== undefined) await this.store.syncProductsPolicy(shopId, shopUpdates.policyAndPromotions, session);
      await this.store.update(shopId, id, fields, session);
      return response({ ...proposal, ...fields });
    });
  }

  async rollback(shopId: string, id: string) {
    return this.store.atomic(shopId, async (session) => {
      const shop = await this.shop(shopId, session);
      const proposal = await this.proposal(shopId, id, session);
      if (proposal.status === 'ROLLED_BACK') return response(proposal);
      if (!proposal.approvedAt || !['APPROVED', 'AUTO_STOPPED'].includes(proposal.status)) {
        throw new ConflictException('Chỉ có thể hoàn tác đề xuất đã thực thi.');
      }
      const snapshots = proposal.snapshotsBefore ?? [];
      const keys = new Set(snapshots.map((snapshot) => `${snapshot.entityType}:${snapshot.entityId}`));
      const newer = (await this.store.list(shopId, session)).find((item) =>
        item.id !== id && item.approvedAt && +new Date(item.approvedAt) >= +new Date(proposal.approvedAt!)
        && ['APPROVED', 'AUTO_STOPPED'].includes(item.status)
        && item.snapshotsBefore?.some((snapshot) => keys.has(`${snapshot.entityType}:${snapshot.entityId}`)));
      if (newer) throw new ConflictException('Hãy hoàn tác chiến dịch mới hơn đang sửa cùng dữ liệu trước.');
      for (const { entityType, entityId, before } of snapshots) {
        if (!before) continue;
        if (entityType === 'PRODUCT') {
          const original = before as Partial<CampaignProduct>;
          const [current] = await this.store.shopProducts(shopId, session, [entityId]);
          const applied = proposal.targetProducts?.find((target) => target.productId === entityId);
          if (!current || !applied) continue;
          const patch: Partial<CampaignProduct> = {};
          if (applied.proposedSeoTitle !== undefined && current.name === applied.proposedSeoTitle) patch.name = original.name;
          if (applied.proposedDescriptionPatch !== undefined && current.description === applied.proposedDescriptionPatch) {
            patch.description = original.description;
          }
          if (applied.proposedCareOrSizeGuide !== undefined && current.verifiedCareOrSizeGuide === applied.proposedCareOrSizeGuide) {
            patch.verifiedCareOrSizeGuide = original.verifiedCareOrSizeGuide;
          }
          if (Object.keys(patch).length) await this.store.writeProduct(shopId, entityId, patch, session);
        }
        if (entityType === 'VOUCHER') {
          const original = before as {
            vouchers?: ShopVoucherDto[];
            hadVouchers?: boolean;
            pausedCodes?: string[];
            policyAndPromotions: string;
            productPolicies?: Array<Pick<CampaignProduct, 'id' | 'policyAndPromotions'>>;
          };
          const currentPolicy = shop.policyAndPromotions;
          const storedPolicies = new Map((original.productPolicies ?? []).map((p) => [p.id, p.policyAndPromotions]));
          const paused = new Map((original.vouchers ?? [])
            .filter((voucher) => original.pausedCodes?.includes(voucher.code))
            .map((voucher) => [voucher.code, voucher]));
          const vouchers = (shop.vouchers ?? []).flatMap((voucher) => {
            if (voucher.campaignProposalId === proposal.id) return [];
            const previous = paused.get(voucher.code);
            return [previous && sameStoredValue({ ...previous, isActive: false }, voucher) ? previous : voucher];
          });
          const policyBase = (value: string) => value.split(' | [VOUCHER]: ')[0].trim();
          const unchanged = sameStoredValue(vouchers, original.vouchers ?? [])
            && policyBase(shop.policyAndPromotions) === policyBase(original.policyAndPromotions);
          const policyAndPromotions = unchanged ? original.policyAndPromotions : syncVoucherPolicy(shop.policyAndPromotions, vouchers);
          await this.store.writeShop(shopId, {
            vouchers: unchanged && original.hadVouchers === false ? undefined : vouchers,
            policyAndPromotions,
          }, session);
          const products = await this.store.shopProducts(shopId, session);
          for (const product of products) {
            if (product.policyAndPromotions !== currentPolicy) continue;
            await this.store.writeProduct(shopId, product.id, {
              policyAndPromotions: unchanged ? storedPolicies.get(product.id) ?? policyAndPromotions : policyAndPromotions,
            }, session);
          }
        }
        if (entityType === 'STOREFRONT_BLOCK' && shop.storefrontLayout) {
          const current = shop.storefrontLayout;
          const original = before.layout as StorefrontLayoutDto | null | undefined;
          const blockId = 'campaign-' + id;
          if (!current.blocks.some((block) => block.id === blockId)) continue;
          const composition = current.composition?.flatMap<StorefrontCompositionNode>((node) => {
            if (node.type === 'BLOCK') return node.blockId === blockId ? [] : [node];
            if (node.type !== 'ROW') return [node];
            const children = node.children.filter((child) => child.type !== 'BLOCK' || child.blockId !== blockId);
            return children.length ? [{ ...node, children }] : [];
          });
          const reduced: StorefrontLayoutDto = {
            ...current, blocks: current.blocks.filter((block) => block.id !== blockId),
            ...(composition ? { composition } : {}),
          };
          const comparable = ({ version, publishedAt, ...layout }: StorefrontLayoutDto) => layout;
          const unchanged = sameStoredValue(
            comparable(reduced), original ? comparable(original) : { blocks: [] },
          );
          await this.store.writeShop(shopId, {
            storefrontLayout: unchanged ? original
              : { ...reduced, version: current.version + 1, publishedAt: new Date().toISOString() },
          }, session);
        }
      }
      const fields = { status: 'ROLLED_BACK' as const, rolledBackAt: new Date() };
      await this.store.update(shopId, id, fields, session);
      return response({ ...proposal, ...fields });
    });
  }

  async setAutopilot(shopId: string, dto: AutopilotConfigDto) {
    if (typeof dto?.tier1AutoThankFiveStar !== 'boolean' || typeof dto.tier2StagingEnabled !== 'boolean'
      || typeof dto.autoFreezePromoOnQualitySpike !== 'boolean') {
      throw new BadRequestException('Cần cung cấp cấu hình Autopilot hợp lệ.');
    }
    const maxAutoRepliesPerHour = numberIn(dto.maxAutoRepliesPerHour, 'maxAutoRepliesPerHour', 0, 1000, true);
    return this.store.atomic(shopId, async (session) => {
      const shop = await this.shop(shopId, session);
      const config = {
        tier1AutoThankFiveStar: dto.tier1AutoThankFiveStar, tier2StagingEnabled: dto.tier2StagingEnabled,
        autoFreezePromoOnQualitySpike: dto.autoFreezePromoOnQualitySpike, maxAutoRepliesPerHour,
        recentAuditLogs: autopilotConfig(shop).recentAuditLogs ?? [],
      };
      await this.store.writeShop(shopId, { autopilotConfig: config }, session);
      return config;
    });
  }
}
