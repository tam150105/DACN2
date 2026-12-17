import { ProductCategory } from '../common/dto/sku-response.dto';
import { ProductVariantSubdocument } from '../database/schemas/product-variant.schema';

export const DAY_MS = 86_400_000;
const localDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});
export const clamp = (value: number, low: number, high: number) =>
  Math.min(high, Math.max(low, value));
const round = (value: number) => Math.round(value * 100) / 100;
export const skuKey = (productId: string, variant: string) =>
  JSON.stringify([productId, variant]);

export interface SkuDemand {
  productId: string;
  variantId: string;
  soldUnits: number;
  orderCount: number;
  reviewCount: number;
  positive: number;
  negative: number;
}

export interface InventoryProduct {
  id: string;
  name: string;
  category: ProductCategory;
  images?: string[];
  variants: ProductVariantSubdocument[];
  qualityWarning: boolean;
}

export function daysUntilExpiry(date: string | null | undefined, now: number): number | null {
  if (!date) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const parsed = Date.parse(date);
  if (!Number.isFinite(parsed) || (dateOnly && new Date(parsed).toISOString().slice(0, 10) !== date)) return null;
  const expiryDay = dateOnly ? parsed : Date.parse(localDate.format(parsed));
  return (expiryDay - Date.parse(localDate.format(now))) / DAY_MS;
}

export function isExpired(product: InventoryProduct, variant: ProductVariantSubdocument, now: number) {
  return product.category !== 'FASHION' && (daysUntilExpiry(variant.expiryDate, now) ?? 0) < 0;
}

const quadrantKeys = {
  RESTOCK_URGENT: 'restockUrgent',
  EXPIRY_CLEARANCE: 'expiryClearance',
  QUALITY_FREEZE: 'qualityFreeze',
  HIGH_QUALITY_OVERSTOCK: 'highQualityOverstock',
  COLD_START_WATCH: 'coldStartWatch',
  STABLE: 'stable',
} as const;
type Quadrant = keyof typeof quadrantKeys;
const quadrantRank = Object.keys(quadrantKeys);

export function forecastInventory(
  products: InventoryProduct[],
  demand: SkuDemand[],
  options: { days: number; leadTimeDays: number; budgetVnd: number | null; now: number },
  remoteVelocity: ReadonlyMap<string, number> = new Map(),
) {
  const { days, leadTimeDays, budgetVnd, now } = options;
  const demandBySku = new Map(demand.map((item) => [skuKey(item.productId, item.variantId), item]));
  const average = demand.length
    ? demand.reduce((sum, item) => sum + item.soldUnits, 0) / demand.length / days
    : 0;
  const items = products.flatMap((product) => product.variants.map((variant) => {
    const key = skuKey(product.id, variant.id);
    const item = demandBySku.get(key)!;
    const cold = item.reviewCount < 5 || item.orderCount < 3;
    const polarity = (item.positive - item.negative) / Math.max(1, item.positive + item.negative);
    const sentimentDelta = cold ? 0 : 0.25 * polarity;
    const rawVelocity = item.soldUnits / days;
    const dailyVelocity = cold
      ? round(0.35 * rawVelocity + 0.65 * average)
      : round(remoteVelocity.get(key) ?? rawVelocity * (1 + sentimentDelta));
    const daysToStockout = variant.stock === 0 ? 0 : dailyVelocity > 0
      ? round(variant.stock / dailyVelocity) : null;
    const expiryInDays = daysUntilExpiry(variant.expiryDate, now);
    const isNearExpiryFefo = product.category !== 'FASHION'
      && expiryInDays !== null && expiryInDays >= 0 && expiryInDays < 90;
    const expired = product.category !== 'FASHION' && (expiryInDays ?? 0) < 0;
    const freeze = product.qualityWarning || sentimentDelta < -0.15 || expired;
    const urgent = dailyVelocity > 0 && daysToStockout !== null && daysToStockout <= leadTimeDays;
    let quadrant: Quadrant = 'STABLE';
    if (freeze) quadrant = 'QUALITY_FREEZE';
    else if (isNearExpiryFefo) quadrant = 'EXPIRY_CLEARANCE';
    else if (urgent) quadrant = 'RESTOCK_URGENT';
    else if (cold) quadrant = 'COLD_START_WATCH';
    else if (variant.stock >= 30 && (daysToStockout === null || daysToStockout >= 28)) {
      quadrant = 'HIGH_QUALITY_OVERSTOCK';
    }

    const recommendedReorderQty = quadrant === 'RESTOCK_URGENT'
      ? Math.max(0, Math.ceil(dailyVelocity * (leadTimeDays + 14) - variant.stock))
      : 0;
    // Supplier cost is absent from legacy SKU records. Use the existing Sprint 5 UI estimate.
    const unitCost = Math.max(1, Math.round(variant.sellingPrice * 0.58));
    const confidenceLevel = cold ? 'LOW'
      : item.orderCount >= 8 && item.reviewCount >= 8 ? 'HIGH' : 'MEDIUM';
    const summaries: Record<Quadrant, string> = {
      EXPIRY_CLEARANCE: 'Ưu tiên xử lý lô cận hạn theo FEFO. Tạm dừng nhập thêm.',
      QUALITY_FREEZE: expired ? 'Lô đã hết hạn. Ngừng bán và tách khỏi hàng có thể bán.'
        : 'Tạm dừng nhập để kiểm tra phản hồi về chất lượng.',
      RESTOCK_URGENT: 'Tồn kho có thể cạn trước khi hàng mới về.',
      HIGH_QUALITY_OVERSTOCK: 'Cân nhắc ghép bộ để giảm tồn kho.',
      COLD_START_WATCH: 'Theo dõi thêm số đơn và đánh giá.',
      STABLE: 'Tồn kho đang ở mức ổn định.',
    };
    return {
      unitCost,
      productId: product.id,
      productName: product.name,
      productImageUrl: product.images?.[0] ?? null,
      category: product.category,
      variantId: variant.id,
      skuCode: variant.skuCode,
      attributes: variant.attributes,
      sellingPrice: variant.sellingPrice,
      currentStock: variant.stock,
      soldCountWindow: item.soldUnits,
      reviewCountWindow: item.reviewCount,
      dailyVelocity,
      sentimentDelta: round(sentimentDelta),
      daysToStockout,
      quadrant,
      confidenceLevel,
      coldStartNote: cold ? 'Ít dữ liệu. Tốc độ bán được co về trung bình shop.' : null,
      batchCode: variant.batchCode ?? null,
      expiryDate: variant.expiryDate ?? null,
      daysUntilExpiry: expiryInDays,
      isNearExpiryFefo,
      recommendedReorderQty,
      allocatedUnderBudgetQty: 0,
      estimatedReorderCostVnd: recommendedReorderQty * unitCost,
      actionSummary: summaries[quadrant],
    };
  }));
  items.sort((a, b) => quadrantRank.indexOf(a.quadrant) - quadrantRank.indexOf(b.quadrant)
    || (a.daysToStockout ?? Infinity) - (b.daysToStockout ?? Infinity)
    || a.skuCode.localeCompare(b.skuCode));
  const summaryCounts = {
    restockUrgent: 0, expiryClearance: 0, qualityFreeze: 0,
    highQualityOverstock: 0, coldStartWatch: 0, stable: 0,
  };
  let totalSuggestedCapitalVnd = 0;
  let allocatedCapitalVnd = 0;
  const allocatedItems = items.map(({ unitCost, ...item }) => {
    summaryCounts[quadrantKeys[item.quadrant]]++;
    totalSuggestedCapitalVnd += item.estimatedReorderCostVnd;
    const remaining = budgetVnd === null ? Infinity : Math.max(0, budgetVnd - allocatedCapitalVnd);
    item.allocatedUnderBudgetQty = Math.min(item.recommendedReorderQty, Math.floor(remaining / unitCost));
    allocatedCapitalVnd += item.allocatedUnderBudgetQty * unitCost;
    return item;
  });
  return { days, leadTimeDays, budgetVnd, summaryCounts, totalSuggestedCapitalVnd, allocatedCapitalVnd, items: allocatedItems };
}

export function simulateStock(
  product: InventoryProduct,
  forecasts: ReturnType<typeof forecastInventory>['items'],
  options: { variantId?: string; discountPercent: number; leadTimeDays: number; horizonDays: number; now: number },
) {
  const { variantId, discountPercent, leadTimeDays, horizonDays, now } = options;
  const eligible = forecasts.filter((item) => item.productId === product.id && (!variantId || item.variantId === variantId));
  const selected = eligible.filter((item) => item.category === 'FASHION' || (item.daysUntilExpiry ?? 0) >= 0);
  const elasticityUsed = product.category === 'FASHION' ? 1.45 : 1.25;
  const projectedVelocityMultiplier = round(1 + discountPercent / 100 * elasticityUsed);
  const velocity = selected.reduce((sum, item) => sum + item.dailyVelocity, 0);
  const simulatedVelocity = velocity * projectedVelocityMultiplier;
  const stockoutDay = (stock: number, rate: number) => stock === 0 ? 0 : rate > 0 ? Math.ceil(stock / rate) : null;
  const stock = selected.reduce((sum, item) => sum + item.currentStock, 0);
  const baselineStockoutDay = stockoutDay(stock, velocity);
  const simulatedStockoutDayP50 = stockoutDay(stock, simulatedVelocity);
  const confidenceLevel = !selected.length || selected.some((item) => item.confidenceLevel === 'LOW') ? 'LOW'
    : selected.every((item) => item.confidenceLevel === 'HIGH') ? 'HIGH' : 'MEDIUM';
  const series = Array.from({ length: horizonDays + 1 }, (_, dayOffset) => {
    const date = localDate.format(now + dayOffset * DAY_MS);
    const demand = simulatedVelocity * dayOffset;
    const spread = 1.28155 * Math.sqrt(demand) * (confidenceLevel === 'LOW' ? 1.5 : 1);
    const remaining = (units: number) => clamp(Math.round(stock - units), 0, stock);
    return {
      dayOffset, dateLabel: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
      stockBaseline: remaining(velocity * dayOffset),
      stockP10: remaining(demand + spread),
      stockP50: remaining(demand),
      stockP90: remaining(demand - spread),
    };
  });
  const missedRevenueRiskVnd = Math.round(selected.reduce((sum, item) => {
    const demandBeforeRestock = item.dailyVelocity * projectedVelocityMultiplier * leadTimeDays;
    return sum + Math.max(0, demandBeforeRestock - item.currentStock)
      * item.sellingPrice * (1 - discountPercent / 100);
  }, 0));
  const eligibleOverstockVariants = selected.filter((item) =>
    (item.quadrant === 'HIGH_QUALITY_OVERSTOCK' || item.isNearExpiryFefo)
    && item.currentStock > Math.max(5, item.dailyVelocity * projectedVelocityMultiplier * leadTimeDays),
  ).map((item) => item.skuCode);
  const smartAdvice = !selected.length ? 'SKU đã hết hạn. Tách khỏi hàng có thể bán và không áp dụng khuyến mãi.'
    : missedRevenueRiskVnd > 0
    ? `Có SKU có thể hết hàng trước khi hàng mới về sau ${leadTimeDays} ngày. Cân nhắc giảm mức khuyến mãi hoặc chỉ áp dụng cho SKU dư tồn.`
    : velocity === 0 ? 'Chưa có đủ tín hiệu bán để ước tính mức xả hàng.'
    : `Tồn kho dự kiến đủ trong ${leadTimeDays} ngày chờ nhập. Ưu tiên thử với SKU dư tồn.`;
  return {
    productId: product.id, variantId: variantId ?? null, confidenceLevel,
    confidenceReason: confidenceLevel === 'LOW'
      ? 'Ít dữ liệu. Dùng tốc độ bán đã co về trung bình shop.' : 'Đủ ngưỡng đơn và review trong kỳ.',
    elasticityUsed, projectedVelocityMultiplier, baselineStockoutDay, simulatedStockoutDayP50,
    missedRevenueRiskVnd, eligibleOverstockVariants, smartAdvice, series,
  };
}
