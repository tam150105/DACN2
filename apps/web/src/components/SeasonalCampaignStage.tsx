import { CSSProperties, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  Gift,
  Lightning,
  Plus,
  ShieldCheck,
  ShoppingCartSimple,
  Snowflake,
  Star,
  Sun,
  Tag,
  Ticket,
} from '@phosphor-icons/react';
import {
  formatVnd,
  getProductImageUrl,
  PublicProductDto,
  PublicShopStorefrontDto,
  PublicSkuDto,
} from '../services/catalogApi';
import {
  CampaignVoucherTicketDto,
  SeasonalCampaignShowcaseDto,
  SeasonKey,
} from '../services/sellerApi';

function getMinPrice(p: PublicProductDto): number {
  const prices = p.variants.map((v) => v.sellingPrice).filter((n) => n > 0);
  return prices.length > 0 ? Math.min(...prices) : 0;
}

function getEligibleVariants(p: PublicProductDto, minStock: number, allowed?: string[]): PublicSkuDto[] {
  if (allowed) return p.variants.filter((v) => v.stock > minStock && allowed.includes(v.skuCode));
  const healthy = p.variants.filter((v) => v.stock > minStock);
  if (healthy.length > 0) return healthy;
  return p.variants.filter((v) => v.stock > 0);
}

function getTotalStock(p: PublicProductDto): number {
  return p.variants.reduce((acc, v) => acc + Math.max(0, v.stock), 0);
}

function extractColorSwatches(p: PublicProductDto): string[] {
  const map: Record<string, string> = {
    đen: '#18181b',
    black: '#18181b',
    trắng: '#f8fafc',
    white: '#f8fafc',
    xám: '#71717a',
    grey: '#71717a',
    gray: '#71717a',
    xanh: '#2563eb',
    navy: '#1e3a8a',
    rêu: '#3f6212',
    đỏ: '#dc2626',
    hồng: '#ec4899',
    be: '#d6c7b2',
    nâu: '#78350f',
    kem: '#f5efe6',
    vàng: '#eab308',
    tím: '#7c3aed',
    cam: '#ea580c',
  };
  const colors: string[] = [];
  for (const v of p.variants) {
    const raw = String(
      v.attributes?.color || v.attributes?.shade || v.attributes?.['màu'] || '',
    )
      .trim()
      .toLowerCase();
    if (!raw) continue;
    const hit = Object.entries(map).find(([k]) => raw.includes(k));
    const hex = hit ? hit[1] : '#94a3b8';
    if (!colors.includes(hex)) colors.push(hex);
  }
  return colors.slice(0, 4);
}

function getVariantQuickLabel(v: PublicSkuDto): string {
  const sz =
    v.attributes?.size ||
    v.attributes?.volume ||
    v.attributes?.shade ||
    v.attributes?.['kích cỡ'] ||
    v.attributes?.option;
  if (sz && sz.length <= 8) return sz.toUpperCase();
  return v.skuCode.slice(-4);
}

export function buildFallbackSeasonalShowcase(
  shop: PublicShopStorefrontDto,
  seasonKey: SeasonKey = 'BLACK_FRIDAY',
): SeasonalCampaignShowcaseDto {
  const activeProds = shop.products.filter((p) => getTotalStock(p) > 0);
  const sortedByStock = [...activeProds].sort((a, b) => getTotalStock(b) - getTotalStock(a));
  const mainCount = sortedByStock.length >= 4 ? 3 : sortedByStock.length;
  const mainIds = sortedByStock.slice(0, mainCount).map((p) => p.id);
  const boosterPool = [...activeProds]
    .filter((p) => !mainIds.includes(p.id))
    .sort((a, b) => getMinPrice(a) - getMinPrice(b));
  const boosterIds =
    boosterPool.length > 0
      ? [boosterPool[0].id]
      : sortedByStock.length >= 2
        ? [sortedByStock[sortedByStock.length - 1].id]
        : [];

  const isCoolmate = shop.shopName.toLowerCase().includes('coolmate');
  const isSkincare =
    shop.categories.includes('SKINCARE') || shop.shopName.toLowerCase().includes('roche');
  const isLipstick =
    shop.categories.includes('LIPSTICK') || shop.shopName.toLowerCase().includes('rom');

  const firstVoucher = shop.vouchers?.find((v) => v.isActive);
  const primaryCode = firstVoucher?.code || (seasonKey === 'NOEL' ? 'NOEL35K' : 'BF35K');
  const primaryMin = firstVoucher?.minOrderValue || 320000;
  const primaryDiscVal =
    firstVoucher?.discountType === 'PERCENT'
      ? Math.min(30, firstVoucher.discountValue)
      : firstVoucher?.discountValue || 35000;
  const primaryType = firstVoucher?.discountType || 'FIXED';

  const tickets: CampaignVoucherTicketDto[] = [
    {
      code: primaryCode,
      title:
        primaryType === 'PERCENT'
          ? `Giảm ${primaryDiscVal}% đơn chiến dịch`
          : `Giảm trực tiếp ${formatVnd(primaryDiscVal)}`,
      discountLabel:
        primaryType === 'PERCENT'
          ? `GIẢM ${primaryDiscVal}%`
          : `GIẢM ${Math.round(primaryDiscVal / 1000)}K`,
      conditionLabel: `Đơn từ ${Math.round(primaryMin / 1000)}K`,
      discountType: primaryType,
      discountValue: primaryDiscVal,
      minOrderValue: primaryMin,
      maxDiscountVnd: firstVoucher?.maxDiscount ?? 60000,
    },
    {
      code: `${seasonKey === 'TET' ? 'TET' : seasonKey === 'NOEL' ? 'NOEL' : 'BF'}COMBO50`,
      title: 'Ưu đãi đơn Combo mua kèm',
      discountLabel: 'GIẢM 50K',
      conditionLabel: `Đơn từ ${Math.round((primaryMin * 1.45) / 1000)}K`,
      discountType: 'FIXED',
      discountValue: 50000,
      minOrderValue: Math.round((primaryMin * 1.45) / 10000) * 10000,
      maxDiscountVnd: 50000,
    },
  ];

  const seasonPresets: Record<
    SeasonKey,
    {
      accent: string;
      onAccent: string;
      bgFrom: string;
      bgTo: string;
      navLabel: string;
      navBadge: string;
      title: string;
      couponTitle: string;
      dealHeadline: string;
      ornament: SeasonalCampaignShowcaseDto['brandHarmonyPalette']['ornamentStyle'];
    }
  > = {
    BLACK_FRIDAY: {
      accent: '#D2FF00',
      onAccent: '#0B0F08',
      bgFrom: '#070A05',
      bgTo: '#1A2B05',
      navLabel: 'BLACK FRIDAY',
      navBadge: 'MUA 1 TẶNG 1',
      title: 'BLACK FRIDAY · GIẢM ĐẾN 25%',
      couponTitle: 'Kho Voucher Black Friday Độc Quyền',
      dealHeadline: 'Deal Sốc Black Friday Giới Hạn',
      ornament: 'CYBER_STAGE',
    },
    NOEL: {
      accent: isSkincare ? '#0077C8' : isLipstick ? '#BE123C' : '#0F766E',
      onAccent: '#FFFFFF',
      bgFrom: isSkincare ? '#071A33' : isLipstick ? '#260610' : '#071D1B',
      bgTo: isSkincare ? '#0E3760' : isLipstick ? '#561329' : '#13423D',
      navLabel: 'HOLIDAY NOEL',
      navBadge: 'NOEL 2026',
      title: isSkincare
        ? 'Bộ Quà Tặng Giáng Sinh · Phục Hồi Mùa Đông 2026'
        : 'HOLIDAY SEASON · ƯU ĐÃI QUÀ TẶNG',
      couponTitle: 'Kho Voucher Mùa Đông & Quà Giáng Sinh 2026',
      dealHeadline: isSkincare
        ? 'Tuyển Tập Dược Mỹ Phẩm Quà Tặng Noel'
        : 'Ưu Đãi Mùa Lễ Hội Tuyển Chọn',
      ornament: isSkincare ? 'CLINICAL_FROST' : isLipstick ? 'VELVET_HOLIDAY' : 'NORDIC_PINE',
    },
    TET: {
      accent: '#B91C1C',
      onAccent: '#FEF3C7',
      bgFrom: '#450A0A',
      bgTo: '#7F1D1D',
      navLabel: 'TẾT ĐINH MÙI',
      navBadge: 'LÌ XÌ 50K',
      title: 'ĐÓN TẾT ĐINH MÙI · SẮM ĐỒ DU XUÂN',
      couponTitle: 'Kho Bao Lì Xì Voucher Đầu Xuân',
      dealHeadline: 'Deal Du Xuân Giới Hạn',
      ornament: 'TET_BLOSSOM',
    },
    HALLOWEEN: {
      accent: '#EA580C',
      onAccent: '#FFFFFF',
      bgFrom: '#120822',
      bgTo: '#2E1348',
      navLabel: 'MIDNIGHT DROP',
      navBadge: 'LIMITED',
      title: 'MIDNIGHT DROP · GIẢM ĐẾN 22%',
      couponTitle: 'Kho Voucher Midnight Drop',
      dealHeadline: 'Deal Drop Giới Hạn',
      ornament: 'HALLOWEEN_AMBER',
    },
    SUMMER: {
      accent: '#EA580C',
      onAccent: '#FFFFFF',
      bgFrom: '#062C43',
      bgTo: '#0284C7',
      navLabel: 'SUMMER DROP',
      navBadge: 'SUMMER 26',
      title: 'Summer Drop 2026 · Mặc Chất Ra Phố',
      couponTitle: 'Kho Voucher Hè Rực Rỡ & Summer Drop 2026',
      dealHeadline: 'Tuyển Tập Streetwear Phố Biển Mùa Hè',
      ornament: 'SUMMER_BREEZE',
    },
    CUSTOM: {
      accent: shop.themeColor || '#111827',
      onAccent: '#FFFFFF',
      bgFrom: '#0F172A',
      bgTo: '#1E293B',
      navLabel: 'CHIẾN DỊCH HOT',
      navBadge: 'ĐẶC QUYỀN',
      title: `ƯU ĐÃI ĐẶC QUYỀN ${shop.shopName.toUpperCase()}`,
      couponTitle: 'Kho Voucher Độc Quyền Của Shop',
      dealHeadline: 'Deal Đặc Quyền Giới Hạn',
      ornament: 'MINIMAL_DROP',
    },
  };

  const preset = seasonPresets[seasonKey] ?? seasonPresets.BLACK_FRIDAY;
  const mainP = sortedByStock[0];
  const boostP = boosterPool[0] ?? sortedByStock[1];
  const isTet = seasonKey === 'TET';
  const isNoel = seasonKey === 'NOEL';
  const isSummer = seasonKey === 'SUMMER';

  if (isTet) {
    tickets[0] = {
      ...tickets[0],
      discountLabel:
        primaryType === 'PERCENT'
          ? `LÌ XÌ ${primaryDiscVal}%`
          : `LÌ XÌ ${Math.round(primaryDiscVal / 1000)}K`,
      title:
        primaryType === 'PERCENT'
          ? `Lộc xuân giảm ${primaryDiscVal}% đơn du xuân`
          : `Bao lì xì giảm trực tiếp ${formatVnd(primaryDiscVal)}`,
    };
    tickets[1] = {
      ...tickets[1],
      code: 'TETCOMBO50',
      discountLabel: 'LÌ XÌ 50K',
      title: 'Lộc xuân giảm 50.000₫ đơn Set Quà Tết',
    };
  }

  return {
    seasonKey,
    campaignTitle: preset.title,
    campaignSubtitle: isTet
      ? `Tuyển chọn thiết kế du xuân & set quà chính hãng từ ${shop.shopName} · Đạt chuẩn tin cậy · Giao nhanh kịp diện Tết.`
      : isNoel && isSkincare
        ? `Công thức suối khoáng nhiệt Pháp dịu nhẹ cho làn da mùa lạnh · Đóng hộp quà bạc Noel 2026 chính hãng từ ${shop.shopName}.`
        : isSummer
          ? `Form rộng thoáng mát, chất liệu bền bỉ cho những chuyến đi biển & dạo phố Hè 2026 từ ${shop.shopName} · Đạt chuẩn tin cậy.`
          : `Tuyển chọn sản phẩm đánh giá tốt tại ${shop.shopName} · Tự động bảo vệ phân loại sắp hết hàng.`,
    heroBannerImageUrl:
      seasonKey === 'BLACK_FRIDAY' && isCoolmate
        ? '/campaigns/coolmate-black-friday-hero.jpg'
        : isTet
          ? '/campaigns/tet-2027-hero-bg.jpg'
          : isNoel && isSkincare
            ? '/campaigns/laroche-noel-2026-gift.jpg'
            : isSummer
              ? '/campaigns/teelab-ss26-poolside.jpg'
              : null,
    heroBannerOverlayText: isTet || (isNoel && isSkincare) || isSummer,
    brandHarmonyPalette: {
      accentColor: preset.accent,
      surfaceTint: isTet ? '#FFFBF4' : isNoel ? '#F2F7FD' : isSummer ? '#FCF8F0' : '#F8FAFC',
      borderTone: isTet
        ? 'rgba(217, 119, 6, 0.28)'
        : isNoel
          ? 'rgba(2, 132, 199, 0.24)'
          : isSummer
            ? 'rgba(234, 88, 12, 0.24)'
            : 'rgba(17, 24, 39, 0.14)',
      badgeLabel: `${preset.navLabel} · ${preset.navBadge}`,
      ornamentStyle: preset.ornament,
      stageBgFrom: preset.bgFrom,
      stageBgTo: preset.bgTo,
      spotlightGlow: isTet ? 'rgba(251, 191, 36, 0.28)' : `${preset.accent}33`,
      textOnStage: isTet ? '#FFFBEB' : '#FFFFFF',
      textOnAccent: preset.onAccent,
      contrastRatioNote: 'WCAG AA >= 4.5:1',
    },
    dateRangeLabel: isTet
      ? '20.01 – 06.02 · ĐINH MÙI 2027'
      : isNoel
        ? '01.12 – 25.12 · WINTER 2026'
        : isSummer
          ? '01.06 – 30.06 · SUMMER 2026'
          : '28.11 – 05.12',
    ribbonText: isTet
      ? `ĐÓN TẾT ĐINH MÙI 2027 · SẮM ĐỒ DU XUÂN · ${tickets[0].discountLabel} (${tickets[0].conditionLabel}) · Nhận lộc ngay`
      : isNoel
        ? `GIÁNG SINH 2026 · HỘP QUÀ PHỤC HỒI MÙA ĐÔNG · ${tickets[0].discountLabel} (${tickets[0].conditionLabel}) · Lưu mã dùng ngay`
        : isSummer
          ? `SUMMER DROP 2026 · STREETWEAR PHỐ BIỂN · ${tickets[0].discountLabel} (${tickets[0].conditionLabel}) · Săn ngay hôm nay`
          : `${preset.navLabel} · ${tickets[0].discountLabel} (${tickets[0].conditionLabel}) · Lưu mã dùng ngay`,
    navTabLabel: preset.navLabel,
    navTabBadge: preset.navBadge,
    couponStripTitle: preset.couponTitle,
    voucherTickets: tickets,
    marqueeItems: isTet
      ? [
          'XUÂN ĐINH MÙI 2027',
          shop.shopName.toUpperCase(),
          'SẮM ĐỒ DU XUÂN',
          'LÌ XÌ CHÍNH HÃNG',
          'CHẤT LƯỢNG KIỂM CHỨNG',
        ]
      : isNoel
        ? [
            'NOEL 2026 EDITION',
            shop.shopName.toUpperCase(),
            'HỘP QUÀ DƯỠNG ẨM PHỤC HỒI',
            'SUỐI KHOÁNG NHIỆT PHÁP',
            'CHẤT LƯỢNG KIỂM CHỨNG',
          ]
        : isSummer
          ? [
              'SUMMER DROP 2026',
              shop.shopName.toUpperCase(),
              'COASTAL STREETWEAR EDIT',
              'FORM RỘNG THOÁNG MÁT',
              'CHẤT LƯỢNG KIỂM CHỨNG',
            ]
          : [
              preset.navLabel,
              shop.shopName.toUpperCase(),
              preset.dealHeadline.toUpperCase(),
              'CHẤT LƯỢNG KIỂM CHỨNG',
              'CHÍNH HÃNG 100%',
            ],
    dealGridHeadline: preset.dealHeadline,
    aovPairingHint:
      mainP && boostP && mainP.id !== boostP.id
        ? isTet
          ? `Gom set du xuân: thêm ${boostP.name.slice(0, 30)} (+${Math.round(getMinPrice(boostP) / 1000)}K) cùng ${mainP.name.slice(0, 26)} → Đủ đơn ${Math.round(primaryMin / 1000)}K, mở ngay ${tickets[0].discountLabel}!`
          : isNoel
            ? `Gom set quà Noel: thêm ${boostP.name.slice(0, 30)} (+${Math.round(getMinPrice(boostP) / 1000)}K) cùng ${mainP.name.slice(0, 26)} → Đủ đơn ${Math.round(primaryMin / 1000)}K, mở ngay ${tickets[0].discountLabel}!`
            : isSummer
              ? `Gom set đi biển/dạo phố: thêm ${boostP.name.slice(0, 30)} (+${Math.round(getMinPrice(boostP) / 1000)}K) cùng ${mainP.name.slice(0, 26)} → Đủ đơn ${Math.round(primaryMin / 1000)}K, mở ngay ${tickets[0].discountLabel}!`
              : `Gom thêm ${boostP.name.slice(0, 32)} (+${Math.round(getMinPrice(boostP) / 1000)}K) cùng ${mainP.name.slice(0, 28)} → Đủ đơn ${Math.round(primaryMin / 1000)}K, hưởng ngay ${tickets[0].discountLabel}!`
        : `Gom đủ đơn từ ${Math.round(primaryMin / 1000)}K để áp mã ${primaryCode}!`,
    voucherCode: primaryCode,
    voucherTitle: tickets[0].title,
    voucherDiscountLabel: tickets[0].discountLabel,
    voucherMinOrderVnd: primaryMin,
    topPodiumProductIds: mainIds.slice(0, 3),
    mainProductIds: mainIds,
    boosterProductIds: boosterIds,
    stopLossMinStock: 5,
  };
}

interface SeasonalCampaignRibbonProps {
  showcase: SeasonalCampaignShowcaseDto;
  onJumpToCampaign: () => void;
}

/**
 * Tầng 1B: Crisp Top Announcement Strip directly under the sticky shop header.
 */
export function SeasonalCampaignRibbon({
  showcase,
  onJumpToCampaign,
}: SeasonalCampaignRibbonProps) {
  const pal = showcase.brandHarmonyPalette;
  return (
    <button
      type="button"
      className="sf26-campaign-ribbon"
      style={
        {
          background: pal.accentColor,
          color: pal.textOnAccent,
        } as CSSProperties
      }
      onClick={onJumpToCampaign}
    >
      <span className="sf26-campaign-ribbon-dot" />
      <span>
        {showcase.ribbonText ||
          `${showcase.navTabLabel || showcase.seasonKey} · ${showcase.campaignTitle}`}
      </span>
      <span className="sf26-campaign-ribbon-cta">
        Mua ngay <ArrowRight size={12} weight="bold" />
      </span>
    </button>
  );
}

interface SeasonalCampaignStageProps {
  shop: PublicShopStorefrontDto;
  showcase: SeasonalCampaignShowcaseDto;
  savedVouchers: Record<string, boolean>;
  designMode?: boolean;
  onSaveVoucher: (code: string) => void;
  onQuickAddVariant?: (product: PublicProductDto, variant: PublicSkuDto) => Promise<boolean>;
  onQuickAddPair?: (
    mainProduct: PublicProductDto,
    mainVariant: PublicSkuDto,
    boosterProduct: PublicProductDto,
    boosterVariant: PublicSkuDto,
    voucherCode: string,
  ) => Promise<void>;
}

/**
 * DAC-46 Flagship 5-Tier Campaign Stage (`3A + 5B` Architecture):
 * - Tier 2: Full-bleed uploaded Campaign Hero Banner (or clean brand-matched gradient banner)
 * - Tier 3 (3A): Half-moon notched Coupon Ticket Strip + "Lưu tất cả mã"
 * - Tier 4: Sleek Kinetic Marquee Ticker
 * - Tier 5 (5B): Coolmate/Uniqlo minimalist 4-column deal grid (quick filter pills, 3:4 hover-swap
 *   photos, inline quick-size add bar, color swatches, Stop-Loss auto-hide) + 1 compact
 *   `[Món chính] + [AOV Booster]` pairing bar!
 */
export function SeasonalCampaignStage({
  shop,
  showcase,
  savedVouchers,
  designMode = false,
  onSaveVoucher,
  onQuickAddVariant,
  onQuickAddPair,
}: SeasonalCampaignStageProps) {
  const managed = showcase.eligibleSkuCodes !== undefined;
  const seasonStyle = useMemo(
    () => managed ? buildFallbackSeasonalShowcase(shop, showcase.seasonKey) : null,
    [managed, shop, showcase.seasonKey],
  );
  const pal = { ...seasonStyle?.brandHarmonyPalette, ...showcase.brandHarmonyPalette };
  const heroImage = showcase.heroBannerImageUrl ?? seasonStyle?.heroBannerImageUrl;
  const heroOverlay = showcase.heroBannerOverlayText ?? seasonStyle?.heroBannerOverlayText;
  const stopLossMin = Math.max(0, showcase.stopLossMinStock ?? 5);
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');
  const [addingPair, setAddingPair] = useState(false);
  const [addingSkuId, setAddingSkuId] = useState<string | null>(null);

  const byId = useMemo(
    () => new Map(shop.products.map((p) => [p.id, p])),
    [shop.products],
  );

  // Resolve main & booster products with live Stop-Loss protection (hide out-of-stock / depleted items)
  const { visibleMainProducts, visibleBoosters, hiddenStopLossCount } = useMemo(() => {
    const rawMains = (showcase.mainProductIds ?? [])
      .map((id) => byId.get(id))
      .filter((p): p is PublicProductDto => Boolean(p));
    const fallbackMains =
      managed || rawMains.length > 0
        ? rawMains
        : [...shop.products]
            .sort((a, b) => getTotalStock(b) - getTotalStock(a))
            .slice(0, 4);

    let hiddenCount = 0;
    const mains = fallbackMains.filter((p) => {
      const stk = getTotalStock(p);
      if ((managed && !getEligibleVariants(p, stopLossMin, showcase.eligibleSkuCodes?.[p.id] ?? []).length) || stk <= 0 || (stopLossMin > 0 && stk < stopLossMin)) {
        hiddenCount += 1;
        return false;
      }
      return true;
    });

    const hasExplicitSelection = (showcase.mainProductIds ?? []).length > 0;
    const rawBoosters = (showcase.boosterProductIds ?? [])
      .map((id) => byId.get(id))
      .filter((p): p is PublicProductDto => p !== undefined && (managed
        ? getEligibleVariants(p, stopLossMin, showcase.eligibleSkuCodes?.[p.id] ?? []).length > 0
        : getTotalStock(p) > 0));
    const boosters =
      managed || rawBoosters.length > 0 || hasExplicitSelection
        ? rawBoosters
        : shop.products
            .filter((p) => !mains.some((m) => m.id === p.id) && getTotalStock(p) > 0)
            .sort((a, b) => getMinPrice(a) - getMinPrice(b))
            .slice(0, 2);

    return {
      visibleMainProducts: managed || mains.length > 0 ? mains : fallbackMains.filter((p) => getTotalStock(p) > 0),
      visibleBoosters: boosters,
      hiddenStopLossCount: hiddenCount,
    };
  }, [byId, shop.products, showcase.mainProductIds, showcase.boosterProductIds, showcase.eligibleSkuCodes, stopLossMin, managed]);

  // Quick filter pills (Uniqlo / Olive Young style)
  const allGridProducts = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ product: PublicProductDto; isBooster: boolean }> = [];
    for (const p of visibleMainProducts) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        list.push({ product: p, isBooster: false });
      }
    }
    for (const p of visibleBoosters) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        list.push({ product: p, isBooster: true });
      }
    }
    return list;
  }, [visibleMainProducts, visibleBoosters]);

  const filterSubCats = useMemo(() => {
    const set = new Set<string>();
    for (const item of allGridProducts) {
      if (item.product.subCategory?.trim()) set.add(item.product.subCategory.trim());
    }
    return Array.from(set).slice(0, 4);
  }, [allGridProducts]);

  const filteredGridItems = useMemo(() => {
    if (selectedFilter === 'ALL') return allGridProducts;
    if (selectedFilter === 'BOOSTER') return allGridProducts.filter((x) => x.isBooster);
    return allGridProducts.filter((x) => x.product.subCategory === selectedFilter);
  }, [allGridProducts, selectedFilter]);

  // Voucher tickets for Tier 3 (3A)
  const tickets = useMemo<CampaignVoucherTicketDto[]>(() => {
    if (managed) {
      const voucher = shop.vouchers?.find((item) => item.isActive && item.code === showcase.voucherCode);
      if (!voucher) return [];
      return [{
        code: voucher.code,
        title: voucher.title,
        discountLabel: voucher.discountType === 'PERCENT'
          ? 'Giảm ' + voucher.discountValue + '%' : 'Giảm ' + formatVnd(voucher.discountValue),
        conditionLabel: 'Đơn từ ' + formatVnd(voucher.minOrderValue),
        discountType: voucher.discountType,
        discountValue: voucher.discountValue,
        minOrderValue: voucher.minOrderValue,
        maxDiscountVnd: voucher.maxDiscount,
      }];
    }
    if (showcase.voucherTickets && showcase.voucherTickets.length > 0) {
      return showcase.voucherTickets;
    }
    return [
      {
        code: showcase.voucherCode || 'SALE10',
        title: showcase.voucherTitle || 'Mã giảm giá chiến dịch chính hãng',
        discountLabel: showcase.voucherDiscountLabel || 'GIẢM 10%',
        conditionLabel: `Đơn từ ${formatVnd(showcase.voucherMinOrderVnd || 299000)}`,
        discountType: 'PERCENT',
        discountValue: 10,
        minOrderValue: showcase.voucherMinOrderVnd || 299000,
      },
    ];
  }, [showcase, managed, shop.vouchers]);

  const primaryTicket = tickets[0];
  const allTicketsSaved = tickets.every((t) => Boolean(savedVouchers[t.code]));

  // Pair for 5B Compact AOV Booster Strip
  const pairMain = visibleMainProducts[0] ?? null;
  const pairBooster =
    visibleBoosters.find((b) => b.id !== pairMain?.id) ??
    visibleMainProducts[1] ??
    null;

  const pairMath = useMemo(() => {
    if (!pairMain || !pairBooster || !primaryTicket) return null;
    const p1 = getMinPrice(pairMain);
    const p2 = getMinPrice(pairBooster);
    const rawSum = p1 + p2;
    const disc =
      primaryTicket.discountType === 'PERCENT'
        ? Math.min(
            primaryTicket.maxDiscountVnd ?? rawSum * 0.3,
            Math.round((rawSum * Math.min(30, primaryTicket.discountValue)) / 100),
          )
        : Math.min(rawSum * 0.3, primaryTicket.discountValue);
    const finalSum = Math.max(0, rawSum - disc);
    return { p1, p2, rawSum, disc, finalSum };
  }, [pairMain, pairBooster, primaryTicket]);

  const marqueeItems =
    showcase.marqueeItems && showcase.marqueeItems.length > 0
      ? showcase.marqueeItems
      : [
          showcase.navTabLabel || showcase.seasonKey,
          shop.shopName.toUpperCase(),
          'DEAL SỐC GIỚI HẠN',
          'CHẤT LƯỢNG KIỂM CHỨNG',
        ];

  const stageVars = {
    '--sc-accent': pal.accentColor,
    '--sc-on-accent': pal.textOnAccent,
    '--sc-bg-from': pal.stageBgFrom,
    '--sc-bg-to': pal.stageBgTo,
    '--sc-text-stage': pal.textOnStage,
    '--sc-surface-tint': pal.surfaceTint || '#F8FAFC',
  } as CSSProperties;

  const handleSaveAllTickets = () => {
    for (const t of tickets) {
      onSaveVoucher(t.code);
    }
  };

  const isTetSeason = showcase.seasonKey === 'TET';
  const isNoelSeason = showcase.seasonKey === 'NOEL';
  const isSummerSeason = showcase.seasonKey === 'SUMMER';
  const showOverlayOnBanner = Boolean(heroOverlay);

  if (!primaryTicket) {
    if (!allGridProducts.length) return null;
    return (
      <section id="sf26-seasonal-campaign-stage" className="sf26-glass-section">
        <h2>{showcase.campaignTitle}</h2>
        <p>{showcase.campaignSubtitle}</p>
        <div className="sf26-sc-filter-row">
          {allGridProducts.map(({ product }) => (
            <Link key={product.id} className="sf26-chip" to={'/products/' + product.id}>{product.name}</Link>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section
      id="sf26-seasonal-campaign-stage"
      className="sf26-campaign-stage"
      data-season={showcase.seasonKey}
      style={stageVars}
      aria-label={showcase.campaignTitle}
    >
      {/* TẦNG 2: FULL-BLEED CAMPAIGN HERO BANNER */}
      <div className="sf26-sc-hero">
        {heroImage && !showOverlayOnBanner ? (
          <div className="sf26-sc-hero-photo-wrap">
            <img
              src={heroImage}
              alt={showcase.campaignTitle}
              className="sf26-sc-hero-photo"
            />
          </div>
        ) : (
          <div
            className={`sf26-sc-hero-editorial ${heroImage ? 'has-bg-photo' : ''}`}
            style={
              heroImage
                ? { backgroundImage: `url("${heroImage}")` }
                : undefined
            }
          >
            <div className="sf26-sc-hero-copy">
              <div className="sf26-sc-hero-meta-row">
                {showcase.dateRangeLabel && (
                  <span className="sf26-sc-date-pill">{showcase.dateRangeLabel}</span>
                )}
                <span className="sf26-sc-brand-pill">
                  Zendo Mall · {shop.shopName}
                </span>
              </div>

              <h2 className="sf26-sc-hero-title">{showcase.campaignTitle}</h2>
              {showcase.campaignSubtitle && (
                <p className="sf26-sc-hero-sub">{showcase.campaignSubtitle}</p>
              )}

              <div className="sf26-sc-hero-actions">
                <a
                  href="#sf26-sc-deal-grid"
                  className="sf26-sc-btn-solid"
                  onClick={(e) => {
                    if (designMode) e.preventDefault();
                  }}
                >
                  <span>
                    {isTetSeason
                      ? 'Sắm đồ Tết ngay'
                      : isNoelSeason
                        ? 'Khám phá quà Noel'
                        : isSummerSeason
                          ? 'Săn Summer Drop'
                          : 'Mua ngay'}
                  </span>
                  <ArrowRight size={14} weight="bold" />
                </a>
                <button
                  type="button"
                  className="sf26-sc-btn-outline"
                  onClick={handleSaveAllTickets}
                >
                  {isNoelSeason ? (
                    <Gift size={14} weight="bold" />
                  ) : isSummerSeason ? (
                    <Sun size={14} weight="bold" />
                  ) : (
                    <Ticket size={14} weight="bold" />
                  )}
                  <span>
                    {allTicketsSaved
                      ? isTetSeason
                        ? `Đã nhận Lì Xì ${primaryTicket.code}`
                        : `Đã lưu mã ${primaryTicket.code}`
                      : isTetSeason
                        ? `Nhận ${primaryTicket.discountLabel}`
                        : `Lưu mã ${primaryTicket.discountLabel}`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* TẦNG 3 (3A): KHO VÉ VOUCHER KHÍA BÁN NGUYỆT (COUPON TICKET STRIP) */}
      <div className="sf26-sc-coupon-band">
        <div className="sf26-sc-coupon-header">
          <div>
            <span className="sf26-sc-eyebrow">
              {isNoelSeason ? (
                <Gift size={13} weight="fill" />
              ) : isSummerSeason ? (
                <Sun size={13} weight="fill" />
              ) : (
                <Ticket size={13} weight="fill" />
              )}
              <span>
                {isTetSeason
                  ? 'Lộc xuân trừ tiền trực tiếp tại Checkout'
                  : isNoelSeason
                    ? 'Đặc quyền Giáng Sinh 2026 · Trừ trực tiếp tại Checkout'
                    : isSummerSeason
                      ? 'Đặc quyền Summer Drop 2026 · Trừ trực tiếp tại Checkout'
                      : 'Ưu đãi trừ tiền trực tiếp tại Checkout'}
              </span>
            </span>
            <h3>{showcase.couponStripTitle || 'Kho Voucher Độc Quyền Chiến Dịch'}</h3>
          </div>
          <button
            type="button"
            className={`sf26-sc-save-all-btn ${allTicketsSaved ? 'is-saved' : ''}`}
            onClick={handleSaveAllTickets}
          >
            {allTicketsSaved ? <Check size={14} weight="bold" /> : <Lightning size={14} weight="fill" />}
            <span>
              {allTicketsSaved
                ? isTetSeason
                  ? 'Đã nhận tất cả Lì Xì'
                  : 'Đã lưu tất cả mã'
                : isTetSeason
                  ? 'Nhận tất cả Lì Xì'
                  : 'Lưu tất cả mã'}
            </span>
          </button>
        </div>

        <div className="sf26-sc-coupon-grid">
          {tickets.map((ticket) => {
            const isSaved = Boolean(savedVouchers[ticket.code]);
            return (
              <div key={ticket.code} className="sf26-sc-coupon-ticket">
                <span className="sf26-sc-notch is-left" aria-hidden="true" />
                <span className="sf26-sc-notch is-right" aria-hidden="true" />

                <div className="sf26-sc-coupon-left">
                  <span className="sf26-sc-coupon-value">{ticket.discountLabel}</span>
                  <span className="sf26-sc-coupon-cond">{ticket.conditionLabel}</span>
                </div>

                <div className="sf26-sc-coupon-divider" aria-hidden="true" />

                <div className="sf26-sc-coupon-right">
                  <div className="sf26-sc-coupon-meta">
                    <strong>{ticket.title}</strong>
                    <code>{ticket.code}</code>
                  </div>
                  <button
                    type="button"
                    className={`sf26-sc-coupon-btn ${isSaved ? 'is-saved' : ''}`}
                    onClick={() => onSaveVoucher(ticket.code)}
                  >
                    {isSaved ? (
                      <>
                        <Check size={12} weight="bold" />
                        <span>Đã lưu</span>
                      </>
                    ) : (
                      <span>Lưu mã</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* TẦNG 4: DẢI CHẠY CHỮ MẢNH (KINETIC MARQUEE TICKER) */}
      <div className="sf26-sc-marquee" aria-hidden="true">
        <div className="sf26-sc-marquee-track">
          {[0, 1, 2, 3].map((dup) => (
            <div key={dup} className="sf26-sc-marquee-group">
              {marqueeItems.map((item, idx) => (
                <span key={`${dup}-${idx}`} className="sf26-sc-marquee-item">
                  <span>{item}</span>
                  {isNoelSeason ? (
                    <Snowflake size={11} weight="fill" />
                  ) : isSummerSeason ? (
                    <Sun size={11} weight="fill" />
                  ) : (
                    <Lightning size={11} weight="fill" />
                  )}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* TẦNG 5 (5B): LƯỚI TỐI GIẢN CHUẨN COOLMATE/UNIQLO + 1 DẢI GHÉP CẶP ĐỦ ĐƠN */}
      <div id="sf26-sc-deal-grid" className="sf26-sc-deals-band">
        <div className="sf26-sc-deals-header">
          <div>
            <h3>{showcase.dealGridHeadline || 'Deal Sốc Giới Hạn'}</h3>
            <p>
              Chỉ hiển thị phân loại đủ hàng · Đã kiểm chứng độ tin cậy
              {hiddenStopLossCount > 0
                ? ` · Đã tự ẩn ${hiddenStopLossCount} SP hết ưu đãi`
                : ''}
            </p>
          </div>

          {/* Quick Category Filter Pills (Uniqlo / Olive Young pattern) */}
          <div className="sf26-sc-filter-pills" role="tablist" aria-label="Lọc nhanh chiến dịch">
            <button
              type="button"
              className={`sf26-sc-filter-pill ${selectedFilter === 'ALL' ? 'is-active' : ''}`}
              onClick={() => setSelectedFilter('ALL')}
            >
              Tất cả ({allGridProducts.length})
            </button>
            {filterSubCats.map((sub) => (
              <button
                key={sub}
                type="button"
                className={`sf26-sc-filter-pill ${selectedFilter === sub ? 'is-active' : ''}`}
                onClick={() => setSelectedFilter(sub)}
              >
                {sub}
              </button>
            ))}
            {visibleBoosters.length > 0 && (
              <button
                type="button"
                className={`sf26-sc-filter-pill ${selectedFilter === 'BOOSTER' ? 'is-active' : ''}`}
                onClick={() => setSelectedFilter('BOOSTER')}
              >
                Mua kèm đủ đơn
              </button>
            )}
          </div>
        </div>

        {/* 4-Column Borderless Coolmate/Uniqlo Minimalist Grid */}
        <div className="sf26-sc-prod-grid">
          {filteredGridItems.map(({ product, isBooster }) => {
            const minPrice = getMinPrice(product);
            const eligibleVars = getEligibleVariants(product, stopLossMin, managed ? showcase.eligibleSkuCodes?.[product.id] ?? [] : undefined);
            const primaryImg = getProductImageUrl(product);
            const secondaryImg =
              product.images && product.images.length > 1 && product.images[1] !== primaryImg
                ? product.images[1]
                : null;
            const swatches = extractColorSwatches(product);
            const rating =
              product.reviewSummary?.trustWeightedRating ??
              product.reviewSummary?.avgRating ??
              0;
            const promoBadge = isBooster
              ? isTetSeason
                ? 'QUÀ TẾT'
                : isNoelSeason
                  ? 'QUÀ NOEL'
                  : isSummerSeason
                    ? 'COMBO HÈ'
                    : 'MUA KÈM'
              : primaryTicket.discountType === 'PERCENT'
                ? `-${Math.round(primaryTicket.discountValue)}%`
                : isTetSeason
                  ? 'DEAL TẾT'
                  : isNoelSeason
                    ? 'DEAL NOEL'
                    : isSummerSeason
                      ? 'SUMMER DROP'
                      : 'DEAL SỐC';

            // Display reference pre-voucher comparison nicely when percentage voucher applies
            const estPromoPrice =
              primaryTicket.discountType === 'PERCENT'
                ? Math.round((minPrice * (100 - Math.min(30, primaryTicket.discountValue))) / 100000) * 1000
                : minPrice;

            return (
              <article key={product.id} className="sf26-sc-card">
                <div className="sf26-sc-card-media">
                  <Link
                    to={`/products/${product.id}`}
                    className="sf26-sc-card-img-link"
                    onClick={(e) => {
                      if (designMode) e.preventDefault();
                    }}
                  >
                    <img
                      src={primaryImg}
                      alt={product.name}
                      loading="lazy"
                      className={`sf26-sc-img-primary ${secondaryImg ? '' : 'is-single'}`}
                    />
                    {secondaryImg && (
                      <img
                        src={secondaryImg}
                        alt={`${product.name} góc 2`}
                        loading="lazy"
                        className="sf26-sc-img-secondary"
                      />
                    )}
                  </Link>

                  <span className="sf26-sc-badge-tag">{promoBadge}</span>

                  {/* Coolmate-style Quick-Add Size Bar on Hover */}
                  {!designMode && onQuickAddVariant && eligibleVars.length > 0 && (
                    <div className="sf26-sc-quick-bar">
                      <span className="sf26-sc-quick-label">Thêm nhanh:</span>
                      <div className="sf26-sc-quick-sizes">
                        {eligibleVars.slice(0, 4).map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            disabled={addingSkuId === v.id}
                            className="sf26-sc-size-btn"
                            title={`Thêm ${v.skuCode} (${formatVnd(v.sellingPrice)}) vào giỏ`}
                            onClick={async (e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setAddingSkuId(v.id);
                              try {
                                await onQuickAddVariant(product, v);
                              } finally {
                                setAddingSkuId(null);
                              }
                            }}
                          >
                            {addingSkuId === v.id ? '…' : getVariantQuickLabel(v)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Clean 3-row info below photo */}
                <div className="sf26-sc-card-body">
                  <div className="sf26-sc-card-toprow">
                    <div className="sf26-sc-swatches">
                      {swatches.length > 0 ? (
                        swatches.map((hex, i) => (
                          <span
                            key={`${hex}-${i}`}
                            className="sf26-sc-swatch"
                            style={{ background: hex }}
                          />
                        ))
                      ) : (
                        <span className="sf26-sc-trust-mini">
                          <ShieldCheck size={12} weight="fill" />
                          <span>Khiên Xanh</span>
                        </span>
                      )}
                    </div>
                    <span className="sf26-sc-rating">
                      <Star size={11} weight="fill" color="#d97706" />
                      <span>{rating > 0 ? rating.toFixed(1) : 'Mới'}</span>
                    </span>
                  </div>

                  <Link
                    to={`/products/${product.id}`}
                    className="sf26-sc-card-title"
                    onClick={(e) => {
                      if (designMode) e.preventDefault();
                    }}
                  >
                    {product.name}
                  </Link>

                  <div className="sf26-sc-card-price-row">
                    <strong>{formatVnd(estPromoPrice)}</strong>
                    {estPromoPrice < minPrice && (
                      <span className="sf26-sc-price-old">{formatVnd(minPrice)}</span>
                    )}
                    <span className="sf26-sc-price-hint">
                      <Tag size={11} weight="fill" />
                      <span>{primaryTicket.code}</span>
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* 5B: 1 DẢI DUY NHẤT "GHÉP CẶP ĐỦ ĐƠN (AOV_BOOSTER)" */}
        {pairMain && pairBooster && pairMath && (
          <div className="sf26-sc-bundle-strip">
            <div className="sf26-sc-bundle-items">
              <div className="sf26-sc-bundle-mini">
                <img src={getProductImageUrl(pairMain)} alt={pairMain.name} />
                <div>
                  <span className="sf26-sc-bundle-role">Sản phẩm chính</span>
                  <strong>{pairMain.name}</strong>
                  <span>{formatVnd(pairMath.p1)}</span>
                </div>
              </div>

              <span className="sf26-sc-bundle-plus" aria-hidden="true">
                <Plus size={15} weight="bold" />
              </span>

              <div className="sf26-sc-bundle-mini">
                <img src={getProductImageUrl(pairBooster)} alt={pairBooster.name} />
                <div>
                  <span className="sf26-sc-bundle-role">Món mua kèm đủ đơn</span>
                  <strong>{pairBooster.name}</strong>
                  <span>{formatVnd(pairMath.p2)}</span>
                </div>
              </div>
            </div>

            <div className="sf26-sc-bundle-cta-box">
              <div className="sf26-sc-bundle-pricing">
                <span className="sf26-sc-bundle-note">
                  {showcase.aovPairingHint ||
                    `Đủ ngưỡng áp mã ${primaryTicket.code} (tiết kiệm ${formatVnd(pairMath.disc)})`}
                </span>
                <div className="sf26-sc-bundle-totals">
                  <span className="sf26-sc-price-old">{formatVnd(pairMath.rawSum)}</span>
                  <strong>{formatVnd(pairMath.finalSum)}</strong>
                  <span className="sf26-sc-save-chip">Tiết kiệm {formatVnd(pairMath.disc)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={designMode || addingPair}
                className="sf26-sc-bundle-btn"
                onClick={async () => {
                  if (designMode) return;
                  const v1 = getEligibleVariants(pairMain, stopLossMin, managed ? showcase.eligibleSkuCodes?.[pairMain.id] ?? [] : undefined)[0];
                  const v2 =
                    getEligibleVariants(pairBooster, stopLossMin, managed ? showcase.eligibleSkuCodes?.[pairBooster.id] ?? [] : undefined)[0];
                  if (!v1 || !v2) return;
                  onSaveVoucher(primaryTicket.code);
                  if (!onQuickAddPair) return;
                  setAddingPair(true);
                  try {
                    await onQuickAddPair(pairMain, v1, pairBooster, v2, primaryTicket.code);
                  } finally {
                    setAddingPair(false);
                  }
                }}
              >
                <ShoppingCartSimple size={15} weight="bold" />
                <span>{addingPair ? 'Đang thêm cặp...' : 'Thêm cả cặp vào giỏ'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
