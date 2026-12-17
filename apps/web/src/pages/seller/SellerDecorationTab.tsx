import { ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowsOutSimple,
  ArrowSquareOut,
  ArrowUp,
  Check,
  CheckCircle,
  Code,
  Columns,
  Crosshair,
  Desktop,
  DeviceMobile,
  DeviceTablet,
  Eye,
  FloppyDisk,
  Globe,
  Lightning,
  MagicWand,
  PaintBrushBroad,
  Plus,
  Sparkle,
  Trash,
  UploadSimple,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { buildShopPath, formatVnd } from '../../services/catalogApi';
import {
  publishShopDecoration,
  SeasonalCampaignShowcaseDto,
  SeasonKey,
  SellerProductDto,
  SellerShopDto,
  StorefrontAtmosphereEffect,
  StorefrontBlockDto,
  StorefrontBlockType,
  StorefrontFontPreset,
  StorefrontMotionPreset,
  StorefrontPageStyleDto,
  suggestShopDecoration,
  uploadSellerMedia,
} from '../../services/sellerApi';
import { Theme } from '@astryxdesign/core/theme';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { themes } from '../../astryx-themes';
import {
  generateFullStorefrontHtmlDocument,
  parseFullStorefrontHtmlDocument,
  sanitizeScopedCssClient,
} from '../../utils/storefrontStudioCodeSync';
import '../../styles/astryx-tokens.css';

interface SellerDecorationTabProps {
  token: string;
  shop: SellerShopDto | null;
  products: SellerProductDto[];
  onDecorationPublished: () => Promise<void>;
}

const MAX_BLOCKS = 8;

const DEFAULT_PAGE_STYLE: StorefrontPageStyleDto = {
  contentWidth: 'WIDE',
  backgroundColor: '#f6f5f2',
  backgroundGradient: '',
  backgroundImageUrl: '',
  backgroundFit: 'COVER',
  backgroundOverlayOpacity: 24,
  backgroundParallax: true,
  surfaceColor: '#ffffff',
  glassmorphism: true,
  fontPreset: 'MODERN',
  patternPreset: 'NONE',
  effectPreset: 'FLOAT',
  atmosphereEffect: 'NONE',
  motionPreset: 'SHIMMER_GLOW',
  marqueeEnabled: false,
  marqueeText: '',
  marqueeBgColor: '#09090b',
  sectionGap: 42,
  sidePadding: 24,
  cornerRadius: 24,
  coverHeight: 220,
};

const BLOCK_TYPE_LABELS: Record<StorefrontBlockType, string> = {
  HERO_BANNER: 'Cinema Hero Tràn Viền (86vh)',
  SEASONAL_CAMPAIGN: 'Kệ Chiến Dịch Đa Mùa (5 Tầng)',
  FLASH_DEAL: 'Limited Drop Đếm Ngược',
  PRODUCT_SPOTLIGHT: 'Sản Phẩm Tâm Điểm Runway',
  SHOP_THE_LOOK: 'Phối Đồ Tương Tác (Shop The Look)',
  PRODUCT_COLLECTION: 'Kệ Trưng Bày Editorial',
  LOOKBOOK_GRID: 'Lưới Bento Bất Đối Xứng',
  PROMO_HIGHLIGHT: 'Thẻ Đặc Quyền Voucher',
  BRAND_STORY: 'Tuyên Ngôn Thương Hiệu',
  CUSTOM_HTML: 'Khối HTML5 Tự Thiết Kế',
};

const GRADIENT_PRESETS: Array<{ label: string; css: string; bg: string }> = [
  {
    label: 'Obsidian Dark 2026',
    css: 'radial-gradient(circle at 18% 12%, #181826 0%, #09090b 56%, #050507 100%)',
    bg: '#09090b',
  },
  {
    label: 'Midnight Frost Glass',
    css: 'radial-gradient(circle at 75% 12%, #1e293b 0%, #0b1120 55%, #060913 100%)',
    bg: '#0b1120',
  },
  {
    label: 'Editorial Warm Paper',
    css: 'linear-gradient(135deg, #f8f6f1 0%, #f5f2eb 54%, #ebe4d5 100%)',
    bg: '#f5f2eb',
  },
  {
    label: 'Tết Kem Ấm & Đỏ Xuân',
    css: 'linear-gradient(180deg, #fffdf9 0%, #faf6ee 52%, #f5efe2 100%)',
    bg: '#faf6ee',
  },
  {
    label: 'Tết Đỏ Sơn Mài (Tối)',
    css: 'radial-gradient(circle at 22% 14%, #5c0d16 0%, #28060a 56%, #140305 100%)',
    bg: '#28060a',
  },
  {
    label: 'Rhode Clean Mist',
    css: 'linear-gradient(150deg, #f0f9ff 0%, #ffffff 55%, #ecfeff 100%)',
    bg: '#f2f6f9',
  },
  {
    label: 'Rose Glaze Atelier',
    css: 'linear-gradient(145deg, #fdf2f8 0%, #ffffff 50%, #ffe4e6 100%)',
    bg: '#fcf3f6',
  },
];

const CURATED_WALLPAPERS: Array<{ label: string; url: string }> = [
  {
    label: 'Flagship Concrete',
    url: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1600&q=80',
  },
  {
    label: 'Runway Atelier',
    url: 'https://images.unsplash.com/photo-1441984904996-e0b6ba687e04?w=1600&q=80',
  },
  {
    label: 'Silk & Daylight',
    url: 'https://images.unsplash.com/photo-1556228720-195a672e8a03?w=1600&q=80',
  },
  {
    label: 'Clean Beauty Lab',
    url: 'https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=1600&q=80',
  },
];

interface VibePreset {
  id: string;
  name: string;
  desc: string;
  prompt: string;
  accent: string;
}

const VIBE_PRESETS: VibePreset[] = [
  {
    id: 'obsidian_liquid_2026',
    name: 'Obsidian Liquid Glass 2026',
    desc: 'Nền tối sâu · Aurora Mesh · Kính lỏng Apple',
    prompt:
      'Thiết kế chuẩn 2026 Obsidian Liquid Glass nền tối dark, đốm sáng Aurora chuyển động, thẻ kính mờ phát sáng viền và phối đồ Shop the Look',
    accent: '#10b981',
  },
  {
    id: 'editorial_runway_2026',
    name: 'Editorial Luxury Runway',
    desc: 'Giấy kem tạp chí · Serif lớn · Bụi vàng 60fps',
    prompt:
      'Thiết kế phong cách Editorial Luxury Runway tạp chí chữ Serif, nền kem ấm, hạt ánh sao lấp lánh và kệ sản phẩm trượt ngang Carousel',
    accent: '#1c1917',
  },
  {
    id: 'midnight_frost_bokeh',
    name: 'Midnight Frost Bokeh',
    desc: 'Đêm băng giá · Hạt Bokeh chiều sâu · Flash Drop',
    prompt:
      'Thiết kế chiến dịch Thu Đông Midnight Frost Bokeh tuyết rơi có chiều sâu, nền tối kính mờ Glassmorphism, Flash Sale và Shop the Look',
    accent: '#38bdf8',
  },
  {
    id: 'tet_crimson_atelier',
    name: 'Tết Đinh Mùi 2027 · Kem Ấm & Đỏ Tươi',
    desc: 'Nền kem sáng ấm · Đỏ xuân · Bao Lì Xì',
    prompt:
      'Thiết kế chiến dịch Tết Đinh Mùi 2027 nền kem sáng ấm áp, điểm nhấn đỏ tươi may mắn, bao lì xì đầu xuân và Flash Sale giờ vàng',
    accent: '#d92d20',
  },
];

function createNewStudioBlock(
  type: StorefrontBlockType,
  shopName: string,
  products: SellerProductDto[],
): StorefrontBlockDto {
  const id = `blk-${type.toLowerCase()}-${Date.now().toString().slice(-4)}`;
  const img1 =
    products[0]?.images?.[0] ??
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=1200';
  const img2 = products[1]?.images?.[0] ?? img1;

  switch (type) {
    case 'HERO_BANNER':
      return {
        id,
        type,
        enabled: true,
        width: 'FULL',
        title: `${shopName} · Chiến Dịch Mới`,
        slides: [
          {
            imageUrl: img1,
            headline: `${shopName} · Bộ Sưu Tập Mới Nhất`,
            caption: 'Thiết kế tinh tuyển · Chính hãng Mall 100% · Giao nhanh Hỏa tốc 2H',
            ctaLabel: 'Khám phá ngay',
            targetProductId: products[0]?.id ?? null,
          },
        ],
      };
    case 'FLASH_DEAL':
      return {
        id,
        type,
        enabled: true,
        width: 'CONTENT',
        title: 'Flash Deal Khung Giờ Vàng',
        discountHeadline: 'Ưu đãi giới hạn số lượng trong ngày — Săn ngay kẻo lỡ!',
        endsAt: new Date(Date.now() + 12 * 3600 * 1000).toISOString(),
        productIds: products.slice(0, 4).map((p) => p.id),
        limit: 4,
        columns: 4,
      };
    case 'PRODUCT_SPOTLIGHT':
      return {
        id,
        type,
        enabled: true,
        width: 'CONTENT',
        title: products[0]?.name || 'Sản Phẩm Tâm Điểm Của Shop',
        spotlightProductId: products[0]?.id ?? null,
        badgeText: 'BEST SELLER TUẦN NÀY',
        ctaLabel: 'Xem chi tiết & Mua ngay',
        customNote:
          products[0]?.description?.slice(0, 180) ||
          'Sản phẩm chủ lực được người mua đánh giá thực tế cao nhất tại gian hàng.',
      };
    case 'SHOP_THE_LOOK':
      return {
        id,
        type,
        enabled: true,
        width: 'CONTENT',
        title: 'Phối Trọn Bộ (Shop The Look)',
        subtitle: 'Chạm vào điểm đánh số trên bức ảnh để xem giá & đặt mua từng món',
        lookImageUrl: img2,
        hotspots: products.slice(0, 3).map((p, idx) => ({
          id: `pin-${idx + 1}`,
          xPercent: idx === 0 ? 34 : idx === 1 ? 66 : 48,
          yPercent: idx === 0 ? 38 : idx === 1 ? 56 : 76,
          productId: p.id,
          label: p.name.slice(0, 30),
        })),
      };
    case 'PRODUCT_COLLECTION':
      return {
        id,
        type,
        enabled: true,
        width: 'CONTENT',
        title: 'Kệ Sản Phẩm Đề Xuất',
        subtitle: 'Tuyển chọn bởi Chủ shop & AI Trust Score',
        selectionMode: 'MANUAL',
        productIds: products.slice(0, 4).map((p) => p.id),
        limit: 8,
        columns: 4,
        displayStyle: 'GRID',
        cardStyle: 'ELEVATED',
      };
    case 'LOOKBOOK_GRID':
      return {
        id,
        type,
        enabled: true,
        width: 'CONTENT',
        title: 'Khám Phá Theo Danh Mục',
        tiles: [
          { imageUrl: img1, label: products[0]?.subCategory || 'Bán chạy nhất' },
          { imageUrl: img2, label: products[1]?.subCategory || 'Hàng mới về' },
        ],
      };
    case 'PROMO_HIGHLIGHT':
      return {
        id,
        type,
        enabled: true,
        width: 'CONTENT',
        title: 'Mã Giảm Giá & Ưu Đãi Của Shop',
        subtitle: 'Lưu mã giảm giá để áp dụng trực tiếp ở bước thanh toán',
      };
    case 'BRAND_STORY':
      return {
        id,
        type,
        enabled: true,
        width: 'CONTENT',
        title: `Câu Chuyện Thương Hiệu ${shopName}`,
        storyImageUrl: img1,
        storyBody:
          'Cam kết 100% sản phẩm chính hãng, đánh giá xác thực minh bạch và hỗ trợ đổi trả tận tâm.',
        highlights: ['Chính hãng Mall 100%', 'Đổi trả 7 ngày', 'Tư vấn AI 24/7'],
      };
    case 'SEASONAL_CAMPAIGN': {
      const mainIds = products.slice(0, 4).map((p) => p.id);
      const boosterIds = products.slice(4, 6).map((p) => p.id);
      const fallbackBoosters =
        boosterIds.length > 0 ? boosterIds : products.length >= 2 ? [products[products.length - 1].id] : [];
      return {
        id,
        type,
        enabled: true,
        width: 'FULL',
        title: `Chiến Dịch Đa Mùa · ${shopName}`,
        seasonalShowcase: {
          seasonKey: 'BLACK_FRIDAY',
          campaignTitle: 'BLACK FRIDAY · GIẢM ĐẾN 25%',
          campaignSubtitle: `Tuyển chọn sản phẩm đánh giá tốt tại ${shopName} · Tự động khóa phân loại sắp hết.`,
          heroBannerImageUrl: null,
          brandHarmonyPalette: {
            accentColor: '#D2FF00',
            surfaceTint: '#F8FAF5',
            borderTone: 'rgba(210, 255, 0, 0.45)',
            badgeLabel: 'BLACK FRIDAY · DEAL SỐC',
            ornamentStyle: 'CYBER_STAGE',
            stageBgFrom: '#060904',
            stageBgTo: '#172606',
            spotlightGlow: 'rgba(210, 255, 0, 0.28)',
            textOnStage: '#FFFFFF',
            textOnAccent: '#0B0F08',
            contrastRatioNote: 'WCAG AA >= 4.5:1',
          },
          dateRangeLabel: '28.11 – 05.12',
          ribbonText: 'BLACK FRIDAY · GIẢM ĐẾN 25% · LƯU VOUCHER -35K DÙNG NGAY',
          navTabLabel: 'BLACK FRIDAY',
          navTabBadge: 'MUA 1 TẶNG 1',
          couponStripTitle: 'Kho Voucher Độc Quyền Chiến Dịch',
          voucherTickets: [
            {
              code: 'BF35K',
              title: 'Giảm trực tiếp 35.000₫ đơn chiến dịch',
              discountLabel: 'GIẢM 35K',
              conditionLabel: 'Đơn từ 320K',
              discountType: 'FIXED',
              discountValue: 35000,
              minOrderValue: 320000,
              maxDiscountVnd: 35000,
            },
            {
              code: 'BFCOMBO50',
              title: 'Giảm 50.000₫ cho đơn Combo mua kèm',
              discountLabel: 'GIẢM 50K',
              conditionLabel: 'Đơn từ 460K',
              discountType: 'FIXED',
              discountValue: 50000,
              minOrderValue: 460000,
              maxDiscountVnd: 50000,
            },
          ],
          marqueeItems: [
            'BLACK FRIDAY',
            shopName.toUpperCase(),
            'DEAL SỐC GIỚI HẠN',
            'ĐÁNH GIÁ XÁC THỰC',
            'CHÍNH HÃNG 100%',
          ],
          dealGridHeadline: 'Deal Sốc Giới Hạn',
          aovPairingHint: 'Gom thêm món mua kèm để đủ ngưỡng áp mã giảm trực tiếp tại Checkout!',
          voucherCode: 'BF35K',
          voucherTitle: 'Giảm trực tiếp 35.000₫ đơn chiến dịch',
          voucherDiscountLabel: 'GIẢM 35K',
          voucherMinOrderVnd: 320000,
          topPodiumProductIds: mainIds.slice(0, 3),
          mainProductIds: mainIds,
          boosterProductIds: fallbackBoosters,
          stopLossMinStock: 5,
        },
      };
    }
    case 'CUSTOM_HTML':
      return {
        id,
        type,
        enabled: true,
        width: 'CONTENT',
        title: 'Banner HTML Tùy Biến',
        htmlContent: `<div style="padding:28px;border-radius:16px;background:linear-gradient(135deg,#0f172a,#1e293b);color:#fff;text-align:center;">
  <span style="font-size:11px;letter-spacing:0.12em;text-transform:uppercase;color:#34d399;font-weight:800;">EXCLUSIVE DROP</span>
  <h2 style="margin:8px 0;font-size:26px;">Thiết Kế Khối HTML Riêng Của ${shopName}</h2>
  <p style="margin:0;opacity:0.85;font-size:14px;">Bạn có thể sửa code HTML của khối này hoặc kéo thả vị trí ngay trên trang!</p>
</div>`,
      };
  }
}

export function SellerDecorationTab({
  token,
  shop,
  products,
  onDecorationPublished,
}: SellerDecorationTabProps) {
  const [themeColor, setThemeColor] = useState(shop?.themeColor || '#111827');
  const [logoUrl, setLogoUrl] = useState<string>(shop?.logoUrl ?? '');
  const [coverUrl, setCoverUrl] = useState<string>(shop?.coverUrl ?? '');
  const [pageStyle, setPageStyle] = useState<StorefrontPageStyleDto>({
    ...DEFAULT_PAGE_STYLE,
    ...shop?.storefrontLayout?.pageStyle,
  });
  const [customCss, setCustomCss] = useState(shop?.storefrontLayout?.customCss ?? '');
  const [blocks, setBlocks] = useState<StorefrontBlockDto[]>(() =>
    shop?.storefrontLayout?.blocks?.length ? shop.storefrontLayout.blocks : [],
  );

  // Studio UI States
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioViewMode, setStudioViewMode] = useState<'visual' | 'split' | 'code'>(
    'visual',
  );
  const [viewportMode, setViewportMode] = useState<'desktop' | 'tablet' | 'mobile'>(
    'desktop',
  );
  const [selectedRegion, setSelectedRegion] = useState<'theme' | 'cover' | 'block'>(
    'theme',
  );
  const [selectedBlockId, setSelectedBlockId] = useState<string | null>(
    () => blocks[0]?.id ?? null,
  );
  const [placingPinBlockId, setPlacingPinBlockId] = useState<string | null>(null);
  const [pinTargetProductId, setPinTargetProductId] = useState<string>(
    () => products[0]?.id ?? '',
  );

  // Full Page HTML5 + CSS Code State (2-way synced!)
  const [fullPageCode, setFullPageCode] = useState('');
  const [codeDirty, setCodeDirty] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);

  // Embedded Sidekick AI Bar State
  const [aiDesignPrompt, setAiDesignPrompt] = useState('');
  const [aiWebSearch, setAiWebSearch] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const inlineFrameRef = useRef<HTMLIFrameElement>(null);
  const fullStudioFrameRef = useRef<HTMLIFrameElement>(null);

  // Restore when shop reloads
  useEffect(() => {
    if (!shop) return;
    setThemeColor(shop.themeColor || '#111827');
    setLogoUrl(shop.logoUrl ?? '');
    setCoverUrl(shop.coverUrl ?? '');
    setPageStyle({
      ...DEFAULT_PAGE_STYLE,
      ...shop.storefrontLayout?.pageStyle,
    });
    setCustomCss(shop.storefrontLayout?.customCss ?? '');
    if (shop.storefrontLayout?.blocks?.length) {
      setBlocks(shop.storefrontLayout.blocks);
      setSelectedBlockId((prev) => prev ?? shop.storefrontLayout?.blocks?.[0]?.id ?? null);
    }
  }, [shop?.id, shop?.storefrontLayout?.version]);

  // Listen for staged themes sent from SellerAiAssistantDrawer
  useEffect(() => {
    if (!shop?.id) return;
    const applyStaged = (draft: {
      shopId: string;
      payload: {
        themeColor?: string;
        blocks?: StorefrontBlockDto[];
        pageStyle?: StorefrontPageStyleDto;
        customCss?: string;
      };
    }) => {
      if (draft.shopId !== shop.id || !draft.payload.blocks?.length) return;
      setThemeColor(draft.payload.themeColor ?? shop.themeColor ?? '#111827');
      setBlocks(draft.payload.blocks.slice(0, MAX_BLOCKS));
      if (draft.payload.pageStyle) {
        setPageStyle({ ...DEFAULT_PAGE_STYLE, ...draft.payload.pageStyle });
      }
      if (draft.payload.customCss !== undefined) {
        setCustomCss(draft.payload.customCss);
      }
      setCodeDirty(false);
      setStudioOpen(true);
      setFeedback({
        type: 'ok',
        text: 'Đã nạp bản thiết kế vào trình chỉnh sửa toàn màn hình! Bạn có thể kéo thả tinh chỉnh thêm rồi bấm Lưu & Xuất bản.',
      });
      sessionStorage.removeItem('dacn2_sidekick_decoration_draft');
    };
    const onStage = (e: Event) => applyStaged((e as CustomEvent).detail);
    window.addEventListener('dacn2:stage-decoration', onStage);
    return () => window.removeEventListener('dacn2:stage-decoration', onStage);
  }, [shop?.id]);

  // Auto-keep `fullPageCode` synced whenever visual state changes (unless user is actively typing unapplied edits)
  useEffect(() => {
    if (codeDirty) return;
    const html = generateFullStorefrontHtmlDocument(
      {
        shopName: shop?.name || 'Gian Hàng Chính Hãng',
        themeColor,
        logoUrl,
        coverUrl,
        pageStyle,
        customCss,
        blocks,
      },
      products,
    );
    setFullPageCode(html);
  }, [
    shop?.name,
    themeColor,
    logoUrl,
    coverUrl,
    pageStyle,
    customCss,
    blocks,
    products,
    codeDirty,
  ]);

  // Broadcast live draft to BOTH inline preview iframe and Full-Screen Studio iframe + receive canvas clicks/drags!
  const broadcastDraftToFrames = () => {
    if (!shop?.id) return;
    const msg = {
      type: 'dacn2:studio-draft',
      shopId: shop.id,
      selectedBlockId,
      placingPinBlockId,
      payload: {
        themeColor,
        logoUrl,
        coverUrl,
        blocks,
        pageStyle,
        customCss,
      },
    };
    inlineFrameRef.current?.contentWindow?.postMessage(msg, window.location.origin);
    fullStudioFrameRef.current?.contentWindow?.postMessage(msg, window.location.origin);
  };

  useEffect(() => {
    broadcastDraftToFrames();
  }, [
    studioOpen,
    shop?.id,
    themeColor,
    logoUrl,
    coverUrl,
    blocks,
    pageStyle,
    customCss,
    selectedBlockId,
    placingPinBlockId,
  ]);

  useEffect(() => {
    if (!shop?.id) return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.data?.shopId !== shop.id) {
        return;
      }
      const d = event.data;
      if (d.type === 'dacn2:studio-ready') {
        broadcastDraftToFrames();
      } else if (d.type === 'dacn2:studio-select') {
        if (d.region === 'block' && d.blockId) {
          setSelectedRegion('block');
          setSelectedBlockId(String(d.blockId));
        } else if (d.region === 'cover') {
          setSelectedRegion('cover');
        } else {
          setSelectedRegion('theme');
        }
      } else if (
        d.type === 'dacn2:studio-move' &&
        Number.isInteger(d.from) &&
        Number.isInteger(d.to)
      ) {
        setCodeDirty(false);
        setBlocks((prev) => {
          const enabledList = prev.filter((b) => b.enabled !== false);
          const fromBlk = enabledList[d.from];
          const toBlk = enabledList[d.to];
          if (!fromBlk || !toBlk) return prev;
          const realFrom = prev.findIndex((x) => x.id === fromBlk.id);
          const realTo = prev.findIndex((x) => x.id === toBlk.id);
          if (realFrom < 0 || realTo < 0 || realFrom === realTo) return prev;
          const copy = [...prev];
          const [moved] = copy.splice(realFrom, 1);
          copy.splice(realTo, 0, moved);
          return copy;
        });
      } else if (d.type === 'dacn2:studio-toggle-width' && d.blockId) {
        setCodeDirty(false);
        setBlocks((prev) =>
          prev.map((b) =>
            b.id === d.blockId
              ? { ...b, width: b.width === 'FULL' ? 'CONTENT' : 'FULL' }
              : b,
          ),
        );
      } else if (d.type === 'dacn2:studio-duplicate' && d.blockId) {
        setCodeDirty(false);
        setBlocks((prev) => {
          if (prev.length >= MAX_BLOCKS) return prev;
          const idx = prev.findIndex((b) => b.id === d.blockId);
          if (idx < 0) return prev;
          const clone: StorefrontBlockDto = {
            ...JSON.parse(JSON.stringify(prev[idx])),
            id: `blk-copy-${Date.now().toString().slice(-4)}`,
            title: `${prev[idx].title || 'Khối'} (Bản sao)`,
          };
          const next = [...prev];
          next.splice(idx + 1, 0, clone);
          setSelectedBlockId(clone.id);
          return next;
        });
      } else if (d.type === 'dacn2:studio-delete' && d.blockId) {
        setCodeDirty(false);
        setBlocks((prev) => prev.filter((b) => b.id !== d.blockId));
      } else if (
        d.type === 'dacn2:studio-place-pin' &&
        d.blockId &&
        typeof d.xPercent === 'number' &&
        typeof d.yPercent === 'number'
      ) {
        const targetProd =
          products.find((p) => p.id === pinTargetProductId) ?? products[0];
        if (!targetProd) return;
        setCodeDirty(false);
        setBlocks((prev) =>
          prev.map((b) => {
            if (b.id !== d.blockId) return b;
            const curr = b.hotspots ?? [];
            const nextPin = {
              id: `pin-${Date.now().toString().slice(-4)}`,
              xPercent: d.xPercent,
              yPercent: d.yPercent,
              productId: targetProd.id,
              label: targetProd.name.slice(0, 32),
            };
            return { ...b, hotspots: [...curr.slice(0, 5), nextPin] };
          }),
        );
        setPlacingPinBlockId(null);
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  });

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedBlockId) ?? null,
    [blocks, selectedBlockId],
  );

  const updateSelectedBlock = (patch: Partial<StorefrontBlockDto>) => {
    if (!selectedBlock) return;
    setCodeDirty(false);
    setBlocks((prev) =>
      prev.map((b) => (b.id === selectedBlock.id ? { ...b, ...patch } : b)),
    );
  };

  const computeTextOnHex = (hex: string): string => {
    const clean = hex.replace('#', '').trim();
    const full =
      clean.length === 3
        ? clean
            .split('')
            .map((c) => c + c)
            .join('')
        : clean;
    if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#FFFFFF';
    const r = parseInt(full.slice(0, 2), 16) / 255;
    const g = parseInt(full.slice(2, 4), 16) / 255;
    const b = parseInt(full.slice(4, 6), 16) / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 0.44 ? '#0B0F19' : '#FFFFFF';
  };

  const updateSeasonalShowcase = (patch: Partial<SeasonalCampaignShowcaseDto>) => {
    if (!selectedBlock || selectedBlock.type !== 'SEASONAL_CAMPAIGN') return;
    const fallback = createNewStudioBlock('SEASONAL_CAMPAIGN', shop?.name || 'Shop', products)
      .seasonalShowcase!;
    const current = selectedBlock.seasonalShowcase ?? fallback;
    updateSelectedBlock({
      seasonalShowcase: {
        ...current,
        ...patch,
      },
    });
  };

  async function uploadAsset(
    e: ChangeEvent<HTMLInputElement>,
    key: string,
    folder: 'shops' | 'banners',
    onUrl: (url: string) => void,
  ) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingKey(key);
    try {
      const res = await uploadSellerMedia(token, file, folder);
      setCodeDirty(false);
      onUrl(res.url);
      setFeedback({ type: 'ok', text: 'Đã tải ảnh lên Cloudflare R2 thành công!' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Tải ảnh R2 thất bại.',
      });
    } finally {
      setUploadingKey(null);
    }
  }

  async function runAiDesignPrompt(customPrompt?: string) {
    const p = (customPrompt ?? aiDesignPrompt).trim();
    setSuggesting(true);
    setFeedback(null);
    try {
      const res = await suggestShopDecoration({
        shopName: shop?.name || 'Gian hàng',
        description: shop?.description || '',
        policyAndPromotions: shop?.policyAndPromotions || '',
        products,
        prompt: p || 'Thiết kế giao diện cao cấp hiện đại có điểm nhấn và Shop the Look',
        enableWebSearch: aiWebSearch,
      });
      setCodeDirty(false);
      setThemeColor(res.themeColor);
      setBlocks(res.blocks.slice(0, MAX_BLOCKS));
      if (res.pageStyle) {
        setPageStyle({ ...DEFAULT_PAGE_STYLE, ...res.pageStyle });
      }
      if (res.customCss !== undefined) {
        setCustomCss(res.customCss);
      }
      setSelectedBlockId(res.blocks[0]?.id ?? null);
      setFeedback({
        type: 'ok',
        text:
          res.designRationale ||
          'Sidekick AI đã thiết kế mới toàn bộ Nền, Hiệu ứng & Kệ hàng! Bạn có thể kéo thả chỉnh tiếp.',
      });
    } finally {
      setSuggesting(false);
    }
  }

  function handleSyncFullCodeToCanvas() {
    setCodeError(null);
    try {
      const hydrated = parseFullStorefrontHtmlDocument(fullPageCode, {
        shopName: shop?.name || 'Gian hàng',
        themeColor,
        logoUrl,
        coverUrl,
        pageStyle,
        customCss,
        blocks,
      });
      setThemeColor(hydrated.themeColor);
      setLogoUrl(hydrated.logoUrl);
      setCoverUrl(hydrated.coverUrl);
      setPageStyle(hydrated.pageStyle);
      setCustomCss(hydrated.customCss);
      setBlocks(hydrated.blocks);
      setCodeDirty(false);
      setFeedback({
        type: 'ok',
        text: `Đã đồng bộ Full Code sang Canvas trực quan (${hydrated.blocks.length} khu vực) — tất cả các khối đều kéo thả & bấm sửa tiếp được ngay!`,
      });
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Mã nguồn HTML/CSS không hợp lệ.');
    }
  }

  async function handlePublish() {
    setPublishing(true);
    setFeedback(null);
    setCodeError(null);
    try {
      let blocksToSave = blocks;
      let styleToSave = pageStyle;
      let cssToSave = customCss;
      let accentToSave = themeColor;
      let logoToSave = logoUrl;
      let coverToSave = coverUrl;

      // If user edited Full Page Code and forgot to press "Đồng bộ", hydrate automatically first!
      if (codeDirty) {
        const hydrated = parseFullStorefrontHtmlDocument(fullPageCode, {
          shopName: shop?.name || 'Gian hàng',
          themeColor,
          logoUrl,
          coverUrl,
          pageStyle,
          customCss,
          blocks,
        });
        blocksToSave = hydrated.blocks;
        styleToSave = hydrated.pageStyle;
        cssToSave = hydrated.customCss;
        accentToSave = hydrated.themeColor;
        logoToSave = hydrated.logoUrl;
        coverToSave = hydrated.coverUrl;
        setBlocks(blocksToSave);
        setPageStyle(styleToSave);
        setCustomCss(cssToSave);
        setThemeColor(accentToSave);
        setCodeDirty(false);
      }

      sanitizeScopedCssClient(cssToSave);

      await publishShopDecoration(token, {
        themeColor: accentToSave,
        logoUrl: logoToSave.trim() || null,
        coverUrl: coverToSave.trim() || null,
        blocks: blocksToSave.slice(0, MAX_BLOCKS),
        pageStyle: styleToSave,
        customCss: cssToSave,
      });
      await onDecorationPublished();
      setFeedback({
        type: 'ok',
        text: `Đã Lưu & Xuất bản thành công! Trang /shops/${shop?.id} đã cập nhật nền, hiệu ứng và kệ sản phẩm mới.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Xuất bản thất bại.';
      setFeedback({ type: 'err', text: msg });
      setCodeError(msg);
    } finally {
      setPublishing(false);
    }
  }

  function handleAddBlock(type: StorefrontBlockType) {
    if (blocks.length >= MAX_BLOCKS) {
      setFeedback({
        type: 'err',
        text: `Giới hạn tối đa ${MAX_BLOCKS} khu vực trên trang chủ. Hãy xóa bớt 1 khối trước khi thêm mới.`,
      });
      return;
    }
    setCodeDirty(false);
    const created = createNewStudioBlock(type, shop?.name || 'Gian hàng', products);
    setBlocks((prev) => [...prev, created]);
    setSelectedRegion('block');
    setSelectedBlockId(created.id);
  }

  const toggleProductInShelf = (prodId: string) => {
    if (!selectedBlock) return;
    const curr = selectedBlock.productIds ?? [];
    const exists = curr.includes(prodId);
    const nextIds = exists
      ? curr.filter((x) => x !== prodId)
      : [...curr, prodId].slice(0, 12);
    updateSelectedBlock({
      selectionMode: 'MANUAL',
      productIds: nextIds,
      limit: Math.max(4, nextIds.length),
    });
  };

  return (
    <div className="sc-stack-col">
      {feedback && (
        <div
          className={`sc-alert ${feedback.type === 'ok' ? 'is-ok' : 'is-err'}`}
          role="status"
        >
          {feedback.type === 'ok' ? (
            <CheckCircle size={17} weight="fill" />
          ) : (
            <WarningCircle size={17} weight="fill" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Launchpad Card inside `/seller` */}
      <section
        className="sc-panel"
        style={{
          background: 'linear-gradient(135deg, #09090b 0%, #18181b 55%, #0f172a 100%)',
          color: '#fafaf9',
          border: '1px solid rgba(255,255,255,0.12)',
          padding: '22px 24px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: '0.08em',
                textTransform: 'uppercase',
                color: '#34d399',
                marginBottom: 6,
              }}
            >
              <MagicWand size={15} weight="fill" />
              <span>VISUAL STOREFRONT STUDIO · 2-WAY CODE SYNC</span>
            </span>
            <h2 style={{ margin: '0 0 6px', fontSize: 21, color: '#fff' }}>
              Thiết Kế Toàn Màn Hình Gian Hàng {shop?.name}
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: '#a1a1aa', maxWidth: 650 }}>
              Thay ảnh nền Parallax, Kính mờ Glassmorphism, bật hiệu ứng Tuyết rơi / Hoa đào
              Tết, kéo thả kệ hàng, gắn chấm chạm Shop The Look hoặc sửa trực tiếp Full Code
              HTML5 + CSS (sửa code xong vẫn kéo thả được 100%).
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '12px 20px',
                borderRadius: 12,
                border: 'none',
                background: '#10b981',
                color: '#052e16',
                fontSize: 13.5,
                fontWeight: 800,
                cursor: 'pointer',
                boxShadow: '0 10px 28px rgba(16,185,129,0.35)',
              }}
            >
              <ArrowsOutSimple size={17} weight="bold" />
              <span>Mở Trình Thiết Kế Full Màn Hình</span>
            </button>

            <button
              type="button"
              disabled={publishing}
              onClick={() => void handlePublish()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '12px 18px',
                borderRadius: 12,
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.08)',
                color: '#fff',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <FloppyDisk size={16} weight="bold" />
              <span>{publishing ? 'Đang xuất bản...' : 'Lưu & Xuất bản'}</span>
            </button>

            {shop?.id && (
              <Link
                to={buildShopPath(shop)}
                target="_blank"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '12px 16px',
                  borderRadius: 12,
                  border: '1px solid rgba(255,255,255,0.16)',
                  color: '#e4e4e7',
                  textDecoration: 'none',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                <span>Xem trang thật</span>
                <ArrowSquareOut size={15} weight="bold" />
              </Link>
            )}
          </div>
        </div>

        {/* 4 Instant Seasonal & Vibe Presets */}
        <div
          style={{
            marginTop: 18,
            paddingTop: 16,
            borderTop: '1px solid rgba(255,255,255,0.1)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 10,
          }}
        >
          {VIBE_PRESETS.map((vp) => (
            <button
              key={vp.id}
              type="button"
              disabled={suggesting}
              onClick={() => {
                setStudioOpen(true);
                void runAiDesignPrompt(vp.prompt);
              }}
              style={{
                padding: '11px 13px',
                borderRadius: 11,
                border: '1px solid rgba(255,255,255,0.12)',
                background: 'rgba(255,255,255,0.05)',
                color: '#fafaf9',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 13 }}>
                <span
                  style={{
                    width: 10,
                    height: 10,
                    borderRadius: 999,
                    background: vp.accent,
                  }}
                />
                <span>{vp.name}</span>
              </div>
              <small style={{ display: 'block', marginTop: 3, color: '#a1a1aa', fontSize: 11.5 }}>
                {vp.desc}
              </small>
            </button>
          ))}
        </div>
      </section>

      {/* Wide Live Interactive Preview right on the tab */}
      {shop?.id && (
        <div
          style={{
            borderRadius: 16,
            overflow: 'hidden',
            border: '1px solid #e4e4e7',
            boxShadow: '0 12px 34px rgba(15,23,42,0.08)',
            height: '74vh',
            minHeight: 560,
            background: '#fff',
          }}
        >
          <iframe
            ref={inlineFrameRef}
            title="Live Storefront Preview"
            src={`/shops/${shop.id}?design=1`}
            onLoad={broadcastDraftToFrames}
            style={{ width: '100%', height: '100%', border: 'none', display: 'block' }}
          />
        </div>
      )}

      {/* ====================================================================
          FULL-SCREEN VISUAL STOREFRONT STUDIO PORTAL (Visual + Split + Full Code)
          ==================================================================== */}
      {studioOpen &&
        shop?.id &&
        createPortal(
          <Theme theme={themes.gothic} mode="dark">
          <div
            className="ax-studio-portal"
            role="dialog"
            aria-modal="true"
            aria-label="Full-Screen Storefront Visual Studio"
          >
            {/* 1. Studio Top Header (Powered by Official Meta Astryx Controls) */}
            <header className="ax-studio-topbar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Button
                  variant="secondary"
                  size="sm"
                  label="Đóng Studio"
                  icon={<X size={14} weight="bold" />}
                  onClick={() => setStudioOpen(false)}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <strong style={{ fontSize: 13.5, whiteSpace: 'nowrap' }}>{shop.name}</strong>
                  <Badge
                    variant="teal"
                    label={`Astryx Studio · ${blocks.length}/${MAX_BLOCKS}`}
                  />
                </div>
              </div>

              {/* View Mode Switcher: Official Meta Astryx SegmentedControl */}
              <SegmentedControl
                label="Chế độ thiết kế Studio"
                size="sm"
                value={studioViewMode}
                onChange={(val) =>
                  setStudioViewMode(val as 'visual' | 'split' | 'code')
                }
              >
                <SegmentedControlItem
                  value="visual"
                  label="Kéo thả Trực quan"
                  icon={<Eye size={14} weight="bold" />}
                />
                <SegmentedControlItem
                  value="split"
                  label="Song song (Kéo thả + Code)"
                  icon={<Columns size={14} weight="bold" />}
                />
                <SegmentedControlItem
                  value="code"
                  label="Full Code Trang chủ"
                  icon={<Code size={14} weight="bold" />}
                />
              </SegmentedControl>

              {/* Viewport Switcher + Publish */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                {studioViewMode !== 'code' && (
                  <SegmentedControl
                    label="Kích thước màn hình xem trước"
                    size="sm"
                    value={viewportMode}
                    onChange={(val) =>
                      setViewportMode(val as 'desktop' | 'tablet' | 'mobile')
                    }
                  >
                    <SegmentedControlItem
                      value="desktop"
                      label="Máy tính"
                      isLabelHidden
                      icon={<Desktop size={15} />}
                    />
                    <SegmentedControlItem
                      value="tablet"
                      label="Máy tính bảng"
                      isLabelHidden
                      icon={<DeviceTablet size={15} />}
                    />
                    <SegmentedControlItem
                      value="mobile"
                      label="Điện thoại"
                      isLabelHidden
                      icon={<DeviceMobile size={15} />}
                    />
                  </SegmentedControl>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  label="Xem trang thật"
                  href={buildShopPath(shop)}
                  target="_blank"
                  icon={<ArrowSquareOut size={14} />}
                />

                <Button
                  variant="primary"
                  size="sm"
                  label={publishing ? 'Đang lưu...' : 'Lưu & Xuất bản'}
                  isLoading={publishing}
                  icon={<FloppyDisk size={15} weight="bold" />}
                  onClick={() => void handlePublish()}
                />
              </div>
            </header>

            {/* 2. Embedded Sidekick AI Command Bar (Customize Theme/Effects/Shelves by Chat!) */}
            <div className="ax-studio-ai-bar">
              <Sparkle size={18} weight="fill" color="#34d399" />
              <strong style={{ fontSize: 12.5, color: '#34d399', whiteSpace: 'nowrap' }}>
                AI Thiết kế:
              </strong>
              <input
                type="text"
                className="ax-studio-ai-input"
                value={aiDesignPrompt}
                onChange={(e) => setAiDesignPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void runAiDesignPrompt();
                  }
                }}
                placeholder="Nhập yêu cầu thiết kế (vd: Đổi sang Giáng Sinh tuyết rơi, nền sáng, chạy chữ Freeship và thêm phối đồ)..."
              />
              <button
                type="button"
                onClick={() => setAiWebSearch((v) => !v)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  padding: '7px 11px',
                  borderRadius: 8,
                  border: `1px solid ${
                    aiWebSearch ? '#38bdf8' : 'rgba(255,255,255,0.15)'
                  }`,
                  background: aiWebSearch
                    ? 'rgba(56,189,248,0.16)'
                    : 'rgba(255,255,255,0.05)',
                  color: aiWebSearch ? '#38bdf8' : '#a8a29e',
                  fontSize: 11.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Globe size={14} weight={aiWebSearch ? 'fill' : 'regular'} />
                <span>Google Trend</span>
              </button>
              <button
                type="button"
                disabled={suggesting}
                onClick={() => void runAiDesignPrompt()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '8px 15px',
                  borderRadius: 8,
                  border: 'none',
                  background: '#fafaf9',
                  color: '#0c0a09',
                  fontSize: 12,
                  fontWeight: 800,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <MagicWand size={15} weight="fill" />
                <span>{suggesting ? 'AI đang dựng...' : 'Biến hóa ngay'}</span>
              </button>
            </div>

            {/* 3. Main 3-Pane Studio Workspace */}
            <div
              className={`ax-studio-workspace ${
                studioViewMode === 'split'
                  ? 'is-split-code'
                  : studioViewMode === 'code'
                    ? 'is-full-code'
                    : ''
              }`}
            >
              {/* LEFT RAIL: Vibe Presets, Background & Glass, Effects & Add Blocks */}
              <aside className="ax-studio-rail">
                <div className="ax-st-group">
                  <h4>
                    <Sparkle size={14} weight="fill" color="#34d399" />
                    <span>Chủ Đề & Hiệu Ứng 1 Chạm</span>
                  </h4>
                  <div className="ax-st-preset-grid">
                    {VIBE_PRESETS.map((vp) => (
                      <button
                        key={vp.id}
                        type="button"
                        className="ax-st-preset-card"
                        onClick={() => void runAiDesignPrompt(vp.prompt)}
                      >
                        <span>{vp.name}</span>
                        <small style={{ color: '#a8a29e', fontWeight: 500, fontSize: 10.5 }}>
                          {vp.desc}
                        </small>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="ax-st-group">
                  <h4>
                    <PaintBrushBroad size={14} weight="duotone" color="#38bdf8" />
                    <span>Thay Nền & Kính Mờ</span>
                  </h4>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <label className="ax-st-field">
                      <span>Màu thương hiệu</span>
                      <input
                        type="color"
                        value={themeColor}
                        onChange={(e) => {
                          setCodeDirty(false);
                          setThemeColor(e.target.value);
                        }}
                        style={{ width: '100%', height: 32, cursor: 'pointer' }}
                      />
                    </label>
                    <label className="ax-st-field">
                      <span>Màu nền cơ bản</span>
                      <input
                        type="color"
                        value={pageStyle.backgroundColor}
                        onChange={(e) => {
                          setCodeDirty(false);
                          setPageStyle((s) => ({
                            ...s,
                            backgroundColor: e.target.value,
                          }));
                        }}
                        style={{ width: '100%', height: 32, cursor: 'pointer' }}
                      />
                    </label>
                  </div>

                  <label className="ax-st-field">
                    <span>Kho màu Gradient nền</span>
                    <select
                      value={pageStyle.backgroundGradient ?? ''}
                      onChange={(e) => {
                        const picked = GRADIENT_PRESETS.find(
                          (g) => g.css === e.target.value,
                        );
                        setCodeDirty(false);
                        setPageStyle((s) => ({
                          ...s,
                          backgroundGradient: e.target.value,
                          ...(picked ? { backgroundColor: picked.bg } : {}),
                        }));
                      }}
                    >
                      {GRADIENT_PRESETS.map((g) => (
                        <option key={g.label} value={g.css}>
                          {g.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="ax-st-field">
                    <span>Ảnh nền toàn trang (URL hoặc tải R2)</span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        type="text"
                        style={{ flex: 1 }}
                        value={pageStyle.backgroundImageUrl ?? ''}
                        onChange={(e) => {
                          setCodeDirty(false);
                          setPageStyle((s) => ({
                            ...s,
                            backgroundImageUrl: e.target.value,
                          }));
                        }}
                        placeholder="https://..."
                      />
                      <label
                        style={{
                          padding: '7px 10px',
                          borderRadius: 8,
                          background: '#292524',
                          color: '#fff',
                          fontSize: 11.5,
                          fontWeight: 700,
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <UploadSimple size={13} weight="bold" />
                        <span>{uploadingKey === 'bg' ? '...' : 'R2'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          style={{ display: 'none' }}
                          onChange={(e) =>
                            void uploadAsset(e, 'bg', 'banners', (url) =>
                              setPageStyle((s) => ({ ...s, backgroundImageUrl: url })),
                            )
                          }
                        />
                      </label>
                    </div>
                  </div>

                  {/* Quick Wallpaper Thumbnails */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 5 }}>
                    {CURATED_WALLPAPERS.map((wp) => (
                      <button
                        key={wp.label}
                        type="button"
                        title={wp.label}
                        onClick={() => {
                          setCodeDirty(false);
                          setPageStyle((s) => ({ ...s, backgroundImageUrl: wp.url }));
                        }}
                        style={{
                          padding: 0,
                          height: 38,
                          borderRadius: 6,
                          overflow: 'hidden',
                          border:
                            pageStyle.backgroundImageUrl === wp.url
                              ? '2px solid #10b981'
                              : '1px solid rgba(255,255,255,0.15)',
                          cursor: 'pointer',
                        }}
                      >
                        <img
                          src={wp.url}
                          alt={wp.label}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      </button>
                    ))}
                  </div>
                  {pageStyle.backgroundImageUrl && (
                    <>
                      <label className="ax-st-field">
                        <span>
                          Độ phủ mờ lên ảnh nền ({pageStyle.backgroundOverlayOpacity ?? 24}%)
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={80}
                          value={pageStyle.backgroundOverlayOpacity ?? 24}
                          onChange={(e) => {
                            setCodeDirty(false);
                            setPageStyle((s) => ({
                              ...s,
                              backgroundOverlayOpacity: Number(e.target.value),
                            }));
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setCodeDirty(false);
                          setPageStyle((s) => ({ ...s, backgroundImageUrl: '' }));
                        }}
                        style={{
                          padding: '5px 8px',
                          borderRadius: 6,
                          border: '1px solid rgba(255,255,255,0.14)',
                          background: 'transparent',
                          color: '#fda4af',
                          fontSize: 11,
                          cursor: 'pointer',
                        }}
                      >
                        Gỡ ảnh nền toàn trang
                      </button>
                    </>
                  )}

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 12,
                      color: '#e7e5e4',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(pageStyle.glassmorphism)}
                      onChange={(e) => {
                        setCodeDirty(false);
                        setPageStyle((s) => ({ ...s, glassmorphism: e.target.checked }));
                      }}
                    />
                    <span>Hiệu ứng Kính mờ (Glassmorphism)</span>
                  </label>

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 12,
                      color: '#e7e5e4',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(pageStyle.backgroundParallax)}
                      onChange={(e) => {
                        setCodeDirty(false);
                        setPageStyle((s) => ({
                          ...s,
                          backgroundParallax: e.target.checked,
                        }));
                      }}
                    />
                    <span>Cố định nền Parallax khi cuộn</span>
                  </label>
                </div>

                {/* Atmosphere & Motion Effects */}
                <div className="ax-st-group">
                  <h4>
                    <Lightning size={14} weight="fill" color="#fbbf24" />
                    <span>Hiệu Ứng Sống Động</span>
                  </h4>

                  <label className="ax-st-field">
                    <span>Hiệu ứng hạt không khí theo mùa</span>
                    <select
                      value={pageStyle.atmosphereEffect ?? 'NONE'}
                      onChange={(e) => {
                        setCodeDirty(false);
                        setPageStyle((s) => ({
                          ...s,
                          atmosphereEffect: e.target.value as StorefrontAtmosphereEffect,
                        }));
                      }}
                    >
                      <option value="NONE">Không bật hạt rơi</option>
                      <option value="SNOW">Tuyết rơi Thu Đông / Giáng Sinh</option>
                      <option value="SAKURA_TET">Hoa đào & mai rơi Tết</option>
                      <option value="SPARKLE">Ánh sao kim tuyến Luxury</option>
                      <option value="AURORA">Đốm sáng chuyển động Aurora</option>
                    </select>
                  </label>

                  <label className="ax-st-field">
                    <span>Chuyển động thẻ & nút mua</span>
                    <select
                      value={pageStyle.motionPreset ?? 'SHIMMER_GLOW'}
                      onChange={(e) => {
                        setCodeDirty(false);
                        setPageStyle((s) => ({
                          ...s,
                          motionPreset: e.target.value as StorefrontMotionPreset,
                        }));
                      }}
                    >
                      <option value="SHIMMER_GLOW">
                        Nổi 3D khi rê chuột + Ánh sáng Shimmer nút mua
                      </option>
                      <option value="REVEAL_FLOAT">Hiện mượt khi mở trang</option>
                      <option value="NONE">Tĩnh tiêu chuẩn</option>
                    </select>
                  </label>

                  <label className="ax-st-field">
                    <span>Phong cách Font chữ Tiêu đề</span>
                    <select
                      value={pageStyle.fontPreset ?? 'MODERN'}
                      onChange={(e) => {
                        setCodeDirty(false);
                        setPageStyle((s) => ({
                          ...s,
                          fontPreset: e.target.value as StorefrontFontPreset,
                        }));
                      }}
                    >
                      <option value="MODERN">Hiện đại sắc nét (Sans)</option>
                      <option value="LUXURY_SERIF">Tạp chí Cao cấp (Serif)</option>
                      <option value="STREETWEAR">Streetwear Đậm cá tính</option>
                      <option value="SOFT_BEAUTY">Mỹ phẩm Mềm mại</option>
                    </select>
                  </label>

                  <label
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 12,
                      color: '#e7e5e4',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(pageStyle.marqueeEnabled)}
                      onChange={(e) => {
                        setCodeDirty(false);
                        setPageStyle((s) => ({
                          ...s,
                          marqueeEnabled: e.target.checked,
                          marqueeText:
                            s.marqueeText ||
                            `FREESHIP ĐƠN TỪ 299K · CHÍNH HÃNG ${shop.name.toUpperCase()} 100%`,
                        }));
                      }}
                    />
                    <span>Bật dải chữ chạy Marquee đầu trang</span>
                  </label>

                  {pageStyle.marqueeEnabled && (
                    <input
                      type="text"
                      value={pageStyle.marqueeText ?? ''}
                      onChange={(e) => {
                        setCodeDirty(false);
                        setPageStyle((s) => ({ ...s, marqueeText: e.target.value }));
                      }}
                      placeholder="Nội dung chữ chạy..."
                      style={{
                        background: '#0c0a09',
                        border: '1px solid rgba(255,255,255,0.14)',
                        borderRadius: 8,
                        padding: '6px 9px',
                        color: '#fff',
                        fontSize: 12,
                      }}
                    />
                  )}
                </div>

                {/* Add New Section Palette */}
                <div className="ax-st-group">
                  <h4>
                    <Plus size={14} weight="bold" color="#10b981" />
                    <span>Thêm Khu Vực Lên Trang ({blocks.length}/{MAX_BLOCKS})</span>
                  </h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {(Object.keys(BLOCK_TYPE_LABELS) as StorefrontBlockType[]).map(
                      (bType) => (
                        <button
                          key={bType}
                          type="button"
                          disabled={blocks.length >= MAX_BLOCKS}
                          onClick={() => handleAddBlock(bType)}
                          style={{
                            padding: '8px 10px',
                            borderRadius: 8,
                            border: '1px solid rgba(255,255,255,0.1)',
                            background: '#0c0a09',
                            color: '#fafaf9',
                            fontSize: 12,
                            fontWeight: 600,
                            textAlign: 'left',
                            cursor: 'pointer',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <span>+ {BLOCK_TYPE_LABELS[bType]}</span>
                        </button>
                      ),
                    )}
                  </div>
                </div>
              </aside>

              {/* CENTER STAGE: Live Interactive `/shops/:shopId?design=1` Canvas (when in visual or split mode) */}
              {studioViewMode !== 'code' && (
                <main className="ax-studio-canvas-well">
                  <div
                    className={`ax-studio-iframe-shell ${
                      viewportMode === 'tablet'
                        ? 'is-tablet'
                        : viewportMode === 'mobile'
                          ? 'is-mobile'
                          : ''
                    }`}
                  >
                    <iframe
                      ref={fullStudioFrameRef}
                      title="Full-Screen Storefront Canvas"
                      src={`/shops/${shop.id}?design=1`}
                      onLoad={broadcastDraftToFrames}
                    />
                  </div>
                </main>
              )}

              {/* RIGHT PANE A: FULL STOREFRONT HTML5 + CSS SOURCE EDITOR (when in Split or Full Code mode) */}
              {studioViewMode !== 'visual' ? (
                <section className="ax-studio-code-pane">
                  <div className="ax-studio-code-head">
                    <div>
                      <strong style={{ fontSize: 12.5, color: '#fafaf9' }}>
                        index.storefront.html (Full Code Trang Chủ + CSS)
                      </strong>
                      <small style={{ display: 'block', fontSize: 11, color: '#a8a29e' }}>
                        Sửa chữ, CSS, màu hoặc dán thêm thẻ &lt;section&gt; mới → bấm Đồng bộ là
                        kéo thả tiếp được ngay!
                      </small>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {codeDirty && (
                        <button
                          type="button"
                          onClick={() => setCodeDirty(false)}
                          style={{
                            padding: '6px 10px',
                            borderRadius: 7,
                            border: '1px solid rgba(255,255,255,0.16)',
                            background: 'transparent',
                            color: '#a8a29e',
                            fontSize: 11.5,
                            cursor: 'pointer',
                          }}
                        >
                          Hoàn tác
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleSyncFullCodeToCanvas}
                        style={{
                          padding: '7px 13px',
                          borderRadius: 8,
                          border: 'none',
                          background: '#38bdf8',
                          color: '#082f49',
                          fontSize: 12,
                          fontWeight: 800,
                          cursor: 'pointer',
                        }}
                      >
                        Đồng bộ Code → Canvas Kéo thả
                      </button>
                    </div>
                  </div>
                  {codeError && (
                    <div
                      style={{
                        padding: '8px 14px',
                        background: 'rgba(225,29,72,0.2)',
                        color: '#fda4af',
                        fontSize: 12,
                        borderBottom: '1px solid rgba(225,29,72,0.35)',
                      }}
                    >
                      {codeError}
                    </div>
                  )}
                  <textarea
                    className="ax-studio-code-textarea"
                    spellCheck={false}
                    value={fullPageCode}
                    onChange={(e) => {
                      setFullPageCode(e.target.value);
                      setCodeDirty(true);
                    }}
                  />
                </section>
              ) : (
                /* RIGHT PANE B: VISUAL INSPECTOR & "THAY ĐỒ LÊN KỆ" PRODUCT PICKER */
                <aside className="ax-studio-inspector">
                  {/* Layer Stack Quick Switcher */}
                  <div className="ax-st-group">
                    <h4>Thứ Tự Khu Vực Trên Trang</h4>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      <button
                        type="button"
                        onClick={() => setSelectedRegion('cover')}
                        style={{
                          padding: '7px 9px',
                          borderRadius: 8,
                          border:
                            selectedRegion === 'cover'
                              ? '1px solid #38bdf8'
                              : '1px solid rgba(255,255,255,0.08)',
                          background:
                            selectedRegion === 'cover'
                              ? 'rgba(56,189,248,0.14)'
                              : '#0c0a09',
                          color: '#fafaf9',
                          textAlign: 'left',
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Ảnh Bìa & Logo Đầu Trang
                      </button>
                      {blocks.map((b, idx) => (
                        <div
                          key={b.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '5px 8px',
                            borderRadius: 8,
                            border:
                              selectedRegion === 'block' && selectedBlockId === b.id
                                ? '1px solid #10b981'
                                : '1px solid rgba(255,255,255,0.08)',
                            background:
                              selectedRegion === 'block' && selectedBlockId === b.id
                                ? 'rgba(16,185,129,0.14)'
                                : '#0c0a09',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedRegion('block');
                              setSelectedBlockId(b.id);
                            }}
                            style={{
                              flex: 1,
                              border: 'none',
                              background: 'transparent',
                              color: '#fafaf9',
                              textAlign: 'left',
                              fontSize: 11.5,
                              fontWeight: 600,
                              cursor: 'pointer',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {idx + 1}. {b.title || BLOCK_TYPE_LABELS[b.type]}
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              setCodeDirty(false);
                              setBlocks((prev) => {
                                const c = [...prev];
                                [c[idx - 1], c[idx]] = [c[idx], c[idx - 1]];
                                return c;
                              });
                            }}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: '#a8a29e',
                              cursor: 'pointer',
                            }}
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === blocks.length - 1}
                            onClick={() => {
                              setCodeDirty(false);
                              setBlocks((prev) => {
                                const c = [...prev];
                                [c[idx + 1], c[idx]] = [c[idx], c[idx + 1]];
                                return c;
                              });
                            }}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: '#a8a29e',
                              cursor: 'pointer',
                            }}
                          >
                            <ArrowDown size={12} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Cover & Logo Editor */}
                  {selectedRegion === 'cover' && (
                    <div className="ax-st-group">
                      <h4>Chỉnh Ảnh Bìa & Logo Gian Hàng</h4>
                      <label className="ax-st-field">
                        <span>Ảnh bìa (Cover URL)</span>
                        <input
                          type="text"
                          value={coverUrl}
                          onChange={(e) => {
                            setCodeDirty(false);
                            setCoverUrl(e.target.value);
                          }}
                        />
                      </label>
                      <label
                        style={{
                          padding: '8px 12px',
                          borderRadius: 8,
                          background: '#292524',
                          color: '#fff',
                          fontSize: 12,
                          fontWeight: 700,
                          cursor: 'pointer',
                          textAlign: 'center',
                        }}
                      >
                        <UploadSimple size={14} weight="bold" /> Tải ảnh bìa mới lên R2
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          style={{ display: 'none' }}
                          onChange={(e) =>
                            void uploadAsset(e, 'cover', 'banners', setCoverUrl)
                          }
                        />
                      </label>
                      <label className="ax-st-field">
                        <span>Chiều cao ảnh bìa ({pageStyle.coverHeight}px)</span>
                        <input
                          type="range"
                          min={110}
                          max={380}
                          value={pageStyle.coverHeight}
                          onChange={(e) => {
                            setCodeDirty(false);
                            setPageStyle((s) => ({
                              ...s,
                              coverHeight: Number(e.target.value),
                            }));
                          }}
                        />
                      </label>
                      <label className="ax-st-field">
                        <span>Logo Shop URL</span>
                        <input
                          type="text"
                          value={logoUrl}
                          onChange={(e) => {
                            setCodeDirty(false);
                            setLogoUrl(e.target.value);
                          }}
                        />
                      </label>
                    </div>
                  )}

                  {/* Context-Sensitive Selected Block Inspector ("Thay đồ lên kệ"!) */}
                  {selectedRegion === 'block' && selectedBlock && (
                    <div className="ax-st-group">
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                        }}
                      >
                        <h4>{BLOCK_TYPE_LABELS[selectedBlock.type]}</h4>
                        <button
                          type="button"
                          onClick={() => {
                            setCodeDirty(false);
                            setBlocks((prev) =>
                              prev.filter((b) => b.id !== selectedBlock.id),
                            );
                          }}
                          style={{
                            border: 'none',
                            background: 'transparent',
                            color: '#fda4af',
                            cursor: 'pointer',
                          }}
                          title="Xóa khu vực này"
                        >
                          <Trash size={15} />
                        </button>
                      </div>

                      <label className="ax-st-field">
                        <span>Tiêu đề khu vực</span>
                        <input
                          type="text"
                          value={selectedBlock.title ?? ''}
                          onChange={(e) =>
                            updateSelectedBlock({ title: e.target.value })
                          }
                        />
                      </label>

                      <label className="ax-st-field">
                        <span>Độ rộng hiển thị</span>
                        <select
                          value={selectedBlock.width ?? 'CONTENT'}
                          onChange={(e) =>
                            updateSelectedBlock({
                              width: e.target.value as 'CONTENT' | 'FULL',
                            })
                          }
                        >
                          <option value="CONTENT">Theo khung trang</option>
                          <option value="FULL">Tràn viền toàn màn hình</option>
                        </select>
                      </label>

                      {/* HERO BANNER INSPECTOR */}
                      {selectedBlock.type === 'HERO_BANNER' && (
                        <>
                          {(selectedBlock.slides ?? []).map((sl, sIdx) => (
                            <div
                              key={sIdx}
                              style={{
                                padding: 10,
                                borderRadius: 8,
                                background: '#0c0a09',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 7,
                              }}
                            >
                              <strong style={{ fontSize: 11.5 }}>
                                Slide #{sIdx + 1}
                              </strong>
                              <input
                                type="text"
                                value={sl.headline}
                                placeholder="Tiêu đề lớn"
                                onChange={(e) =>
                                  updateSelectedBlock({
                                    slides: (selectedBlock.slides ?? []).map((x, i) =>
                                      i === sIdx
                                        ? { ...x, headline: e.target.value }
                                        : x,
                                    ),
                                  })
                                }
                              />
                              <input
                                type="text"
                                value={sl.caption}
                                placeholder="Mô tả phụ"
                                onChange={(e) =>
                                  updateSelectedBlock({
                                    slides: (selectedBlock.slides ?? []).map((x, i) =>
                                      i === sIdx
                                        ? { ...x, caption: e.target.value }
                                        : x,
                                    ),
                                  })
                                }
                              />
                              <input
                                type="text"
                                value={sl.imageUrl}
                                placeholder="URL ảnh banner"
                                onChange={(e) =>
                                  updateSelectedBlock({
                                    slides: (selectedBlock.slides ?? []).map((x, i) =>
                                      i === sIdx
                                        ? { ...x, imageUrl: e.target.value }
                                        : x,
                                    ),
                                  })
                                }
                              />
                              <label
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: 7,
                                  background: '#292524',
                                  color: '#fff',
                                  fontSize: 11.5,
                                  fontWeight: 700,
                                  textAlign: 'center',
                                  cursor: 'pointer',
                                }}
                              >
                                <UploadSimple size={13} /> Tải ảnh Banner lên R2
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  style={{ display: 'none' }}
                                  onChange={(e) =>
                                    void uploadAsset(
                                      e,
                                      `slide-${sIdx}`,
                                      'banners',
                                      (url) =>
                                        updateSelectedBlock({
                                          slides: (selectedBlock.slides ?? []).map(
                                            (x, i) =>
                                              i === sIdx
                                                ? { ...x, imageUrl: url }
                                                : x,
                                          ),
                                        }),
                                    )
                                  }
                                />
                              </label>
                            </div>
                          ))}
                        </>
                      )}

                      {/* PRODUCT SPOTLIGHT INSPECTOR ("Thay món tâm điểm") */}
                      {selectedBlock.type === 'PRODUCT_SPOTLIGHT' && (
                        <>
                          <label className="ax-st-field">
                            <span>Nhãn huy hiệu nổi bật</span>
                            <input
                              type="text"
                              value={selectedBlock.badgeText ?? ''}
                              onChange={(e) =>
                                updateSelectedBlock({ badgeText: e.target.value })
                              }
                            />
                          </label>
                          <label className="ax-st-field">
                            <span>Lời giới thiệu / Câu chuyện sản phẩm</span>
                            <textarea
                              rows={3}
                              value={selectedBlock.customNote ?? ''}
                              onChange={(e) =>
                                updateSelectedBlock({ customNote: e.target.value })
                              }
                            />
                          </label>
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#e7e5e4' }}>
                            Chọn sản phẩm đưa lên Tâm điểm:
                          </span>
                          <div className="ax-prod-picker-grid">
                            {products.map((p) => {
                              const picked = selectedBlock.spotlightProductId === p.id;
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  className={`ax-prod-pick-item ${
                                    picked ? 'is-picked' : ''
                                  }`}
                                  onClick={() =>
                                    updateSelectedBlock({
                                      spotlightProductId: p.id,
                                      title: p.name,
                                    })
                                  }
                                >
                                  {p.images?.[0] && <img src={p.images[0]} alt="" />}
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <strong
                                      style={{
                                        display: 'block',
                                        fontSize: 11.5,
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}
                                    >
                                      {p.name}
                                    </strong>
                                    <small style={{ color: '#34d399' }}>
                                      {formatVnd(
                                        Math.min(
                                          ...p.variants.map((v) => v.sellingPrice),
                                        ),
                                      )}
                                    </small>
                                  </div>
                                  {picked && <Check size={15} color="#10b981" />}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}

                      {/* SHOP THE LOOK INSPECTOR (Interactive Pin Placement!) */}
                      {selectedBlock.type === 'SHOP_THE_LOOK' && (
                        <>
                          <label className="ax-st-field">
                            <span>Ảnh Phối Đồ / Bàn Mỹ Phẩm</span>
                            <input
                              type="text"
                              value={selectedBlock.lookImageUrl ?? ''}
                              onChange={(e) =>
                                updateSelectedBlock({ lookImageUrl: e.target.value })
                              }
                            />
                          </label>
                          <label
                            style={{
                              padding: '7px 10px',
                              borderRadius: 8,
                              background: '#292524',
                              color: '#fff',
                              fontSize: 11.5,
                              fontWeight: 700,
                              textAlign: 'center',
                              cursor: 'pointer',
                            }}
                          >
                            <UploadSimple size={13} /> Tải ảnh Phối đồ mới lên R2
                            <input
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              style={{ display: 'none' }}
                              onChange={(e) =>
                                void uploadAsset(e, 'look', 'banners', (url) =>
                                  updateSelectedBlock({ lookImageUrl: url }),
                                )
                              }
                            />
                          </label>

                          <label className="ax-st-field">
                            <span>1. Chọn món đồ muốn gắn lên ảnh:</span>
                            <select
                              value={pinTargetProductId}
                              onChange={(e) => setPinTargetProductId(e.target.value)}
                            >
                              {products.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name.slice(0, 42)}
                                </option>
                              ))}
                            </select>
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              setPlacingPinBlockId((curr) =>
                                curr === selectedBlock.id ? null : selectedBlock.id,
                              )
                            }
                            style={{
                              padding: '9px 12px',
                              borderRadius: 8,
                              border: 'none',
                              background:
                                placingPinBlockId === selectedBlock.id
                                  ? '#f59e0b'
                                  : '#10b981',
                              color: '#052e16',
                              fontSize: 12,
                              fontWeight: 800,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6,
                            }}
                          >
                            <Crosshair size={15} weight="bold" />
                            <span>
                              {placingPinBlockId === selectedBlock.id
                                ? 'Đang bật: Bấm thẳng vào ảnh bên trái để đặt chấm!'
                                : '2. Bấm vào đây rồi chấm vị trí trên ảnh'}
                            </span>
                          </button>

                          {(selectedBlock.hotspots ?? []).map((pin, idx) => (
                            <div
                              key={pin.id}
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                padding: '6px 9px',
                                borderRadius: 7,
                                background: '#0c0a09',
                                fontSize: 11.5,
                              }}
                            >
                              <span>
                                Chấm #{idx + 1} ({pin.xPercent}%, {pin.yPercent}%) ·{' '}
                                {pin.label}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateSelectedBlock({
                                    hotspots: (selectedBlock.hotspots ?? []).filter(
                                      (h) => h.id !== pin.id,
                                    ),
                                  })
                                }
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: '#fda4af',
                                  cursor: 'pointer',
                                }}
                              >
                                <Trash size={13} />
                              </button>
                            </div>
                          ))}
                        </>
                      )}

                      {/* PRODUCT COLLECTION & FLASH DEAL INSPECTOR ("Thay đồ lên kệ") */}
                      {(selectedBlock.type === 'PRODUCT_COLLECTION' ||
                        selectedBlock.type === 'FLASH_DEAL') && (
                        <>
                          <div
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: 8,
                            }}
                          >
                            <label className="ax-st-field">
                              <span>Số cột sản phẩm</span>
                              <select
                                value={selectedBlock.columns ?? 4}
                                onChange={(e) =>
                                  updateSelectedBlock({
                                    columns: Number(e.target.value) as 2 | 3 | 4,
                                  })
                                }
                              >
                                <option value={2}>2 cột lớn</option>
                                <option value={3}>3 cột vừa</option>
                                <option value={4}>4 cột chuẩn Mall</option>
                              </select>
                            </label>

                            {selectedBlock.type === 'PRODUCT_COLLECTION' && (
                              <label className="ax-st-field">
                                <span>Kiểu bày kệ</span>
                                <select
                                  value={selectedBlock.displayStyle ?? 'GRID'}
                                  onChange={(e) =>
                                    updateSelectedBlock({
                                      displayStyle: e.target.value as
                                        | 'GRID'
                                        | 'CAROUSEL',
                                    })
                                  }
                                >
                                  <option value="GRID">Lưới nhiều hàng</option>
                                  <option value="CAROUSEL">Trượt ngang Carousel</option>
                                </select>
                              </label>
                            )}
                          </div>

                          <label className="ax-st-field">
                            <span>Chất liệu thẻ sản phẩm</span>
                            <select
                              value={selectedBlock.cardStyle ?? 'ELEVATED'}
                              onChange={(e) =>
                                updateSelectedBlock({
                                  cardStyle: e.target.value as
                                    | 'ELEVATED'
                                    | 'GLASS'
                                    | 'MINIMAL',
                                })
                              }
                            >
                              <option value="ELEVATED">Thẻ nổi khối đổ bóng</option>
                              <option value="GLASS">Thẻ Kính mờ Glassmorphism</option>
                              <option value="MINIMAL">Tối giản không khung</option>
                            </select>
                          </label>

                          <span style={{ fontSize: 12, fontWeight: 700, color: '#34d399' }}>
                            Thay đồ lên kệ (Bấm chọn/bỏ chọn sản phẩm):
                          </span>
                          <div className="ax-prod-picker-grid">
                            {products.map((p) => {
                              const picked = (
                                selectedBlock.productIds ?? []
                              ).includes(p.id);
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  className={`ax-prod-pick-item ${
                                    picked ? 'is-picked' : ''
                                  }`}
                                  onClick={() => toggleProductInShelf(p.id)}
                                >
                                  {p.images?.[0] && <img src={p.images[0]} alt="" />}
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <strong
                                      style={{
                                        display: 'block',
                                        fontSize: 11.5,
                                        whiteSpace: 'nowrap',
                                        overflow: 'hidden',
                                        textOverflow: 'ellipsis',
                                      }}
                                    >
                                      {p.name}
                                    </strong>
                                    <small style={{ color: '#a8a29e' }}>
                                      {formatVnd(
                                        Math.min(
                                          ...p.variants.map((v) => v.sellingPrice),
                                        ),
                                      )}
                                    </small>
                                  </div>
                                  {picked && <Check size={15} color="#10b981" />}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}

                      {/* BRAND STORY INSPECTOR */}
                      {selectedBlock.type === 'BRAND_STORY' && (
                        <>
                          <label className="ax-st-field">
                            <span>Ảnh câu chuyện thương hiệu</span>
                            <input
                              type="text"
                              value={selectedBlock.storyImageUrl ?? ''}
                              onChange={(e) =>
                                updateSelectedBlock({ storyImageUrl: e.target.value })
                              }
                            />
                          </label>
                          <label className="ax-st-field">
                            <span>Nội dung câu chuyện</span>
                            <textarea
                              rows={4}
                              value={selectedBlock.storyBody ?? ''}
                              onChange={(e) =>
                                updateSelectedBlock({ storyBody: e.target.value })
                              }
                            />
                          </label>
                        </>
                      )}

                      {/* SEASONAL CAMPAIGN 5-TIER (3A + 5B) INSPECTOR (`DAC-46`) */}
                      {selectedBlock.type === 'SEASONAL_CAMPAIGN' &&
                        (() => {
                          const sc =
                            selectedBlock.seasonalShowcase ??
                            createNewStudioBlock(
                              'SEASONAL_CAMPAIGN',
                              shop?.name || 'Shop',
                              products,
                            ).seasonalShowcase!;
                          const pal = sc.brandHarmonyPalette;
                          const tickets = sc.voucherTickets ?? [];
                          const firstTicket = tickets[0];

                          return (
                            <>
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '1fr 1fr',
                                  gap: 8,
                                }}
                              >
                                <label className="ax-st-field">
                                  <span>Dịp / Mùa chiến dịch</span>
                                  <select
                                    value={sc.seasonKey}
                                    onChange={(e) =>
                                      updateSeasonalShowcase({
                                        seasonKey: e.target.value as SeasonKey,
                                      })
                                    }
                                  >
                                    <option value="BLACK_FRIDAY">Black Friday</option>
                                    <option value="NOEL">Noel / Thu Đông</option>
                                    <option value="TET">Tết Nguyên Đán</option>
                                    <option value="HALLOWEEN">Halloween Drop</option>
                                    <option value="SUMMER">Mùa Hè Sôi Động</option>
                                    <option value="CUSTOM">Chiến dịch Tự chọn</option>
                                  </select>
                                </label>

                                <label className="ax-st-field">
                                  <span>Màu nhấn Chiến dịch</span>
                                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                    <input
                                      type="color"
                                      value={pal.accentColor || '#D2FF00'}
                                      onChange={(e) => {
                                        const nextHex = e.target.value;
                                        updateSeasonalShowcase({
                                          brandHarmonyPalette: {
                                            ...pal,
                                            accentColor: nextHex,
                                            textOnAccent: computeTextOnHex(nextHex),
                                          },
                                        });
                                      }}
                                      style={{ width: 38, height: 32, padding: 2, cursor: 'pointer' }}
                                    />
                                    <input
                                      type="text"
                                      value={pal.accentColor}
                                      onChange={(e) => {
                                        const nextHex = e.target.value;
                                        updateSeasonalShowcase({
                                          brandHarmonyPalette: {
                                            ...pal,
                                            accentColor: nextHex,
                                            textOnAccent: computeTextOnHex(nextHex),
                                          },
                                        });
                                      }}
                                    />
                                  </div>
                                </label>
                              </div>

                              {/* TẦNG 1: Tab + Badge + Announcement Ribbon */}
                              <div
                                style={{
                                  fontSize: 11,
                                  fontWeight: 800,
                                  color: '#38bdf8',
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.06em',
                                  marginTop: 4,
                                }}
                              >
                                Tầng 1 · Tab Header &amp; Dải thông báo ngang
                              </div>
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '1fr 1fr',
                                  gap: 8,
                                }}
                              >
                                <label className="ax-st-field">
                                  <span>Tên Tab trên thanh Menu</span>
                                  <input
                                    type="text"
                                    value={sc.navTabLabel ?? ''}
                                    onChange={(e) =>
                                      updateSeasonalShowcase({ navTabLabel: e.target.value })
                                    }
                                    placeholder="VD: BLACK FRIDAY"
                                  />
                                </label>
                                <label className="ax-st-field">
                                  <span>Badge nhỏ phía trên Tab</span>
                                  <input
                                    type="text"
                                    value={sc.navTabBadge ?? ''}
                                    onChange={(e) =>
                                      updateSeasonalShowcase({ navTabBadge: e.target.value })
                                    }
                                    placeholder="VD: MUA 1 TẶNG 1"
                                  />
                                </label>
                              </div>
                              <label className="ax-st-field">
                                <span>Dòng chữ dải Thông báo ngang (Ribbon)</span>
                                <input
                                  type="text"
                                  value={sc.ribbonText ?? ''}
                                  onChange={(e) =>
                                    updateSeasonalShowcase({ ribbonText: e.target.value })
                                  }
                                />
                              </label>

                              {/* TẦNG 2: Ảnh Banner Full-Bleed hoặc Banner Chữ */}
                              <div
                                style={{
                                  fontSize: 11,
                                  fontWeight: 800,
                                  color: '#38bdf8',
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.06em',
                                  marginTop: 6,
                                }}
                              >
                                Tầng 2 · Ảnh Banner Chiến Dịch (hoặc Banner Chữ)
                              </div>
                              <label className="ax-st-field">
                                <span>Ảnh Banner Tầng 2 (Upload R2 hoặc dán URL)</span>
                                <div style={{ display: 'flex', gap: 6 }}>
                                  <input
                                    type="text"
                                    value={sc.heroBannerImageUrl ?? ''}
                                    onChange={(e) =>
                                      updateSeasonalShowcase({
                                        heroBannerImageUrl: e.target.value || null,
                                      })
                                    }
                                    placeholder="Để trống để dùng Banner chữ tự động"
                                  />
                                  <label
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                      padding: '6px 10px',
                                      borderRadius: 8,
                                      background: '#27272a',
                                      color: '#fff',
                                      fontSize: 11,
                                      fontWeight: 700,
                                      cursor: 'pointer',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    <UploadSimple size={13} weight="bold" />
                                    <span>
                                      {uploadingKey === 'seasonal-banner' ? 'Đang tải...' : 'Tải ảnh'}
                                    </span>
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp"
                                      style={{ display: 'none' }}
                                      onChange={(e) =>
                                        void uploadAsset(e, 'seasonal-banner', 'banners', (url) =>
                                          updateSeasonalShowcase({ heroBannerImageUrl: url }),
                                        )
                                      }
                                    />
                                  </label>
                                </div>
                              </label>
                              <label
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 7,
                                  fontSize: 11.5,
                                  color: '#e4e4e7',
                                  cursor: 'pointer',
                                }}
                              >
                                <input
                                  type="checkbox"
                                  checked={Boolean(sc.heroBannerOverlayText)}
                                  onChange={(e) =>
                                    updateSeasonalShowcase({
                                      heroBannerOverlayText: e.target.checked,
                                    })
                                  }
                                />
                                <span>
                                  Phủ chữ tiêu đề lên ảnh nền Banner (dùng cho ảnh nền chưa có chữ)
                                </span>
                              </label>
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '1fr 120px',
                                  gap: 8,
                                }}
                              >
                                <label className="ax-st-field">
                                  <span>Tiêu đề lớn Banner</span>
                                  <input
                                    type="text"
                                    value={sc.campaignTitle}
                                    onChange={(e) =>
                                      updateSeasonalShowcase({ campaignTitle: e.target.value })
                                    }
                                  />
                                </label>
                                <label className="ax-st-field">
                                  <span>Ngày áp dụng</span>
                                  <input
                                    type="text"
                                    value={sc.dateRangeLabel ?? ''}
                                    onChange={(e) =>
                                      updateSeasonalShowcase({ dateRangeLabel: e.target.value })
                                    }
                                    placeholder="28.11 – 05.12"
                                  />
                                </label>
                              </div>
                              <label className="ax-st-field">
                                <span>Mô tả ngắn dưới tiêu đề</span>
                                <textarea
                                  rows={2}
                                  value={sc.campaignSubtitle}
                                  onChange={(e) =>
                                    updateSeasonalShowcase({ campaignSubtitle: e.target.value })
                                  }
                                />
                              </label>

                              {/* TẦNG 3 (3A) & TẦNG 4 */}
                              <div
                                style={{
                                  fontSize: 11,
                                  fontWeight: 800,
                                  color: '#38bdf8',
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.06em',
                                  marginTop: 6,
                                }}
                              >
                                Tầng 3 (Kho Voucher) &amp; Tầng 4 (Chữ chạy)
                              </div>
                              <label className="ax-st-field">
                                <span>Tiêu đề Kho Vé Voucher</span>
                                <input
                                  type="text"
                                  value={sc.couponStripTitle ?? ''}
                                  onChange={(e) =>
                                    updateSeasonalShowcase({ couponStripTitle: e.target.value })
                                  }
                                />
                              </label>
                              <div
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '1fr 1fr',
                                  gap: 8,
                                }}
                              >
                                <label className="ax-st-field">
                                  <span>Mã Voucher chính</span>
                                  <input
                                    type="text"
                                    value={sc.voucherCode}
                                    onChange={(e) => {
                                      const code = e.target.value.toUpperCase();
                                      const nextTickets =
                                        tickets.length > 0
                                          ? [{ ...tickets[0], code }, ...tickets.slice(1)]
                                          : tickets;
                                      updateSeasonalShowcase({
                                        voucherCode: code,
                                        voucherTickets: nextTickets,
                                      });
                                    }}
                                  />
                                </label>
                                <label className="ax-st-field">
                                  <span>Nhãn giảm trên vé</span>
                                  <input
                                    type="text"
                                    value={firstTicket?.discountLabel ?? sc.voucherDiscountLabel ?? ''}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      const nextTickets =
                                        tickets.length > 0
                                          ? [{ ...tickets[0], discountLabel: val }, ...tickets.slice(1)]
                                          : tickets;
                                      updateSeasonalShowcase({
                                        voucherDiscountLabel: val,
                                        voucherTickets: nextTickets,
                                      });
                                    }}
                                  />
                                </label>
                              </div>
                              <label className="ax-st-field">
                                <span>Dải chạy chữ Ticker (ngăn cách bằng dấu |)</span>
                                <input
                                  type="text"
                                  value={(sc.marqueeItems ?? []).join(' | ')}
                                  onChange={(e) =>
                                    updateSeasonalShowcase({
                                      marqueeItems: e.target.value
                                        .split('|')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    })
                                  }
                                />
                              </label>

                              {/* TẦNG 5 (5B) */}
                              <div
                                style={{
                                  fontSize: 11,
                                  fontWeight: 800,
                                  color: '#38bdf8',
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.06em',
                                  marginTop: 6,
                                }}
                              >
                                Tầng 5 · Lưới Deal &amp; Ghép Cặp Đủ Đơn
                              </div>
                              <label className="ax-st-field">
                                <span>Tiêu đề Lưới Sản Phẩm Chiến Dịch</span>
                                <input
                                  type="text"
                                  value={sc.dealGridHeadline ?? ''}
                                  onChange={(e) =>
                                    updateSeasonalShowcase({ dealGridHeadline: e.target.value })
                                  }
                                />
                              </label>
                              <label className="ax-st-field">
                                <span>Dòng gợi ý Ghép Cặp Đủ Đơn (AOV Booster)</span>
                                <textarea
                                  rows={2}
                                  value={sc.aovPairingHint ?? ''}
                                  onChange={(e) =>
                                    updateSeasonalShowcase({ aovPairingHint: e.target.value })
                                  }
                                />
                              </label>

                              <span style={{ fontSize: 12, fontWeight: 700, color: '#34d399' }}>
                                Chọn sản phẩm đưa vào Lưới Chiến Dịch ({sc.mainProductIds.length} đã chọn):
                              </span>
                              <div className="ax-prod-picker-grid">
                                {products.map((p) => {
                                  const picked = sc.mainProductIds.includes(p.id);
                                  return (
                                    <button
                                      key={p.id}
                                      type="button"
                                      className={`ax-prod-pick-item ${picked ? 'is-picked' : ''}`}
                                      onClick={() => {
                                        const next = picked
                                          ? sc.mainProductIds.filter((x) => x !== p.id)
                                          : [...sc.mainProductIds, p.id];
                                        updateSeasonalShowcase({
                                          mainProductIds: next,
                                          topPodiumProductIds: next.slice(0, 3),
                                        });
                                      }}
                                    >
                                      {p.images?.[0] && <img src={p.images[0]} alt="" />}
                                      <div style={{ flex: 1, minWidth: 0 }}>
                                        <strong
                                          style={{
                                            display: 'block',
                                            fontSize: 11.5,
                                            whiteSpace: 'nowrap',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                          }}
                                        >
                                          {p.name}
                                        </strong>
                                        <small style={{ color: '#a8a29e' }}>
                                          {formatVnd(
                                            Math.min(...p.variants.map((v) => v.sellingPrice)),
                                          )}
                                        </small>
                                      </div>
                                      {picked && <Check size={15} color="#10b981" />}
                                    </button>
                                  );
                                })}
                              </div>
                            </>
                          );
                        })()}

                      {/* CUSTOM HTML INSPECTOR */}
                      {selectedBlock.type === 'CUSTOM_HTML' && (
                        <label className="ax-st-field">
                          <span>Mã HTML của khối tùy biến này</span>
                          <textarea
                            rows={8}
                            value={selectedBlock.htmlContent ?? ''}
                            onChange={(e) =>
                              updateSelectedBlock({ htmlContent: e.target.value })
                            }
                            style={{ fontFamily: 'monospace', fontSize: 11.5 }}
                          />
                        </label>
                      )}
                    </div>
                  )}
                </aside>
              )}
            </div>
          </div>
          </Theme>,
          document.body,
        )}
    </div>
  );
}
