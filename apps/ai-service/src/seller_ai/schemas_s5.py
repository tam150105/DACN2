"""
Sprint 5 Pydantic v2 schemas for DAC-45:
- Sentiment-Adjusted Inventory Optimization (Stockout-Censored Demand, Order Deadlines,
  Size Curve Allocation, 30d Rolling Backtest, Empirical Elasticity, Cold-Start Shrinkage,
  FEFO Cosmetic Expiry, Bounded Knapsack Capital Allocation, Co-Purchase Lift + CLIP Smart Bundles)
- 4-Pillar Multimodal Product & Conversion Doctor (Vision + BamiBERT + Legal/Spec Guardrail + Verified FAQ)
- k-Anonymity Competitive Radar (>= 3 active peer shops)
- Prioritized Review Queue (P_i in [0, 100] with Photo Evidence Bonus & Spam Quarantine)
"""

from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field


ConfidenceLevel = Literal["HIGH", "MEDIUM", "LOW"]
QuadrantBucket = Literal[
    "RESTOCK_URGENT",
    "QUALITY_FREEZE",
    "HIGH_QUALITY_OVERSTOCK",
    "EXPIRY_CLEARANCE",
    "COLD_START_WATCH",
    "STABLE",
]


# --- 1. Inventory Optimization & What-If Simulator (`DAC-45`, `S5-M2`) ---


class InventoryOptimizeRequest(BaseModel):
    shopId: str = Field(..., min_length=1)
    days: int = Field(default=30, ge=7, le=90)
    budgetVnd: Optional[float] = Field(default=None, ge=0)
    leadTimeDays: int = Field(default=7, ge=1, le=45)
    safetyBufferDays: int = Field(default=3, ge=1, le=14)
    moq: int = Field(default=5, ge=1, le=100)
    lotSize: int = Field(default=5, ge=1, le=50)
    wholesaleCostRatioOverride: Optional[float] = Field(default=None, gt=0.1, le=1.0)


class InventorySkuForecastDto(BaseModel):
    productId: str
    productName: str
    productImageUrl: Optional[str] = None
    category: Literal["FASHION", "LIPSTICK", "SKINCARE"] = "FASHION"
    subCategory: Optional[str] = None
    variantId: str
    skuCode: str
    attributes: Dict[str, str] = Field(default_factory=dict)
    sellingPrice: float
    estimatedUnitCostVnd: float
    currentStock: int
    soldCountWindow: int
    orderCountWindow: int
    reviewCountWindow: int
    inStockDaysUsed: int
    stockoutDaysExcluded: int = 0
    dailyVelocity: float
    sentimentDelta: float = 0.0
    returnRiskPercent: float = 0.0
    daysToStockout: Optional[float] = None
    daysUntilOrderDeadline: Optional[float] = None
    mustOrderByDate: Optional[str] = None
    quadrant: QuadrantBucket
    confidenceLevel: ConfidenceLevel
    coldStartNote: Optional[str] = None
    batchCode: Optional[str] = None
    expiryDate: Optional[str] = None
    daysUntilExpiry: Optional[int] = None
    isNearExpiryFefo: bool = False
    recommendedReorderQty: int = 0
    allocatedUnderBudgetQty: int = 0
    estimatedReorderCostVnd: float = 0.0
    allocatedCostVnd: float = 0.0
    actionSummary: str
    styleColorLabel: Optional[str] = None
    sentimentRestockVerdict: Literal["BOOST_RESTOCK", "REDUCE_OR_HOLD", "KEEP_BALANCED"] = "KEEP_BALANCED"
    sentimentAdjustmentPercent: int = 0
    praiseRatePercent: Optional[float] = None
    criticismRatePercent: Optional[float] = None
    topPraisedAspects: List[str] = Field(default_factory=list)
    topCriticizedAspects: List[str] = Field(default_factory=list)
    sentimentReason: Optional[str] = None


class StyleColorSentimentInsightDto(BaseModel):
    productId: str
    productName: str
    productImageUrl: Optional[str] = None
    styleColorLabel: str
    scope: Literal["VARIANT_COLOR", "PRODUCT"] = "VARIANT_COLOR"
    skuCodes: List[str] = Field(default_factory=list)
    variantIds: List[str] = Field(default_factory=list)
    totalCurrentStock: int = 0
    reviewCount: int = 0
    positiveCount: int = 0
    negativeCount: int = 0
    avgRating: float = 0.0
    praiseRatePercent: float = 0.0
    criticismRatePercent: float = 0.0
    topPraisedAspects: List[str] = Field(default_factory=list)
    topCriticizedAspects: List[str] = Field(default_factory=list)
    sampleQuote: Optional[str] = None
    restockDecision: Literal["BOOST_RESTOCK", "REDUCE_OR_HOLD", "KEEP_BALANCED"] = "KEEP_BALANCED"
    decisionLabel: str
    reorderAdjustmentPercent: int = 0
    recommendedQtyTotal: int = 0
    rationale: str


class SizeCurveVariantShareDto(BaseModel):
    variantId: str
    skuCode: str
    label: str
    currentStock: int
    rawSalesSharePercent: float
    adjustedSharePercent: float
    recommendedQty: int
    negativeComplaintCount: int = 0
    adjustmentNote: Optional[str] = None


class ProductSizeCurveDto(BaseModel):
    productId: str
    productName: str
    totalRecommendedQty: int
    variants: List[SizeCurveVariantShareDto] = Field(default_factory=list)
    summaryNote: str


class SmartBundleSuggestionDto(BaseModel):
    heroProductId: str
    heroProductName: str
    heroImageUrl: Optional[str] = None
    heroSubCategory: Optional[str] = None
    overstockProductId: str
    overstockProductName: str
    overstockImageUrl: Optional[str] = None
    overstockSubCategory: Optional[str] = None
    overstockQty: int
    overstockTrustPercent: float
    bundleSource: Literal["CO_PURCHASE_LIFT", "CLIP_VISUAL_COMPLEMENT"]
    coPurchaseCount: int = 0
    liftScore: Optional[float] = None
    similarityScore: float
    suggestedBundleDiscountVnd: float
    rationale: str


class InventorySystemDirectivesDto(BaseModel):
    playbookCandidateProductIds: List[str] = Field(default_factory=list)
    excludedFromDiscountSkuCodes: List[str] = Field(default_factory=list)
    autopilotQualityBrakeProductIds: List[str] = Field(default_factory=list)


class InventorySummaryCountsDto(BaseModel):
    restockUrgent: int = 0
    qualityFreeze: int = 0
    highQualityOverstock: int = 0
    expiryClearance: int = 0
    coldStartWatch: int = 0
    stable: int = 0


class SellerAiInventoryResponse(BaseModel):
    shopId: str
    days: int
    leadTimeDays: int
    safetyBufferDays: int
    wholesaleCostRatioNote: str
    budgetVnd: Optional[float] = None
    totalSuggestedCapitalVnd: float
    allocatedCapitalVnd: float
    knapsackAlgorithmUsed: bool = False
    modelBacktestErrorPercent: float
    backtestConfidenceLevel: ConfidenceLevel
    backtestSummary: str
    summaryCounts: InventorySummaryCountsDto
    items: List[InventorySkuForecastDto] = Field(default_factory=list)
    styleColorSentimentInsights: List[StyleColorSentimentInsightDto] = Field(default_factory=list)
    sizeCurveRecommendations: List[ProductSizeCurveDto] = Field(default_factory=list)
    smartBundles: List[SmartBundleSuggestionDto] = Field(default_factory=list)
    systemDirectives: InventorySystemDirectivesDto = Field(
        default_factory=InventorySystemDirectivesDto
    )


class WhatIfSimulationRequest(BaseModel):
    shopId: str = Field(..., min_length=1)
    productId: str = Field(..., min_length=1)
    variantId: Optional[str] = None
    discountPercent: float = Field(default=10.0, ge=0.0, le=30.0)
    leadTimeDays: int = Field(default=7, ge=1, le=45)
    horizonDays: int = Field(default=21, ge=7, le=60)


class WhatIfDayPointDto(BaseModel):
    dayOffset: int
    dateLabel: str
    stockBaseline: float
    stockP10: float
    stockP50: float
    stockP90: float


class WhatIfSimulationResponse(BaseModel):
    productId: str
    productName: str
    variantId: Optional[str] = None
    variantLabel: Optional[str] = None
    confidenceLevel: ConfidenceLevel
    confidenceReason: str
    elasticityUsed: float
    elasticitySource: Literal["SHOP_HISTORY_BAYESIAN", "CATEGORY_PRIOR_LOW_DATA"]
    modelBacktestErrorPercent: float
    projectedVelocityMultiplier: float
    baselineStockoutDay: Optional[float] = None
    simulatedStockoutDayP50: Optional[float] = None
    simulatedOrderDeadlineDayP50: Optional[float] = None
    missedRevenueRiskVnd: float = 0.0
    eligibleOverstockVariants: List[str] = Field(default_factory=list)
    smartAdvice: str
    series: List[WhatIfDayPointDto] = Field(default_factory=list)


# --- 2. k-Anonymity Competitive Radar (`S5-M3`) ---


class CompetitiveRadarRequest(BaseModel):
    shopId: str = Field(..., min_length=1)
    category: Optional[Literal["FASHION", "LIPSTICK", "SKINCARE"]] = None


class CompetitiveRadarAxisDto(BaseModel):
    aspect: str
    labelVi: str
    shopScorePercent: float
    categoryAvgPercent: Optional[float] = None
    deltaPercent: Optional[float] = None


class CompetitiveRadarResponse(BaseModel):
    shopId: str
    category: Literal["FASHION", "LIPSTICK", "SKINCARE"]
    kAnonymitySatisfied: bool
    minRequiredPeers: int = 3
    activePeerShopCount: int
    privacyNotice: Optional[str] = None
    shopMedianPriceVnd: float
    categoryMedianPriceVnd: Optional[float] = None
    axes: List[CompetitiveRadarAxisDto] = Field(default_factory=list)


# --- 3. 4-Pillar Multimodal Product & Conversion Doctor + Priority Reviews (`S5-M4`) ---


class ListingDoctorRequest(BaseModel):
    shopId: str = Field(..., min_length=1)
    focusProductId: Optional[str] = None
    enableVisionAudit: bool = False
    enableWebSearch: bool = False


class ListingPillarScoresDto(BaseModel):
    visualClarityAndHonesty: int = Field(..., ge=0, le=25)
    seoTitleAndKeywords: int = Field(..., ge=0, le=25)
    returnPreventionCompleteness: int = Field(..., ge=0, le=25)
    legalClaimAndSpecSafety: int = Field(..., ge=0, le=25)


class VisualAuditDto(BaseModel):
    imageCount: int
    subjectCoveragePercent: float
    sharpnessScore: float
    isBlurryImage: bool = False
    hasVisualReviewMismatch: bool = False
    photoEvidenceReviewCount: int = 0
    visionSummary: Optional[str] = None
    notes: List[str] = Field(default_factory=list)


class RootCauseAspectDto(BaseModel):
    aspect: str
    aspectLabelVi: str
    negativeCount: int
    sampleQuotes: List[str] = Field(default_factory=list)


class VariantDiagnosticDto(BaseModel):
    skuCode: str
    variantLabel: str
    negativeCount: int
    positiveCount: int
    topIssue: str


class LegalClaimAlertDto(BaseModel):
    phraseFound: str
    severity: Literal["HIGH", "MEDIUM"]
    reason: str
    safeReplacement: str


class VerifiedFaqItemDto(BaseModel):
    question: str
    answer: str
    evidenceAspect: str


class ModularListingFixDto(BaseModel):
    fixKey: Literal["TITLE_SEO", "LEGAL_CLAIM_CLEANUP", "VARIANT_SIZE_GUIDE", "VERIFIED_FAQ"]
    title: str
    scoreDelta: int
    beforeText: str
    afterText: str
    alternativeOptions: List[str] = Field(default_factory=list)
    touchesHardSpecs: bool = False
    hardSpecWarning: Optional[str] = None
    faqsPayload: Optional[List[VerifiedFaqItemDto]] = None


class ListingDoctorItemDto(BaseModel):
    productId: str
    productName: str
    imageUrl: Optional[str] = None
    category: Literal["FASHION", "LIPSTICK", "SKINCARE"] = "FASHION"
    skuShieldStatus: Literal["SAFE", "WARNING"] = "SAFE"
    demandProxyScore: int = 0
    impactPriorityScore: float = 0.0
    healthScoreBefore: int
    healthScoreAfter: int
    pillarScores: ListingPillarScoresDto
    visualAudit: VisualAuditDto
    affectedVariants: List[str] = Field(default_factory=list)
    variantDiagnostics: List[VariantDiagnosticDto] = Field(default_factory=list)
    rootCauses: List[RootCauseAspectDto] = Field(default_factory=list)
    legalClaimAlerts: List[LegalClaimAlertDto] = Field(default_factory=list)
    titleSuggestions: List[str] = Field(default_factory=list)
    currentDescription: str
    proposedDescription: str
    proposedCareOrSizeGuide: str
    verifiedFaqs: List[VerifiedFaqItemDto] = Field(default_factory=list)
    modularFixes: List[ModularListingFixDto] = Field(default_factory=list)
    touchesHardSpecs: bool = False
    hardSpecWarning: Optional[str] = None


class PriorityBreakdownDto(BaseModel):
    starSeverity: float
    aspectCriticality: float
    credibilityFactor: float
    recencyFactor: float
    photoEvidenceBonus: float = 0.0


class PrioritizedReviewItemDto(BaseModel):
    reviewId: str
    productId: str
    productName: str
    skuCode: str = ""
    buyerDisplayName: str
    rating: int
    content: str
    hasPhotoEvidence: bool = False
    isSuspiciousSpam: bool = False
    credibilityWeight: float = 1.0
    priorityScore: float = Field(..., ge=0, le=100)
    priorityBreakdown: PriorityBreakdownDto
    suggestedDraftReply: Optional[str] = None


class SellerListingDoctorResponse(BaseModel):
    shopId: str
    diagnoses: List[ListingDoctorItemDto] = Field(default_factory=list)
    smartBundles: List[SmartBundleSuggestionDto] = Field(default_factory=list)
    prioritizedReviews: List[PrioritizedReviewItemDto] = Field(default_factory=list)
    spamQuarantineCount: int = 0


class ReviewPriorityRequest(BaseModel):
    shopId: str = Field(..., min_length=1)
    includeReplied: bool = False
    limit: int = Field(default=30, ge=1, le=100)


class ReviewPriorityResponse(BaseModel):
    shopId: str
    totalEligible: int
    spamQuarantineCount: int
    items: List[PrioritizedReviewItemDto] = Field(default_factory=list)


# --- 4. Multi-Product Multi-Season Playbook Generator (`DAC-46`, `S5-M5`, `D-052`) ---


SeasonKey = Literal["NOEL", "TET", "HALLOWEEN", "SUMMER", "BLACK_FRIDAY", "CUSTOM"]
OrnamentStyle = Literal[
    "NORDIC_PINE",
    "CLINICAL_FROST",
    "VELVET_HOLIDAY",
    "TET_BLOSSOM",
    "HALLOWEEN_AMBER",
    "SUMMER_BREEZE",
    "MINIMAL_DROP",
    "CYBER_STAGE",
]


class GeneratePlaybookRequest(BaseModel):
    shopId: str = Field(..., min_length=1)
    seasonKey: SeasonKey = "BLACK_FRIDAY"
    customSeasonLabel: Optional[str] = Field(default=None, max_length=80)
    customGoalNote: Optional[str] = Field(default=None, max_length=240)
    productIds: Optional[List[str]] = None
    allowQualityOverride: bool = False
    enableWebSearch: bool = False


class StopLossRuleDto(BaseModel):
    minRemainingStockThreshold: int = 10
    maxTotalDiscountBudgetVnd: float = 2000000.0
    currentDiscountSpentVnd: float = 0.0
    startsAt: Optional[str] = None
    endsAt: Optional[str] = None
    autoFreezeOnQualitySpike: bool = True


class PlaybookStrategyOptionDto(BaseModel):
    key: Literal["OPTION_A_MARGIN", "OPTION_B_VELOCITY"]
    label: str
    voucherCode: str
    discountType: Literal["PERCENT", "FIXED"] = "PERCENT"
    discountValue: float = Field(..., ge=1.0, le=30.0)
    maxDiscountVnd: Optional[float] = None
    minOrderValue: float
    projectedUnitsCleared: int
    projectedCashRecoveredVnd: float
    marginPreservedPercent: float
    breakEvenLiftPercent: float = 0.0
    projectedLiftPercent: float = 0.0
    projectedNetProfitP10Vnd: float = 0.0
    projectedNetProfitP50Vnd: float = 0.0
    projectedNetProfitP90Vnd: float = 0.0
    marginFloorGuardTriggered: bool = False
    isRecommended: bool = False
    recommendationReason: str = ""


class BrandHarmonyPaletteDto(BaseModel):
    accentColor: str
    surfaceTint: str
    borderTone: str
    badgeLabel: str
    ornamentStyle: OrnamentStyle
    stageBgFrom: str
    stageBgTo: str
    spotlightGlow: str
    textOnStage: str
    textOnAccent: str
    contrastRatioNote: str = "WCAG AA >= 4.5:1"


class CampaignVoucherTicketDto(BaseModel):
    code: str
    title: str
    discountLabel: str
    conditionLabel: str
    discountType: Literal["PERCENT", "FIXED"] = "FIXED"
    discountValue: float
    minOrderValue: float
    maxDiscountVnd: Optional[float] = None


class SeasonalCampaignShowcaseDto(BaseModel):
    seasonKey: SeasonKey
    customSeasonLabel: Optional[str] = None
    campaignTitle: str
    campaignSubtitle: str
    heroBannerImageUrl: Optional[str] = None
    heroBannerOverlayText: bool = False
    brandHarmonyPalette: BrandHarmonyPaletteDto
    countdownEndsAt: Optional[str] = None
    dateRangeLabel: str = ""
    ribbonText: str = ""
    navTabLabel: str = ""
    navTabBadge: str = "HOT"
    couponStripTitle: str = "Kho Voucher Độc Quyền Chiến Dịch"
    voucherTickets: List[CampaignVoucherTicketDto] = Field(default_factory=list)
    marqueeItems: List[str] = Field(default_factory=list)
    dealGridHeadline: str = "Deal Sốc Giới Hạn"
    aovPairingHint: str = ""
    voucherCode: str
    voucherTitle: str = ""
    voucherDiscountLabel: str = ""
    voucherMinOrderVnd: float = 0.0
    topPodiumProductIds: List[str] = Field(default_factory=list)
    mainProductIds: List[str] = Field(default_factory=list)
    boosterProductIds: List[str] = Field(default_factory=list)
    stopLossMinStock: int = 5


class EvidenceReviewSnippetDto(BaseModel):
    reviewId: str
    rating: int
    excerpt: str


class EvidenceWebSourceDto(BaseModel):
    title: str
    url: str


class EvidenceXrayDto(BaseModel):
    ordersAnalyzed: int
    reviewsAnalyzed: int
    keyMetrics: List[str] = Field(default_factory=list)
    sampleReviews: List[EvidenceReviewSnippetDto] = Field(default_factory=list)
    webSources: List[EvidenceWebSourceDto] = Field(default_factory=list)


class PreFlightCheckDto(BaseModel):
    code: Literal[
        "VOUCHER_STACKING_RISK",
        "QUALITY_BRAKE_BLOCKED",
        "STOCKOUT_SHIELDED",
        "LEGAL_AND_SPEC_GUARD",
    ]
    severity: Literal["PASS", "WARNING", "BLOCKED"]
    title: str
    detail: str


class PlaybookTargetProductDto(BaseModel):
    productId: str
    productName: str
    imageUrl: Optional[str] = None
    role: Literal["MAIN_OVERSTOCK", "AOV_BOOSTER"]
    seasonFitScore: float = Field(..., ge=0.0, le=100.0)
    seasonFitReason: str = ""
    isNearExpiryFefo: bool = False
    expiryBadge: Optional[str] = None
    minPriceVnd: float = 0.0
    trustScorePercent: float = 90.0
    eligibleSkus: List[str] = Field(default_factory=list)
    excludedLowStockSkus: List[str] = Field(default_factory=list)
    proposedSeoTitle: str
    proposedDescriptionPatch: str


class PlaybookStepDto(BaseModel):
    stepKey: Literal[
        "STEP_1_CURATE_SKUS",
        "STEP_2_VOUCHER_AOV",
        "STEP_3_BATCH_SEO",
        "STEP_4_SEASONAL_STAGE",
    ]
    title: str
    detail: str
    enabled: bool = True


class PlaybookBaselineSnapshotDto(BaseModel):
    capturedAt: str
    revenue7dVnd: float = 0.0
    orders7d: int = 0
    shopMedianAovVnd: float = 0.0
    totalTargetStock: int = 0
    avgTrustScorePercent: float = 90.0
    negativeRatePercent: float = 0.0


class ActionProposalDto(BaseModel):
    id: str
    shopId: str
    type: Literal[
        "SEASONAL_PLAYBOOK",
        "LISTING_DOCTOR_PATCH",
        "INVENTORY_RESTOCK",
        "SMART_BUNDLE",
        "CRISIS_REPLY_BATCH",
    ] = "SEASONAL_PLAYBOOK"
    status: Literal["PENDING", "APPROVED", "ROLLED_BACK", "REJECTED", "AUTO_STOPPED"] = "PENDING"
    seasonKey: SeasonKey
    title: str
    summary: str
    estimatedImpactVnd: float
    confidenceLevel: ConfidenceLevel
    touchesHardSpecs: bool = False
    hardSpecWarning: Optional[str] = None
    preFlightConflicts: List[str] = Field(default_factory=list)
    preFlightChecks: List[PreFlightCheckDto] = Field(default_factory=list)
    strategyOptions: List[PlaybookStrategyOptionDto] = Field(default_factory=list)
    selectedOptionKey: Optional[Literal["OPTION_A_MARGIN", "OPTION_B_VELOCITY"]] = None
    targetProducts: List[PlaybookTargetProductDto] = Field(default_factory=list)
    seasonalShowcase: SeasonalCampaignShowcaseDto
    stopLossRule: StopLossRuleDto
    steps: List[PlaybookStepDto] = Field(default_factory=list)
    evidenceXray: EvidenceXrayDto
    baselineSnapshot: PlaybookBaselineSnapshotDto
    approvedAt: Optional[str] = None
    rolledBackAt: Optional[str] = None
    createdAt: str



class PlaybookSeoResearchRequest(BaseModel):
    shopId: str = Field(..., min_length=1)
    seasonKey: SeasonKey = "TET"
    productIds: List[str] = Field(default_factory=list)
    voucherCode: Optional[str] = Field(default=None, max_length=40)
    customSeasonLabel: Optional[str] = Field(default=None, max_length=80)
    enableWebSearch: bool = True


class PlaybookSeoProductDraftDto(BaseModel):
    productId: str
    productName: str
    currentDescriptionSnippet: str = ""
    proposedSeoTitle: str
    proposedDescriptionPatch: str
    keywordsUsed: List[str] = Field(default_factory=list)
    touchesHardSpecs: bool = False
    hardSpecWarning: Optional[str] = None
    legalClaimsSanitized: int = 0


class PlaybookSeoResearchResponse(BaseModel):
    shopId: str
    seasonKey: SeasonKey
    usedGoogleSearch: bool = False
    usedGeminiCopywriter: bool = False
    searchQueries: List[str] = Field(default_factory=list)
    trendingKeywords: List[str] = Field(default_factory=list)
    marketInsights: List[str] = Field(default_factory=list)
    webSources: List[EvidenceWebSourceDto] = Field(default_factory=list)
    drafts: List[PlaybookSeoProductDraftDto] = Field(default_factory=list)
    latencyMs: int = 0
