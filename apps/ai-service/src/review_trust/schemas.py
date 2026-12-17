from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field

from ..model_absa.schemas import AspectSentimentItem, ProductCategory


class ReviewEvaluateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    rating: int = Field(..., ge=1, le=5)
    category: ProductCategory
    existingEmbeddings: List[List[float]] = Field(
        default_factory=list,
        description="L2-normalized 768-dim BamiBERT [CLS] vectors from prior reviews of the same product.",
    )
    minutesFromDeliveryToReview: Optional[float] = Field(
        default=None,
        ge=0,
        description="Minutes elapsed from order delivery/completion to review submission (None for CSV audits).",
    )
    recentReviewCountLast15m: int = Field(
        default=0,
        ge=0,
        description="Number of reviews submitted for this product in the last 15 minutes (burst detection).",
    )


class ReviewTrustSignals(BaseModel):
    spamProb: float = Field(..., ge=0.0, le=1.0)
    maxSimilarity: float = Field(..., ge=0.0, le=1.0)
    isHollowPraise: bool
    sentimentRatingMismatch: bool
    minutesFromDeliveryToReview: Optional[float] = None
    isBurstReview: bool


class ReviewEvaluateResponse(BaseModel):
    modelVersion: str
    spamModelMode: str
    category: ProductCategory
    aspects: List[AspectSentimentItem]
    clsEmbedding: List[float]
    trustSignals: ReviewTrustSignals
    credibilityWeight: float = Field(..., ge=0.0, le=1.0)
    isSuspicious: bool
    suspicionReasons: List[str]
    latencyMs: float


class ReviewDigestAspectInput(BaseModel):
    aspect: str
    sentiment: str


class ReviewDigestSampleItem(BaseModel):
    id: str = ""
    rating: int = Field(..., ge=1, le=5)
    content: str = ""
    skuCode: Optional[str] = ""
    credibilityWeight: float = Field(default=1.0, ge=0.0, le=1.0)
    isVerifiedPurchase: bool = True
    helpfulCount: int = Field(default=0, ge=0)
    aspects: List[ReviewDigestAspectInput] = Field(default_factory=list)


class ReviewSummarizeRequest(BaseModel):
    productId: str = Field(..., min_length=1)
    productName: str = Field(..., min_length=1, max_length=260)
    category: ProductCategory
    totalReviews: int = Field(..., ge=0)
    verifiedReviewCount: int = Field(default=0, ge=0)
    suspiciousReviewCount: int = Field(default=0, ge=0)
    trustWeightedRating: float = Field(default=0.0, ge=0.0, le=5.0)
    trustScorePercent: int = Field(default=100, ge=0, le=100)
    wilsonAspectScores: Dict[str, Dict[str, Any]] = Field(default_factory=dict)
    reviews: List[ReviewDigestSampleItem] = Field(default_factory=list)


class ReviewAiDigestPoint(BaseModel):
    title: str
    detail: str
    mentionCount: int = Field(default=1, ge=1)
    aspect: Optional[str] = None
    filterKeyword: Optional[str] = None


class ReviewSelectionAdvice(BaseModel):
    label: str
    headline: str
    tips: List[str] = Field(default_factory=list)


class ReviewBuyVerdict(BaseModel):
    buyIf: List[str] = Field(default_factory=list)
    considerIf: List[str] = Field(default_factory=list)


class ReviewSummarizeResponse(BaseModel):
    version: int = 3
    sourceReviewCount: int = Field(..., ge=0)
    isLowSample: bool = False
    overview: str
    pros: List[ReviewAiDigestPoint] = Field(default_factory=list)
    cons: List[ReviewAiDigestPoint] = Field(default_factory=list)
    selectionAdvice: ReviewSelectionAdvice
    verdict: ReviewBuyVerdict
    modelUsed: str
    generatedAt: str
