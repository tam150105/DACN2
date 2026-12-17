import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { SEASON_KEYS, SeasonKey, ShopVoucherDto, StorefrontBlockDto, StorefrontLayoutDto } from '../common/dto/shop-storefront.dto';
import { CampaignProduct, CampaignProposal, CampaignShop } from './seller-campaign.store';
import { voucherExpiry } from './seller-voucher-policy';

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;
export const STEPS = {
  basket: 'STEP_1_BASKET', seo: 'STEP_2_SEO', voucher: 'STEP_3_VOUCHER_STOPLOSS', showcase: 'STEP_4_SHOWCASE',
};
export const DEFAULT_STOP_LOSS = {
  minRemainingStockThreshold: 10, maxTotalDiscountBudgetVnd: 2_000_000,
  currentDiscountSpentVnd: 0, autoFreezeOnQualitySpike: true,
};
export const DEFAULT_AUTOPILOT = {
  tier1AutoThankFiveStar: false, tier2StagingEnabled: true, maxAutoRepliesPerHour: 10,
  autoFreezePromoOnQualitySpike: true, recentAuditLogs: [],
};

export interface GenerateCampaignInput {
  shopId?: string;
  seasonKey: SeasonKey;
  customSeasonLabel?: string | null;
  productIds?: string[];
  enableWebSearch?: boolean;
}

export interface ApproveCampaignInput {
  selectedOptionKey?: string;
  enabledStepKeys?: string[];
  selectedProductIds?: string[];
  overrideDiscountValue?: number;
  overrideMinOrderValue?: number;
  voucherCode?: string;
  maxDiscountVnd?: number;
  listingEdits?: Array<{ productId: string; title: string; description: string }>;
  productRoles?: Record<string, 'MAIN_OVERSTOCK' | 'AOV_BOOSTER'>;
  showcaseCopy?: { campaignTitle?: string; campaignSubtitle?: string; ribbonText?: string; dealGridHeadline?: string };
  overrideReorderQty?: number;
  pauseConflictingVoucherCodes?: string[];
  stopLossRule?: Partial<NonNullable<CampaignProposal['stopLossRule']>>;
  specMutationConfirmed?: boolean;
}

const seasons = {
  NOEL: ['Noel', 'NORDIC_PINE'], TET: ['Tết', 'TET_BLOSSOM'],
  HALLOWEEN: ['Halloween', 'HALLOWEEN_AMBER'], SUMMER: ['Mùa hè', 'SUMMER_BREEZE'],
  BLACK_FRIDAY: ['Black Friday', 'VELVET_HOLIDAY'], CUSTOM: ['Chiến dịch', 'MINIMAL_DROP'],
} as const;

export function numberIn(value: unknown, name: string, min: number, max: number, whole = false) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max
    || (whole && !Number.isInteger(value))) throw new BadRequestException(`${name} không hợp lệ.`);
  return value;
}

export function stringList(value: unknown, field: string): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !item.trim())) {
    throw new BadRequestException(`${field} phải là danh sách mã hợp lệ.`);
  }
  return [...new Set(value)];
}

export function validSeason(input: GenerateCampaignInput) {
  if (!SEASON_KEYS.includes(input?.seasonKey)) throw new BadRequestException('seasonKey không hợp lệ.');
  if (input.customSeasonLabel != null && (typeof input.customSeasonLabel !== 'string'
    || !input.customSeasonLabel.trim() || input.customSeasonLabel.trim().length > 60)) {
    throw new BadRequestException('Tên mùa tùy chọn phải từ 1 đến 60 ký tự.');
  }
  if (input.enableWebSearch !== undefined && typeof input.enableWebSearch !== 'boolean') {
    throw new BadRequestException('enableWebSearch phải là boolean.');
  }
}

export function conflicts(vouchers: ShopVoucherDto[], candidate: Pick<ShopVoucherDto, 'code' | 'discountType' | 'minOrderValue'>, now: number) {
  return vouchers.filter((v) => v.isActive && !(voucherExpiry(v.expiresAt) < now)
    && (v.code.toUpperCase() === candidate.code.toUpperCase()
      || (v.discountType === candidate.discountType && v.minOrderValue === candidate.minOrderValue)));
}

export function eligibleSku(product: CampaignProduct, sku: CampaignProduct['variants'][number], threshold: number, now: number) {
  if (sku.stock <= threshold) return false;
  return product.category === 'FASHION' || !(voucherExpiry(sku.expiryDate) < now);
}

export function buildCampaign(shop: CampaignShop, products: CampaignProduct[], input: GenerateCampaignInput, now: Date): CampaignProposal {
  const id = randomUUID();
  const [season, ornamentStyle] = seasons[input.seasonKey];
  const label = input.seasonKey === 'CUSTOM' ? input.customSeasonLabel?.trim() || season : season;
  const title = `Bộ sưu tập ${label}`;
  const prices = products.flatMap((product) => product.variants.filter((v) => eligibleSku(product, v, 5, +now)).map((v) => v.sellingPrice));
  const minimum = prices.length ? Math.min(...prices) : 0;
  const options = (['OPTION_A_MARGIN', 'OPTION_B_VELOCITY'] as const).map((key, index) => {
    const discounts = [10, 20];
    const units = products.reduce((sum, product) => sum + product.variants.filter((v) => eligibleSku(product, v, 5, +now))
      .reduce((qty, variant) => qty + Math.floor((variant.stock - 5) * (index ? 0.3 : 0.15)), 0), 0);
    return {
      key, label: index ? 'Thu hồi vốn nhanh' : 'Giữ biên lợi nhuận',
      voucherCode: `S5-${id.replace(/-/g, '').slice(0, 10).toUpperCase()}-${index ? 'B' : 'A'}`,
      discountType: 'PERCENT' as const, discountValue: discounts[index],
      minOrderValue: minimum, projectedUnitsCleared: units,
      projectedCashRecoveredVnd: Math.round(units * minimum * (1 - discounts[index] / 100)),
      marginPreservedPercent: 100 - discounts[index],
    };
  });
  const targetProducts = products.map((product, index) => {
    const eligible = product.variants.filter((variant) => eligibleSku(product, variant, 5, +now)).map((v) => v.skuCode);
    return {
      productId: product.id, productName: product.name,
      role: index === products.length - 1 && products.length > 1 ? 'AOV_BOOSTER' as const : 'MAIN_OVERSTOCK' as const,
      eligibleSkus: eligible, excludedLowStockSkus: product.variants.filter((v) => !eligible.includes(v.skuCode)).map((v) => v.skuCode),
      proposedSeoTitle: `${product.name.slice(0, Math.max(0, 197 - label.length))} · ${label}`,
      proposedDescriptionPatch: `${product.description}\n\nCó mặt trong bộ sưu tập ${label} của ${shop.name}.`,
      proposedCareOrSizeGuide: product.verifiedCareOrSizeGuide ?? (product.category === 'FASHION'
        ? 'Đối chiếu số đo với bảng size đã được shop xác nhận cho từng SKU.'
        : 'Đối chiếu hướng dẫn sử dụng và thành phần trên nhãn sản phẩm. Hỏi shop nếu cần xác nhận loại da phù hợp.'),
    };
  });
  const clash = [...new Map(options.flatMap((option) => conflicts(shop.vouchers ?? [], {
    ...option, code: option.voucherCode,
  }, +now)).map((voucher) => [voucher.code, voucher])).values()];
  return {
    id, shopId: shop.id, type: 'SEASONAL_PLAYBOOK', status: 'PENDING', seasonKey: input.seasonKey,
    title, summary: `Chuẩn bị rổ ${targetProducts.length} sản phẩm, cập nhật listing, voucher và kệ ${label}.`,
    estimatedImpactVnd: Math.max(...options.map((option) => option.projectedCashRecoveredVnd)),
    confidenceLevel: 'LOW', touchesHardSpecs: true,
    hardSpecWarning: 'Xác nhận riêng hướng dẫn chọn size hoặc loại da trước khi công bố.',
    preFlightConflicts: clash.map((v) => `Voucher ${v.code} đang bật và trùng điều kiện. Tạm dừng trước khi áp dụng voucher mới.`),
    strategyOptions: options,
    targetProducts,
    seasonalShowcase: {
      seasonKey: input.seasonKey, customSeasonLabel: input.customSeasonLabel ?? null, campaignTitle: title,
      campaignSubtitle: `Sản phẩm được chọn bởi ${shop.name}`,
      brandHarmonyPalette: { accentColor: shop.themeColor || '#111827', ornamentStyle, badgeLabel: label },
      mainProductIds: targetProducts.filter((product) => product.role === 'MAIN_OVERSTOCK').map((p) => p.productId),
      boosterProductIds: targetProducts.filter((product) => product.role === 'AOV_BOOSTER').map((p) => p.productId),
      voucherCode: options[0].voucherCode, countdownEndsAt: null,
    },
    stopLossRule: { ...DEFAULT_STOP_LOSS },
    steps: [
      { stepKey: STEPS.basket, title: 'Chọn rổ sản phẩm', detail: 'Loại SKU tồn kho thấp hoặc đã hết hạn.', enabled: true },
      { stepKey: STEPS.seo, title: 'Cập nhật listing', detail: 'Cập nhật tiêu đề, mô tả và hướng dẫn đã duyệt.', enabled: true },
      { stepKey: STEPS.voucher, title: 'Kích hoạt voucher và Stop-Loss', detail: 'Kiểm tra xung đột, đáy tồn và ngân sách.', enabled: true },
      { stepKey: STEPS.showcase, title: 'Xuất bản kệ chiến dịch', detail: 'Giữ nguyên các block trang trí đang có.', enabled: true },
    ],
    evidenceXray: {
      ordersAnalyzed: 0, reviewsAnalyzed: 0,
      keyMetrics: [`${prices.length} SKU đủ tồn và hạn dùng`, 'Dự phóng dựa trên tồn kho và giá hiện tại.'],
      sampleReviews: [], webSources: [],
    },
    snapshotsBefore: [], createdAt: now, updatedAt: now,
  };
}

export function publishShowcase(layout: StorefrontLayoutDto | null | undefined, block: StorefrontBlockDto, now: Date): StorefrontLayoutDto {
  const blocks = [...(layout?.blocks ?? [])];
  const index = blocks.findIndex((previous) => previous.id === block.id);
  if (index < 0 && blocks.length >= 8) throw new BadRequestException('Bố cục đã đủ 8 block. Hãy tạo chỗ cho kệ chiến dịch trước.');
  if (index < 0) blocks.push(block);
  else blocks[index] = block;
  const composition = layout?.composition;
  const alreadyPlaced = composition?.some((node) => node.type === 'BLOCK' && node.blockId === block.id
    || node.type === 'ROW' && node.children.some((child) => child.type === 'BLOCK' && child.blockId === block.id));
  if (composition && !alreadyPlaced && composition.length >= 12) {
    throw new BadRequestException('Bố cục trang đã đủ thành phần. Hãy tạo chỗ cho kệ chiến dịch trước.');
  }
  return {
    ...layout, version: (layout?.version ?? 0) + 1, publishedAt: now.toISOString(), blocks,
    ...(composition && !alreadyPlaced ? { composition: [...composition, { type: 'BLOCK' as const, blockId: block.id }] } : {}),
  };
}
