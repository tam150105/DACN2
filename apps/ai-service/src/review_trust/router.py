from fastapi import APIRouter

from .schemas import (
    ReviewEvaluateRequest,
    ReviewEvaluateResponse,
    ReviewSummarizeRequest,
    ReviewSummarizeResponse,
)
from .service import review_trust_service
from .sku_shield import SkuShieldRequest, SkuShieldResponse, compute_sku_shield
from .summarizer import summarize_product_reviews

router = APIRouter(
    prefix="/api/v1/ai/reviews",
    tags=["Review Trust & Anti-Seeding (DAC-18 / DAC-23)"],
)


@router.post("/evaluate", response_model=ReviewEvaluateResponse)
def evaluate_review(payload: ReviewEvaluateRequest) -> ReviewEvaluateResponse:
    """
    DAC-18 (`D-038`): Single-pass BamiBERT 17-head ABSA + 768-d [CLS] embedding
    + anti-seeding credibility weight c_i = 1 - p_spam.
    """
    return review_trust_service.evaluate(payload)


@router.post("/sku-shield", response_model=SkuShieldResponse)
def generate_sku_shield(payload: SkuShieldRequest) -> SkuShieldResponse:
    """
    DAC-23 (`D-044`): Computes 2-state Smart Fit / Skin Shield (SAFE / WARNING)
    in shopper-friendly Vietnamese from BamiBERT v3 aspect scores.
    """
    shield = compute_sku_shield(payload.category, payload.wilsonAspectScores)
    hint = f"{shield.title}: {shield.message}" if shield else None
    return SkuShieldResponse(skuShield=shield, skuShieldHint=hint)


@router.post("/summarize", response_model=ReviewSummarizeResponse)
def summarize_reviews(payload: ReviewSummarizeRequest) -> ReviewSummarizeResponse:
    """
    Synthesizes a rich, grounded buyer-facing Vietnamese AI review digest from
    real buyer comments, SKU breakdowns, and BamiBERT v3 aspect scores.
    """
    return summarize_product_reviews(payload)
