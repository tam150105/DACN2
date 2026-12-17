import time
from typing import Dict, List, Optional
from fastapi import HTTPException
from pydantic import BaseModel, Field

from ..model_absa.schemas import ProductCategory
from ..review_trust.sku_shield import AspectCountInput, SkuShieldDto, compute_sku_shield
from .guardrails import verify_numeric_grounding
from .llm_client import DEFAULT_GEMINI_MODEL, gemini_client

CATEGORY_VI: Dict[ProductCategory, str] = {
    ProductCategory.FASHION: "Thời trang",
    ProductCategory.LIPSTICK: "Son môi & Trang điểm",
    ProductCategory.SKINCARE: "Chăm sóc da (Skincare)",
}

KEY_ASPECT_BY_CATEGORY: Dict[ProductCategory, List[str]] = {
    ProductCategory.FASHION: ["fabric", "size_fit", "fashion_design", "price"],
    ProductCategory.LIPSTICK: ["lipstick_texture", "lipstick_colour", "staying_power", "price"],
    ProductCategory.SKINCARE: ["skincare_effectiveness", "skin_suitability", "skin_reaction", "price"],
}

FRIENDLY_ASPECT_NAMES: Dict[str, str] = {
    "fabric": "chất vải",
    "size_fit": "độ chuẩn size",
    "fashion_design": "thiết kế",
    "fashion_style": "kiểu dáng",
    "lipstick_texture": "kết cấu & độ mịn",
    "lipstick_colour": "độ lên màu",
    "staying_power": "độ bám & giữ lớp",
    "smell": "mùi hương",
    "skincare_effectiveness": "hiệu quả chăm sóc da",
    "skin_suitability": "độ hợp da",
    "skin_reaction": "độ dịu nhẹ",
    "skincare_texture": "kết cấu thấm nhanh",
    "price": "giá bán",
    "shipping": "giao hàng",
    "packing": "đóng gói",
}


class CompareProductInput(BaseModel):
    id: str = Field(..., min_length=1)
    name: str = Field(..., min_length=1)
    shopName: str = Field(default="")
    category: Optional[ProductCategory] = None
    minPrice: float = Field(..., ge=0)
    maxPrice: Optional[float] = Field(default=None, ge=0)
    totalStock: int = Field(default=0, ge=0)
    reviewCount: int = Field(default=0, ge=0)
    trustWeightedRating: float = Field(default=0.0, ge=0.0, le=5.0)
    rawAvgRating: float = Field(default=0.0, ge=0.0, le=5.0)
    trustScorePercent: int = Field(default=100, ge=0, le=100)
    wilsonAspectScores: Dict[str, AspectCountInput] = Field(default_factory=dict)
    skuShield: Optional[SkuShieldDto] = None


class CompareSummaryRequest(BaseModel):
    category: ProductCategory
    products: List[CompareProductInput] = Field(..., min_length=2, max_length=3)


class CompareSummaryResponse(BaseModel):
    verdict: str
    highlights: List[str]
    modelUsed: str
    latencyMs: float


def _fmt_vnd(value: float) -> str:
    return f"{int(round(value)):,}".replace(",", ".") + "đ"


def _build_grounded_fallback(
    category: ProductCategory,
    products: List[CompareProductInput],
) -> tuple[str, List[str]]:
    highlights: List[str] = []

    # 1. Best price
    cheapest = min(products, key=lambda p: p.minPrice)
    most_expensive = max(products, key=lambda p: p.minPrice)
    price_diff = most_expensive.minPrice - cheapest.minPrice
    if price_diff >= 1000:
        highlights.append(
            f"Tiết kiệm nhất: {cheapest.name} ({_fmt_vnd(cheapest.minPrice)}), "
            f"rẻ hơn {most_expensive.name} khoảng {_fmt_vnd(price_diff)}."
        )
    else:
        highlights.append(
            f"Mức giá tương đương nhau quanh {_fmt_vnd(cheapest.minPrice)}."
        )

    # 2. Highest real rating & trust (prefer products with reviews > 0)
    reviewed = [p for p in products if p.reviewCount > 0]
    if reviewed:
        best_trust = max(
            reviewed,
            key=lambda p: (p.trustWeightedRating, p.trustScorePercent, p.reviewCount),
        )
        highlights.append(
            f"Đánh giá đáng tin cậy nhất: {best_trust.name} đạt {best_trust.trustWeightedRating:.2f}/5 sao "
            f"(độ tin cậy {best_trust.trustScorePercent}% từ {best_trust.reviewCount} lượt nhận xét)."
        )
    else:
        highlights.append(
            "Các sản phẩm đang chọn chưa có nhiều lượt đánh giá thực tế từ người mua."
        )

    # 3. Best key domain aspect
    key_aspects = KEY_ASPECT_BY_CATEGORY.get(category, [])
    best_aspect_note: Optional[str] = None
    for asp in key_aspects:
        scored = [
            (p, p.wilsonAspectScores[asp])
            for p in products
            if asp in p.wilsonAspectScores
            and (
                p.wilsonAspectScores[asp].positive
                + p.wilsonAspectScores[asp].neutral
                + p.wilsonAspectScores[asp].negative
            )
            > 0
        ]
        if scored:
            winner, stats = max(
                scored, key=lambda pair: (pair[1].wilsonScore, pair[1].positive)
            )
            if stats.positive > 0:
                asp_vi = FRIENDLY_ASPECT_NAMES.get(asp, asp)
                best_aspect_note = (
                    f"Nổi bật về {asp_vi}: {winner.name} dẫn đầu với "
                    f"{round(stats.wilsonScore)}/100 điểm ({stats.positive} lượt khen)."
                )
                break
    if best_aspect_note:
        highlights.append(best_aspect_note)

    # 4. Smart SKU Shield warning callout if any product has WARNING
    for p in products:
        shield = p.skuShield or compute_sku_shield(category, p.wilsonAspectScores)
        if shield and shield.status == "WARNING":
            highlights.append(
                f"Lưu ý nhỏ với {p.name}: {shield.title.lower()} ({shield.negativeCount} lượt góp ý chưa hài lòng)."
            )

    # Synthesize final shopper-friendly verdict
    if reviewed:
        best_overall = max(
            reviewed,
            key=lambda p: (
                p.trustWeightedRating * 0.7 + (p.trustScorePercent / 100.0) * 1.5,
                p.reviewCount,
            ),
        )
        if best_overall.id == cheapest.id:
            verdict = (
                f"Gợi ý ưu tiên: {best_overall.name} đang cân bằng tốt nhất cả về giá "
                f"({_fmt_vnd(best_overall.minPrice)}) lẫn trải nghiệm thực tế "
                f"({best_overall.trustWeightedRating:.2f}/5 sao, độ tin cậy {best_overall.trustScorePercent}%)."
            )
        else:
            verdict = (
                f"Nếu ưu tiên chất lượng đã được kiểm chứng, nên chọn {best_overall.name} "
                f"({best_overall.trustWeightedRating:.2f}/5 sao, độ tin cậy {best_overall.trustScorePercent}%). "
                f"Còn nếu muốn tối ưu ngân sách, {cheapest.name} ({_fmt_vnd(cheapest.minPrice)}) là lựa chọn kinh tế hơn."
            )
    else:
        verdict = (
            f"Trong nhóm {CATEGORY_VI[category]} đang so sánh, {cheapest.name} có mức giá tốt nhất "
            f"({_fmt_vnd(cheapest.minPrice)}). Bạn có thể xem thêm mô tả chi tiết từng phân loại trước khi đặt."
        )

    return verdict, highlights[:4]


def generate_compare_summary(payload: CompareSummaryRequest) -> CompareSummaryResponse:
    t0 = time.perf_counter()

    # D-043: Strict same-category enforcement
    mismatched = [
        p.name for p in payload.products if p.category is not None and p.category != payload.category
    ]
    if mismatched:
        raise HTTPException(
            status_code=400,
            detail=(
                "Chỉ có thể so sánh các sản phẩm cùng ngành hàng (Thời trang / Son môi / Skincare) "
                "để đảm bảo các tiêu chí đối chiếu chính xác."
            ),
        )

    fallback_verdict, highlights = _build_grounded_fallback(
        payload.category, payload.products
    )
    verdict = fallback_verdict
    model_used = "grounded-rule-engine"

    # Optional Gemini polish with strict numeric grounding guard (`BR-AH-02`)
    facts_payload = {
        "intent": "PRODUCT_COMPARE",
        "category": CATEGORY_VI[payload.category],
        "products": [
            {
                "name": p.name,
                "shopName": p.shopName,
                "priceDisplay": _fmt_vnd(p.minPrice),
                "variants": [{"sellingPrice": int(round(p.minPrice))}],
                "totalStock": p.totalStock,
                "reviewCount": p.reviewCount,
                "trustWeightedRating": round(p.trustWeightedRating, 2),
                "trustScoreDisplay": f"{p.trustScorePercent}%",
            }
            for p in payload.products
        ],
        "highlights": highlights,
    }
    system_prompt = (
        "Bạn là trợ lý tư vấn mua sắm của sàn DACN2. Hãy viết ĐÚNG 2–3 câu ngắn gọn bằng tiếng Việt "
        "phổ thông, dễ hiểu để chốt kèo nên chọn sản phẩm nào cho nhu cầu nào. "
        "TUYỆT ĐỐI chỉ dùng đúng các con số giá, số sao và độ tin cậy có trong dữ liệu đầu vào; "
        "không bịa thêm số liệu, không dùng thuật ngữ kỹ thuật như Bayesian hay Wilson Score."
    )
    user_prompt = f"So sánh giúp mình {len(payload.products)} sản phẩm ngành {CATEGORY_VI[payload.category]} này nên chọn sản phẩm nào?"
    llm_reply = gemini_client.generate_reply(
        system_prompt=system_prompt,
        user_message=user_prompt,
        facts=facts_payload,
    )
    if llm_reply:
        low_reply = llm_reply.lower()
        has_jargon = "wilson" in low_reply or "bayesian" in low_reply
        if not has_jargon and verify_numeric_grounding(
            llm_reply, facts_payload, user_prompt
        ):
            verdict = llm_reply.strip()
            model_used = DEFAULT_GEMINI_MODEL

    return CompareSummaryResponse(
        verdict=verdict,
        highlights=highlights,
        modelUsed=model_used,
        latencyMs=round((time.perf_counter() - t0) * 1000, 2),
    )
