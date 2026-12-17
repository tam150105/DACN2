import { ProductCategory, TargetGender, VisualDetectionDto, WebSourceDto } from './catalogApi';
import {
  SeasonalCampaignShowcaseDto,
  SeasonKey,
  StorefrontBlockDto,
  StorefrontPageStyleDto,
} from './sellerApi';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') || '/api/v1';
const AI_BASE_URL =
  import.meta.env.VITE_AI_BASE_URL?.replace(/\/+$/, '') || `${API_BASE_URL}/ai`;

export type SellerSidekickTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'decoration'
  | 'marketing'
  | 'reviews'
  | 'finance'
  | 'settings';

export interface SellerPulseAlertDto {
  id: string;
  severity: 'URGENT' | 'WARNING' | 'OPPORTUNITY';
  title: string;
  detail: string;
  suggestedPrompt: string;
  targetTab?: SellerSidekickTab | null;
}

export interface SellerPulseResponseDto {
  shopId: string;
  shopName: string;
  activeTab: SellerSidekickTab;
  greeting: string;
  headline: string;
  alerts: SellerPulseAlertDto[];
  quickMetrics: {
    grossRevenueVnd?: number;
    totalOrders?: number;
    pendingConfirmOrders?: number;
    lowOrOutSkuCount?: number;
    warningShieldCount?: number;
    unrepliedReviewCount?: number;
    avgTrustScorePercent?: number;
  };
  contextualPrompts: string[];
  latencyMs: number;
}

export interface SellerMentionItemDto {
  id: string;
  kind: 'PRODUCT' | 'REVIEW';
  label: string;
  subLabel: string;
  imageUrl?: string | null;
  badge?: string | null;
  badgeTone?: 'SAFE' | 'WARNING' | 'URGENT' | 'NEUTRAL';
}

export interface SeoCriterionScoreDto {
  criterion: string;
  score: number;
  maxScore: number;
  passed: boolean;
  note: string;
}

export interface SnapSuggestedVariantDto {
  skuCode: string;
  attributes: Record<string, string>;
  sellingPrice: number;
  stock: number;
}

export interface DraftProductListingDto {
  name: string;
  category: ProductCategory;
  targetGender: TargetGender;
  subCategory: string;
  categoryPath: string[];
  suggestedPrice: number;
  weightGrams: number;
  packageDimensions: {
    lengthCm: number;
    widthCm: number;
    heightCm: number;
  };
  description: string;
  suggestedVariants: SnapSuggestedVariantDto[];
}

export interface SnapToListingResponseDto {
  seoScore: number;
  seoBeforeScore: number;
  seoBreakdown: SeoCriterionScoreDto[];
  hotSeoKeywords: string[];
  marketPriceBenchmark: {
    similarCount: number;
    minPriceVnd: number;
    maxPriceVnd: number;
    medianPriceVnd: number;
    suggestedPriceVnd: number;
    sampleCompetitorNames: string[];
  };
  bamibertInsights: {
    topPraisedAspects: string[];
    preventiveWarnings: string[];
    careAndFitNoteInjected: string;
  };
  draftListing: DraftProductListingDto;
  visualDetection: VisualDetectionDto;
  webSources: WebSourceDto[];
  webSearchQueries: string[];
  modelUsed: string;
  latencyMs: number;
}

export interface SellerWidgetDto {
  widgetToken: string;
  widgetType: 'REVENUE_SPARK_CHART' | 'SKU_SIZE_HEATMAP' | 'STAGING_DIFF_CARD';
  title: string;
  subtitle?: string | null;
  dailySeries?: Array<{ date: string; revenueVnd: number; orderCount: number }>;
  chartSummary?: {
    grossRevenueVnd?: number;
    totalOrders?: number;
    avgOrderValueVnd?: number;
  };
  heatmapRows?: Array<{
    productName: string;
    color: string;
    cells: Record<string, number>;
  }>;
  sizeColumns?: string[];
  actionType?:
    | 'PUBLISH_REVIEW_REPLY'
    | 'CREATE_VOUCHER'
    | 'APPLY_STOREFRONT_THEME'
    | 'UPDATE_PRODUCT_SEO';
  beforeSummary?: string | null;
  afterSummary?: string | null;
  actionPayload?: {
    reviewId?: string;
    replyText?: string;
    code?: string;
    title?: string;
    discountType?: 'PERCENT' | 'FIXED';
    discountValue?: number;
    maxDiscount?: number | null;
    minOrderValue?: number;
    expiresAt?: string | null;
    isActive?: boolean;
    themeColor?: string;
    blocks?: StorefrontBlockDto[];
    pageStyle?: StorefrontPageStyleDto;
    customCss?: string;
    composition?: import('./sellerApi').StorefrontCompositionNode[];
    productId?: string;
    name?: string;
    description?: string;
  };
  approveLabel?: string | null;
}

export type SellerCanvasTab = 'PLAYBOOK' | 'INVENTORY' | 'DOCTOR' | 'RADAR';

export interface InventorySkuForecastDto {
  productId: string;
  productName: string;
  productImageUrl?: string | null;
  category: ProductCategory;
  subCategory?: string | null;
  variantId: string;
  skuCode: string;
  attributes: Record<string, string>;
  sellingPrice: number;
  estimatedUnitCostVnd: number;
  currentStock: number;
  soldCountWindow: number;
  orderCountWindow: number;
  reviewCountWindow: number;
  inStockDaysUsed: number;
  stockoutDaysExcluded: number;
  dailyVelocity: number;
  sentimentDelta: number;
  returnRiskPercent: number;
  daysToStockout?: number | null;
  daysUntilOrderDeadline?: number | null;
  mustOrderByDate?: string | null;
  quadrant:
    | 'RESTOCK_URGENT'
    | 'QUALITY_FREEZE'
    | 'HIGH_QUALITY_OVERSTOCK'
    | 'EXPIRY_CLEARANCE'
    | 'COLD_START_WATCH'
    | 'STABLE';
  confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  coldStartNote?: string | null;
  batchCode?: string | null;
  expiryDate?: string | null;
  daysUntilExpiry?: number | null;
  isNearExpiryFefo: boolean;
  recommendedReorderQty: number;
  allocatedUnderBudgetQty: number;
  estimatedReorderCostVnd: number;
  allocatedCostVnd: number;
  actionSummary: string;
  styleColorLabel?: string | null;
  sentimentRestockVerdict?: 'BOOST_RESTOCK' | 'REDUCE_OR_HOLD' | 'KEEP_BALANCED';
  sentimentAdjustmentPercent?: number;
  praiseRatePercent?: number | null;
  criticismRatePercent?: number | null;
  topPraisedAspects?: string[];
  topCriticizedAspects?: string[];
  sentimentReason?: string | null;
}

export interface StyleColorSentimentInsightDto {
  productId: string;
  productName: string;
  productImageUrl?: string | null;
  styleColorLabel: string;
  scope: 'VARIANT_COLOR' | 'PRODUCT';
  skuCodes: string[];
  variantIds: string[];
  totalCurrentStock: number;
  reviewCount: number;
  positiveCount: number;
  negativeCount: number;
  avgRating: number;
  praiseRatePercent: number;
  criticismRatePercent: number;
  topPraisedAspects: string[];
  topCriticizedAspects: string[];
  sampleQuote?: string | null;
  restockDecision: 'BOOST_RESTOCK' | 'REDUCE_OR_HOLD' | 'KEEP_BALANCED';
  decisionLabel: string;
  reorderAdjustmentPercent: number;
  recommendedQtyTotal: number;
  rationale: string;
}

export interface ProductSizeCurveDto {
  productId: string;
  productName: string;
  totalRecommendedQty: number;
  variants: Array<{
    variantId: string;
    skuCode: string;
    label: string;
    currentStock: number;
    rawSalesSharePercent: number;
    adjustedSharePercent: number;
    recommendedQty: number;
    negativeComplaintCount: number;
    adjustmentNote?: string | null;
  }>;
  summaryNote: string;
}

export interface SmartBundleSuggestionDto {
  heroProductId: string;
  heroProductName: string;
  heroImageUrl?: string | null;
  overstockProductId: string;
  overstockProductName: string;
  overstockImageUrl?: string | null;
  overstockQty: number;
  overstockTrustPercent: number;
  bundleSource: 'CO_PURCHASE_LIFT' | 'CLIP_VISUAL_COMPLEMENT';
  coPurchaseCount: number;
  liftScore?: number | null;
  similarityScore: number;
  suggestedBundleDiscountVnd: number;
  rationale: string;
}

export interface SellerAiInventoryResponseDto {
  shopId: string;
  days: number;
  leadTimeDays: number;
  safetyBufferDays: number;
  wholesaleCostRatioNote: string;
  budgetVnd?: number | null;
  totalSuggestedCapitalVnd: number;
  allocatedCapitalVnd: number;
  knapsackAlgorithmUsed: boolean;
  modelBacktestErrorPercent: number;
  backtestConfidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  backtestSummary: string;
  summaryCounts: {
    restockUrgent: number;
    qualityFreeze: number;
    highQualityOverstock: number;
    expiryClearance: number;
    coldStartWatch: number;
    stable: number;
  };
  items: InventorySkuForecastDto[];
  styleColorSentimentInsights?: StyleColorSentimentInsightDto[];
  sizeCurveRecommendations: ProductSizeCurveDto[];
  smartBundles: SmartBundleSuggestionDto[];
  systemDirectives: {
    playbookCandidateProductIds: string[];
    excludedFromDiscountSkuCodes: string[];
    autopilotQualityBrakeProductIds: string[];
  };
}

export interface WhatIfSimulationResponseDto {
  productId: string;
  productName: string;
  variantId?: string | null;
  variantLabel?: string | null;
  confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  confidenceReason: string;
  elasticityUsed: number;
  elasticitySource: 'SHOP_HISTORY_BAYESIAN' | 'CATEGORY_PRIOR_LOW_DATA';
  modelBacktestErrorPercent: number;
  projectedVelocityMultiplier: number;
  baselineStockoutDay?: number | null;
  simulatedStockoutDayP50?: number | null;
  simulatedOrderDeadlineDayP50?: number | null;
  missedRevenueRiskVnd: number;
  eligibleOverstockVariants: string[];
  smartAdvice: string;
  series: Array<{
    dayOffset: number;
    dateLabel: string;
    stockBaseline: number;
    stockP10: number;
    stockP50: number;
    stockP90: number;
  }>;
}

export interface CompetitiveRadarResponseDto {
  shopId: string;
  category: ProductCategory;
  kAnonymitySatisfied: boolean;
  minRequiredPeers: number;
  activePeerShopCount: number;
  privacyNotice?: string | null;
  shopMedianPriceVnd: number;
  categoryMedianPriceVnd?: number | null;
  axes: Array<{
    aspect: string;
    labelVi: string;
    shopScorePercent: number;
    categoryAvgPercent?: number | null;
    deltaPercent?: number | null;
  }>;
}

export interface ModularListingFixDto {
  fixKey: 'TITLE_SEO' | 'LEGAL_CLAIM_CLEANUP' | 'VARIANT_SIZE_GUIDE' | 'VERIFIED_FAQ';
  title: string;
  scoreDelta: number;
  beforeText: string;
  afterText: string;
  alternativeOptions: string[];
  touchesHardSpecs: boolean;
  hardSpecWarning?: string | null;
  faqsPayload?: Array<{ question: string; answer: string; evidenceAspect: string }> | null;
}

export interface ListingDoctorItemDto {
  productId: string;
  productName: string;
  imageUrl?: string | null;
  category: ProductCategory;
  skuShieldStatus: 'SAFE' | 'WARNING';
  demandProxyScore: number;
  impactPriorityScore: number;
  healthScoreBefore: number;
  healthScoreAfter: number;
  pillarScores: {
    visualClarityAndHonesty: number;
    seoTitleAndKeywords: number;
    returnPreventionCompleteness: number;
    legalClaimAndSpecSafety: number;
  };
  visualAudit: {
    imageCount: number;
    subjectCoveragePercent: number;
    sharpnessScore: number;
    isBlurryImage: boolean;
    hasVisualReviewMismatch: boolean;
    photoEvidenceReviewCount: number;
    notes: string[];
  };
  affectedVariants: string[];
  legalClaimAlerts: Array<{
    phraseFound: string;
    severity: 'HIGH' | 'MEDIUM';
    reason: string;
    safeReplacement: string;
  }>;
  titleSuggestions: string[];
  currentDescription: string;
  proposedDescription: string;
  proposedCareOrSizeGuide: string;
  verifiedFaqs: Array<{ question: string; answer: string; evidenceAspect: string }>;
  modularFixes: ModularListingFixDto[];
  touchesHardSpecs: boolean;
  hardSpecWarning?: string | null;
}

export interface PrioritizedReviewItemDto {
  reviewId: string;
  productId: string;
  productName: string;
  skuCode: string;
  buyerDisplayName: string;
  rating: number;
  content: string;
  hasPhotoEvidence: boolean;
  isSuspiciousSpam: boolean;
  credibilityWeight: number;
  priorityScore: number;
  priorityBreakdown: {
    starSeverity: number;
    aspectCriticality: number;
    credibilityFactor: number;
    recencyFactor: number;
    photoEvidenceBonus: number;
  };
  suggestedDraftReply?: string | null;
}

export interface SellerListingDoctorResponseDto {
  shopId: string;
  diagnoses: ListingDoctorItemDto[];
  smartBundles: SmartBundleSuggestionDto[];
  prioritizedReviews: PrioritizedReviewItemDto[];
  spamQuarantineCount: number;
}

export interface PlaybookStrategyOptionDto {
  key: 'OPTION_A_MARGIN' | 'OPTION_B_VELOCITY';
  label: string;
  voucherCode: string;
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  maxDiscountVnd?: number | null;
  minOrderValue: number;
  projectedUnitsCleared: number;
  projectedCashRecoveredVnd: number;
  marginPreservedPercent: number;
  breakEvenLiftPercent: number;
  projectedLiftPercent: number;
  projectedNetProfitP10Vnd: number;
  projectedNetProfitP50Vnd: number;
  projectedNetProfitP90Vnd: number;
  marginFloorGuardTriggered: boolean;
  isRecommended: boolean;
  recommendationReason: string;
}

export interface ActionProposalDto {
  id: string;
  shopId: string;
  type: string;
  status: string;
  seasonKey: SeasonKey;
  title: string;
  summary: string;
  estimatedImpactVnd: number;
  confidenceLevel: 'HIGH' | 'MEDIUM' | 'LOW';
  touchesHardSpecs: boolean;
  hardSpecWarning?: string | null;
  preFlightConflicts: string[];
  preFlightChecks: Array<{
    code: string;
    severity: 'PASS' | 'WARNING' | 'BLOCKED';
    title: string;
    detail: string;
  }>;
  strategyOptions: PlaybookStrategyOptionDto[];
  selectedOptionKey?: 'OPTION_A_MARGIN' | 'OPTION_B_VELOCITY' | null;
  targetProducts: Array<{
    productId: string;
    productName: string;
    imageUrl?: string | null;
    role: 'MAIN_OVERSTOCK' | 'AOV_BOOSTER';
    seasonFitScore: number;
    seasonFitReason: string;
    isNearExpiryFefo: boolean;
    expiryBadge?: string | null;
    minPriceVnd: number;
    trustScorePercent: number;
    eligibleSkus: string[];
    excludedLowStockSkus: string[];
    proposedSeoTitle: string;
    proposedDescriptionPatch: string;
  }>;
  seasonalShowcase: SeasonalCampaignShowcaseDto;
  steps: Array<{
    stepKey: string;
    title: string;
    detail: string;
    enabled: boolean;
  }>;
  evidenceXray: {
    ordersAnalyzed: number;
    reviewsAnalyzed: number;
    keyMetrics: string[];
  };
  baselineSnapshot: {
    capturedAt: string;
    revenue7dVnd: number;
    orders7d: number;
    shopMedianAovVnd: number;
    totalTargetStock: number;
    avgTrustScorePercent: number;
    negativeRatePercent: number;
  };
  createdAt: string;
}

export interface SellerSidekickChatResponseDto {
  traceId: string;
  reply: string;
  blockedByGuardrail: boolean;
  guardrailReason?: string | null;
  activeLayers: string[];
  toolsInvoked: string[];
  citations: string[];
  sellerWidgets: SellerWidgetDto[];
  followUpPrompts: string[];
  webSources: WebSourceDto[];
  webSearchQueries: string[];
  llmUsed: string;
  latencyMs: number;
  canvasHint?: SellerCanvasTab | null;
  inventorySnapshot?: SellerAiInventoryResponseDto | null;
  playbookProposal?: ActionProposalDto | null;
  listingDoctorSnapshot?: SellerListingDoctorResponseDto | null;
  radarSnapshot?: CompetitiveRadarResponseDto | null;
}

export async function fetchSellerPulse(
  shopId: string,
  activeTab: SellerSidekickTab,
): Promise<SellerPulseResponseDto | null> {
  try {
    const qs = new URLSearchParams({ shopId, activeTab });
    const res = await fetch(`${AI_BASE_URL}/seller/pulse?${qs.toString()}`);
    if (!res.ok) return null;
    return (await res.json()) as SellerPulseResponseDto;
  } catch {
    return null;
  }
}

export async function fetchSellerMentions(
  shopId: string,
): Promise<SellerMentionItemDto[]> {
  try {
    const qs = new URLSearchParams({ shopId });
    const res = await fetch(`${AI_BASE_URL}/seller/mentions?${qs.toString()}`);
    if (!res.ok) return [];
    const body = (await res.json()) as { items?: SellerMentionItemDto[] };
    return Array.isArray(body.items) ? body.items : [];
  } catch {
    return [];
  }
}

export async function snapImageToSeoListing(params: {
  file: File;
  shopId: string;
  shopName: string;
  sellerHint?: string;
  enableWebSearch?: boolean;
}): Promise<SnapToListingResponseDto> {
  const fd = new FormData();
  fd.append('image', params.file);
  fd.append('shopId', params.shopId);
  fd.append('shopName', params.shopName);
  fd.append('sellerHint', params.sellerHint ?? '');
  fd.append('enableWebSearch', params.enableWebSearch === false ? 'false' : 'true');

  const res = await fetch(`${AI_BASE_URL}/seller/snap-to-listing`, {
    method: 'POST',
    body: fd,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.detail || `Snap-to-Listing lỗi HTTP ${res.status}`);
  }
  return body as SnapToListingResponseDto;
}

export async function streamSellerSidekickChat(
  params: {
    shopId: string;
    message: string;
    activeTab: SellerSidekickTab;
    mentionedProductIds?: string[];
    mentionedReviewIds?: string[];
    enableWebSearch?: boolean;
    sessionId?: string;
  },
  callbacks: {
    onStatus?: (step: string, label: string) => void;
    onMeta?: (meta: Omit<SellerSidekickChatResponseDto, 'reply'>) => void;
    onDelta?: (chunk: string) => void;
  },
): Promise<SellerSidekickChatResponseDto> {
  const payload = {
    shopId: params.shopId,
    message: params.message,
    role: 'SELLER',
    activeTab: params.activeTab,
    mentionedProductIds: params.mentionedProductIds ?? [],
    mentionedReviewIds: params.mentionedReviewIds ?? [],
    enableWebSearch: params.enableWebSearch ?? null,
    sessionId: params.sessionId ?? `seller-sk-${params.shopId}`,
  };

  const res = await fetch(`${AI_BASE_URL}/seller/chat/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  if (!res.ok || !res.body) {
    // Fallback to non-streaming `/seller/chat`
    const syncRes = await fetch(`${AI_BASE_URL}/seller/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!syncRes.ok) {
      throw new Error(`Seller Sidekick lỗi HTTP ${syncRes.status}`);
    }
    return (await syncRes.json()) as SellerSidekickChatResponseDto;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullReply = '';
  let latestMeta: Omit<SellerSidekickChatResponseDto, 'reply'> | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split('\n\n');
    buffer = events.pop() ?? '';

    for (const rawEvt of events) {
      const lines = rawEvt.split('\n');
      let eventName = 'message';
      let dataStr = '';
      for (const ln of lines) {
        if (ln.startsWith('event:')) eventName = ln.slice(6).trim();
        else if (ln.startsWith('data:')) dataStr += ln.slice(5).trim();
      }
      if (!dataStr) continue;
      try {
        const parsed = JSON.parse(dataStr);
        if (eventName === 'status') {
          callbacks.onStatus?.(parsed.step ?? '', parsed.label ?? '');
        } else if (eventName === 'meta') {
          latestMeta = parsed;
          callbacks.onMeta?.(parsed);
        } else if (eventName === 'delta') {
          const chunk = String(parsed.text ?? '');
          fullReply += chunk;
          callbacks.onDelta?.(chunk);
        } else if (eventName === 'done' && typeof parsed.latencyMs === 'number' && latestMeta) {
          latestMeta.latencyMs = parsed.latencyMs;
        }
      } catch {
        // Ignore malformed SSE line
      }
    }
  }

  return {
    traceId: latestMeta?.traceId ?? 'sk-stream',
    reply: fullReply,
    blockedByGuardrail: latestMeta?.blockedByGuardrail ?? false,
    guardrailReason: latestMeta?.guardrailReason ?? null,
    activeLayers: latestMeta?.activeLayers ?? [],
    toolsInvoked: latestMeta?.toolsInvoked ?? [],
    citations: latestMeta?.citations ?? [],
    sellerWidgets: latestMeta?.sellerWidgets ?? [],
    followUpPrompts: latestMeta?.followUpPrompts ?? [],
    webSources: latestMeta?.webSources ?? [],
    webSearchQueries: latestMeta?.webSearchQueries ?? [],
    llmUsed: latestMeta?.llmUsed ?? 'seller-sidekick',
    latencyMs: latestMeta?.latencyMs ?? 0,
    canvasHint: latestMeta?.canvasHint ?? null,
    inventorySnapshot: latestMeta?.inventorySnapshot ?? null,
    playbookProposal: latestMeta?.playbookProposal ?? null,
    listingDoctorSnapshot: latestMeta?.listingDoctorSnapshot ?? null,
    radarSnapshot: latestMeta?.radarSnapshot ?? null,
  };
}

// --- Sprint 5 Direct AI Intelligence Endpoints (`DAC-45`, `DAC-46`, `DAC-47`) ---

async function postSellerAiJson<T>(path: string, payload: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${AI_BASE_URL}/seller${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(body?.detail || `AI Seller endpoint ${path} lỗi HTTP ${res.status}`);
  }
  return body as T;
}

export function fetchSellerInventoryOptimize(params: {
  shopId: string;
  days?: number;
  budgetVnd?: number | null;
  leadTimeDays?: number;
}): Promise<SellerAiInventoryResponseDto> {
  return postSellerAiJson<SellerAiInventoryResponseDto>('/inventory-optimize', {
    shopId: params.shopId,
    days: params.days ?? 30,
    budgetVnd: params.budgetVnd ?? null,
    leadTimeDays: params.leadTimeDays ?? 7,
  });
}

export function simulateSellerWhatIf(params: {
  shopId: string;
  productId: string;
  variantId?: string | null;
  discountPercent: number;
  leadTimeDays: number;
  horizonDays?: number;
}): Promise<WhatIfSimulationResponseDto> {
  return postSellerAiJson<WhatIfSimulationResponseDto>('/inventory-what-if', {
    shopId: params.shopId,
    productId: params.productId,
    variantId: params.variantId ?? null,
    discountPercent: params.discountPercent,
    leadTimeDays: params.leadTimeDays,
    horizonDays: params.horizonDays ?? 21,
  });
}

export function fetchSellerCompetitiveRadar(params: {
  shopId: string;
  category?: ProductCategory;
}): Promise<CompetitiveRadarResponseDto> {
  return postSellerAiJson<CompetitiveRadarResponseDto>('/benchmark', {
    shopId: params.shopId,
    ...(params.category ? { category: params.category } : {}),
  });
}

export function fetchSellerListingDoctor(params: {
  shopId: string;
  focusProductId?: string | null;
  enableVisionAudit?: boolean;
  enableWebSearch?: boolean;
}): Promise<SellerListingDoctorResponseDto> {
  return postSellerAiJson<SellerListingDoctorResponseDto>('/listing-doctor', {
    shopId: params.shopId,
    focusProductId: params.focusProductId ?? null,
    enableVisionAudit: params.enableVisionAudit ?? false,
    enableWebSearch: params.enableWebSearch ?? false,
  });
}

export interface PlaybookSeoProductDraftDto {
  productId: string;
  productName: string;
  currentDescriptionSnippet: string;
  proposedSeoTitle: string;
  proposedDescriptionPatch: string;
  keywordsUsed: string[];
  touchesHardSpecs: boolean;
  hardSpecWarning?: string | null;
  legalClaimsSanitized: number;
}

export interface PlaybookSeoResearchResponseDto {
  shopId: string;
  seasonKey: SeasonKey;
  usedGoogleSearch: boolean;
  usedGeminiCopywriter: boolean;
  searchQueries: string[];
  trendingKeywords: string[];
  marketInsights: string[];
  webSources: Array<{ title: string; url: string }>;
  drafts: PlaybookSeoProductDraftDto[];
  latencyMs: number;
}

export function generateSellerPlaybook(params: {
  shopId: string;
  seasonKey: SeasonKey;
  customSeasonLabel?: string | null;
  customGoalNote?: string | null;
  productIds?: string[];
  allowQualityOverride?: boolean;
  enableWebSearch?: boolean;
}): Promise<ActionProposalDto> {
  return postSellerAiJson<ActionProposalDto>('/playbook-generate', {
    shopId: params.shopId,
    seasonKey: params.seasonKey,
    customSeasonLabel: params.customSeasonLabel ?? null,
    customGoalNote: params.customGoalNote ?? null,
    productIds: params.productIds ?? null,
    allowQualityOverride: params.allowQualityOverride ?? false,
    enableWebSearch: params.enableWebSearch ?? false,
  });
}

export function researchSellerPlaybookSeo(params: {
  shopId: string;
  seasonKey: SeasonKey;
  productIds: string[];
  voucherCode?: string | null;
  customSeasonLabel?: string | null;
  enableWebSearch?: boolean;
}): Promise<PlaybookSeoResearchResponseDto> {
  return postSellerAiJson<PlaybookSeoResearchResponseDto>('/playbook-seo-research', {
    shopId: params.shopId,
    seasonKey: params.seasonKey,
    productIds: params.productIds,
    voucherCode: params.voucherCode ?? null,
    customSeasonLabel: params.customSeasonLabel ?? null,
    enableWebSearch: params.enableWebSearch ?? true,
  });
}
