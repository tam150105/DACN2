import { useMemo, useState } from 'react';
import {
  ArrowRight,
  CaretDown,
  CaretRight,
  Check,
  CheckCircle,
  ClipboardText,
  DownloadSimple,
  MagnifyingGlass,
  Minus,
  Package,
  PencilSimple,
  Plus,
  Printer,
  ShieldCheck,
  Sparkle,
  Star,
  Tag,
  ThumbsDown,
  ThumbsUp,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import { formatVnd } from '../../services/catalogApi';
import {
  quickUpdateSellerProduct,
  SellerProductDto,
  SellerReviewItemDto,
  SellerShopDto,
} from '../../services/sellerApi';
import {
  InventorySkuForecastDto,
  SellerAiInventoryResponseDto,
  SellerCanvasTab,
  StyleColorSentimentInsightDto,
} from '../../services/sellerSidekickApi';
import '../../styles/seller-inventory-center.css';

interface SellerInventoryCommandCenterProps {
  token: string;
  shop: SellerShopDto | null;
  products: SellerProductDto[];
  reviews: SellerReviewItemDto[];
  inventoryData: SellerAiInventoryResponseDto;
  budgetInput: string;
  onBudgetInputChange: (next: string) => void;
  onReloadInventory: (budgetVnd: number | null) => Promise<void>;
  onChangeTab: (tab: SellerCanvasTab) => void;
  onRefreshWorkspace: () => Promise<void>;
  onFeedback: (msg: string) => void;
  onError: (msg: string) => void;
  techMode: boolean;
}

type InventorySubTab = 'STOCK' | 'PROCUREMENT' | 'COMBOS';
type SortKey = 'PRIORITY' | 'STOCK_ASC' | 'VELOCITY_DESC' | 'STOCK_DESC';
type SentimentFilter = 'ALL' | 'PRAISED' | 'CRITICIZED';

interface PoCartEntry {
  variantId: string;
  productId: string;
  skuCode: string;
  qty: number;
}

const ASPECT_VI_MAP: Record<string, string> = {
  quality: 'Chất lượng tổng thể',
  general_product: 'Chất lượng chung',
  general: 'Chất lượng chung',
  colour_accuracy: 'Đúng màu sắc',
  color_accuracy: 'Đúng màu sắc',
  color: 'Màu sắc',
  colour: 'Màu sắc',
  fabric: 'Chất liệu vải',
  fabric_material: 'Chất liệu vải',
  design: 'Kiểu dáng & thiết kế',
  size_fit: 'Kích cỡ & phom dáng',
  fit_and_sizing: 'Kích cỡ & phom dáng',
  sizing: 'Kích cỡ & phom dáng',
  price: 'Mức giá hợp lý',
  packaging: 'Đóng gói',
  packing: 'Đóng gói',
  delivery: 'Giao hàng',
  shipping: 'Vận chuyển',
  seller_service: 'Tư vấn & CSKH',
  service_combined: 'Dịch vụ & giao hàng',
  service: 'Dịch vụ & CSKH',
  lipstick_colour: 'Màu son lên chuẩn',
  lipstick_texture: 'Chất son mịn môi',
  staying_power: 'Độ bám màu lâu',
  smell: 'Mùi hương',
  skincare_effectiveness: 'Hiệu quả dưỡng da',
  skin_suitability: 'Độ hợp loại da',
  skin_reaction: 'Độ dịu nhẹ / kích ứng',
  texture_absorption: 'Kết cấu & thấm nhanh',
  authenticity_expiry: 'Chính hãng & hạn dùng',
};

const STYLE_COLOR_KEYS = [
  'màu',
  'mau',
  'color',
  'colour',
  'shade',
  'tông',
  'tong',
  'mẫu',
  'style',
  'loại',
  'loai',
  'phân loại',
  'phan loai',
  'kiểu',
  'kieu',
];
const SIZE_ONLY_KEYS = ['size', 'kích cỡ', 'kich co', 'kích thước', 'kich thuoc', 'cỡ', 'co'];

function viAspect(raw: string): string {
  const k = (raw || '').trim().toLowerCase();
  const hit = ASPECT_VI_MAP[k] ?? raw.replace(/_/g, ' ').trim();
  return hit ? hit.charAt(0).toUpperCase() + hit.slice(1) : raw;
}

function extractStyleColor(attrs?: Record<string, string> | null): string {
  if (!attrs) return 'Mẫu tiêu chuẩn';
  const picked: string[] = [];
  const fallback: string[] = [];
  for (const [k, v] of Object.entries(attrs)) {
    const val = String(v ?? '').trim();
    if (!val) continue;
    const lk = k.toLowerCase();
    if (STYLE_COLOR_KEYS.some((sk) => lk.includes(sk))) {
      picked.push(val);
    } else if (!SIZE_ONLY_KEYS.some((sz) => lk.includes(sz))) {
      fallback.push(val);
    }
  }
  if (picked.length > 0) return picked.slice(0, 2).join(' · ');
  if (fallback.length > 0) return fallback.slice(0, 2).join(' · ');
  return 'Mẫu tiêu chuẩn';
}

function formatVariantAttributes(attrs?: Record<string, string> | null): string {
  if (!attrs) return 'Mặc định';
  const parts = Object.values(attrs)
    .map((v) => String(v ?? '').trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'Mặc định';
}

function formatDaysOfCover(stock: number, daysToStockout?: number | null): {
  label: string;
  tone: 'danger' | 'warn' | 'safe' | 'neutral';
} {
  if (stock <= 0) return { label: 'Hết hàng', tone: 'danger' };
  if (daysToStockout === null || daysToStockout === undefined || !Number.isFinite(daysToStockout)) {
    return { label: 'Chưa đủ tốc độ bán', tone: 'neutral' };
  }
  const rounded = Math.max(0, Math.round(daysToStockout));
  if (rounded <= 7) return { label: `~${rounded} ngày`, tone: 'danger' };
  if (rounded <= 14) return { label: `~${rounded} ngày`, tone: 'warn' };
  if (rounded > 90) return { label: '> 90 ngày', tone: 'safe' };
  return { label: `~${rounded} ngày`, tone: 'safe' };
}

function escapeCsvCell(value: string | number): string {
  const s = String(value ?? '');
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Computes live BamiBERT v3 Style/Color insights from SellerReviewItemDto[] as a client-side fallback
 * when EC2 AI Service hasn't returned styleColorSentimentInsights yet.
 */
function buildFallbackSentimentInsights(
  items: InventorySkuForecastDto[],
  reviews: SellerReviewItemDto[],
  productThumbMap: Map<string, string>,
): StyleColorSentimentInsightDto[] {
  const skuToStyle = new Map<string, string>();
  const prodStyles = new Map<string, string[]>();
  const prodNames = new Map<string, string>();

  for (const it of items) {
    const lbl = it.styleColorLabel || extractStyleColor(it.attributes);
    skuToStyle.set(`${it.productId}::${it.skuCode.toUpperCase()}`, lbl);
    prodNames.set(it.productId, it.productName);
    const list = prodStyles.get(it.productId) ?? [];
    if (!list.includes(lbl)) {
      list.push(lbl);
      prodStyles.set(it.productId, list);
    }
  }

  type Bucket = {
    productId: string;
    styleColorLabel: string;
    scope: 'VARIANT_COLOR' | 'PRODUCT';
    reviewCount: number;
    posCount: number;
    negCount: number;
    posWeight: number;
    negWeight: number;
    totWeight: number;
    ratingSum: number;
    posAspects: Map<string, number>;
    negAspects: Map<string, number>;
    posQuote: string | null;
    negQuote: string | null;
  };
  const buckets = new Map<string, Bucket>();

  for (const r of reviews) {
    if (r.aiSummary?.isSuspicious) continue;
    const pid = r.productId;
    if (!prodNames.has(pid)) continue;
    const cw = Math.max(0.2, r.aiSummary?.credibilityWeight ?? 1);
    const skuKey = `${pid}::${(r.skuCode || '').toUpperCase().trim()}`;
    let styleLbl = skuToStyle.get(skuKey) ?? null;
    let scope: 'VARIANT_COLOR' | 'PRODUCT' = 'VARIANT_COLOR';

    if (!styleLbl) {
      const lower = (r.content || '').toLowerCase();
      for (const cand of prodStyles.get(pid) ?? []) {
        if (cand !== 'Mẫu tiêu chuẩn' && cand.length >= 2 && lower.includes(cand.toLowerCase())) {
          styleLbl = cand;
          break;
        }
      }
    }
    if (!styleLbl) {
      const cands = prodStyles.get(pid) ?? [];
      if (cands.length === 1) {
        styleLbl = cands[0];
      } else {
        styleLbl = 'Toàn bộ mẫu mã';
        scope = 'PRODUCT';
      }
    }

    const key = `${pid}::${styleLbl}`;
    let b = buckets.get(key);
    if (!b) {
      b = {
        productId: pid,
        styleColorLabel: styleLbl,
        scope,
        reviewCount: 0,
        posCount: 0,
        negCount: 0,
        posWeight: 0,
        negWeight: 0,
        totWeight: 0,
        ratingSum: 0,
        posAspects: new Map(),
        negAspects: new Map(),
        posQuote: null,
        negQuote: null,
      };
      buckets.set(key, b);
    }

    const aspects = r.aiSummary?.aspects ?? [];
    const hasNegAspect = aspects.some((a) => a.sentiment === 'NEGATIVE');
    const isNeg = r.rating <= 2 || (r.rating <= 3 && hasNegAspect);
    const isPos = !isNeg && r.rating >= 4;

    b.reviewCount += 1;
    b.totWeight += cw;
    b.ratingSum += r.rating;
    const txt = (r.content || '').trim();
    if (isNeg) {
      b.negCount += 1;
      b.negWeight += cw;
      if (txt && (!b.negQuote || txt.length > b.negQuote.length)) b.negQuote = txt.slice(0, 180);
    } else if (isPos) {
      b.posCount += 1;
      b.posWeight += cw;
      if (txt && (!b.posQuote || txt.length > b.posQuote.length)) b.posQuote = txt.slice(0, 180);
    }
    for (const a of aspects) {
      if (a.sentiment === 'POSITIVE') {
        b.posAspects.set(a.aspect, (b.posAspects.get(a.aspect) ?? 0) + cw);
      } else if (a.sentiment === 'NEGATIVE') {
        b.negAspects.set(a.aspect, (b.negAspects.get(a.aspect) ?? 0) + cw);
      }
    }
  }

  const out: StyleColorSentimentInsightDto[] = [];
  for (const b of buckets.values()) {
    if (b.reviewCount < 2) continue;
    const matching = items.filter(
      (it) =>
        it.productId === b.productId &&
        (b.styleColorLabel === 'Toàn bộ mẫu mã' ||
          (it.styleColorLabel || extractStyleColor(it.attributes)) === b.styleColorLabel),
    );
    if (matching.length === 0) continue;

    const praisePct = Math.round((b.posWeight / Math.max(0.01, b.totWeight)) * 1000) / 10;
    const critPct = Math.round((b.negWeight / Math.max(0.01, b.totWeight)) * 1000) / 10;
    const avgRating = Math.round((b.ratingSum / b.reviewCount) * 100) / 100;
    const topPos = [...b.posAspects.entries()]
      .sort((a, c) => c[1] - a[1])
      .slice(0, 3)
      .map(([k]) => viAspect(k));
    const topNeg = [...b.negAspects.entries()]
      .sort((a, c) => c[1] - a[1])
      .slice(0, 3)
      .map(([k]) => viAspect(k));

    let restockDecision: StyleColorSentimentInsightDto['restockDecision'] = 'KEEP_BALANCED';
    let reorderAdjustmentPercent = 0;
    let decisionLabel = 'Nhập mức bình thường';
    let rationale = `${b.reviewCount} đánh giá thật (TB ${avgRating}★) — phản hồi cân bằng.`;
    let sampleQuote = b.posQuote || b.negQuote;

    if (critPct >= 30 || avgRating <= 3.4 || (b.negCount >= 2 && topNeg.length >= 2)) {
      restockDecision = 'REDUCE_OR_HOLD';
      reorderAdjustmentPercent = critPct >= 55 || avgRating <= 2.5 ? -60 : -35;
      decisionLabel =
        reorderAdjustmentPercent <= -60
          ? 'Giảm mạnh / Cân nhắc dừng nhập'
          : 'Bị chê nhiều · Nên nhập ít lại';
      const asp = topNeg.slice(0, 2).join(', ') || 'chất lượng/trải nghiệm';
      rationale = `Model BamiBERT ghi nhận ${Math.round(critPct)}% phản hồi chê (${b.negCount}/${b.reviewCount} lượt, TB ${avgRating}★), tập trung ở ${asp}. Nên giảm lượng nhập ${reorderAdjustmentPercent}% để kiểm tra lại lô hàng.`;
      sampleQuote = b.negQuote || b.posQuote;
    } else if (praisePct >= 75 && avgRating >= 4.2 && critPct < 20) {
      restockDecision = 'BOOST_RESTOCK';
      reorderAdjustmentPercent = praisePct >= 88 && b.reviewCount >= 4 ? 25 : 15;
      decisionLabel =
        reorderAdjustmentPercent >= 25
          ? 'Được khen nhiều · Ưu tiên nhập tiếp'
          : 'Đánh giá tốt · Nên nhập tiếp';
      const asp = topPos.slice(0, 2).join(', ') || 'chất lượng tổng thể';
      rationale = `Model BamiBERT ghi nhận ${Math.round(praisePct)}% phản hồi khen (${b.posCount}/${b.reviewCount} lượt, TB ${avgRating}★), nổi bật ở ${asp}. Ưu tiên nhập thêm +${reorderAdjustmentPercent}%.`;
      sampleQuote = b.posQuote || b.negQuote;
    }

    out.push({
      productId: b.productId,
      productName: prodNames.get(b.productId) ?? '',
      productImageUrl: productThumbMap.get(b.productId) ?? matching[0]?.productImageUrl ?? null,
      styleColorLabel: b.styleColorLabel,
      scope: b.scope,
      skuCodes: matching.map((m) => m.skuCode),
      variantIds: matching.map((m) => m.variantId),
      totalCurrentStock: matching.reduce((acc, m) => acc + m.currentStock, 0),
      reviewCount: b.reviewCount,
      positiveCount: b.posCount,
      negativeCount: b.negCount,
      avgRating,
      praiseRatePercent: praisePct,
      criticismRatePercent: critPct,
      topPraisedAspects: topPos,
      topCriticizedAspects: topNeg,
      sampleQuote,
      restockDecision,
      decisionLabel,
      reorderAdjustmentPercent,
      recommendedQtyTotal: matching.reduce((acc, m) => acc + m.recommendedReorderQty, 0),
      rationale,
    });
  }

  const rank: Record<StyleColorSentimentInsightDto['restockDecision'], number> = {
    REDUCE_OR_HOLD: 0,
    BOOST_RESTOCK: 1,
    KEEP_BALANCED: 2,
  };
  return out.sort(
    (a, b) =>
      rank[a.restockDecision] - rank[b.restockDecision] ||
      (a.restockDecision === 'REDUCE_OR_HOLD'
        ? b.criticismRatePercent - a.criticismRatePercent
        : b.praiseRatePercent - a.praiseRatePercent) ||
      b.reviewCount - a.reviewCount,
  );
}

export function SellerInventoryCommandCenter({
  token,
  shop,
  products,
  reviews,
  inventoryData,
  budgetInput,
  onBudgetInputChange,
  onReloadInventory,
  onChangeTab,
  onRefreshWorkspace,
  onFeedback,
  onError,
  techMode,
}: SellerInventoryCommandCenterProps) {
  const [subTab, setSubTab] = useState<InventorySubTab>('STOCK');
  const [quadFilter, setQuadFilter] = useState<string>('ALL');
  const [sentimentFilter, setSentimentFilter] = useState<SentimentFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortKey>('PRIORITY');
  const [expandedProducts, setExpandedProducts] = useState<Record<string, boolean>>({});

  // Inline quick stock editor (Tab 1)
  const [editingVariantId, setEditingVariantId] = useState<string | null>(null);
  const [editingStockVal, setEditingStockVal] = useState<string>('');
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);

  // Dead-Stock / Slow-Mover Radar + Inline Clearance Price Editor (Tab 3)
  const [slowFilter, setSlowFilter] = useState<'ALL' | 'ZERO_SALES' | 'OVER_45D'>('ALL');
  const [showAllSlow, setShowAllSlow] = useState(false);
  const [editingPriceVariantId, setEditingPriceVariantId] = useState<string | null>(null);
  const [editingPriceVal, setEditingPriceVal] = useState<string>('');
  const [savingPriceVariantId, setSavingPriceVariantId] = useState<string | null>(null);

  // Purchase Order Draft Cart (Tab 1 -> Tab 2)
  const [poCart, setPoCart] = useState<Record<string, PoCartEntry>>({});
  const [poSupplierNote, setPoSupplierNote] = useState<string>(
    `Đặt xưởng bổ sung kho ${shop?.name || 'Gian hàng'}`,
  );
  const [committingPo, setCommittingPo] = useState(false);

  const productThumbMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of products) {
      if (p.images?.[0]) map.set(p.id, p.images[0]);
    }
    return map;
  }, [products]);

  const itemByVariantId = useMemo(() => {
    const map = new Map<string, InventorySkuForecastDto>();
    for (const it of inventoryData.items) {
      map.set(it.variantId, it);
    }
    return map;
  }, [inventoryData.items]);

  // Real BamiBERT v3 Style & Color insights (prefer AI Service response, fallback to live BamiBERT reviews)
  const styleColorInsights = useMemo(() => {
    if (inventoryData.styleColorSentimentInsights && inventoryData.styleColorSentimentInsights.length > 0) {
      return inventoryData.styleColorSentimentInsights;
    }
    return buildFallbackSentimentInsights(inventoryData.items, reviews, productThumbMap);
  }, [inventoryData.styleColorSentimentInsights, inventoryData.items, reviews, productThumbMap]);

  const skuSentimentMap = useMemo(() => {
    const map = new Map<string, StyleColorSentimentInsightDto>();
    for (const ins of styleColorInsights) {
      for (const vid of ins.variantIds) {
        const existing = map.get(vid);
        if (!existing || (existing.scope === 'PRODUCT' && ins.scope === 'VARIANT_COLOR')) {
          map.set(vid, ins);
        }
      }
    }
    return map;
  }, [styleColorInsights]);

  const praisedInsights = useMemo(
    () => styleColorInsights.filter((s) => s.restockDecision === 'BOOST_RESTOCK'),
    [styleColorInsights],
  );
  const criticizedInsights = useMemo(
    () => styleColorInsights.filter((s) => s.restockDecision === 'REDUCE_OR_HOLD'),
    [styleColorInsights],
  );

  // Smart 4th KPI detection (Expiry for Cosmetics/Skincare vs Stable for Fashion)
  const hasExpiryItems = useMemo(
    () =>
      inventoryData.summaryCounts.expiryClearance > 0 ||
      inventoryData.items.some(
        (it) => Boolean(it.expiryDate || it.isNearExpiryFefo || it.category === 'SKINCARE' || it.category === 'LIPSTICK'),
      ),
    [inventoryData],
  );

  const stableCombinedCount =
    (inventoryData.summaryCounts.stable ?? 0) + (inventoryData.summaryCounts.coldStartWatch ?? 0);

  // Resolve per-SKU effective sentiment verdict (AI Service field or fallback map)
  function getSkuSentiment(it: InventorySkuForecastDto) {
    const ins = skuSentimentMap.get(it.variantId);
    const verdict =
      it.sentimentRestockVerdict && it.sentimentRestockVerdict !== 'KEEP_BALANCED'
        ? it.sentimentRestockVerdict
        : ins?.restockDecision ?? 'KEEP_BALANCED';
    const adj =
      it.sentimentAdjustmentPercent && it.sentimentAdjustmentPercent !== 0
        ? it.sentimentAdjustmentPercent
        : ins?.reorderAdjustmentPercent ?? 0;
    const praise = it.praiseRatePercent ?? ins?.praiseRatePercent ?? null;
    const crit = it.criticismRatePercent ?? ins?.criticismRatePercent ?? null;
    const praisedAspects =
      it.topPraisedAspects && it.topPraisedAspects.length > 0
        ? it.topPraisedAspects
        : ins?.topPraisedAspects ?? [];
    const criticizedAspects =
      it.topCriticizedAspects && it.topCriticizedAspects.length > 0
        ? it.topCriticizedAspects
        : ins?.topCriticizedAspects ?? [];
    const reason = it.sentimentReason || ins?.rationale || null;
    const styleLabel = it.styleColorLabel || extractStyleColor(it.attributes);
    return { verdict, adj, praise, crit, praisedAspects, criticizedAspects, reason, styleLabel };
  }

  // Filtered & grouped products (100% of SKUs, ZERO 24-row truncation!)
  const groupedProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const groups = new Map<
      string,
      {
        productId: string;
        productName: string;
        imageUrl: string | null;
        items: InventorySkuForecastDto[];
        totalStock: number;
        totalSold: number;
        totalVelocity: number;
        urgentCount: number;
        freezeCount: number;
        overstockCount: number;
        praisedCount: number;
        criticizedCount: number;
        minStock: number;
      }
    >();

    for (const it of inventoryData.items) {
      // KPI Filter
      if (quadFilter === 'STABLE_AND_WATCH') {
        if (it.quadrant !== 'STABLE' && it.quadrant !== 'COLD_START_WATCH') continue;
      } else if (quadFilter !== 'ALL' && it.quadrant !== quadFilter) {
        continue;
      }

      // BamiBERT Sentiment Filter
      const sent = getSkuSentiment(it);
      if (sentimentFilter === 'PRAISED' && sent.verdict !== 'BOOST_RESTOCK') continue;
      if (sentimentFilter === 'CRITICIZED' && sent.verdict !== 'REDUCE_OR_HOLD') continue;

      // Search query across product name, SKU, attributes, style/color
      if (q) {
        const attrStr = formatVariantAttributes(it.attributes).toLowerCase();
        const hay = `${it.productName} ${it.skuCode} ${attrStr} ${sent.styleLabel}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }

      let grp = groups.get(it.productId);
      if (!grp) {
        grp = {
          productId: it.productId,
          productName: it.productName,
          imageUrl: productThumbMap.get(it.productId) ?? it.productImageUrl ?? null,
          items: [],
          totalStock: 0,
          totalSold: 0,
          totalVelocity: 0,
          urgentCount: 0,
          freezeCount: 0,
          overstockCount: 0,
          praisedCount: 0,
          criticizedCount: 0,
          minStock: Infinity,
        };
        groups.set(it.productId, grp);
      }

      grp.items.push(it);
      grp.totalStock += it.currentStock;
      grp.totalSold += it.soldCountWindow;
      grp.totalVelocity += it.dailyVelocity;
      grp.minStock = Math.min(grp.minStock, it.currentStock);
      if (it.quadrant === 'RESTOCK_URGENT') grp.urgentCount += 1;
      if (it.quadrant === 'QUALITY_FREEZE') grp.freezeCount += 1;
      if (it.quadrant === 'HIGH_QUALITY_OVERSTOCK') grp.overstockCount += 1;
      if (sent.verdict === 'BOOST_RESTOCK') grp.praisedCount += 1;
      if (sent.verdict === 'REDUCE_OR_HOLD') grp.criticizedCount += 1;
    }

    const list = [...groups.values()];
    list.sort((a, b) => {
      if (sortBy === 'STOCK_ASC') return a.minStock - b.minStock || a.totalStock - b.totalStock;
      if (sortBy === 'STOCK_DESC') return b.totalStock - a.totalStock;
      if (sortBy === 'VELOCITY_DESC') return b.totalVelocity - a.totalVelocity || b.totalSold - a.totalSold;
      // Default PRIORITY: urgent -> freeze/criticized -> praised -> low stock
      const scoreA = a.urgentCount * 100 + a.freezeCount * 50 + a.criticizedCount * 20 + a.praisedCount * 10;
      const scoreB = b.urgentCount * 100 + b.freezeCount * 50 + b.criticizedCount * 20 + b.praisedCount * 10;
      return scoreB - scoreA || a.minStock - b.minStock;
    });
    return list;
  }, [inventoryData.items, quadFilter, sentimentFilter, searchQuery, sortBy, productThumbMap, skuSentimentMap]);

  const totalVisibleSkuCount = useMemo(
    () => groupedProducts.reduce((acc, g) => acc + g.items.length, 0),
    [groupedProducts],
  );

  // Determine default expanded state: urgent/warning products OR top 3 products open by default
  function isProductExpanded(productId: string, index: number, hasPriorityAlert: boolean): boolean {
    if (expandedProducts[productId] !== undefined) return expandedProducts[productId];
    return hasPriorityAlert || index < 2;
  }

  function toggleAllProducts(expand: boolean) {
    const next: Record<string, boolean> = {};
    for (const g of groupedProducts) {
      next[g.productId] = expand;
    }
    setExpandedProducts(next);
  }

  // AI Restock allocation rows (Tab 2)
  const restockAllocationRows = useMemo(() => {
    const allocated = inventoryData.items.filter((it) => it.allocatedUnderBudgetQty > 0);
    if (allocated.length > 0) return allocated;
    return inventoryData.items.filter((it) => it.recommendedReorderQty > 0);
  }, [inventoryData.items]);

  // Purchase Order Cart metrics
  const poEntries = useMemo(() => {
    return Object.values(poCart)
      .map((entry) => {
        const sku = itemByVariantId.get(entry.variantId);
        if (!sku) return null;
        return {
          ...entry,
          sku,
          lineTotal: entry.qty * sku.estimatedUnitCostVnd,
          sentiment: getSkuSentiment(sku),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [poCart, itemByVariantId, skuSentimentMap]);

  const poTotalUnits = useMemo(() => poEntries.reduce((acc, e) => acc + e.qty, 0), [poEntries]);
  const poTotalCostVnd = useMemo(() => poEntries.reduce((acc, e) => acc + e.lineTotal, 0), [poEntries]);

  function addSkuToPo(sku: InventorySkuForecastDto, explicitQty?: number) {
    const suggested =
      explicitQty ??
      (sku.allocatedUnderBudgetQty > 0
        ? sku.allocatedUnderBudgetQty
        : sku.recommendedReorderQty > 0
          ? sku.recommendedReorderQty
          : 10);
    setPoCart((prev) => {
      const existing = prev[sku.variantId];
      const nextQty = existing ? existing.qty + Math.max(1, suggested) : Math.max(1, suggested);
      return {
        ...prev,
        [sku.variantId]: {
          variantId: sku.variantId,
          productId: sku.productId,
          skuCode: sku.skuCode,
          qty: nextQty,
        },
      };
    });
  }

  function setPoQty(variantId: string, nextQty: number) {
    if (nextQty <= 0) {
      setPoCart((prev) => {
        const copy = { ...prev };
        delete copy[variantId];
        return copy;
      });
      return;
    }
    setPoCart((prev) => {
      const cur = prev[variantId];
      if (!cur) return prev;
      return { ...prev, [variantId]: { ...cur, qty: Math.min(9999, Math.round(nextQty)) } };
    });
  }

  function addAllAiRecommendationsToPo() {
    if (restockAllocationRows.length === 0) return;
    setPoCart((prev) => {
      const next = { ...prev };
      for (const row of restockAllocationRows) {
        const qty =
          row.allocatedUnderBudgetQty > 0 ? row.allocatedUnderBudgetQty : row.recommendedReorderQty;
        if (qty <= 0) continue;
        next[row.variantId] = {
          variantId: row.variantId,
          productId: row.productId,
          skuCode: row.skuCode,
          qty,
        };
      }
      return next;
    });
    onFeedback(`Đã đưa ${restockAllocationRows.length} phân loại AI gợi ý vào Phiếu đặt nhập xưởng.`);
  }

  function addInsightToPo(insight: StyleColorSentimentInsightDto) {
    const skus = insight.variantIds
      .map((vid) => itemByVariantId.get(vid))
      .filter((x): x is InventorySkuForecastDto => Boolean(x));
    if (skus.length === 0) return;
    setPoCart((prev) => {
      const next = { ...prev };
      for (const sku of skus) {
        const qty =
          sku.recommendedReorderQty > 0
            ? sku.recommendedReorderQty
            : insight.restockDecision === 'BOOST_RESTOCK'
              ? 15
              : 5;
        next[sku.variantId] = {
          variantId: sku.variantId,
          productId: sku.productId,
          skuCode: sku.skuCode,
          qty: (next[sku.variantId]?.qty ?? 0) + qty,
        };
      }
      return next;
    });
    onFeedback(`Đã thêm mẫu "${insight.styleColorLabel}" (${skus.length} phân loại) vào Phiếu nhập.`);
  }

  function addSizeCurveToPo(curve: SellerAiInventoryResponseDto['sizeCurveRecommendations'][number]) {
    let added = 0;
    setPoCart((prev) => {
      const next = { ...prev };
      for (const v of curve.variants) {
        if (v.recommendedQty <= 0) continue;
        const sku = itemByVariantId.get(v.variantId);
        if (!sku) continue;
        next[sku.variantId] = {
          variantId: sku.variantId,
          productId: sku.productId,
          skuCode: sku.skuCode,
          qty: v.recommendedQty,
        };
        added += 1;
      }
      return next;
    });
    if (added > 0) {
      onFeedback(`Đã đưa bộ chia size "${curve.productName}" (${added} phân loại) vào Phiếu nhập.`);
    }
  }

  // Real inline single-SKU stock update (Tab 1)
  async function handleSaveInlineStock(sku: InventorySkuForecastDto) {
    const parsed = Number(editingStockVal);
    if (!Number.isFinite(parsed) || parsed < 0) {
      onError('Số lượng tồn kho phải là số >= 0.');
      return;
    }
    const nextStock = Math.round(parsed);
    const prod = products.find((p) => p.id === sku.productId);
    if (!prod) {
      onError('Không tìm thấy dữ liệu sản phẩm để cập nhật tồn kho.');
      return;
    }

    setSavingVariantId(sku.variantId);
    try {
      const updatedVariants = prod.variants
        .filter((v): v is typeof v & { id: string } => Boolean(v.id))
        .map((v) => ({
          id: v.id,
          sellingPrice: v.sellingPrice,
          stock: v.id === sku.variantId || v.skuCode === sku.skuCode ? nextStock : v.stock,
        }));
      await quickUpdateSellerProduct(token, prod.id, { variants: updatedVariants }, prod);
      setEditingVariantId(null);
      await onRefreshWorkspace();
      const budgetNum = Number(budgetInput);
      await onReloadInventory(Number.isFinite(budgetNum) && budgetNum > 0 ? budgetNum : null);
      onFeedback(
        `Đã cập nhật tồn kho thực tế cho ${sku.skuCode} (${formatVariantAttributes(sku.attributes)}) → ${nextStock} chiếc.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể cập nhật tồn kho lúc này.');
    } finally {
      setSavingVariantId(null);
    }
  }

  // Real batch stock intake from Purchase Order Cart (Tab 2)
  async function handleCommitPoStockIntake() {
    if (poEntries.length === 0) return;
    setCommittingPo(true);
    try {
      const byProduct = new Map<string, Array<{ variantId: string; skuCode: string; addQty: number }>>();
      for (const e of poEntries) {
        const list = byProduct.get(e.productId) ?? [];
        list.push({ variantId: e.variantId, skuCode: e.skuCode, addQty: e.qty });
        byProduct.set(e.productId, list);
      }

      let updatedSkuCount = 0;
      let totalAdded = 0;
      for (const [productId, updates] of byProduct.entries()) {
        const prod = products.find((p) => p.id === productId);
        if (!prod) continue;
        const addById = new Map(updates.map((u) => [u.variantId, u.addQty]));
        const addBySku = new Map(updates.map((u) => [u.skuCode, u.addQty]));

        const nextVariants = prod.variants
          .filter((v): v is typeof v & { id: string } => Boolean(v.id))
          .map((v) => {
            const delta = addById.get(v.id) ?? addBySku.get(v.skuCode) ?? 0;
            if (delta > 0) {
              updatedSkuCount += 1;
              totalAdded += delta;
            }
            return {
              id: v.id,
              sellingPrice: v.sellingPrice,
              stock: Math.max(0, v.stock + delta),
            };
          });

        await quickUpdateSellerProduct(token, prod.id, { variants: nextVariants }, prod);
      }

      setPoCart({});
      await onRefreshWorkspace();
      const budgetNum = Number(budgetInput);
      await onReloadInventory(Number.isFinite(budgetNum) && budgetNum > 0 ? budgetNum : null);
      onFeedback(
        `Đã xác nhận nhập kho thành công +${totalAdded} chiếc cho ${updatedSkuCount} phân loại! Tồn kho thực tế đã được cập nhật.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể xác nhận nhập kho hàng loạt.');
    } finally {
      setCommittingPo(false);
    }
  }

  // Export Purchase Order to UTF-8 BOM CSV (Excel Vietnamese compatible)
  function handleExportPoCsv() {
    if (poEntries.length === 0) return;
    const headers = [
      'STT',
      'Mã SKU',
      'Sản phẩm',
      'Phân loại (Màu × Size)',
      'Đánh giá BamiBERT',
      'Tồn hiện tại',
      'Số lượng nhập',
      'Giá vốn ước tính (VNĐ)',
      'Thành tiền (VNĐ)',
    ];
    const rows = poEntries.map((e, idx) => [
      idx + 1,
      e.skuCode,
      e.sku.productName,
      formatVariantAttributes(e.sku.attributes),
      e.sentiment.verdict === 'BOOST_RESTOCK'
        ? `Khen nhiều (${e.sentiment.adj >= 0 ? '+' : ''}${e.sentiment.adj}%)`
        : e.sentiment.verdict === 'REDUCE_OR_HOLD'
          ? `Lưu ý bị chê (${e.sentiment.adj}%)`
          : 'Bình thường',
      e.sku.currentStock,
      e.qty,
      Math.round(e.sku.estimatedUnitCostVnd),
      Math.round(e.lineTotal),
    ]);
    rows.push(['', '', 'TỔNG CỘNG', '', '', '', poTotalUnits, '', Math.round(poTotalCostVnd)]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    a.href = url;
    a.download = `phieu-nhap-hang-${(shop?.name || 'mixi').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${dateStamp}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onFeedback('Đã tải xuống file Excel (CSV) Phiếu đặt nhập xưởng.');
  }

  // Print clean A4 PDF Purchase Order
  function handlePrintPoPdf() {
    if (poEntries.length === 0) return;
    const printWin = window.open('', '_blank', 'width=920,height=720');
    if (!printWin) {
      onError('Trình duyệt đang chặn cửa sổ bật lên — vui lòng cho phép popup để in phiếu PDF.');
      return;
    }
    const today = new Date().toLocaleDateString('vi-VN');
    const rowsHtml = poEntries
      .map(
        (e, i) => `
      <tr>
        <td style="text-align:center">${i + 1}</td>
        <td style="font-family:monospace">${escapeHtml(e.skuCode)}</td>
        <td><strong>${escapeHtml(e.sku.productName)}</strong><br/><span style="color:#475569;font-size:12px">${escapeHtml(formatVariantAttributes(e.sku.attributes))}</span></td>
        <td style="text-align:right">${e.sku.currentStock}</td>
        <td style="text-align:right;font-weight:700">+${e.qty}</td>
        <td style="text-align:right">${escapeHtml(formatVnd(e.sku.estimatedUnitCostVnd))}</td>
        <td style="text-align:right;font-weight:700">${escapeHtml(formatVnd(e.lineTotal))}</td>
      </tr>`,
      )
      .join('');

    printWin.document.write(`<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Phiếu Đặt Nhập Xưởng — ${escapeHtml(shop?.name || 'MIXI Seller')}</title>
  <style>
    body { font-family: 'Be Vietnam Pro', system-ui, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0b57d0; padding-bottom: 14px; margin-bottom: 18px; }
    h1 { margin: 0 0 4px; font-size: 20px; color: #0b57d0; }
    .meta { font-size: 13px; color: #475569; }
    table { width: 100%; border-collapse: collapse; margin-top: 14px; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; vertical-align: top; }
    th { background: #eff6ff; color: #0752c7; text-align: left; }
    .totals { margin-top: 16px; text-align: right; font-size: 15px; }
    .signs { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 48px; text-align: center; font-size: 13px; }
    @media print { body { margin: 16px; } }
  </style>
</head>
<body>
  <div class="head">
    <div>
      <h1>PHIẾU ĐẶT NHẬP XƯỞNG / BỔ SUNG KHO</h1>
      <div class="meta">Gian hàng: <strong>${escapeHtml(shop?.name || 'MIXI Shop')}</strong></div>
      <div class="meta">Ghi chú đợt nhập: ${escapeHtml(poSupplierNote || 'Đặt hàng bổ sung tồn kho')}</div>
    </div>
    <div class="meta" style="text-align:right">
      <div>Ngày lập phiếu: <strong>${today}</strong></div>
      <div>Tổng mặt hàng: <strong>${poEntries.length} phân loại (${poTotalUnits} chiếc)</strong></div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th style="width:40px;text-align:center">STT</th>
        <th>Mã SKU</th>
        <th>Sản phẩm / Phân loại</th>
        <th style="text-align:right">Tồn cũ</th>
        <th style="text-align:right">SL đặt nhập</th>
        <th style="text-align:right">Giá vốn ước tính</th>
        <th style="text-align:right">Thành tiền</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="totals">
    Tổng số lượng nhập: <strong>+${poTotalUnits} chiếc</strong> &nbsp;·&nbsp;
    Tổng vốn dự kiến: <strong style="color:#0b57d0">${escapeHtml(formatVnd(poTotalCostVnd))}</strong>
  </div>
  <div class="signs">
    <div><strong>Người lập phiếu / Chủ Shop</strong><br/><span style="color:#64748b">(Ký &amp; ghi rõ họ tên)</span></div>
    <div><strong>Xác nhận Xưởng / Nhà cung cấp</strong><br/><span style="color:#64748b">(Ký &amp; hẹn ngày giao hàng)</span></div>
  </div>
</body>
</html>`);
    printWin.document.close();
    printWin.focus();
    printWin.print();
  }

  // Real inline single-SKU clearance price update (Tab 3)
  async function handleSaveInlinePrice(sku: InventorySkuForecastDto) {
    const parsed = Number(editingPriceVal);
    if (!Number.isFinite(parsed) || parsed < 1000) {
      onError('Giá bán mới phải từ 1.000₫ trở lên.');
      return;
    }
    const nextPrice = Math.round(parsed);
    const prod = products.find((p) => p.id === sku.productId);
    if (!prod) {
      onError('Không tìm thấy dữ liệu sản phẩm để cập nhật giá bán.');
      return;
    }

    setSavingPriceVariantId(sku.variantId);
    try {
      const updatedVariants = prod.variants
        .filter((v): v is typeof v & { id: string } => Boolean(v.id))
        .map((v) => ({
          id: v.id,
          sellingPrice: v.id === sku.variantId || v.skuCode === sku.skuCode ? nextPrice : v.sellingPrice,
          stock: v.stock,
        }));
      await quickUpdateSellerProduct(token, prod.id, { variants: updatedVariants }, prod);
      setEditingPriceVariantId(null);
      await onRefreshWorkspace();
      const budgetNum = Number(budgetInput);
      await onReloadInventory(Number.isFinite(budgetNum) && budgetNum > 0 ? budgetNum : null);
      onFeedback(
        `Đã cập nhật giá bán xả tồn cho ${sku.skuCode} (${formatVariantAttributes(sku.attributes)}) → ${formatVnd(nextPrice)}.`,
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể cập nhật giá bán lúc này.');
    } finally {
      setSavingPriceVariantId(null);
    }
  }

  // Real Dead-Stock & Slow-Mover Capital Analysis (Tab 3)
  const slowMoverAnalysis = useMemo(() => {
    const stocked = inventoryData.items.filter((it) => it.currentStock > 0);
    const primary = stocked.filter(
      (it) =>
        it.quadrant === 'HIGH_QUALITY_OVERSTOCK' ||
        it.quadrant === 'EXPIRY_CLEARANCE' ||
        (it.daysToStockout !== null && it.daysToStockout !== undefined && it.daysToStockout > 45) ||
        (it.soldCountWindow === 0 && it.currentStock >= 10),
    );
    const pool = primary.length > 0 ? primary : stocked.filter((it) => it.currentStock >= 10);

    const enriched = pool
      .map((sku) => {
        const tiedCapital = Math.round(sku.currentStock * sku.estimatedUnitCostVnd);
        const grossMarginPct =
          sku.sellingPrice > 0
            ? Math.max(0, ((sku.sellingPrice - sku.estimatedUnitCostVnd) / sku.sellingPrice) * 100)
            : 0;
        const maxSafeDiscountPct = Math.max(5, Math.min(35, Math.floor(grossMarginPct - 5)));
        const suggestedDiscountPct =
          sku.quadrant === 'EXPIRY_CLEARANCE' || sku.soldCountWindow === 0
            ? Math.min(25, maxSafeDiscountPct)
            : Math.min(15, maxSafeDiscountPct);
        const rawClearance = sku.sellingPrice * (1 - suggestedDiscountPct / 100);
        const suggestedClearancePrice = Math.max(
          Math.ceil(sku.estimatedUnitCostVnd / 1000) * 1000,
          Math.round(rawClearance / 1000) * 1000,
        );
        const sentiment = getSkuSentiment(sku);
        const isZeroSales = sku.soldCountWindow === 0;
        const isOver45d =
          sku.quadrant === 'HIGH_QUALITY_OVERSTOCK' ||
          (sku.daysToStockout !== null && sku.daysToStockout !== undefined && sku.daysToStockout > 45);
        return {
          sku,
          tiedCapital,
          maxSafeDiscountPct,
          suggestedDiscountPct,
          suggestedClearancePrice,
          sentiment,
          isZeroSales,
          isOver45d,
        };
      })
      .sort((a, b) => b.tiedCapital - a.tiedCapital);

    const totalTiedCapital = enriched.reduce((acc, r) => acc + r.tiedCapital, 0);
    const totalSlowUnits = enriched.reduce((acc, r) => acc + r.sku.currentStock, 0);
    const totalRecoverableVnd = Math.round(totalTiedCapital * 0.65);

    const filtered = enriched.filter((row) => {
      if (slowFilter === 'ZERO_SALES') return row.isZeroSales;
      if (slowFilter === 'OVER_45D') return row.isOver45d;
      return true;
    });

    return {
      allRows: enriched,
      filteredRows: filtered,
      totalTiedCapital,
      totalSlowUnits,
      totalRecoverableVnd,
      zeroSalesCount: enriched.filter((r) => r.isZeroSales).length,
      over45dCount: enriched.filter((r) => r.isOver45d).length,
    };
  }, [inventoryData.items, slowFilter, skuSentimentMap]);

  const budgetNumeric = Number(budgetInput);
  const hasActiveBudget = Number.isFinite(budgetNumeric) && budgetNumeric > 0;
  const budgetDiff = hasActiveBudget ? poTotalCostVnd - budgetNumeric : 0;

  return (
    <div className="sai-root sic-root">
      {/* TOP 4 SMART WAREHOUSE HEALTH KPI CARDS (100% of SKUs accounted for) */}
      <div className="sai-kpi-grid" role="group" aria-label="Bộ lọc tình trạng kho">
        {[
          {
            key: 'RESTOCK_URGENT',
            tone: 'danger',
            label: 'Cần nhập gấp',
            count: inventoryData.summaryCounts.restockUrgent,
            hint: 'Sắp hết hàng hoặc đã hết, nên đặt xưởng sớm tránh hụt đơn',
            techTag: 'RESTOCK_URGENT',
          },
          {
            key: 'QUALITY_FREEZE',
            tone: 'warn',
            label: 'Tạm khóa sale / Bị chê',
            count: inventoryData.summaryCounts.qualityFreeze,
            hint: 'Khách phản hồi xấu trên BamiBERT — cân nhắc giảm nhập & sửa bài',
            techTag: 'QUALITY_FREEZE (BamiBERT)',
          },
          {
            key: 'HIGH_QUALITY_OVERSTOCK',
            tone: 'safe',
            label: 'Đủ khỏe chạy sale',
            count: inventoryData.summaryCounts.highQualityOverstock,
            hint: 'Tồn dồi dào & đánh giá tốt — sẵn sàng đẩy đơn hoặc ghép Combo',
            techTag: 'HIGH_QUALITY_OVERSTOCK',
          },
          hasExpiryItems
            ? {
                key: 'EXPIRY_CLEARANCE',
                tone: 'info',
                label: 'Sắp hết hạn (<90 ngày)',
                count: inventoryData.summaryCounts.expiryClearance,
                hint: 'Ưu tiên xả lô gần date trước theo chuẩn FEFO',
                techTag: 'FEFO <90d',
              }
            : {
                key: 'STABLE_AND_WATCH',
                tone: 'info',
                label: 'Ổn định & Theo dõi',
                count: stableCombinedCount,
                hint: 'Mức tồn kho cân bằng so với tốc độ bán hiện tại',
                techTag: 'STABLE + COLD_START',
              },
        ].map((q) => {
          const isActive = quadFilter === q.key;
          return (
            <button
              key={q.key}
              type="button"
              aria-pressed={isActive}
              className={`sai-kpi-card is-${q.tone} ${isActive ? 'is-active' : ''}`}
              onClick={() => {
                setQuadFilter((cur) => (cur === q.key ? 'ALL' : q.key));
                setSubTab('STOCK');
              }}
            >
              <div className="sai-kpi-top">
                <span className="sai-kpi-label">{q.label}</span>
                {isActive && <span className="sai-chip-active">Đang lọc</span>}
              </div>
              <div className="sai-kpi-value">
                <strong>{q.count}</strong>
                <span>phân loại</span>
              </div>
              <p className="sai-kpi-hint">{q.hint}</p>
              {techMode && <span className="sai-tech-pill">{q.techTag}</span>}
            </button>
          );
        })}
      </div>

      {/* CLEAN 3-TASK SEGMENTED NAVIGATION */}
      <div className="sai-subtabs" role="tablist" aria-label="Phân khu quản lý tồn kho và nhập hàng">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'STOCK'}
          className={`sai-subtab-btn ${subTab === 'STOCK' ? 'is-active' : ''}`}
          onClick={() => setSubTab('STOCK')}
        >
          <Package size={16} weight={subTab === 'STOCK' ? 'fill' : 'duotone'} aria-hidden="true" />
          <span>1. Tồn kho theo Sản phẩm</span>
          <span className="sai-subtab-count">{inventoryData.items.length}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'PROCUREMENT'}
          className={`sai-subtab-btn ${subTab === 'PROCUREMENT' ? 'is-active' : ''}`}
          onClick={() => setSubTab('PROCUREMENT')}
        >
          <ClipboardText size={16} weight={subTab === 'PROCUREMENT' ? 'fill' : 'duotone'} aria-hidden="true" />
          <span>2. Lập phiếu nhập &amp; AI Khen/Chê</span>
          <span className="sai-subtab-count">
            {poEntries.length > 0 ? `${poEntries.length} chọn` : restockAllocationRows.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'COMBOS'}
          className={`sai-subtab-btn ${subTab === 'COMBOS' ? 'is-active' : ''}`}
          onClick={() => setSubTab('COMBOS')}
        >
          <Sparkle size={16} weight={subTab === 'COMBOS' ? 'fill' : 'duotone'} aria-hidden="true" />
          <span>3. Xả tồn &amp; Ghép Combo</span>
          <span className="sai-subtab-count">{slowMoverAnalysis.allRows.length}</span>
        </button>
      </div>

      {/* ====================================================================
          TAB 1: TỒN KHO THEO SẢN PHẨM -> MÀU × SIZE + NHÃN KHEN/CHÊ + SỬA TỒN
      ==================================================================== */}
      {subTab === 'STOCK' && (
        <section className="scw-card sic-stock-card" aria-labelledby="sic-stock-heading">
          <div className="scw-block-head">
            <div>
              <h2 id="sic-stock-heading" className="scw-title">
                Quản lý tồn kho theo Sản phẩm ({groupedProducts.length} SP · {totalVisibleSkuCount}/{inventoryData.items.length} phân loại)
              </h2>
              <p className="scw-desc">
                Mở từng sản phẩm để xem chi tiết Màu × Size, đánh giá Khen/Chê từ model BamiBERT, sửa tồn trực tiếp hoặc thêm vào Phiếu đặt nhập xưởng.
              </p>
            </div>
            <div className="sic-expand-controls">
              <button type="button" className="scw-btn-secondary" onClick={() => toggleAllProducts(true)}>
                Mở rộng hết
              </button>
              <button type="button" className="scw-btn-secondary" onClick={() => toggleAllProducts(false)}>
                Thu gọn hết
              </button>
            </div>
          </div>

          {/* Search, Sort & BamiBERT Sentiment Quick Filter */}
          <div className="sic-filter-bar">
            <div className="sai-search-box sic-search-grow">
              <MagnifyingGlass size={16} weight="bold" aria-hidden="true" />
              <label className="sai-sr-only" htmlFor="sic-stock-search">
                Tìm sản phẩm, mã SKU, màu sắc hoặc size
              </label>
              <input
                id="sic-stock-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên sản phẩm, mã SKU, màu sắc hoặc size..."
              />
            </div>

            <div className="sic-sentiment-pills" role="group" aria-label="Lọc theo đánh giá BamiBERT">
              {[
                { key: 'ALL' as const, label: 'Tất cả phản hồi' },
                { key: 'PRAISED' as const, label: `Được khen (${praisedInsights.length})` },
                { key: 'CRITICIZED' as const, label: `Bị chê (${criticizedInsights.length})` },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  className={`sai-preset-chip ${sentimentFilter === pill.key ? 'is-active' : ''}`}
                  onClick={() => setSentimentFilter(pill.key)}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <label className="sic-sort-wrap">
              <span className="sai-sr-only">Sắp xếp danh sách kho</span>
              <select
                className="scw-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
              >
                <option value="PRIORITY">Sắp xếp: Ưu tiên xử lý</option>
                <option value="STOCK_ASC">Sắp xếp: Tồn kho thấp nhất</option>
                <option value="VELOCITY_DESC">Sắp xếp: Bán chạy nhất</option>
                <option value="STOCK_DESC">Sắp xếp: Tồn kho nhiều nhất</option>
              </select>
            </label>

            {quadFilter !== 'ALL' && (
              <button
                type="button"
                className="scw-btn-secondary"
                onClick={() => setQuadFilter('ALL')}
              >
                Bỏ lọc thẻ kho
              </button>
            )}
          </div>

          {/* Active Purchase Order Draft Mini-Bar */}
          {poEntries.length > 0 && (
            <div className="sic-po-minibar" role="status">
              <div className="sic-po-minibar-copy">
                <ClipboardText size={18} weight="fill" aria-hidden="true" />
                <span>
                  Giỏ đặt nhập xưởng: <strong>{poEntries.length} phân loại</strong> ·{' '}
                  <strong>+{poTotalUnits} chiếc</strong> · Ước tính vốn{' '}
                  <strong>{formatVnd(poTotalCostVnd)}</strong>
                </span>
              </div>
              <button
                type="button"
                className="scw-btn-primary"
                onClick={() => setSubTab('PROCUREMENT')}
              >
                <span>Mở phiếu nhập &amp; xác nhận kho</span>
                <ArrowRight size={14} weight="bold" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Grouped Product Accordion List */}
          {groupedProducts.length > 0 ? (
            <div className="sic-product-groups">
              {groupedProducts.map((grp, idx) => {
                const expanded = isProductExpanded(
                  grp.productId,
                  idx,
                  grp.urgentCount > 0 || grp.freezeCount > 0 || grp.criticizedCount > 0,
                );
                return (
                  <div key={grp.productId} className={`sic-group-block ${expanded ? 'is-open' : ''}`}>
                    <div className="sic-group-head">
                      <button
                        type="button"
                        className="sic-group-toggle"
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedProducts((prev) => ({
                            ...prev,
                            [grp.productId]: !expanded,
                          }))
                        }
                      >
                        <span className="sic-caret" aria-hidden="true">
                          {expanded ? <CaretDown size={15} weight="bold" /> : <CaretRight size={15} weight="bold" />}
                        </span>
                        <div className="sai-thumb">
                          {grp.imageUrl ? (
                            <img src={grp.imageUrl} alt="" />
                          ) : (
                            <Package size={16} aria-hidden="true" />
                          )}
                        </div>
                        <div className="sic-group-title-col">
                          <strong>{grp.productName}</strong>
                          <div className="sic-group-meta-row">
                            <span>{grp.items.length} phân loại</span>
                            <span aria-hidden="true">·</span>
                            <span>Tổng tồn: <b>{grp.totalStock}</b></span>
                            <span aria-hidden="true">·</span>
                            <span>Đã bán: <b>{grp.totalSold}</b> ({grp.totalVelocity.toFixed(1)}/ngày)</span>
                          </div>
                        </div>
                      </button>

                      <div className="sic-group-right">
                        <div className="sic-group-badges">
                          {grp.urgentCount > 0 && (
                            <span className="sai-status-badge is-danger">{grp.urgentCount} nhập gấp</span>
                          )}
                          {grp.criticizedCount > 0 && (
                            <span className="sai-status-badge is-warn">
                              <ThumbsDown size={12} weight="fill" aria-hidden="true" />
                              <span>{grp.criticizedCount} mẫu bị chê</span>
                            </span>
                          )}
                          {grp.praisedCount > 0 && (
                            <span className="sai-status-badge is-safe">
                              <ThumbsUp size={12} weight="fill" aria-hidden="true" />
                              <span>{grp.praisedCount} mẫu khen nhiều</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {expanded && (
                      <div className="sic-variant-table-wrap">
                        <table className="sic-variant-table">
                          <thead>
                            <tr>
                              <th>Phân loại (Màu × Size &amp; SKU)</th>
                              <th>AI BamiBERT</th>
                              <th className="is-num">Tồn hiện tại</th>
                              <th className="is-num">Bán / Tốc độ</th>
                              <th>Còn bán được</th>
                              <th className="is-num">Vốn / Giá bán</th>
                              <th>Trạng thái</th>
                              <th className="is-num">Đặt nhập</th>
                            </tr>
                          </thead>
                          <tbody>
                            {grp.items.map((sku) => {
                              const sent = getSkuSentiment(sku);
                              const cover = formatDaysOfCover(sku.currentStock, sku.daysToStockout);
                              const inPo = poCart[sku.variantId];
                              const isEditing = editingVariantId === sku.variantId;
                              const isSaving = savingVariantId === sku.variantId;

                              const statusTone =
                                sku.quadrant === 'RESTOCK_URGENT'
                                  ? 'danger'
                                  : sku.quadrant === 'QUALITY_FREEZE'
                                    ? 'warn'
                                    : sku.quadrant === 'HIGH_QUALITY_OVERSTOCK'
                                      ? 'safe'
                                      : sku.quadrant === 'EXPIRY_CLEARANCE'
                                        ? 'info'
                                        : 'neutral';
                              const statusLabel =
                                sku.quadrant === 'RESTOCK_URGENT'
                                  ? 'Cần nhập gấp'
                                  : sku.quadrant === 'QUALITY_FREEZE'
                                    ? 'Tạm khóa sale'
                                    : sku.quadrant === 'HIGH_QUALITY_OVERSTOCK'
                                      ? 'Đủ khỏe'
                                      : sku.quadrant === 'EXPIRY_CLEARANCE'
                                        ? 'Sắp hết hạn'
                                        : 'Ổn định';

                              return (
                                <tr key={sku.variantId}>
                                  <td>
                                    <strong className="sic-sku-attr">
                                      {formatVariantAttributes(sku.attributes)}
                                    </strong>
                                    <div className="sic-sku-sub">
                                      <span className="scw-mono">{sku.skuCode}</span>
                                      {sku.isNearExpiryFefo && sku.daysUntilExpiry !== null && (
                                        <span className="sic-expiry-tag">
                                          HSD còn {sku.daysUntilExpiry} ngày
                                        </span>
                                      )}
                                    </div>
                                  </td>

                                  <td>
                                    {sent.verdict === 'BOOST_RESTOCK' ? (
                                      <div className="sic-sent-cell">
                                        <span className="sai-status-badge is-safe">
                                          <ThumbsUp size={11} weight="fill" aria-hidden="true" />
                                          <span>Khen {sent.praise ? `${Math.round(sent.praise)}%` : ''} (+{Math.abs(sent.adj)}%)</span>
                                        </span>
                                        {sent.praisedAspects[0] && (
                                          <small>{sent.praisedAspects.slice(0, 2).join(', ')}</small>
                                        )}
                                      </div>
                                    ) : sent.verdict === 'REDUCE_OR_HOLD' ? (
                                      <div className="sic-sent-cell">
                                        <span className="sai-status-badge is-danger">
                                          <ThumbsDown size={11} weight="fill" aria-hidden="true" />
                                          <span>Chê {sent.crit ? `${Math.round(sent.crit)}%` : ''} ({sent.adj}%)</span>
                                        </span>
                                        {sent.criticizedAspects[0] && (
                                          <small>{sent.criticizedAspects.slice(0, 2).join(', ')}</small>
                                        )}
                                      </div>
                                    ) : (
                                      <span className="sic-muted-dash">Trung tính</span>
                                    )}
                                  </td>

                                  <td className="is-num">
                                    {isEditing ? (
                                      <div className="sic-inline-edit">
                                        <input
                                          type="number"
                                          min={0}
                                          className="sic-mini-input"
                                          value={editingStockVal}
                                          aria-label={`Sửa tồn kho cho ${sku.skuCode}`}
                                          onChange={(e) => setEditingStockVal(e.target.value)}
                                        />
                                        <button
                                          type="button"
                                          className="sic-mini-save"
                                          disabled={isSaving}
                                          onClick={() => void handleSaveInlineStock(sku)}
                                        >
                                          {isSaving ? '...' : 'Lưu'}
                                        </button>
                                        <button
                                          type="button"
                                          className="sic-mini-cancel"
                                          disabled={isSaving}
                                          onClick={() => setEditingVariantId(null)}
                                        >
                                          Hủy
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="sic-stock-cell">
                                        <strong className={sku.currentStock === 0 ? 'sic-zero-stock' : ''}>
                                          {sku.currentStock}
                                        </strong>
                                        <button
                                          type="button"
                                          className="sic-edit-stock-btn"
                                          title="Sửa tồn kho thực tế ngay"
                                          onClick={() => {
                                            setEditingVariantId(sku.variantId);
                                            setEditingStockVal(String(sku.currentStock));
                                          }}
                                        >
                                          <PencilSimple size={12} weight="bold" aria-hidden="true" />
                                          <span>Sửa</span>
                                        </button>
                                      </div>
                                    )}
                                  </td>

                                  <td className="is-num">
                                    <div className="sic-vel-cell">
                                      <strong>{sku.soldCountWindow}</strong>
                                      <span>{sku.dailyVelocity.toFixed(1)}/ngày</span>
                                    </div>
                                  </td>

                                  <td>
                                    <span className={`sic-cover-text is-${cover.tone}`}>{cover.label}</span>
                                    {sku.mustOrderByDate && (
                                      <small className="sic-order-by">Đặt trước {sku.mustOrderByDate}</small>
                                    )}
                                  </td>

                                  <td className="is-num">
                                    <div className="sic-cost-cell">
                                      <strong>{formatVnd(sku.estimatedUnitCostVnd)}</strong>
                                      <span>Bán {formatVnd(sku.sellingPrice)}</span>
                                    </div>
                                  </td>

                                  <td>
                                    <span className={`sai-status-badge is-${statusTone}`}>{statusLabel}</span>
                                  </td>

                                  <td className="is-num">
                                    <button
                                      type="button"
                                      className={`sic-po-add-btn ${inPo ? 'is-added' : ''}`}
                                      onClick={() => addSkuToPo(sku)}
                                    >
                                      {inPo ? (
                                        <>
                                          <Check size={12} weight="bold" aria-hidden="true" />
                                          <span>+{inPo.qty} trong phiếu</span>
                                        </>
                                      ) : (
                                        <>
                                          <Plus size={12} weight="bold" aria-hidden="true" />
                                          <span>
                                            Giỏ nhập
                                            {sku.recommendedReorderQty > 0 ? ` (+${sku.recommendedReorderQty})` : ''}
                                          </span>
                                        </>
                                      )}
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="sai-empty-callout">
              <span>Không có phân loại nào khớp bộ lọc hiện tại. Thử bỏ lọc hoặc tìm từ khóa khác.</span>
            </div>
          )}
        </section>
      )}

      {/* ====================================================================
          TAB 2: LẬP PHIẾU NHẬP, AI BAMIBERT KHEN/CHÊ & CHIA SIZE S/M/L/XL
      ==================================================================== */}
      {subTab === 'PROCUREMENT' && (
        <div className="sic-procurement-stack">
          {/* SECTION A: AI BamiBERT v3 Style & Color Praise vs Criticism Decision Board */}
          <section className="scw-card" aria-labelledby="sic-bamibert-heading">
            <div className="scw-block-head">
              <div>
                <h2 id="sic-bamibert-heading" className="scw-title">
                  AI BamiBERT phân tích Mẫu mã &amp; Màu sắc: Nên nhập tiếp hay nhập ít lại
                </h2>
                <p className="scw-desc">
                  Model BamiBERT v3 đọc toàn bộ đánh giá thật (đã lọc đánh giá ảo) theo từng màu sắc &amp; mẫu mã để tự động cộng ưu tiên nhập cho mẫu được khen và giảm/cảnh báo với mẫu bị chê.
                </p>
              </div>
              {techMode && <span className="sai-tech-pill">BamiBERT v3 17-Head ABSA · Credibility-Weighted</span>}
            </div>

            <div className="sic-sentiment-board">
              {/* Left: Praised -> Boost Restock */}
              <div className="sic-sentiment-col is-praised">
                <div className="sic-sentiment-col-head">
                  <div className="sic-sentiment-col-title">
                    <ThumbsUp size={16} weight="fill" aria-hidden="true" />
                    <strong>Được khen nhiều · Ưu tiên nhập tiếp ({praisedInsights.length})</strong>
                  </div>
                  <span className="sai-status-badge is-safe">Tự cộng +15% đến +25%</span>
                </div>

                {praisedInsights.length > 0 ? (
                  <div className="sic-insight-list">
                    {praisedInsights.slice(0, 5).map((ins) => (
                      <article key={`${ins.productId}-${ins.styleColorLabel}`} className="sic-insight-card">
                        <div className="sic-insight-top">
                          <div className="sai-thumb">
                            {ins.productImageUrl ? (
                              <img src={ins.productImageUrl} alt="" />
                            ) : (
                              <Package size={16} aria-hidden="true" />
                            )}
                          </div>
                          <div className="sic-insight-title-col">
                            <strong>{ins.productName}</strong>
                            <div className="sic-insight-tags">
                              <span className="sic-style-chip">Mẫu/Màu: {ins.styleColorLabel}</span>
                              <span className="sai-star-pill">
                                <Star size={11} weight="fill" aria-hidden="true" />
                                <span>{ins.avgRating}/5 ({ins.reviewCount} lượt)</span>
                              </span>
                            </div>
                          </div>
                          <span className="sai-status-badge is-safe">
                            Khen {Math.round(ins.praiseRatePercent)}%
                          </span>
                        </div>

                        {ins.topPraisedAspects.length > 0 && (
                          <div className="sic-aspect-row">
                            <span>Khách khen nhất:</span>
                            {ins.topPraisedAspects.map((asp) => (
                              <span key={asp} className="sic-aspect-chip is-pos">{asp}</span>
                            ))}
                          </div>
                        )}

                        {ins.sampleQuote && (
                          <p className="sic-insight-quote">“{ins.sampleQuote}”</p>
                        )}

                        <div className="sic-insight-foot">
                          <span className="sic-insight-note">
                            Tồn hiện tại: <b>{ins.totalCurrentStock}</b> chiếc · Gợi ý ưu tiên <b>+{ins.reorderAdjustmentPercent}%</b>
                          </span>
                          <button
                            type="button"
                            className="sai-link-action"
                            onClick={() => addInsightToPo(ins)}
                          >
                            <Plus size={12} weight="bold" aria-hidden="true" />
                            <span>Đưa vào phiếu nhập</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="sai-empty-callout">
                    <span>Chưa có mẫu/màu nào đạt đủ ngưỡng đánh giá khen nổi bật trong kỳ này.</span>
                  </div>
                )}
              </div>

              {/* Right: Criticized -> Reduce or Hold Restock */}
              <div className="sic-sentiment-col is-criticized">
                <div className="sic-sentiment-col-head">
                  <div className="sic-sentiment-col-title">
                    <ThumbsDown size={16} weight="fill" aria-hidden="true" />
                    <strong>Bị chê nhiều · Xem xét nhập ít lại ({criticizedInsights.length})</strong>
                  </div>
                  <span className="sai-status-badge is-danger">Tự giảm -35% đến -60%</span>
                </div>

                {criticizedInsights.length > 0 ? (
                  <div className="sic-insight-list">
                    {criticizedInsights.slice(0, 5).map((ins) => (
                      <article key={`${ins.productId}-${ins.styleColorLabel}`} className="sic-insight-card">
                        <div className="sic-insight-top">
                          <div className="sai-thumb">
                            {ins.productImageUrl ? (
                              <img src={ins.productImageUrl} alt="" />
                            ) : (
                              <Package size={16} aria-hidden="true" />
                            )}
                          </div>
                          <div className="sic-insight-title-col">
                            <strong>{ins.productName}</strong>
                            <div className="sic-insight-tags">
                              <span className="sic-style-chip">Mẫu/Màu: {ins.styleColorLabel}</span>
                              <span className="sai-star-pill">
                                <Star size={11} weight="fill" aria-hidden="true" />
                                <span>{ins.avgRating}/5 ({ins.reviewCount} lượt)</span>
                              </span>
                            </div>
                          </div>
                          <span className="sai-status-badge is-danger">
                            Chê {Math.round(ins.criticismRatePercent)}%
                          </span>
                        </div>

                        {ins.topCriticizedAspects.length > 0 && (
                          <div className="sic-aspect-row">
                            <span>Bị chê nhiều ở:</span>
                            {ins.topCriticizedAspects.map((asp) => (
                              <span key={asp} className="sic-aspect-chip is-neg">{asp}</span>
                            ))}
                          </div>
                        )}

                        {ins.sampleQuote && (
                          <p className="sic-insight-quote">“{ins.sampleQuote}”</p>
                        )}

                        <div className="sic-insight-foot">
                          <span className="sic-insight-note">
                            AI tự động điều chỉnh <b>{ins.reorderAdjustmentPercent}%</b> lượng nhập · Tồn còn <b>{ins.totalCurrentStock}</b>
                          </span>
                          <button
                            type="button"
                            className="sai-link-action"
                            onClick={() => onChangeTab('DOCTOR')}
                          >
                            <ShieldCheck size={13} weight="bold" aria-hidden="true" />
                            <span>Sửa bài &amp; Đánh giá</span>
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="sai-empty-callout">
                    <CheckCircle size={18} weight="fill" aria-hidden="true" />
                    <span>Tuyệt vời — chưa có mẫu mã hay màu sắc nào bị khách chê nhiều trong kỳ này.</span>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* SECTION B: 2-Column Procurement Workspace (Left: AI Capital + Size Curve | Right: Sticky PO Cart) */}
          <div className="sic-procurement-grid">
            <div className="sai-stack-col">
              {/* Left 1: AI Capital Allocation Planner */}
              <section className="scw-card" aria-labelledby="sic-capital-heading">
                <div className="scw-block-head">
                  <div>
                    <h2 id="sic-capital-heading" className="scw-title">
                      Gợi ý chia vốn nhập hàng theo ngân sách
                    </h2>
                    <p className="scw-desc">
                      Nhập mức vốn dự kiến chi — AI kết hợp tốc độ bán và điểm Khen/Chê BamiBERT để chọn ra các phân loại nên nhập trước.
                    </p>
                  </div>
                  {techMode && (
                    <span className="sai-tech-pill">
                      Knapsack (MOQ=5 · Lô=5) · ±{inventoryData.modelBacktestErrorPercent}%
                    </span>
                  )}
                </div>

                <div className="sai-budget-bar">
                  <label className="sai-sr-only" htmlFor="sic-budget-input">
                    Ngân sách nhập hàng (VNĐ)
                  </label>
                  <input
                    id="sic-budget-input"
                    type="number"
                    className="scw-input"
                    value={budgetInput}
                    min={0}
                    step={500000}
                    onChange={(e) => onBudgetInputChange(e.target.value)}
                    placeholder="Nhập số tiền (VNĐ), ví dụ 5000000"
                  />
                  <button
                    type="button"
                    className="scw-btn-primary"
                    onClick={() => {
                      const val = Number(budgetInput);
                      void onReloadInventory(Number.isFinite(val) && val > 0 ? val : null);
                    }}
                  >
                    <span>Tính gợi ý nhập</span>
                  </button>
                </div>

                <div className="sai-preset-row" aria-label="Chọn nhanh mức vốn nhập">
                  {[
                    { label: '2 triệu', value: '2000000', num: 2000000 },
                    { label: '5 triệu', value: '5000000', num: 5000000 },
                    { label: '10 triệu', value: '10000000', num: 10000000 },
                    { label: 'Tất cả cần nhập', value: '', num: null },
                  ].map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      className={`sai-preset-chip ${budgetInput === preset.value ? 'is-active' : ''}`}
                      onClick={() => {
                        onBudgetInputChange(preset.value);
                        void onReloadInventory(preset.num);
                      }}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                {restockAllocationRows.length > 0 ? (
                  <>
                    <div className="sai-capital-summary">
                      <div>
                        <span>Tổng vốn AI gợi ý đợt này</span>
                        <strong>
                          {formatVnd(
                            inventoryData.allocatedCapitalVnd > 0
                              ? inventoryData.allocatedCapitalVnd
                              : inventoryData.totalSuggestedCapitalVnd,
                          )}
                        </strong>
                      </div>
                      <button
                        type="button"
                        className="scw-btn-primary"
                        onClick={addAllAiRecommendationsToPo}
                      >
                        <Plus size={14} weight="bold" aria-hidden="true" />
                        <span>Đưa toàn bộ vào Phiếu nhập</span>
                      </button>
                    </div>

                    <div className="sai-table-wrap">
                      <table className="sai-table">
                        <thead>
                          <tr>
                            <th>Sản phẩm / Phân loại</th>
                            <th className="is-num">Gợi ý nhập</th>
                            <th className="is-num">Ước tính vốn</th>
                            <th className="is-num">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody>
                          {restockAllocationRows.map((row) => {
                            const qty =
                              row.allocatedUnderBudgetQty > 0
                                ? row.allocatedUnderBudgetQty
                                : row.recommendedReorderQty;
                            const cost =
                              row.allocatedCostVnd > 0
                                ? row.allocatedCostVnd
                                : row.estimatedReorderCostVnd;
                            const sent = getSkuSentiment(row);
                            const inPo = poCart[row.variantId];
                            return (
                              <tr key={row.variantId}>
                                <td>
                                  <strong className="sai-table-name">{row.productName}</strong>
                                  <span className="sai-table-meta">
                                    {formatVariantAttributes(row.attributes)} · {row.skuCode} · Còn {row.currentStock}
                                    {sent.verdict === 'BOOST_RESTOCK'
                                      ? ` · BamiBERT +${Math.abs(sent.adj)}%`
                                      : sent.verdict === 'REDUCE_OR_HOLD'
                                        ? ` · BamiBERT ${sent.adj}%`
                                        : ''}
                                  </span>
                                </td>
                                <td className="is-num">
                                  <span className="sai-qty-pill">+{qty} chiếc</span>
                                </td>
                                <td className="is-num sai-money-cell">{formatVnd(cost)}</td>
                                <td className="is-num">
                                  <button
                                    type="button"
                                    className={`sic-po-add-btn ${inPo ? 'is-added' : ''}`}
                                    onClick={() => addSkuToPo(row, qty)}
                                  >
                                    {inPo ? `✓ +${inPo.qty}` : '+ Thêm'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </>
                ) : (
                  <div className="sai-empty-callout">
                    <CheckCircle size={18} weight="fill" aria-hidden="true" />
                    <span>
                      Kho hiện chưa có phân loại nào báo đứt hàng khẩn cấp — bạn vẫn có thể chọn chủ động từ mục <strong>Được khen nhiều</strong> ở trên hoặc Tab 1 để lập phiếu đặt xưởng.
                    </span>
                  </div>
                )}

                {techMode && (
                  <div className="ax-ai-tech-note">
                    <strong>Chi tiết kỹ thuật:</strong> {inventoryData.backtestSummary} ·{' '}
                    {inventoryData.wholesaleCostRatioNote}
                  </div>
                )}
              </section>

              {/* Left 2: AI Size & Color Curve Allocation */}
              <section className="scw-card" aria-labelledby="sic-sizecurve-heading">
                <div className="scw-block-head">
                  <div>
                    <h2 id="sic-sizecurve-heading" className="scw-title">
                      Tỷ lệ chia Size &amp; Phân loại khi đặt xưởng ({inventoryData.sizeCurveRecommendations.length})
                    </h2>
                    <p className="scw-desc">
                      AI chia tỷ trọng đặt hàng từng size/màu theo sức bán thực tế, tự động giảm tỷ lệ ở các size hoặc màu hay bị khách chê lệch form/màu.
                    </p>
                  </div>
                </div>

                {inventoryData.sizeCurveRecommendations.length > 0 ? (
                  <div className="sic-curve-list">
                    {inventoryData.sizeCurveRecommendations.map((curve) => (
                      <div key={curve.productId} className="sic-curve-card">
                        <div className="sic-curve-head">
                          <div>
                            <strong>{curve.productName}</strong>
                            <p>{curve.summaryNote}</p>
                          </div>
                          <button
                            type="button"
                            className="sai-link-action"
                            onClick={() => addSizeCurveToPo(curve)}
                          >
                            <Plus size={12} weight="bold" aria-hidden="true" />
                            <span>Đưa cả bộ ({curve.totalRecommendedQty} chiếc)</span>
                          </button>
                        </div>

                        <div className="sic-curve-rows">
                          {curve.variants.map((v) => (
                            <div key={v.variantId} className="sic-curve-row">
                              <div className="sic-curve-row-top">
                                <span>
                                  <strong>{v.label}</strong> · Tồn {v.currentStock}
                                </span>
                                <span className="sic-curve-nums">
                                  <b>{v.adjustedSharePercent}%</b> · Nhập +{v.recommendedQty} chiếc
                                </span>
                              </div>
                              <div className="sai-bar-track">
                                <div
                                  className="sai-bar-fill"
                                  style={{ width: `${Math.min(100, Math.max(4, v.adjustedSharePercent))}%` }}
                                />
                              </div>
                              {v.adjustmentNote && <small className="sic-curve-note">{v.adjustmentNote}</small>}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="sai-empty-callout">
                    <span>Khi có sản phẩm nhiều size cần đặt bổ sung, AI sẽ tự chia tỷ lệ từng size S/M/L/XL tại đây.</span>
                  </div>
                )}
              </section>
            </div>

            {/* Right Sticky Column: Real Purchase Order Cart + CSV/PDF Export + Live Stock Intake */}
            <aside className="scw-card sic-po-sticky" aria-labelledby="sic-po-heading">
              <div className="sic-po-head">
                <div>
                  <h2 id="sic-po-heading" className="scw-title">
                    Phiếu đặt nhập xưởng
                  </h2>
                  <p className="scw-desc">
                    Chỉnh số lượng đặt xưởng, xuất file gửi nhà cung cấp hoặc bấm xác nhận để cộng tồn kho thật ngay.
                  </p>
                </div>
                {poEntries.length > 0 && (
                  <button
                    type="button"
                    className="sai-reset-link"
                    onClick={() => setPoCart({})}
                  >
                    Xóa tất cả
                  </button>
                )}
              </div>

              <label className="scw-field">
                <span>Ghi chú đợt nhập / Nhà cung cấp</span>
                <input
                  type="text"
                  className="scw-input"
                  value={poSupplierNote}
                  onChange={(e) => setPoSupplierNote(e.target.value)}
                  placeholder="VD: Đặt xưởng dệt đợt Tết — giao trong 7 ngày"
                />
              </label>

              {poEntries.length > 0 ? (
                <>
                  <div className="sic-po-list">
                    {poEntries.map((entry) => (
                      <div key={entry.variantId} className="sic-po-item">
                        <div className="sic-po-item-top">
                          <div className="sic-po-item-copy">
                            <strong>{entry.sku.productName}</strong>
                            <span>
                              {formatVariantAttributes(entry.sku.attributes)} · Tồn cũ {entry.sku.currentStock}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="sic-po-remove"
                            aria-label={`Bỏ ${entry.skuCode} khỏi phiếu nhập`}
                            onClick={() => setPoQty(entry.variantId, 0)}
                          >
                            <Trash size={14} aria-hidden="true" />
                          </button>
                        </div>

                        {entry.sentiment.verdict === 'REDUCE_OR_HOLD' && (
                          <div className="sic-po-warn">
                            <WarningCircle size={13} weight="fill" aria-hidden="true" />
                            <span>
                              Lưu ý BamiBERT: Mẫu này đang bị chê ({Math.round(entry.sentiment.crit ?? 0)}%), cân nhắc giảm số lượng nhập.
                            </span>
                          </div>
                        )}

                        <div className="sic-po-item-bottom">
                          <div className="sic-qty-stepper">
                            <button
                              type="button"
                              aria-label="Giảm số lượng"
                              onClick={() => setPoQty(entry.variantId, entry.qty - 5)}
                            >
                              <Minus size={12} weight="bold" aria-hidden="true" />
                            </button>
                            <input
                              type="number"
                              min={1}
                              max={9999}
                              value={entry.qty}
                              aria-label={`Số lượng nhập cho ${entry.skuCode}`}
                              onChange={(e) => setPoQty(entry.variantId, Number(e.target.value) || 1)}
                            />
                            <button
                              type="button"
                              aria-label="Tăng số lượng"
                              onClick={() => setPoQty(entry.variantId, entry.qty + 5)}
                            >
                              <Plus size={12} weight="bold" aria-hidden="true" />
                            </button>
                          </div>
                          <strong className="sic-po-line-cost">{formatVnd(entry.lineTotal)}</strong>
                        </div>
                      </div>
                    ))}
                  </div>

                  <dl className="scw-summary-list sic-po-totals">
                    <div>
                      <dt>Số phân loại đặt nhập</dt>
                      <dd>{poEntries.length} phân loại</dd>
                    </div>
                    <div>
                      <dt>Tổng số lượng nhập</dt>
                      <dd>+{poTotalUnits} chiếc</dd>
                    </div>
                    <div className="scw-summary-highlight">
                      <dt>Tổng vốn dự kiến</dt>
                      <dd>{formatVnd(poTotalCostVnd)}</dd>
                    </div>
                  </dl>

                  {hasActiveBudget && (
                    <div className={`sic-budget-fit ${budgetDiff > 0 ? 'is-over' : 'is-ok'}`}>
                      {budgetDiff > 0
                        ? `Đang vượt mức ngân sách ${formatVnd(budgetNumeric)} khoảng ${formatVnd(budgetDiff)}.`
                        : `Nằm gọn trong hạn mức ngân sách ${formatVnd(budgetNumeric)} (còn dư ${formatVnd(Math.abs(budgetDiff))}).`}
                    </div>
                  )}

                  <div className="sic-po-actions">
                    <button
                      type="button"
                      className="scw-btn-publish scw-full-width"
                      disabled={committingPo}
                      onClick={() => void handleCommitPoStockIntake()}
                    >
                      <CheckCircle size={16} weight="fill" aria-hidden="true" />
                      <span>
                        {committingPo
                          ? 'Đang cập nhật tồn kho thực tế...'
                          : `Xác nhận đã nhập kho (+${poTotalUnits} chiếc)`}
                      </span>
                    </button>

                    <div className="sic-po-export-row">
                      <button
                        type="button"
                        className="scw-btn-secondary"
                        onClick={handleExportPoCsv}
                      >
                        <DownloadSimple size={15} weight="bold" aria-hidden="true" />
                        <span>Xuất Excel (CSV)</span>
                      </button>
                      <button
                        type="button"
                        className="scw-btn-secondary"
                        onClick={handlePrintPoPdf}
                      >
                        <Printer size={15} weight="bold" aria-hidden="true" />
                        <span>In phiếu (PDF)</span>
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="sic-po-empty">
                  <ClipboardText size={28} weight="duotone" aria-hidden="true" />
                  <strong>Phiếu nhập đang trống</strong>
                  <p>
                    Bấm <b>+ Đưa vào phiếu nhập</b> từ bảng gợi ý AI, khối BamiBERT Khen/Chê hoặc Tab 1 để lập phiếu đặt xưởng.
                  </p>
                  {restockAllocationRows.length > 0 && (
                    <button
                      type="button"
                      className="scw-btn-primary"
                      onClick={addAllAiRecommendationsToPo}
                    >
                      <Plus size={14} weight="bold" aria-hidden="true" />
                      <span>Nạp nhanh gợi ý AI ({restockAllocationRows.length} SKU)</span>
                    </button>
                  )}
                </div>
              )}
            </aside>
          </div>
        </div>
      )}

      {/* ====================================================================
          TAB 3: CẢNH BÁO VỐN ĐỌNG & HÀNG BÁN CHẬM + GHÉP COMBO XẢ TỒN
      ==================================================================== */}
      {subTab === 'COMBOS' && (
        <div className="sai-grid-2col is-simulate">
          {/* LEFT: Dead-Stock / Slow-Mover Capital Radar + Direct Clearance Price Editor */}
          <section className="scw-card" aria-labelledby="sic-deadstock-heading">
            <div className="scw-block-head">
              <div>
                <h2 id="sic-deadstock-heading" className="scw-title">
                  Cảnh báo Vốn Đọng &amp; Hàng Bán Chậm
                </h2>
                <p className="scw-desc">
                  Soi chính xác tiền vốn đang bị chôn ở những phân loại bán chậm hoặc tồn lâu &gt; 45 ngày, kèm mức giảm an toàn không lỗ vốn nhập.
                </p>
              </div>
              {techMode && <span className="sai-tech-pill">Capital Lockup · Floor Margin Guard</span>}
            </div>

            {/* 3 Instant-Clarity Capital Metrics */}
            <div className="sic-sim-metrics">
              <div className="sic-sim-metric-box">
                <span>Tổng vốn đang đọng</span>
                <strong className={slowMoverAnalysis.totalTiedCapital > 0 ? 'sic-text-danger' : ''}>
                  {formatVnd(slowMoverAnalysis.totalTiedCapital)}
                </strong>
              </div>
              <div className="sic-sim-metric-box">
                <span>Phân loại bán chậm</span>
                <strong>
                  {slowMoverAnalysis.allRows.length} SKU ({slowMoverAnalysis.totalSlowUnits} chiếc)
                </strong>
              </div>
              <div className="sic-sim-metric-box">
                <span>Vốn dự kiến thu hồi</span>
                <strong className="sai-text-blue">
                  {formatVnd(slowMoverAnalysis.totalRecoverableVnd)}
                </strong>
              </div>
            </div>

            {/* Quick Filter Pills */}
            <div className="sai-preset-row" role="group" aria-label="Lọc danh sách hàng đọng vốn">
              {[
                { key: 'ALL' as const, label: `Tất cả (${slowMoverAnalysis.allRows.length})` },
                { key: 'ZERO_SALES' as const, label: `Chưa có đơn 30 ngày (${slowMoverAnalysis.zeroSalesCount})` },
                { key: 'OVER_45D' as const, label: `Tồn > 45 ngày (${slowMoverAnalysis.over45dCount})` },
              ].map((pill) => (
                <button
                  key={pill.key}
                  type="button"
                  className={`sai-preset-chip ${slowFilter === pill.key ? 'is-active' : ''}`}
                  onClick={() => setSlowFilter(pill.key)}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            {/* Capital-Trapped SKU List */}
            {slowMoverAnalysis.filteredRows.length > 0 ? (
              <div className="sic-deadstock-list">
                {(showAllSlow
                  ? slowMoverAnalysis.filteredRows
                  : slowMoverAnalysis.filteredRows.slice(0, 6)
                ).map((row) => {
                  const { sku, tiedCapital, maxSafeDiscountPct, suggestedDiscountPct, suggestedClearancePrice, sentiment } = row;
                  const thumb = productThumbMap.get(sku.productId) ?? sku.productImageUrl ?? null;
                  const capitalSharePct =
                    slowMoverAnalysis.totalTiedCapital > 0
                      ? Math.max(2, Math.round((tiedCapital / slowMoverAnalysis.totalTiedCapital) * 100))
                      : 0;
                  const isEditingPrice = editingPriceVariantId === sku.variantId;
                  const isSavingPrice = savingPriceVariantId === sku.variantId;
                  const parsedDraftPrice = Number(editingPriceVal);
                  const draftMarginVnd = Number.isFinite(parsedDraftPrice)
                    ? Math.round(parsedDraftPrice - sku.estimatedUnitCostVnd)
                    : 0;

                  return (
                    <article key={sku.variantId} className="sic-deadstock-row">
                      <div className="sic-deadstock-top">
                        <div className="sai-thumb">
                          {thumb ? <img src={thumb} alt="" /> : <Package size={16} aria-hidden="true" />}
                        </div>
                        <div className="sic-deadstock-copy">
                          <strong>{sku.productName}</strong>
                          <span>
                            {formatVariantAttributes(sku.attributes)} · <span className="scw-mono">{sku.skuCode}</span> · Tồn{' '}
                            <b>{sku.currentStock}</b> chiếc · Bán <b>{sku.soldCountWindow}</b>/30 ngày
                          </span>
                        </div>
                        <div className="sic-deadstock-capital">
                          <span>Chôn vốn</span>
                          <strong>{formatVnd(tiedCapital)}</strong>
                        </div>
                      </div>

                      {/* Share of Trapped Capital Bar */}
                      <div className="sic-capital-bar-row">
                        <div className="sai-bar-track">
                          <div
                            className="sai-bar-fill is-warn"
                            style={{ width: `${Math.min(100, capitalSharePct)}%` }}
                          />
                        </div>
                        <span>{capitalSharePct}% tổng vốn đọng</span>
                      </div>

                      {/* Price Guidance & BamiBERT Signal */}
                      <div className="sic-clearance-info">
                        <div className="sic-clearance-price-line">
                          <Tag size={13} weight="bold" aria-hidden="true" />
                          <span>
                            Giá hiện tại <b>{formatVnd(sku.sellingPrice)}</b> → Gợi ý xả{' '}
                            <strong className="sai-text-blue">{formatVnd(suggestedClearancePrice)}</strong> (-{suggestedDiscountPct}% · tối đa không lỗ -{maxSafeDiscountPct}%)
                          </span>
                        </div>
                        {sentiment.verdict === 'REDUCE_OR_HOLD' ? (
                          <span className="sai-status-badge is-warn">
                            <ThumbsDown size={11} weight="fill" aria-hidden="true" />
                            <span>Bị chê {Math.round(sentiment.crit ?? 0)}% · Nên sửa bài trước</span>
                          </span>
                        ) : sentiment.verdict === 'BOOST_RESTOCK' ? (
                          <span className="sai-status-badge is-safe">
                            <ThumbsUp size={11} weight="fill" aria-hidden="true" />
                            <span>Được khen {Math.round(sentiment.praise ?? 0)}% · Dễ xả nhanh</span>
                          </span>
                        ) : null}
                      </div>

                      {/* Inline Clearance Price Editor OR Action Buttons */}
                      {isEditingPrice ? (
                        <div className="sic-price-editor">
                          <div className="sic-price-presets">
                            {[10, 15, 20].map((pct) => {
                              const p = Math.max(
                                Math.ceil(sku.estimatedUnitCostVnd / 1000) * 1000,
                                Math.round((sku.sellingPrice * (1 - pct / 100)) / 1000) * 1000,
                              );
                              return (
                                <button
                                  key={pct}
                                  type="button"
                                  className="sai-preset-chip"
                                  onClick={() => setEditingPriceVal(String(p))}
                                >
                                  -{pct}% ({formatVnd(p)})
                                </button>
                              );
                            })}
                          </div>
                          <div className="sic-price-edit-row">
                            <label className="sai-sr-only" htmlFor={`sic-price-${sku.variantId}`}>
                              Giá bán xả tồn mới (VNĐ)
                            </label>
                            <input
                              id={`sic-price-${sku.variantId}`}
                              type="number"
                              min={1000}
                              step={1000}
                              className="scw-input sic-price-input"
                              value={editingPriceVal}
                              onChange={(e) => setEditingPriceVal(e.target.value)}
                            />
                            <button
                              type="button"
                              className="scw-btn-primary"
                              disabled={isSavingPrice}
                              onClick={() => void handleSaveInlinePrice(sku)}
                            >
                              <span>{isSavingPrice ? 'Đang lưu...' : 'Lưu giá mới'}</span>
                            </button>
                            <button
                              type="button"
                              className="scw-btn-secondary"
                              disabled={isSavingPrice}
                              onClick={() => setEditingPriceVariantId(null)}
                            >
                              Hủy
                            </button>
                          </div>
                          <small className={`sic-margin-hint ${draftMarginVnd < 0 ? 'is-loss' : 'is-safe'}`}>
                            {draftMarginVnd < 0
                              ? `Cảnh báo: Dưới giá vốn ước tính (${formatVnd(sku.estimatedUnitCostVnd)}) — lỗ ${formatVnd(Math.abs(draftMarginVnd))}/sp!`
                              : `An toàn vốn: Lãi gộp ước tính sau giảm còn +${formatVnd(draftMarginVnd)}/sp (giá vốn ${formatVnd(sku.estimatedUnitCostVnd)}).`}
                          </small>
                        </div>
                      ) : (
                        <div className="sic-deadstock-actions">
                          <button
                            type="button"
                            className="scw-btn-secondary"
                            onClick={() => {
                              setEditingPriceVariantId(sku.variantId);
                              setEditingPriceVal(String(suggestedClearancePrice));
                            }}
                          >
                            <PencilSimple size={14} weight="bold" aria-hidden="true" />
                            <span>Giảm giá trực tiếp</span>
                          </button>
                          <button
                            type="button"
                            className="sai-link-action"
                            onClick={() => onChangeTab('PLAYBOOK')}
                          >
                            <span>Đưa vào Chiến dịch xả tồn</span>
                            <ArrowRight size={13} weight="bold" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}

                {slowMoverAnalysis.filteredRows.length > 6 && (
                  <button
                    type="button"
                    className="scw-btn-secondary scw-full-width"
                    onClick={() => setShowAllSlow((v) => !v)}
                  >
                    {showAllSlow
                      ? 'Thu gọn danh sách'
                      : `Xem tất cả ${slowMoverAnalysis.filteredRows.length} phân loại đang đọng vốn`}
                  </button>
                )}
              </div>
            ) : (
              <div className="sai-empty-callout">
                <CheckCircle size={18} weight="fill" aria-hidden="true" />
                <span>Kho đang xoay vòng vốn tốt — không có phân loại nào khớp bộ lọc bán chậm này.</span>
              </div>
            )}
          </section>

          {/* RIGHT: Real-Photo Smart Combo Pairings */}
          <section className="scw-card" aria-labelledby="sic-combo-heading">
            <div className="scw-block-head">
              <div>
                <h2 id="sic-combo-heading" className="scw-title">
                  Gợi ý ghép Combo xả tồn ({inventoryData.smartBundles.length})
                </h2>
                <p className="scw-desc">
                  Ghép sản phẩm bán chạy cùng món tồn nhiều (đạt độ tin cậy cao) để đẩy tồn kho tự nhiên và tăng giá trị mỗi đơn.
                </p>
              </div>
            </div>

            <div className="sai-combo-list">
              {inventoryData.smartBundles.length > 0 ? (
                inventoryData.smartBundles.slice(0, 4).map((b, idx) => {
                  const heroImg = b.heroImageUrl || productThumbMap.get(b.heroProductId) || null;
                  const overImg = b.overstockImageUrl || productThumbMap.get(b.overstockProductId) || null;
                  return (
                    <div key={idx} className="sai-combo-row">
                      <div className="sai-combo-top">
                        <span
                          className={`sai-status-badge ${
                            b.bundleSource === 'CO_PURCHASE_LIFT' ? 'is-safe' : 'is-info'
                          }`}
                        >
                          {b.bundleSource === 'CO_PURCHASE_LIFT'
                            ? techMode
                              ? `CO_PURCHASE_LIFT · Lift ${b.liftScore}`
                              : 'Khách hay mua chung'
                            : techMode
                              ? `CLIP Visual ${Math.round(b.similarityScore * 100)}%`
                              : 'Phối hợp hợp gu'}
                        </span>
                        <span className="sai-combo-discount">
                          Gợi ý giảm {formatVnd(b.suggestedBundleDiscountVnd)}
                        </span>
                      </div>

                      {/* Real 2-Product Visual Pair */}
                      <div className="sic-combo-visual">
                        <div className="sic-combo-thumb-pair">
                          <div className="sai-thumb is-lg">
                            {heroImg ? <img src={heroImg} alt={b.heroProductName} /> : <Package size={18} aria-hidden="true" />}
                          </div>
                          <span className="sic-combo-plus" aria-hidden="true">+</span>
                          <div className="sai-thumb is-lg">
                            {overImg ? <img src={overImg} alt={b.overstockProductName} /> : <Package size={18} aria-hidden="true" />}
                          </div>
                        </div>
                        <div className="sic-combo-names">
                          <strong className="sai-combo-pair">
                            {b.heroProductName} + {b.overstockProductName}
                          </strong>
                          <span className="sic-combo-trust">
                            Giải phóng {b.overstockQty} chiếc tồn · Tin cậy {Math.round(b.overstockTrustPercent)}%
                          </span>
                        </div>
                      </div>

                      <p className="sai-combo-desc">{b.rationale}</p>
                    </div>
                  );
                })
              ) : (
                <div className="sai-empty-callout">
                  <span>Chưa có đủ dữ liệu đơn mua chung để gợi ý Combo cho gian hàng.</span>
                </div>
              )}
            </div>

            <button
              type="button"
              className="scw-btn-primary scw-full-width"
              onClick={() => onChangeTab('PLAYBOOK')}
            >
              <Sparkle size={15} weight="fill" aria-hidden="true" />
              <span>Tạo chiến dịch xả tồn ngay</span>
              <ArrowRight size={15} weight="bold" aria-hidden="true" />
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
