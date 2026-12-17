from enum import Enum
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from ..harness.schemas import GuardrailReason, VisualDetectionDto, WebSourceDto
from ..model_absa.schemas import ProductCategory


class SellerActiveTab(str, Enum):
    OVERVIEW = "overview"
    ORDERS = "orders"
    PRODUCTS = "products"
    DECORATION = "decoration"
    MARKETING = "marketing"
    REVIEWS = "reviews"
    FINANCE = "finance"
    SETTINGS = "settings"


# --- 1. Reply Draft (`POST /api/v1/ai/seller/reply-draft`) ---

class SellerAspectInputDto(BaseModel):
    aspect: str
    sentiment: str = "NEUTRAL"
    confidence: Optional[float] = None


class SellerReplyDraftRequest(BaseModel):
    shopName: str = Field(..., min_length=1, max_length=140)
    productName: str = Field(..., min_length=1, max_length=220)
    category: ProductCategory = ProductCategory.FASHION
    rating: int = Field(default=5, ge=1, le=5)
    reviewContent: str = Field(..., min_length=1, max_length=2000)
    buyerDisplayName: str = Field(default="bạn", max_length=80)
    policyAndPromotions: str = Field(default="", max_length=2500)
    aspects: Optional[List[SellerAspectInputDto]] = None


class SellerReplyDraftResponse(BaseModel):
    isDraft: bool = True
    draftText: str
    modelUsed: str
    detectedAspects: List[SellerAspectInputDto] = Field(default_factory=list)
    guardrailChecked: bool = True
    latencyMs: float = 0.0


# --- 2. Storefront Decoration Suggest (`POST /api/v1/ai/seller/decoration-suggest`) ---

class StorefrontHeroSlideDto(BaseModel):
    imageUrl: str
    headline: str
    caption: str
    ctaLabel: str = "Khám phá ngay"
    targetProductId: Optional[str] = None
    targetSubCategory: Optional[str] = None


class StorefrontLookbookTileDto(BaseModel):
    imageUrl: str
    label: str
    targetSubCategory: Optional[str] = None


class StorefrontLookHotspotDto(BaseModel):
    id: str
    xPercent: float
    yPercent: float
    productId: str
    label: Optional[str] = None


class StorefrontBlockDto(BaseModel):
    id: str
    type: Literal[
        "HERO_BANNER",
        "PRODUCT_COLLECTION",
        "LOOKBOOK_GRID",
        "PROMO_HIGHLIGHT",
        "BRAND_STORY",
        "PRODUCT_SPOTLIGHT",
        "SHOP_THE_LOOK",
        "FLASH_DEAL",
        "CUSTOM_HTML",
    ]
    enabled: bool = True
    title: Optional[str] = None
    subtitle: Optional[str] = None
    width: Optional[Literal["CONTENT", "FULL"]] = None
    slides: Optional[List[StorefrontHeroSlideDto]] = None
    selectionMode: Optional[Literal["MANUAL", "TOP_TRUSTED", "BEST_PRICE", "NEWEST"]] = None
    productIds: Optional[List[str]] = None
    limit: Optional[int] = None
    columns: Optional[int] = None
    displayStyle: Optional[Literal["GRID", "CAROUSEL"]] = None
    cardStyle: Optional[Literal["ELEVATED", "GLASS", "MINIMAL"]] = None
    tiles: Optional[List[StorefrontLookbookTileDto]] = None
    storyImageUrl: Optional[str] = None
    storyBody: Optional[str] = None
    highlights: Optional[List[str]] = None
    spotlightProductId: Optional[str] = None
    badgeText: Optional[str] = None
    ctaLabel: Optional[str] = None
    customNote: Optional[str] = None
    lookImageUrl: Optional[str] = None
    hotspots: Optional[List[StorefrontLookHotspotDto]] = None
    endsAt: Optional[str] = None
    discountHeadline: Optional[str] = None
    htmlContent: Optional[str] = None


class DecorationProductBriefDto(BaseModel):
    id: str
    name: str
    category: Optional[str] = "FASHION"
    subCategory: Optional[str] = None
    imageUrl: Optional[str] = None


class SellerDecorationSuggestRequest(BaseModel):
    shopName: str = Field(..., min_length=1, max_length=140)
    description: Optional[str] = ""
    policyAndPromotions: Optional[str] = ""
    products: List[DecorationProductBriefDto] = Field(default_factory=list)
    prompt: Optional[str] = Field(
        default=None,
        max_length=500,
        description="Câu lệnh thiết kế tự nhiên (vd: 'Tông Thu Đông tối giản, đẩy mẫu áo giữ nhiệt lên đầu')",
    )
    enableWebSearch: bool = False


class SellerDecorationSuggestResponse(BaseModel):
    themeColor: str
    blocks: List[StorefrontBlockDto]
    pageStyle: Optional[Dict[str, Any]] = None
    customCss: str = ""
    composition: List[Dict[str, Any]] = Field(default_factory=list)
    designRationale: str = ""
    modelUsed: str = "seller-sidekick-decorator"
    webSources: List[WebSourceDto] = Field(default_factory=list)
    webSearchQueries: List[str] = Field(default_factory=list)
    latencyMs: float = 0.0


# --- 3. Proactive Sidekick Pulse (`GET /api/v1/ai/seller/pulse`) & `@` Mentions ---

class SellerPulseAlertDto(BaseModel):
    id: str
    severity: Literal["URGENT", "WARNING", "OPPORTUNITY", "GOOD"]
    title: str
    detail: str
    suggestedPrompt: str
    targetTab: str = "overview"


class SellerPulseResponse(BaseModel):
    shopId: str
    shopName: str
    activeTab: SellerActiveTab = SellerActiveTab.OVERVIEW
    greeting: str
    headline: str
    alerts: List[SellerPulseAlertDto] = Field(default_factory=list)
    quickMetrics: Dict[str, Any] = Field(default_factory=dict)
    contextualPrompts: List[str] = Field(default_factory=list)
    latencyMs: float = 0.0


class SellerMentionItemDto(BaseModel):
    id: str
    kind: Literal["PRODUCT", "REVIEW"]
    label: str
    subLabel: str
    imageUrl: Optional[str] = None
    badge: Optional[str] = None
    badgeTone: Optional[Literal["SAFE", "WARNING", "URGENT", "NEUTRAL"]] = None


class SellerMentionsResponse(BaseModel):
    shopId: str
    items: List[SellerMentionItemDto] = Field(default_factory=list)


# --- 4. 4-Stage Multimodal Snap-to-SEO-Listing (`POST /api/v1/ai/seller/snap-to-listing`) ---

class SeoCriterionScoreDto(BaseModel):
    criterion: str
    score: int
    maxScore: int
    passed: bool
    note: str


class MarketPriceBenchmarkDto(BaseModel):
    similarCount: int = 0
    minPriceVnd: int = 0
    maxPriceVnd: int = 0
    medianPriceVnd: int = 0
    suggestedPriceVnd: int = 0
    sampleCompetitorNames: List[str] = Field(default_factory=list)


class BamibertListingInsightDto(BaseModel):
    topPraisedAspects: List[str] = Field(default_factory=list)
    preventiveWarnings: List[str] = Field(default_factory=list)
    careAndFitNoteInjected: str = ""


class SuggestedSkuVariantDto(BaseModel):
    skuCode: str
    attributes: Dict[str, str]
    sellingPrice: int
    stock: int = 25


class DraftProductListingDto(BaseModel):
    name: str
    category: ProductCategory
    targetGender: Literal["MALE", "FEMALE", "UNISEX"] = "UNISEX"
    subCategory: str
    categoryPath: List[str]
    suggestedPrice: int
    weightGrams: int = 250
    packageDimensions: Dict[str, int] = Field(
        default_factory=lambda: {"lengthCm": 28, "widthCm": 22, "heightCm": 5}
    )
    description: str
    suggestedVariants: List[SuggestedSkuVariantDto] = Field(default_factory=list)


class SnapToListingResponse(BaseModel):
    seoScore: int = Field(..., ge=0, le=100)
    seoBeforeScore: int = Field(default=42, ge=0, le=100)
    seoBreakdown: List[SeoCriterionScoreDto] = Field(default_factory=list)
    hotSeoKeywords: List[str] = Field(default_factory=list)
    marketPriceBenchmark: MarketPriceBenchmarkDto
    bamibertInsights: BamibertListingInsightDto
    draftListing: DraftProductListingDto
    visualDetection: VisualDetectionDto
    webSources: List[WebSourceDto] = Field(default_factory=list)
    webSearchQueries: List[str] = Field(default_factory=list)
    modelUsed: str
    latencyMs: float


# --- 5. Seller Sidekick Generative UI Chat & SSE (`/api/v1/ai/seller/chat` & `/chat/stream`) ---

class SellerWidgetDto(BaseModel):
    widgetToken: str = Field(..., description="Inline marker like [[SELLER_WIDGET:1]]")
    widgetType: Literal["REVENUE_SPARK_CHART", "SKU_SIZE_HEATMAP", "STAGING_DIFF_CARD"]
    title: str
    subtitle: Optional[str] = None
    # For REVENUE_SPARK_CHART
    dailySeries: Optional[List[Dict[str, Any]]] = None
    chartSummary: Optional[Dict[str, Any]] = None
    # For SKU_SIZE_HEATMAP
    heatmapRows: Optional[List[Dict[str, Any]]] = None
    sizeColumns: Optional[List[str]] = None
    # For STAGING_DIFF_CARD (Shopify Sidekick Human-in-the-loop preview)
    actionType: Optional[
        Literal[
            "PUBLISH_REVIEW_REPLY",
            "CREATE_VOUCHER",
            "APPLY_STOREFRONT_THEME",
            "UPDATE_PRODUCT_SEO",
        ]
    ] = None
    beforeSummary: Optional[str] = None
    afterSummary: Optional[str] = None
    actionPayload: Optional[Dict[str, Any]] = None
    approveLabel: Optional[str] = None


class SellerSidekickChatRequest(BaseModel):
    shopId: str = Field(..., min_length=1)
    message: str = Field(..., min_length=1, max_length=2000)
    role: str = Field(default="SELLER")
    activeTab: SellerActiveTab = SellerActiveTab.OVERVIEW
    mentionedProductIds: List[str] = Field(default_factory=list)
    mentionedReviewIds: List[str] = Field(default_factory=list)
    enableWebSearch: Optional[bool] = None
    sessionId: Optional[str] = Field(default=None, max_length=80)


class SellerSidekickChatResponse(BaseModel):
    traceId: str
    reply: str
    blockedByGuardrail: bool = False
    guardrailReason: Optional[GuardrailReason] = None
    activeLayers: List[str] = Field(default_factory=list)
    toolsInvoked: List[str] = Field(default_factory=list)
    citations: List[str] = Field(default_factory=list)
    sellerWidgets: List[SellerWidgetDto] = Field(default_factory=list)
    followUpPrompts: List[str] = Field(default_factory=list)
    webSources: List[WebSourceDto] = Field(default_factory=list)
    webSearchQueries: List[str] = Field(default_factory=list)
    llmUsed: str = "seller-sidekick"
    latencyMs: float = 0.0
    # DAC-47: Sprint 5 Canvas-Driven Intelligence Payload (optional, backward-compatible)
    canvasHint: Optional[Literal["INVENTORY", "PLAYBOOK", "DOCTOR", "RADAR"]] = None
    inventorySnapshot: Optional[Dict[str, Any]] = None
    playbookProposal: Optional[Dict[str, Any]] = None
    listingDoctorSnapshot: Optional[Dict[str, Any]] = None
    radarSnapshot: Optional[Dict[str, Any]] = None
