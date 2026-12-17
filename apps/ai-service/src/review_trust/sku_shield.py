from typing import Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from ..model_absa.schemas import ProductCategory

ShieldStatus = Literal["SAFE", "WARNING"]


class AspectCountInput(BaseModel):
    positive: int = Field(default=0, ge=0)
    neutral: int = Field(default=0, ge=0)
    negative: int = Field(default=0, ge=0)
    wilsonScore: float = Field(default=0.0, ge=0.0, le=100.0)


class SkuShieldDto(BaseModel):
    status: ShieldStatus
    title: str
    message: str
    affectedAspect: str
    negativeCount: int = Field(..., ge=0)
    positiveCount: int = Field(..., ge=0)


class SkuShieldRequest(BaseModel):
    category: ProductCategory
    wilsonAspectScores: Dict[str, AspectCountInput] = Field(default_factory=dict)


class SkuShieldResponse(BaseModel):
    skuShield: Optional[SkuShieldDto] = None
    skuShieldHint: Optional[str] = None


SENSITIVE_ASPECTS_BY_CATEGORY: Dict[ProductCategory, List[str]] = {
    ProductCategory.FASHION: ["size_fit", "fabric", "fashion_design", "fashion_style"],
    ProductCategory.LIPSTICK: ["lipstick_texture", "staying_power", "lipstick_colour", "smell"],
    ProductCategory.SKINCARE: [
        "skin_reaction",
        "skin_suitability",
        "skincare_effectiveness",
        "skincare_texture",
    ],
}

ASPECT_LABELS_VI: Dict[str, str] = {
    "size_fit": "kích cỡ & phom dáng",
    "fabric": "chất liệu vải",
    "fashion_design": "thiết kế",
    "fashion_style": "kiểu dáng",
    "lipstick_texture": "kết cấu & độ mịn",
    "staying_power": "độ bám & giữ lớp",
    "lipstick_colour": "màu sắc thực tế",
    "smell": "mùi hương",
    "skin_reaction": "độ dịu nhẹ với da nhạy cảm",
    "skin_suitability": "độ hợp loại da",
    "skincare_effectiveness": "hiệu quả chăm sóc da",
    "skincare_texture": "kết cấu thấm trên da",
}

WARNING_COPY: Dict[str, tuple[str, str]] = {
    "size_fit": (
        "Lưu ý chọn size từ khách mua trước",
        "Có {neg} khách phản ánh phom hoặc kích cỡ chưa thật sự vừa ý. Bạn nên xem kỹ bảng số đo hoặc cân nhắc tăng/giảm 1 size.",
    ),
    "fabric": (
        "Lưu ý về chất liệu vải",
        "Có {neg} khách chưa hài lòng về chất vải ({pos} khách khen). Bạn nên xem kỹ mô tả độ dày/chất liệu trước khi đặt.",
    ),
    "skin_reaction": (
        "Lưu ý cho làn da nhạy cảm",
        "Có {neg} khách phản ánh có dấu hiệu kích ứng nhẹ khi sử dụng. Nếu da nhạy cảm, bạn nên thử trước trên vùng da nhỏ.",
    ),
    "skin_suitability": (
        "Lưu ý độ hợp từng loại da",
        "Có {neg} khách cho biết sản phẩm chưa thật sự hợp với loại da của mình. Hãy kiểm tra kỹ loại da phù hợp trước khi chọn.",
    ),
    "skincare_effectiveness": (
        "Lưu ý về hiệu quả thực tế",
        "Có {neg} khách nhận xét hiệu quả chưa rõ rệt như kỳ vọng ({pos} khách khen hiệu quả tốt).",
    ),
    "skincare_texture": (
        "Lưu ý về kết cấu sản phẩm",
        "Có {neg} khách phản ánh kết cấu hơi dày hoặc lâu thấm trên da. Bạn nên cân nhắc nếu thích cảm giác mỏng nhẹ.",
    ),
    "lipstick_texture": (
        "Lưu ý về kết cấu sản phẩm",
        "Có {neg} khách nhận xét kết cấu hơi khô hoặc chưa thật sự mịn khi dùng. Nên dưỡng ẩm kỹ vùng da/môi trước khi trang điểm.",
    ),
    "staying_power": (
        "Lưu ý về độ bám & giữ lớp",
        "Có {neg} khách phản ánh sản phẩm hơi nhanh trôi khi hoạt động lâu ({pos} khách khen độ bám ổn).",
    ),
    "lipstick_colour": (
        "Lưu ý về màu sắc thực tế",
        "Có {neg} khách phản ánh màu lên thực tế có chênh lệch nhẹ so với ảnh mẫu tùy tông da.",
    ),
}

SAFE_COPY: Dict[str, tuple[str, str]] = {
    "size_fit": (
        "An tâm chọn đúng size",
        "Đa số khách mua thật ({pos} lượt khen) nhận xét phom dáng và kích cỡ chuẩn như mô tả của shop.",
    ),
    "fabric": (
        "Chất vải được khách khen",
        "Có {pos} khách mua thật khen chất liệu vải thoải mái, đúng như hình ảnh và mô tả.",
    ),
    "skin_reaction": (
        "Dịu nhẹ, an tâm sử dụng",
        "Khách mua thật ({pos} lượt khen) phản hồi sản phẩm dịu nhẹ, chưa ghi nhận cảnh báo kích ứng đáng ngại.",
    ),
    "skin_suitability": (
        "Dễ dùng, hợp nhiều loại da",
        "Có {pos} khách mua thật khen sản phẩm dễ hợp da và mang lại cảm giác dễ chịu khi dùng.",
    ),
    "skincare_effectiveness": (
        "Hiệu quả được khách đánh giá tốt",
        "Có {pos} khách mua thật khen hiệu quả chăm sóc da rõ rệt và hài lòng sau khi trải nghiệm.",
    ),
    "skincare_texture": (
        "Kết cấu mỏng nhẹ, dễ thấm",
        "Có {pos} khách mua thật khen kết cấu sản phẩm dễ tán, thấm nhanh và không gây bết dính.",
    ),
    "lipstick_texture": (
        "Kết cấu mịn, dễ tán",
        "Có {pos} khách mua thật khen chất sản phẩm mịn nhẹ, dễ tán đều và thoải mái khi sử dụng.",
    ),
    "staying_power": (
        "Độ bám & giữ lớp ổn định",
        "Có {pos} khách mua thật đánh giá cao độ bền màu và giữ lớp của sản phẩm trong quá trình sử dụng.",
    ),
    "lipstick_colour": (
        "Màu lên chuẩn đẹp",
        "Có {pos} khách mua thật khen màu lên đẹp, tự nhiên và đúng với mô tả của shop.",
    ),
}

WARNING_NEGATIVE_THRESHOLD = 2


def compute_sku_shield(
    category: ProductCategory,
    wilson_aspect_scores: Dict[str, AspectCountInput],
) -> Optional[SkuShieldDto]:
    """
    DAC-23 (`D-044`): 2-state Smart Fit / Skin Shield computed from BamiBERT v3 aspect counts:
    - WARNING (Yellow): any sensitive aspect for the category has >= 2 negative mentions.
    - SAFE (Green): no sensitive warning AND at least 1 positive mention on sensitive aspects.
    - None: no relevant feedback yet.
    """
    sensitive_axes = SENSITIVE_ASPECTS_BY_CATEGORY.get(category, [])
    if not sensitive_axes or not wilson_aspect_scores:
        return None

    # 1. Check WARNING candidates (negative >= 2)
    best_warning: Optional[tuple[int, int, str, AspectCountInput]] = None
    for priority_idx, asp in enumerate(sensitive_axes):
        stats = wilson_aspect_scores.get(asp)
        if not stats:
            continue
        if stats.negative >= WARNING_NEGATIVE_THRESHOLD:
            # Prefer highest negativeCount, tie-break by domain priority (earlier index wins)
            cand = (stats.negative, -priority_idx, asp, stats)
            if best_warning is None or cand > best_warning:
                best_warning = cand

    if best_warning is not None:
        _, _, asp, stats = best_warning
        title, tpl = WARNING_COPY.get(
            asp,
            (
                f"Lưu ý về {ASPECT_LABELS_VI.get(asp, asp)}",
                "Có {neg} khách mua trước chưa hài lòng về "
                + ASPECT_LABELS_VI.get(asp, asp)
                + ". Bạn nên kiểm tra kỹ thông tin trước khi chọn mua.",
            ),
        )
        return SkuShieldDto(
            status="WARNING",
            title=title,
            message=tpl.format(neg=stats.negative, pos=stats.positive),
            affectedAspect=asp,
            negativeCount=stats.negative,
            positiveCount=stats.positive,
        )

    # 2. Check SAFE candidates (positive >= 1 and negative < 2)
    best_safe: Optional[tuple[int, int, str, AspectCountInput]] = None
    for priority_idx, asp in enumerate(sensitive_axes):
        stats = wilson_aspect_scores.get(asp)
        if not stats:
            continue
        if stats.positive >= 1 and stats.positive >= stats.negative:
            cand = (stats.positive, -priority_idx, asp, stats)
            if best_safe is None or cand > best_safe:
                best_safe = cand

    if best_safe is not None:
        _, _, asp, stats = best_safe
        title, tpl = SAFE_COPY.get(
            asp,
            (
                f"Khách mua thật khen {ASPECT_LABELS_VI.get(asp, asp)}",
                "Có {pos} khách mua thật phản hồi tích cực về "
                + ASPECT_LABELS_VI.get(asp, asp)
                + ".",
            ),
        )
        return SkuShieldDto(
            status="SAFE",
            title=title,
            message=tpl.format(neg=stats.negative, pos=stats.positive),
            affectedAspect=asp,
            negativeCount=stats.negative,
            positiveCount=stats.positive,
        )

    return None
